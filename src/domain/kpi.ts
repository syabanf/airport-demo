import type { DemoState, Flight, LineStatus } from './model'
import { parkingCounts } from './rules'

/** Every dashboard number comes from these. Ratios return num/den so an empty denominator shows "No data". */
export interface Ratio {
  num: number
  den: number
}

const LIVE: readonly LineStatus[] = ['Confirmed', 'Scheduled', 'InProgress', 'Completed', 'Verified', 'Billed']
const DONE: readonly LineStatus[] = ['Verified', 'Billed']

const liveLines = (s: DemoState) => s.lines.filter((l) => LIVE.includes(l.status))
const verifiedLines = (s: DemoState) => s.lines.filter((l) => DONE.includes(l.status))

/** Required tasks with an approved, unblocked resource. */
export function taskReadiness(s: DemoState): Ratio {
  const required = s.tasks.filter((t) => t.status !== 'Cancelled')
  const ready = required.filter((t) => t.status !== 'Unassigned' && t.status !== 'Blocked')
  return { num: ready.length, den: required.length }
}

/** Verified service lines whose charge sits on an issued invoice. */
export function billingCompleteness(s: DemoState): Ratio {
  const verified = verifiedLines(s)
  const issued = new Set(s.invoices.filter((i) => i.status === 'Issued' || i.status === 'PartiallyPaid' || i.status === 'Paid').flatMap((i) => i.chargeIds))
  const covered = verified.filter((l) => s.charges.some((c) => c.sourceId === l.id && issued.has(c.id)))
  return { num: covered.length, den: verified.length }
}

export function gseAvailability(s: DemoState): Ratio {
  const gse = s.assets.filter((a) => a.category === 'GSE')
  return { num: gse.filter((a) => a.availability === 'Available' || a.availability === 'Assigned').length, den: gse.length }
}

export function assetAvailability(s: DemoState): Ratio {
  const all = s.assets.filter((a) => !a.readOnly)
  return { num: all.filter((a) => a.availability === 'Available' || a.availability === 'Assigned').length, den: all.length }
}

export { parkingCounts }

export function revenue(s: DemoState) {
  const sum = (ids: Set<string>) => s.charges.filter((c) => ids.has(c.id)).reduce((t, c) => t + c.amount, 0)
  const draftIds = new Set(s.invoices.filter((i) => i.status === 'Draft' || i.status === 'PendingApproval').flatMap((i) => i.chargeIds))
  const issuedIds = new Set(s.invoices.filter((i) => i.status === 'Issued' || i.status === 'PartiallyPaid' || i.status === 'Paid').flatMap((i) => i.chargeIds))
  const eligible = s.charges.filter((c) => c.status === 'Eligible').reduce((t, c) => t + c.amount, 0)
  const paid = s.payments.filter((p) => p.status !== 'Exception').reduce((t, p) => t + p.amount, 0)
  return { eligible, draft: sum(draftIds), issued: sum(issuedIds), paid }
}

/** Service contribution = attributable revenue − matched direct cost, issued service lines only. Not profit or cash. */
export function contribution(s: DemoState, accountId = 'ACC-001') {
  const issued = new Set(s.invoices.filter((i) => i.accountId === accountId && (i.status === 'Issued' || i.status === 'PartiallyPaid' || i.status === 'Paid')).flatMap((i) => i.chargeIds))
  const lines = s.charges.filter((c) => issued.has(c.id) && c.sourceType === 'serviceLine')
  const revenueTotal = lines.reduce((t, c) => t + c.amount, 0)
  const cost = lines.reduce((t, c) => t + c.cost, 0)
  return { revenue: revenueTotal, cost, contribution: revenueTotal - cost, margin: revenueTotal > 0 ? (revenueTotal - cost) / revenueTotal : null }
}

/** Confirmed → Scheduled → Verified → Billed funnel over live lines. */
export function funnel(s: DemoState) {
  const lines = liveLines(s)
  const reached = (states: readonly LineStatus[]) => lines.filter((l) => states.includes(l.status)).length
  return [
    { key: 'confirmed', label: 'Confirmed', value: lines.length },
    { key: 'scheduled', label: 'Scheduled', value: reached(['Scheduled', 'InProgress', 'Completed', 'Verified', 'Billed']) },
    { key: 'verified', label: 'Verified', value: reached(['Verified', 'Billed']) },
    { key: 'billed', label: 'Billed', value: reached(['Billed']) },
  ]
}

export const openIncidents = (s: DemoState) => s.incidents.filter((i) => i.status !== 'Closed')
export const openAlerts = (s: DemoState) => s.alerts.filter((a) => a.status !== 'Resolved' && a.severity !== 'info')

/** Readiness per flight for the AOCC table. */
export function flightReadiness(s: DemoState, flight: Flight): 'landed' | 'departed' | 'Ready' | 'At risk' | 'Not planned' | 'No services' {
  if (flight.status === 'landed' || flight.status === 'departed') return flight.status
  const flightId = flight.id
  const journey = s.journeys.find((j) => j.flightId === flightId)
  const order = journey && s.orders.find((o) => o.journeyId === journey.id)
  if (!order) return journey ? 'Not planned' : 'No services'
  const tasks = s.tasks.filter((t) => s.lines.find((l) => l.id === t.lineId)?.orderId === order.id)
  if (tasks.length === 0) return 'Not planned'
  const pendingChange = s.proposals.some((p) => p.status === 'Pending' && p.flightId === flightId)
  if (pendingChange || tasks.some((t) => t.status === 'Blocked' || t.status === 'Unassigned')) return 'At risk'
  return 'Ready'
}
