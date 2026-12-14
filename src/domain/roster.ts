import type { DemoState, Flight, Staff } from './model'
import { addMin, at, diffMin, isBefore, overlaps, wita } from './time'
import { openTasksOf } from './workforce'

/** Hourly need against people on shift, and the shift changes that close the gap. A rule, so the same day gives the same plan. */

export interface ShiftChange {
  staffId: string
  shiftStart: string
  shiftEnd: string
  reason: string
}
export interface HourLoad {
  hour: string
  start: string
  need: number
  have: number
  flights: Flight[]
}
const HOURS = Array.from({ length: 16 }, (_, i) => `${String(i + 6).padStart(2, '0')}:00`)
const crewFor = (f: Flight) => (/heavy|regional/.test(f.category) ? 2 : 1)
const crewWindow = (f: Flight) => (f.direction === 'arrival' ? [addMin(f.estimatedAt, -30), addMin(f.estimatedAt, 60)] : [addMin(f.estimatedAt, -60), addMin(f.estimatedAt, 15)]) as [string, string]

const onFloor = (s: DemoState, x: Staff, start: string) =>
  x.role === 'Ground operator' && !s.absences.some((a) => a.staffId === x.id) && Date.parse(x.certificationValidUntil) >= Date.parse(start) && !isBefore(start, x.shiftStart) && !isBefore(x.shiftEnd, addMin(start, 60))

/** Crew needed for the flights of each hour, or the number of planned ground tasks when that is higher. */
export function workload(s: DemoState, staff: readonly Staff[] = s.staff): HourLoad[] {
  return HOURS.map((hour) => {
    const start = at(hour)
    const end = addMin(start, 60)
    const flights = s.flights.filter((f) => overlaps(...crewWindow(f), start, end))
    const tasks = s.tasks.filter((t) => t.requiredSkill === 'ground' && t.status !== 'Cancelled' && overlaps(t.startAt, t.endAt, start, end)).length
    return { hour, start, need: Math.max(tasks, flights.reduce((n, f) => n + crewFor(f), 0)), have: staff.filter((x) => onFloor(s, x, start)).length, flights }
  })
}
const shortOf = (h: HourLoad) => Math.max(0, h.need - h.have)

export function planRoster(s: DemoState): { items: ShiftChange[]; before: number; after: number } {
  const coming = (load: HourLoad[]) => load.filter((h) => !isBefore(h.start, s.clock))
  const total = (staff: readonly Staff[]) => coming(workload(s, staff)).reduce((n, h) => n + shortOf(h), 0)
  let staff: readonly Staff[] = s.staff
  const before = total(staff)
  const items: ShiftChange[] = []
  for (;;) {
    const now = total(staff)
    let best: { x: Staff; next: Staff; left: number } | undefined
    for (const x of staff) {
      if (x.role !== 'Ground operator' || items.some((i) => i.staffId === x.id)) continue
      for (const next of options(s, x)) {
        const left = total(staff.map((y) => (y === x ? next : y)))
        if (left < (best?.left ?? now)) best = { x, next, left }
      }
    }
    if (!best) return { items, before, after: now }
    const { x, next } = best
    const was = coming(workload(s, staff))
    staff = staff.map((y) => (y === x ? next : y))
    const is = coming(workload(s, staff))
    const closed = was.filter((h, i) => shortOf(is[i]!) < shortOf(h)).map((h) => h.hour)
    const change = next.shiftStart === x.shiftStart ? `${diffMin(next.shiftEnd, x.shiftEnd) / 60} h overtime` : `Starts ${diffMin(x.shiftStart, next.shiftStart) / 60} h earlier, same length`
    items.push({ staffId: x.id, shiftStart: next.shiftStart, shiftEnd: next.shiftEnd, reason: `${change}. Adds a person at ${closed.join(', ')}.` })
  }
}

/** Shifts one person could take instead: an earlier start before the shift begins, or up to two hours of overtime. */
function options(s: DemoState, x: Staff): Staff[] {
  const fits = (n: Staff) => openTasksOf(s, x.id).every((t) => !isBefore(t.startAt, n.shiftStart) && !isBefore(n.shiftEnd, t.endAt))
  const later = [60, 120].map((m) => ({ ...x, shiftEnd: addMin(x.shiftEnd, m) })).filter((n) => !isBefore(at('22:00'), n.shiftEnd))
  // A person needs an hour's notice to start early.
  const earlier = isBefore(s.clock, x.shiftStart) ? HOURS.map((h) => at(h)).filter((h) => !isBefore(h, addMin(s.clock, 60)) && isBefore(h, x.shiftStart)).map((h) => ({ ...x, shiftStart: h, shiftEnd: addMin(h, diffMin(x.shiftEnd, x.shiftStart)) })) : []
  return [...earlier, ...later].filter(fits)
}
export const shiftText = (x: Pick<Staff, 'shiftStart' | 'shiftEnd'>) => `${wita(x.shiftStart)} to ${wita(x.shiftEnd)}`
