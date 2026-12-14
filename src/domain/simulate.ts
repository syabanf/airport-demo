import { flightInfo } from './airside'
import { loungeAvailable } from './lounge'
import type { DemoState, Flight } from './model'
import { parkingCounts } from './rules'
import { addMin, diffMin, isBefore, overlaps, wita } from './time'

/** FR-M1-04 what-if. A pure preview: it reads the state and never changes it. */
export type ScenarioKind = 'delay' | 'weather' | 'runway' | 'equipment' | 'surge'
export interface WhatIfInput {
  kind: ScenarioKind
  /** Flight that runs late, for `delay`. */
  flightId: string
  /** Asset that fails, for `equipment`. */
  assetId: string
  /** Start of the weather, the closure or the busy hour. */
  startAt: string
  durationMin: number
  /** Minutes late, per flight. */
  delayMin: number
  extraFlights: number
}
export interface ScenarioKpi {
  label: string
  before: number
  after: number
  better: 'low' | 'high'
  basis: string
  /** What to do when it drops below zero, and where. */
  fix?: { text: string; to: string }
}
export interface Affected {
  id?: string
  label: string
  from?: string
  to?: string
  conflict?: string
}
export interface WhatIfResult {
  title: string
  kpis: ScenarioKpi[]
  affected: Affected[]
  risks: { text: string; to: string }[]
  /** Something runs out or clashes, so a person has to act. */
  short: boolean
}

/** Minutes between two landings once a closed runway opens again. */
const SEPARATION = 5
const GUESTS_PER_EXTRA = 3
const BAYS_PER_EXTRA = 2
/** Ground staff one aircraft needs during its turnaround. */
const CREW_PER_AIRCRAFT = 2

/** Flights that still have to land or leave. Only these can move. */
export const openFlights = (s: DemoState) => s.flights.filter((f) => f.status !== 'landed' && f.status !== 'departed' && !isBefore(f.estimatedAt, s.clock)).toSorted((a, b) => Date.parse(a.estimatedAt) - Date.parse(b.estimatedAt))

/** Why an input cannot run, or undefined when it can. */
export function whatIfProblem(s: DemoState, i: WhatIfInput): string | undefined {
  const whole = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max
  if (i.kind === 'delay' && !openFlights(s).some((f) => f.id === i.flightId)) return 'Pick a flight that still has to land or leave'
  if ((i.kind === 'delay' || i.kind === 'weather') && !whole(i.delayMin, 5, 240)) return 'Set a delay from 5 to 240 minutes'
  if (i.kind === 'equipment' && !s.assets.some((a) => a.id === i.assetId)) return 'Pick an asset'
  if (i.kind === 'surge' && !whole(i.extraFlights, 1, 8)) return 'Add 1 to 8 extra flights'
  if ((i.kind === 'weather' || i.kind === 'runway') && !whole(i.durationMin, 15, 360)) return 'Set a duration from 15 to 360 minutes'
  if (i.kind !== 'delay' && i.kind !== 'equipment' && isBefore(i.startAt, s.clock)) return `Pick a start after ${wita(s.clock)}`
  return undefined
}

interface Movement {
  at: string
  /** Helicopters need no ground power and no ramp crew. */
  handled: boolean
}
interface Plan {
  movements: Movement[]
  lateMin: number[]
  machines: number
  inService: number
  extraGuests: number
  extraCars: number
}

const movementOf = (f: Flight, at = f.estimatedAt): Movement => ({ at, handled: flightInfo(f).size !== 'Helicopter' })
/** The smallest margin between what is there and what the aircraft on the ground at the same time need, 15 minutes either side. */
function margin(movements: readonly Movement[], now: string, capacity: (at: string) => number, each: number): number {
  const stays = movements.filter((m) => m.handled).map((m) => [addMin(m.at, -15), addMin(m.at, 15)] as const)
  return Math.min(capacity(now), ...stays.map(([from]) => capacity(from) - each * stays.filter(([a, b]) => !isBefore(from, a) && isBefore(from, b)).length))
}
const busiestHour = (movements: readonly Movement[]) => Math.max(0, ...movements.map((m) => movements.filter((x) => !isBefore(x.at, m.at) && isBefore(x.at, addMin(m.at, 60))).length))
const inService = (a: DemoState['assets'][number]) => a.availability === 'Available' || a.availability === 'Assigned'
const crewAt = (s: DemoState) => (at: string) => s.staff.filter((x) => x.skills.includes('ground') && !isBefore(at, x.shiftStart) && isBefore(at, x.shiftEnd) && !isBefore(x.certificationValidUntil, at)).length

