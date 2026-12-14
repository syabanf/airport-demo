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
      return `/assets/work-orders/${id}`
    case 'TRP':
      return `/mobility?trip=${id}`
    case 'PRK':
      return `/data/parking?q=${id}`
    case 'RES':
      return `/passengers/lounge/bookings?id=${id}`
    case 'INV':
      return `/finance/invoices?id=${id}`
    case 'CHG': {
      const charge = s?.charges.find((c) => c.id === id)
      if (charge?.sourceType === 'concession') return `/finance/tenants?id=${charge.accountId}`
      return charge ? `/finance/billing?tab=${{ serviceLine: 'services', flightMovement: 'movements', sale: 'sales' }[charge.sourceType]}&account=${charge.accountId}` : '/finance/billing'
    }
    case 'TAB':
      return hrefFor(id.slice(4), s)
    case 'CON':
      return '/finance/tenants'
    case 'TAX':
      return '/finance?tab=reports'
    case 'STL':
      return '/finance/invoices?tab=receipts'
    case 'WTL':
      return '/mobility/parking'
    case 'CN':
    case 'VD':
      return `/finance/invoices?tab=corrections&id=${id}`
    case 'OPN':
      return '/finance/invoices?tab=aging'
    case 'ADV':
      return '/finance/tenants?tab=advertising'
    case 'INC':
      return `/operations/incidents?id=${id}`
    case 'ALR':
      return `/operations/incidents?alert=${id}`
    case 'FLT':
      return `/operations?flight=${id}`
    case 'PRP': {
      const trip = s?.proposals.find((p) => p.id === id && p.kind === 'trip-reschedule')?.items[0]?.targetId
      return trip ? `/mobility?trip=${trip}` : '/ground'
    }
    case 'ST':
      return `/data/staff?q=${id}`
    case 'VH':
      return `/data/vehicles?q=${id}`
    case 'TEN':
      return `/finance/tenants?id=${id}`
    case 'TRF':
      return '/finance/tariffs'
    case 'PAX':
      return `/data/guests?q=${id}`
    case 'ACC':
      return `/data/customers?q=${id}`
    case 'POS':
      return `/passengers/lounge/pos?tab=tickets&id=${id}`
    case 'MNU':
      return `/data/loungeMenu?q=${id}`
    case 'SRV':
      return `/passengers/requests?id=${id}`
    case 'CHT':
      return `/passengers/concierge?chat=${id}`
    case 'RCP':
      return `/finance/invoices?tab=receipts&id=${id}`
    case 'MR':
      return `/assets/requests?id=${id}`
    case 'PM':
      return `/assets/pm?id=${id}`
    case 'PRT':
      return `/assets/parts?q=${id}`
    case 'SIM':
      return `/operations/simulator?saved=${id}`
    case 'DEV':
      return `/devices/${id}`
    case 'SLT':
      return `/airside/slots?id=${id}`
    case 'FOD':
      return `/airside/safety?id=${id}`
    case 'WLD':
      return `/airside/safety?tab=wildlife&id=${id}`
    case 'RWY':
      return '/airside/safety'
    case 'WX':
      return '/airside/weather'
    case 'DET':
      return `/security?id=${id}`
    case 'PIA':
      return `/security/perimeter?id=${id}`
    case 'PAS':
      return `/security/access?id=${id}`
    case 'BAG':
      return `/security/screening?id=${id}`
    case 'EMG':
      return `/security/emergency?id=${id}`
    case 'HZD':
      return `/security/sms?id=${id}`
    default:
      return '/activity'
  }
}

const TONES: Record<string, Tone> = {
  Opened: 'success',
  'Waiting for payment': 'warning',
  Placed: 'success',
  Eligible: 'info',
  'Expires soon': 'warning',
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
  available: 'success',
  'On shift': 'success',
  scheduled: 'info',
  assigned: 'info',
  'in-service': 'info',
  delayed: 'warning',
  High: 'warning',
  'Certificate expired': 'danger',
  Sent: 'accent',
  Preparing: 'warning',
  Served: 'success',
  Void: 'neutral',
  NoShow: 'danger',
  'Sold out': 'neutral',
  OnTheWay: 'info',
  Done: 'success',
  Converted: 'success',
  Overdue: 'danger',
  Missing: 'warning',
  'On the order': 'success',
  DueToday: 'warning',
  Planned: 'info',
  InspectionDue: 'danger',
  Watch: 'warning',
  LowStock: 'warning',
  OnOrder: 'info',
  InStock: 'success',
  Expiring: 'warning',
  Expired: 'danger',
  Valid: 'success',
  online: 'success',
  degraded: 'warning',
  offline: 'danger',
  maintenance: 'info',
  Responding: 'warning',
  Dismissed: 'neutral',
  Armed: 'success',
  Disarmed: 'warning',
  Locked: 'success',
  Unlocked: 'warning',
  Active: 'success',
  Suspended: 'danger',
  Granted: 'success',
  GrantedOnce: 'warning',
  Refused: 'danger',
  Waiting: 'warning',
  ManualCheck: 'warning',
  Cleared: 'success',
  Seized: 'danger',
  StoodDown: 'neutral',
  OnScene: 'info',
  Drill: 'info',
  Real: 'danger',
  landed: 'success',
  Waitlisted: 'warning',
  Overridden: 'info',
  Detected: 'warning',
  Corrected: 'info',
  Removed: 'warning',
  Raised: 'info',
}
export const toneOf = (status: string): Tone => TONES[status] ?? 'neutral'

/** "MaintenanceHold" → "Maintenance hold", "PendingApproval" → "Pending approval", "landed" → "Landed". */
export const statusLabel = (status: string) =>
  status
    .replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`)
    .replace(/^[a-z]/, (c) => c.toUpperCase())
