import type { Alert, DemoState, LineStatus, ServiceLine, Staff, Task, Telemetry } from './model'
import { diffMin, overlaps } from './time'

/** Demo rule (blueprint §4.3): last point temperature ≥ 70 AND vibration ≥ 3 raises a condition warning. Not an OEM limit. */
export const DEMO_THRESHOLD = { temperature: 70, vibration: 3 } as const
export function conditionWarning(points: readonly Telemetry[]): boolean {
  const last = points[points.length - 1]
  return !!last && last.temperature >= DEMO_THRESHOLD.temperature && last.vibration >= DEMO_THRESHOLD.vibration
}

/** Header status of an order, derived from its lines. Line status is authoritative. */
export function orderStatus(lines: readonly ServiceLine[]): string {
  const live = lines.filter((l) => l.status !== 'Cancelled' && l.status !== 'Rejected')
  if (live.length === 0) return lines.length ? 'Cancelled' : 'Empty'
  const all = (s: LineStatus) => live.every((l) => l.status === s)
  const some = (s: LineStatus) => live.some((l) => l.status === s)
  for (const s of ['Quoted', 'Confirmed', 'Scheduled', 'Verified', 'Billed'] as const) if (all(s)) return s
  if (some('Billed')) return 'Partially billed'
  if (some('Verified')) return 'Partially verified'
  if (some('InProgress') || some('Completed')) return 'In progress'
  if (some('Scheduled')) return 'Partially scheduled'
  return 'Confirmed'
}

/** Keyword sentiment for synthetic feedback. Labelled as simulated analysis wherever it shows. */
export function sentimentOf(rating: number, text: string): 'positive' | 'neutral' | 'negative' {
  const t = text.toLowerCase()
  if (rating <= 2 || /(late|rude|dirty|bad|slow|terlambat|buruk|lama)/.test(t)) return rating >= 4 ? 'neutral' : 'negative'
  if (rating >= 4) return 'positive'
  return 'neutral'
}

/** Why a staff member cannot take a task, or null when they can. */
export function staffBlocker(state: DemoState, staff: Staff, task: Task): string | null {
  if (!staff.skills.includes(task.requiredSkill)) return `${staff.name} lacks the ${task.requiredSkill} skill`
  if (Date.parse(staff.certificationValidUntil) < Date.parse(task.startAt)) return `${staff.name}'s certification expired on ${staff.certificationValidUntil}`
  if (Date.parse(task.startAt) < Date.parse(staff.shiftStart) || Date.parse(task.endAt) > Date.parse(staff.shiftEnd)) return `${task.id} falls outside ${staff.name}'s shift`
  const clash = state.assignments.find((a) => {
    if (a.staffId !== staff.id || a.taskId === task.id || a.state === 'Replaced' || a.state === 'Proposed') return false
    const other = state.tasks.find((t) => t.id === a.taskId)
    return !!other && other.status !== 'Cancelled' && other.status !== 'Verified' && overlaps(other.startAt, other.endAt, task.startAt, task.endAt)
  })
  return clash ? `${staff.name} is already on ${clash.taskId} in the same window` : null
}

/** Parking counts. Reserved and occupied never overlap per slot. */
export function parkingCounts(state: DemoState) {
  const occupied = state.parking.filter((s) => s.status === 'occupied').length
  const reserved = state.parking.filter((s) => s.status === 'reserved').length
  return { capacity: state.parking.length, occupied, reserved, available: state.parking.length - occupied - reserved }
}

/** Seats left in a lounge: capacity minus occupied minus active reservations not yet checked in. */
export function loungeAvailable(state: DemoState, loungeId: string): number {
  const lounge = state.lounges.find((l) => l.id === loungeId)
  if (!lounge) return 0
  const held = state.reservations.filter((r) => r.loungeId === loungeId && r.status === 'Reserved').reduce((s, r) => s + r.quantity, 0)
  return lounge.capacity - lounge.occupied - held
}

/** Escalation level of an unacknowledged alert: 0 none, 1 after 10 minutes, 2 after 20. */
export function escalation(alert: Alert, clock: string): 0 | 1 | 2 {
  if (alert.status !== 'New' || alert.severity === 'info') return 0
  const age = diffMin(clock, alert.raisedAt)
  return age >= 20 ? 2 : age >= 10 ? 1 : 0
}