/** New time per flight id. */
function shifts(s: DemoState, i: WhatIfInput): Map<string, string> {
  const until = addMin(i.startAt, i.durationMin)
  const inWindow = openFlights(s).filter((f) => !isBefore(f.estimatedAt, i.startAt) && isBefore(f.estimatedAt, until))
  if (i.kind === 'delay') return new Map(s.flights.filter((f) => f.id === i.flightId).map((f) => [f.id, addMin(f.estimatedAt, i.delayMin)]))
  if (i.kind === 'weather') return new Map(inWindow.map((f) => [f.id, addMin(f.estimatedAt, i.delayMin)]))
  if (i.kind === 'runway') return new Map(inWindow.map((f, n) => [f.id, addMin(until, n * SEPARATION)]))
  return new Map()
}

/** Bookings, jobs and trips that hang on a flight and move with it. */
function followers(s: DemoState, f: Flight, shift: number): Affected[] {
  const journey = s.journeys.find((j) => j.flightId === f.id)
  if (!journey) return []
  const order = s.orders.find((o) => o.journeyId === journey.id)
  const lines = s.lines.filter((l) => l.orderId === order?.id)
  const tasks = s.tasks.filter((t) => lines.some((l) => l.id === t.lineId) && !t.mirrorsTripId && t.status !== 'Cancelled' && t.status !== 'Verified')
  const trips = s.trips.filter((t) => t.journeyId === journey.id && (t.status === 'Confirmed' || t.status === 'Scheduled'))
  return [
    { id: journey.id, label: `${journey.guestIds.length} guest${journey.guestIds.length === 1 ? '' : 's'} to inform` },
    ...tasks.map((t): Affected => {
      const valet = lines.find((l) => l.id === t.lineId)?.serviceCode === 'SVC-VLT' && shift > 45
      return valet ? { id: t.id, label: t.name, from: t.startAt, conflict: 'The valet time is fixed. Ask the concierge to book it again.' } : { id: t.id, label: t.name, from: t.startAt, to: addMin(t.startAt, shift) }
    }),
    ...trips.map((t): Affected => {
      const [from, to] = [addMin(t.pickupAt, shift), addMin(t.dropoffAt, shift)]
      const clash = s.trips.find((x) => x.id !== t.id && x.vehicleId === t.vehicleId && x.status !== 'Cancelled' && x.status !== 'Verified' && overlaps(x.pickupAt, x.dropoffAt, from, to))
      return { id: t.id, label: t.label, from: t.pickupAt, to: from, conflict: clash && `${t.vehicleId} is on ${clash.id} then` }
    }),
  ]
}

function moveFlights(s: DemoState, moves: Map<string, string>): Affected[] {
  const timeOf = (f: Flight) => moves.get(f.id) ?? f.estimatedAt
  return openFlights(s).filter((f) => moves.has(f.id)).flatMap((f): Affected[] => {
    const to = timeOf(f)
    const twin = openFlights(s).find((x) => x.id !== f.id && x.stand && x.stand === f.stand && Math.abs(diffMin(timeOf(x), to)) < 30)
    return [{ id: f.id, label: `${f.displayNo} ${f.direction}`, from: f.estimatedAt, to, conflict: twin && `${f.stand} also takes ${twin.displayNo} at ${wita(timeOf(twin))}` }, ...followers(s, f, diffMin(to, f.estimatedAt))]
  })
}

function assetImpact(s: DemoState, i: WhatIfInput): Affected[] {
  const asset = s.assets.find((a) => a.id === i.assetId)
  if (!asset) return []
  const held = s.assignments.filter((a) => a.assetId === asset.id && (a.state === 'Approved' || a.state === 'AtRisk')).flatMap((a) => s.tasks.filter((t) => t.id === a.taskId && t.status !== 'Verified'))
  const spare = s.assets.find((a) => a.id !== asset.id && a.type === asset.type && a.availability === 'Available')
  return [
    { id: asset.id, label: asset.name, conflict: spare ? undefined : `No spare ${asset.type} in service` },
    ...(spare ? [{ id: spare.id, label: `${spare.name} can take over` }] : []),
    ...held.map((t): Affected => ({ id: t.id, label: t.name, from: t.startAt, conflict: spare ? undefined : 'Blocked until a replacement arrives' })),
    ...s.devices.filter((d) => d.assetId === asset.id).map((d) => ({ id: d.id, label: `${d.name} loses its signal` })),
  ]
}

function titleOf(s: DemoState, i: WhatIfInput): string {
  const span = `${wita(i.startAt)} to ${wita(addMin(i.startAt, i.durationMin))}`
  switch (i.kind) {
    case 'delay': return `${s.flights.find((f) => f.id === i.flightId)?.displayNo} ${i.delayMin} minutes late`
    case 'weather': return `Bad weather ${span}`
    case 'runway': return `Runway closed ${span}`
    case 'equipment': return `${s.assets.find((a) => a.id === i.assetId)?.name} out of service`
    case 'surge': return `${i.extraFlights} extra flight${i.extraFlights === 1 ? '' : 's'} from ${wita(i.startAt)}`
  }
}

