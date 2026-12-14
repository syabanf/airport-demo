import type { Device } from './devices'
import type { Asset, DemoState } from './model'
import { GSE_TRACK } from './samples'
import { addMin, at, diffMin, isBefore } from './time'
import { flightOf } from './workforce'

/** Simulated telematics of the ground fleet. A position follows from the clock, the assignments and the moves on record. */

export interface Point {
  x: number
  y: number
}
/** A move outside the plan: the yard called the unit back, or it drifted off the apron. */
export interface GseMove {
  assetId: string
  kind: 'yard' | 'stray'
  at: string
  arriveAt: string
  from: Point
  to: Point
}
interface Zone {
  label: string
  x: number
  y: number
  w: number
  h: number
}
/** Zones on the generic 100 × 60 plan. */
export const YARD: Zone = { label: 'GSE yard', x: 5, y: 37, w: 56, h: 19 }
export const APRON: Zone = { label: 'Apron stands', x: 18, y: 18, w: 48, h: 18 }
export const STANDS: Record<string, Point> = {
  'Stand 1': { x: 23, y: 30 }, 'Stand 2': { x: 31, y: 30 }, 'Stand 3': { x: 39, y: 30 }, 'Stand 4': { x: 47, y: 30 },
  'Remote 1': { x: 23, y: 23 }, 'Remote 2': { x: 35, y: 23 }, 'Remote 3': { x: 47, y: 23 }, Helipad: { x: 59, y: 26 },
}
const ROAD: Point = { x: 80, y: 46 }
const DRIVE = 8

const within = (z: Zone, p: Point) => p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h
export const insideYard = (p: Point) => within(YARD, p)
const zoneOf = (p: Point): 'yard' | 'apron' | 'outside' => (insideYard(p) ? 'yard' : within(APRON, p) || (p.y > APRON.y + APRON.h && p.y < YARD.y && p.x < YARD.x + YARD.w) ? 'apron' : 'outside')
const between = (a: Point, b: Point, part: number): Point => {
  const k = Math.min(1, Math.max(0, part))
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
}

/** Idle units shift between their parking spots in the yard every half hour. */
function parked(a: Asset, time: string): Point {
  const track = (GSE_TRACK[a.id] ?? [{ x: a.pos.x + 3, y: a.pos.y - 2 }, a.pos]).filter(insideYard)
  const spots = track.length ? track : [a.pos]
  const step = Math.max(0, Math.floor(diffMin(time, at('09:00')) / 30))
  return spots[(spots.length - 1 + step) % spots.length]!
}

/** Where a unit is at one moment. It drives to the stand ahead of its task and returns to the yard after it. */
export function positionAt(s: DemoState, a: Asset, time: string): Point {
  const home = parked(a, time)
  const move = s.gseMoves.findLast((m) => m.assetId === a.id && !isBefore(time, m.at))
  for (const assignment of s.assignments) {
    if (assignment.assetId !== a.id || assignment.state !== 'Approved') continue
    const task = s.tasks.find((t) => t.id === assignment.taskId)
    const stand = task && STANDS[flightOf(s, task)?.stand ?? '']
    if (!task || !stand || task.status === 'Cancelled') continue
    const leave = addMin(task.startAt, -DRIVE)
    const back = addMin(task.endAt, DRIVE)
    if (isBefore(time, leave) || !isBefore(time, back) || (move && !isBefore(move.at, leave))) continue
    return isBefore(time, task.endAt) ? between(home, stand, diffMin(time, leave) / DRIVE) : between(stand, home, diffMin(time, task.endAt) / DRIVE)
  }
  if (!move) return home
  if (move.kind === 'stray') return move.to
  return isBefore(time, move.arriveAt) ? between(move.from, move.to, diffMin(time, move.at) / DRIVE) : home
}

const trackerOf = (s: DemoState, assetId: string): Device | undefined => s.devices.find((d) => d.kind === 'GSE tracker' && d.assetId === assetId)

export interface UnitFix {
  pos: Point
  /** When this position was taken. */
  at: string
  source: 'tracker' | 'tag scan' | 'yard list'
  /** False when the tracker stopped, so the position is the last known one. */
  live: boolean
  zone: ReturnType<typeof zoneOf>
  /** Positions over the last half hour, oldest first. */
  trail: Point[]
  tracker?: Device
}
export function unitFix(s: DemoState, a: Asset): UnitFix {
  const tracker = trackerOf(s, a.id)
  if (!tracker) {
    const scan = s.tagScans.findLast((x) => x.assetId === a.id)
    const moved = s.gseMoves.some((m) => m.assetId === a.id)
    const pos = moved ? positionAt(s, a, s.clock) : a.pos
    return { pos, at: scan?.at ?? a.lastTelemetryAt, source: scan ? 'tag scan' : 'yard list', live: false, zone: zoneOf(pos), trail: [pos] }
  }
  const live = tracker.status === 'online' || tracker.status === 'degraded'
  const time = live ? s.clock : tracker.lastSeenAt
  const pos = positionAt(s, a, time)
  return { pos, at: time, source: 'tracker', live, zone: zoneOf(pos), trail: [30, 25, 20, 15, 10, 5, 0].map((m) => positionAt(s, a, addMin(time, -m))), tracker }
}

/** The battery drains with the time a unit works. */
export const batteryOf = (s: DemoState, a: Asset) => (a.battery === undefined ? undefined : Math.max(5, Math.round(a.battery - (diffMin(s.clock, at('09:00')) * a.utilisation) / 8)))

export function callToYard(s: DemoState, a: Asset): GseMove {
  const arriveAt = addMin(s.clock, DRIVE)
  return { assetId: a.id, kind: 'yard', at: s.clock, arriveAt, from: positionAt(s, a, s.clock), to: parked(a, arriveAt) }
}
export const stray = (s: DemoState, a: Asset): GseMove => ({ assetId: a.id, kind: 'stray', at: s.clock, arriveAt: s.clock, from: positionAt(s, a, s.clock), to: ROAD })
/** The yard move a unit is on now. */
export const returning = (s: DemoState, assetId: string) => {
  const move = s.gseMoves.findLast((m) => m.assetId === assetId)
  return move?.kind === 'yard' && isBefore(s.clock, move.arriveAt) ? move : undefined
}
