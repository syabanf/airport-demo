import { loungeAvailable } from './lounge'
import type { DemoState, RoleId } from './model'
import { QUEUE } from './samples'
import { addMin, at, diffMin, isBefore, overlaps, wita } from './time'
import { fail, type Tx } from './tx'

/**
 * Crowd and wait forecast per area. Lounges count real bookings and seats; CIQ and security add the guests of
 * today's journeys to a sample flow. Officers of other teams decide on their own counters and lanes.
 */
export type AreaId = 'ciq' | 'security' | 'LNG-A' | 'LNG-B'
export interface Area {
  name: string
  desk: 'counter' | 'lane' | 'desk'
  /** The role that opens, closes and declines. */
  owner: RoleId
  /** People one desk serves in 30 minutes. */
  perDesk: number
  max: number
  /** Longest wait the team accepts, in minutes. */
  target: number
}
export const AREAS: Record<AreaId, Area> = {
  ciq: { name: 'CIQ hall', desk: 'counter', owner: 'duty', perDesk: 12, max: 4, target: 20 },
  security: { name: 'Security screening', desk: 'lane', owner: 'avsec', perDesk: 20, max: 2, target: 15 },
  'LNG-A': { name: 'Lounge A', desk: 'desk', owner: 'concierge', perDesk: 6, max: 3, target: 15 },
  'LNG-B': { name: 'Lounge B', desk: 'desk', owner: 'concierge', perDesk: 6, max: 2, target: 15 },
}
export const AREA_IDS = Object.keys(AREAS) as AreaId[]
export const isLounge = (id: AreaId) => id === 'LNG-A' || id === 'LNG-B'

export interface CrowdState {
  desks: Record<AreaId, number>
  /** Lounge desks follow the forecast without a decision per desk. */
  autoDesks: boolean
  /** The peak a person declined, per area. A later peak brings a new proposal. */
  declinedPeaks: Partial<Record<AreaId, string>>
}
export const seedCrowd = (): CrowdState => ({ desks: { ciq: 2, security: 1, 'LNG-A': 1, 'LNG-B': 1 }, autoDesks: false, declinedPeaks: {} })

export interface CrowdSlot {
  at: string
  people: number
  low: number
  high: number
  /** Minutes the last person in the slot waits with the desks that are open. */
  wait: number
}
const STEP = 30
/** Share of the free seats that walk-in guests take: expected, then the high band. */
const WALK_IN = { expected: 0.15, high: 0.3 } as const

/** Guests whose flight passes the area in this half hour: arrivals through CIQ, departures through security an hour ahead. */
function flightGuests(s: DemoState, id: AreaId, from: string): number {
  const direction = id === 'ciq' ? 'arrival' : 'departure'
  const lead = id === 'ciq' ? 0 : -60
  const flights = s.flights.filter((f) => f.direction === direction && overlaps(addMin(f.estimatedAt, lead), addMin(f.estimatedAt, lead + 1), from, addMin(from, STEP)))
  return s.journeys.filter((j) => flights.some((f) => f.id === j.flightId)).reduce((t, j) => t + j.guestIds.length, 0)
}

export const capacityOf = (s: DemoState, id: AreaId) => s.lounges.find((l) => l.id === id)?.capacity ?? QUEUE.areas.find((a) => a.id === id)?.capacity ?? 0

/** The next four hours in half-hour slots, starting with the one the clock is in. */
export function forecast(s: DemoState, id: AreaId, desks = desksOpen(s, id)): CrowdSlot[] {
  const area = AREAS[id]
  const since = Math.floor(diffMin(s.clock, at('09:00')) / STEP)
  return QUEUE.slots.map((_, i) => {
    const from = addMin(at('09:00'), (since + i) * STEP)
    const to = addMin(from, STEP)
    const wait = (arriving: number) => Math.round((arriving / (desks * area.perDesk)) * STEP)
    if (isLounge(id)) {
      const free = loungeAvailable(s, id, isBefore(from, s.clock) ? s.clock : from, to)
      const booked = capacityOf(s, id) - free
      const walkIns = Math.round(free * WALK_IN.expected)
      const arriving = s.reservations.filter((r) => r.loungeId === id && r.status === 'Reserved' && !isBefore(r.startAt, from) && isBefore(r.startAt, to)).reduce((t, r) => t + r.quantity, 0)
      return { at: from, people: booked + walkIns, low: booked, high: booked + Math.round(free * WALK_IN.high), wait: wait(arriving + walkIns) }
    }
    const sample = QUEUE.areas.find((a) => a.id === id)
    const hour = (since + i) % QUEUE.slots.length
    const guests = flightGuests(s, id, from)
    const people = (sample?.forecast[hour] ?? 0) + guests
    return { at: from, people, low: (sample?.low[hour] ?? 0) + guests, high: (sample?.high[hour] ?? 0) + guests, wait: wait(people) }
  })
}
export const peakOf = (slots: readonly CrowdSlot[]) => slots.reduce((top, x) => (x.wait > top.wait ? x : top))