export function whatIf(s: DemoState, i: WhatIfInput): WhatIfResult {
  const moves = shifts(s, i)
  const failed = i.kind === 'equipment' ? s.assets.find((a) => a.id === i.assetId) : undefined
  const type = failed?.category === 'GSE' ? failed.type : 'GPU'
  const flights = openFlights(s)
  const extra = i.kind === 'surge' ? i.extraFlights : 0
  // A departing guest who waits for a later flight keeps the lounge seat.
  const waiting = flights.filter((f) => f.direction === 'departure' && moves.has(f.id)).reduce((t, f) => t + flightInfo(f).pax, 0)
  const late = (f: Flight) => Math.max(0, diffMin(moves.get(f.id) ?? f.estimatedAt, f.scheduledAt))
  const before: Plan = {
    movements: flights.map((f) => movementOf(f)), lateMin: flights.map((f) => Math.max(0, diffMin(f.estimatedAt, f.scheduledAt))),
    machines: s.assets.filter((a) => a.type === type && inService(a)).length, inService: s.assets.filter(inService).length, extraGuests: 0, extraCars: 0,
  }
  const lost = failed && inService(failed) ? 1 : 0
  const after: Plan = {
    movements: [...flights.map((f) => movementOf(f, moves.get(f.id))), ...Array.from({ length: extra }, (_, n) => ({ at: addMin(i.startAt, (n * 60) / extra), handled: true }))],
    lateMin: flights.map(late), machines: before.machines - (failed?.type === type ? lost : 0), inService: before.inService - lost,
    extraGuests: waiting + extra * GUESTS_PER_EXTRA, extraCars: extra * BAYS_PER_EXTRA,
  }
  const seatsAt = i.kind === 'delay' ? (s.flights.find((f) => f.id === i.flightId)?.estimatedAt ?? s.clock) : i.kind === 'equipment' ? s.clock : i.startAt
  const seats = s.lounges.reduce((t, l) => t + loungeAvailable(s, l.id, seatsAt), 0)
  const bays = parkingCounts(s).available
  const pair = (label: string, better: 'low' | 'high', basis: string, of: (p: Plan) => number, text?: string, to = ''): ScenarioKpi => ({ label, better, basis, before: of(before), after: of(after), fix: text ? { text, to } : undefined })
  const kpis: ScenarioKpi[] = [
    pair('Flights more than 15 minutes late', 'low', 'New time against the planned time', (p) => p.lateMin.filter((m) => m > 15).length),
    pair('Minutes of delay', 'low', 'Sum over all flights still to come', (p) => p.lateMin.reduce((a, b) => a + b, 0)),
    pair('Flights in the busiest hour', 'low', 'Most landings and departures within 60 minutes', (p) => busiestHour(p.movements)),
    pair(`${type} units free`, 'high', 'Units in service minus aircraft on the ground at the same time, 15 minutes before to 15 after', (p) => margin(p.movements, s.clock, () => p.machines, 1), `Not enough ${type} units for the aircraft on the ground. Space the flights or bring in a spare.`, '/ground/gse'),
    pair('Ground staff free', 'high', `People on shift minus ${CREW_PER_AIRCRAFT} per aircraft at the same time`, (p) => margin(p.movements, s.clock, crewAt(s), CREW_PER_AIRCRAFT), 'Not enough ground staff on shift. Call in people from the next shift.', '/ground/roster'),
    pair('Lounge seats free', 'high', `Both lounges at ${wita(seatsAt)}, minus guests who wait`, (p) => seats - p.extraGuests, 'The lounges run out of seats. Offer later slots.', '/passengers/lounge'),
    pair('Parking bays free', 'high', `${BAYS_PER_EXTRA} cars per extra flight`, (p) => bays - p.extraCars, 'The car park runs full. Send cars to the overflow area.', '/mobility/parking'),
    pair('Assets in service', 'high', 'Every asset that is available or assigned', (p) => p.inService),
  ]
  const busy: Affected[] = extra ? flights.filter((f) => Math.abs(diffMin(f.estimatedAt, addMin(i.startAt, 30))) <= 45).map((f) => ({ id: f.id, label: `${f.displayNo} shares the same hour`, from: f.estimatedAt })) : []
  const affected = [...moveFlights(s, moves), ...assetImpact(s, i), ...busy]

  const risks = kpis.flatMap((k) => (k.fix && k.after < 0 && k.after < k.before ? [k.fix] : []))
  const clashes = affected.filter((a) => a.conflict).length
  if (clashes) risks.push({ text: `${clashes} record${clashes === 1 ? '' : 's'} clash${clashes === 1 ? 'es' : ''} with this plan. Solve the ones marked in the list.`, to: '/airside/stands' })
  const short = risks.length > 0
  if (!short) risks.push({ text: affected.length ? 'Capacity holds. Tell the owners of the records in the list.' : 'Nothing changes in this window.', to: '/operations' })
  return { title: titleOf(s, i), kpis, affected, risks, short }
}
