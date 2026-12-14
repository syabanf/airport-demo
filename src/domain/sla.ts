import { item } from './catalogue'
import type { DemoState, Task } from './model'
import { VENDOR_HISTORY, VENDORS } from './samples'
import { diffMin } from './time'
import { flightOf, liveAssignment } from './workforce'

/** Partner service levels: what was late, why, and what it costs. Rates are demo values. */

export type VendorId = 'VEN-001' | 'VEN-002'
export type SlaCause = 'partner' | 'equipment' | 'flight' | 'access'
export const SLA_CAUSES: Record<SlaCause, string> = { partner: 'Partner was late', equipment: 'Equipment or person replaced', flight: 'Flight changed', access: 'Stopped by a reported problem' }
export interface SlaBreach {
  id: string
  taskId?: string
  vendorId: VendorId
  /** "13 Jul", or "Today". */
  day: string
  service: string
  /** Minutes past the agreed margin. */
  minutes: number
  cause: SlaCause
  reason: string
}
/** Only a delay the partner caused costs a penalty. */
export const PENALTY = { perMinute: 50_000, cap: 1_000_000 } as const
export const penaltyOf = (b: SlaBreach) => (b.cause === 'partner' ? Math.min(PENALTY.cap, b.minutes * PENALTY.perMinute) : 0)

/** The partner behind a task, through the person who does it. */
export const vendorOf = (s: DemoState, t: Task) => s.staff.find((x) => x.id === liveAssignment(s, t.id)?.staffId)?.vendorId as VendorId | undefined
export const slaMinutes = (vendorId?: string) => VENDORS.find((v) => v.id === vendorId)?.slaMinutes ?? 5

/** Start delay beyond the partner's margin counts as late. Tasks that have not started are not judged. */
export function lateness(s: DemoState, t: Task) {
  if (!t.actualStart) return undefined
  const minutes = Math.max(diffMin(t.actualStart, t.startAt), t.actualEnd ? diffMin(t.actualEnd, t.endAt) : 0)
  return { minutes, late: minutes > slaMinutes(vendorOf(s, t)) }
}

function causeOf(s: DemoState, t: Task): Pick<SlaBreach, 'cause' | 'reason'> {
  const problem = s.taskProblems.find((p) => p.taskId === t.id)
  if (problem) return { cause: 'access', reason: problem.detail }
  if (s.assignments.some((a) => a.taskId === t.id && a.state === 'Replaced')) return { cause: 'equipment', reason: 'The first assignment was replaced before the start' }
  const flight = flightOf(s, t)
  if (flight?.status === 'delayed') return { cause: 'flight', reason: `${flight.displayNo} arrived later than planned` }
  return { cause: 'partner', reason: 'No reason recorded yet' }
}

/** Breaches of today from the task records, then the ones on file. A supervisor's note replaces the rule's guess. */
export function breachesOf(s: DemoState): SlaBreach[] {
  const today = s.tasks.flatMap((t): SlaBreach[] => {
    const vendorId = vendorOf(s, t)
    const late = lateness(s, t)
    if (!vendorId || !late?.late || s.slaBreaches.some((b) => b.taskId === t.id)) return []
    const line = s.lines.find((l) => l.id === t.lineId)
    return [{ id: `SLA-${t.id.slice(4)}`, taskId: t.id, vendorId, day: 'Today', service: line ? item(line.serviceCode).short : t.name, minutes: late.minutes - slaMinutes(vendorId), ...causeOf(s, t) }]
  })
  return [...today, ...s.slaBreaches.toReversed()]
}

/** The sample history stands for this many tasks per week. */
export const TASKS_PER_WEEK = 25
/** On-time share over the six sample weeks plus the tasks judged today. */
export function vendorScore(s: DemoState, vendorId: VendorId) {
  const history = VENDOR_HISTORY[vendorId]
  const judged = s.tasks.filter((t) => t.status !== 'Cancelled' && vendorOf(s, t) === vendorId).flatMap((t) => lateness(s, t) ?? [])
  const today = { num: judged.filter((x) => !x.late).length, den: judged.length }
  const past = history.reduce((n, share) => n + share, 0) * TASKS_PER_WEEK
  return { today, score: (past + today.num) / (history.length * TASKS_PER_WEEK + today.den) }
}
export function vendorReport(s: DemoState, vendorId: VendorId) {
  const breaches = breachesOf(s).filter((b) => b.vendorId === vendorId)
  return { ...vendorScore(s, vendorId), breaches, penalty: breaches.reduce((n, b) => n + penaltyOf(b), 0) }
}
