import type { DemoState } from '@/domain/model'
import type { Tone } from './ui/Badge'

/** Where a record id opens. Every id on screen becomes a link through this. */
export function hrefFor(id: string, s?: DemoState): string {
  const [prefix] = id.split('-')
  switch (prefix) {
    case 'JRN':
      return `/passengers/${id}`
    case 'ORD':
      return `/orders/${id}`
    case 'LINE': {
      const order = s?.lines.find((l) => l.id === id)?.orderId
      return order ? `/orders/${order}` : '/orders'
    }
    case 'TSK':
      return `/ground?task=${id}`
    case 'AST':
      return `/assets/${id}`
    case 'WO':
      return `/assets/work-orders?id=${id}`
    case 'TRP':
      return `/mobility?trip=${id}`
    case 'PRK':
      return '/mobility/parking'
    case 'RES':
      return '/passengers/lounge'
    case 'INV':
      return `/finance/invoices?id=${id}`
    case 'CHG':
      return '/finance/billing'
    case 'INC':
      return `/operations/incidents?id=${id}`
    case 'ALR':
      return `/operations/incidents?alert=${id}`
    case 'FLT':
      return `/operations?flight=${id}`
    case 'PRP':
      return '/ground'
    case 'ST':
      return '/ground/roster'
    case 'VH':
      return '/mobility'
    case 'TEN':
      return '/finance/tenants'
    case 'TRF':
      return '/finance/tariffs'
    case 'PAX':
      return '/passengers/lounge'
    default:
      return '/activity'
  }
}

const TONES: Record<string, Tone> = {
  Verified: 'success',
  Billed: 'success',
  Paid: 'success',
  Posted: 'success',
  Closed: 'success',
  Resolved: 'success',
  Ready: 'success',
  Available: 'success',
  Normal: 'success',
  Matched: 'success',
  Approved: 'success',
  Accepted: 'success',
  Completed: 'info',
  Submitted: 'info',
  Scheduled: 'info',
  Confirmed: 'info',
  Quoted: 'neutral',
  Draft: 'neutral',
  Assigned: 'info',
  InProgress: 'info',
  Dispatched: 'info',
  Arrived: 'info',
  Reserved: 'info',
  CheckedIn: 'info',
  Occupied: 'info',
  Monitoring: 'info',
  Acknowledged: 'info',
  ActionAssigned: 'warning',
  Assessing: 'warning',
  PendingApproval: 'warning',
  PendingVerification: 'warning',
  PartiallyPaid: 'warning',
  Pending: 'warning',
  'At risk': 'warning',
  AtRisk: 'warning',
  Warning: 'warning',
  Partial: 'warning',
  Unassigned: 'warning',
  'Not planned': 'neutral',
  New: 'accent',
  Open: 'accent',
  Blocked: 'danger',
  MaintenanceHold: 'danger',
  UnderMaintenance: 'warning',
  OutOfService: 'danger',
  Critical: 'danger',
  Error: 'danger',
  Exception: 'danger',
  Failed: 'danger',
  Rejected: 'danger',
  Cancelled: 'neutral',
  Released: 'neutral',
  Replaced: 'neutral',
  Unknown: 'neutral',
}
export const toneOf = (status: string): Tone => TONES[status] ?? 'neutral'

/** "MaintenanceHold" → "Maintenance hold", "PendingApproval" → "Pending approval". */
export const statusLabel = (status: string) => status.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/ ([A-Z])/g, (_, c: string) => ` ${c.toLowerCase()}`)