export function desksOpen(s: DemoState, id: AreaId): number {
  const { max, target } = AREAS[id]
  let open = s.desks[id]
  if (s.autoDesks && isLounge(id)) while (open < max && peakOf(forecast(s, id, open)).wait > target) open++
  return open
}

export interface DeskProposal {
  /** Start of the busiest half hour. */
  at: string
  desks: number
  before: number
  after: number
  people: number
}
/** One more desk, when the longest wait passes the target and nobody declined this peak. */
export function deskProposal(s: DemoState, id: AreaId): DeskProposal | undefined {
  const open = desksOpen(s, id)
  const slots = forecast(s, id, open)
  const peak = peakOf(slots)
  if (peak.wait <= AREAS[id].target || open >= AREAS[id].max || s.declinedPeaks[id] === peak.at) return undefined
  return { at: peak.at, desks: open + 1, before: peak.wait, after: forecast(s, id, open + 1)[slots.indexOf(peak)]?.wait ?? 0, people: peak.people }
}

function owned(tx: Tx, id: AreaId): Area {
  const area = AREAS[id]
  if (tx.actor !== area.owner) fail('forbidden', `Another team runs the ${area.desk}s at ${area.name}`, area.owner)
  return area
}

export function openDesk(tx: Tx, c: { area: AreaId }) {
  const area = owned(tx, c.area)
  const open = desksOpen(tx.s, c.area)
  if (open >= area.max) fail('conflict', `All ${area.max} ${area.desk}s at ${area.name} are open`)
  tx.s.desks[c.area] = open + 1
  const peak = peakOf(forecast(tx.s, c.area))
  tx.emit('DeskOpened', c.area, `${area.name}: ${open + 1} ${area.desk}s open, longest wait ${peak.wait} min at ${wita(peak.at)}`, { roles: ['supervisor'], title: `${area.name} needs staff for ${area.desk} ${open + 1}`, to: '/ground/roster' })
}

export function closeDesk(tx: Tx, c: { area: AreaId }) {
  const area = owned(tx, c.area)
  if (tx.s.autoDesks && isLounge(c.area)) fail('conflict', 'Auto mode sets the lounge desks. Switch it off first.')
  if (tx.s.desks[c.area] <= 1) fail('conflict', `${area.name} keeps at least one ${area.desk} open`)
  tx.s.desks[c.area]--
  tx.emit('DeskClosed', c.area, `${area.name}: ${tx.s.desks[c.area]} ${area.desk}${tx.s.desks[c.area] === 1 ? '' : 's'} open`)
}

export function declineDesk(tx: Tx, c: { area: AreaId; reason: string }) {
  const area = owned(tx, c.area)
  const proposal = deskProposal(tx.s, c.area) ?? fail('conflict', `No open proposal for ${area.name}`)
  if (!c.reason.trim()) fail('invalid', 'Give a reason')
  tx.s.declinedPeaks[c.area] = proposal.at
  tx.emit('DeskDeclined', c.area, `${area.name}: extra ${area.desk} for ${wita(proposal.at)} declined. ${c.reason.trim()}`)
}

export function setAutoDesks(tx: Tx, c: { on: boolean }) {
  // Desks that auto mode opened stay open when a person takes over.
  if (!c.on) for (const id of AREA_IDS) tx.s.desks[id] = desksOpen(tx.s, id)
  tx.s.autoDesks = c.on
  tx.emit('DeskModeChanged', 'LNG-A', `Lounge desks: auto mode ${c.on ? 'on' : 'off'}`)
}
