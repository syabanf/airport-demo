import { item } from '@/domain/catalogue'
import type { DemoState, ServiceLine, ServiceOrder } from '@/domain/model'
import { liveLine, orderTotal } from '@/domain/orders'
import { orderStatus } from '@/domain/rules'
import { wita } from '@/domain/time'

/** What a line is waiting on, what unlocks it, and whether it can be billed now. */
export function lineInfo(s: DemoState, line: ServiceLine) {
  const tasks = s.tasks.filter((t) => t.lineId === line.id)
  const trip = s.trips.find((t) => t.lineId === line.id)
  const blocked = tasks.find((t) => t.status === 'Blocked')
  const charge = s.charges.find((c) => c.sourceType === 'serviceLine' && c.sourceId === line.id)
  const verifier = item(line.serviceCode).verifierRole
  const links = [...tasks.map((t) => t.id), ...(trip ? [trip.id] : []), ...s.reservations.filter((r) => r.lineId === line.id).map((r) => r.id), ...s.parkingReservations.filter((p) => p.lineId === line.id).map((p) => p.id)]
  let waiting: string
  let unlock: string
  switch (line.status) {
    case 'Quoted':
      waiting = 'Quotation not confirmed'
      unlock = 'Concierge confirms the quotation on the journey'
      break
    case 'Confirmed':
      if (trip?.status === 'Confirmed') {
        waiting = 'Trip not scheduled'
        unlock = 'Mobility dispatcher confirms the trip'
      } else {
        waiting = 'No approved assignment'
        unlock = 'Ground supervisor generates and approves the plan'
      }
      break
    case 'Scheduled':
      if (blocked) {
        waiting = blocked.blockedReason ?? `${blocked.id} blocked`
        unlock = 'Ground supervisor assigns backup equipment'
      } else {
        const first = tasks[0]
        waiting = first ? `Service window opens ${wita(first.startAt)} WITA` : 'Service window not open'
        unlock = 'Staff start the task when the window opens'
      }
      break
    case 'InProgress':
      waiting = 'Work under way'
      unlock = 'Staff complete the checklist and submit'
      break
    case 'Completed':
      waiting = 'Submitted, not verified'
      unlock = `The ${verifier} verifies the evidence`
      break
    case 'Verified':
      waiting = charge?.status === 'Reserved' ? `On draft ${charge.invoiceId}` : 'Verified, not invoiced'
      unlock = charge?.status === 'Reserved' ? 'Finance checker approves and issues' : 'Finance maker generates the draft invoice'
      break
    case 'Billed':
      waiting = `Invoiced on ${charge?.invoiceId ?? 'an invoice'}`
      unlock = 'Nothing. Payment is tracked on the invoice.'
      break
    default:
      waiting = line.status
      unlock = 'No further action'
  }
  return { tasks, trip, charge, links, waiting, unlock, billable: line.status === 'Verified' || line.status === 'Billed' }
}

export const lineAmount = (line: ServiceLine) => line.qty * line.unitPrice

/** Header numbers for one order, all derived from its lines. */
export function orderSummary(s: DemoState, order: ServiceOrder) {
  const lines = s.lines.filter((l) => l.orderId === order.id)
  const live = lines.filter(liveLine)
  const total = orderTotal(lines)
  const verified = orderTotal(live.filter((l) => l.status === 'Verified' || l.status === 'Billed'))
  const charge = s.charges.find((c) => c.invoiceId && lines.some((l) => l.id === c.sourceId))
  const invoice = s.invoices.find((i) => i.id === charge?.invoiceId)
  return { lines, live, total, confirmed: order.confirmedAt ? total : 0, verified, invoice, billing: invoice?.status ?? (verified > 0 ? 'Unbilled' : 'Not billable yet'), status: orderStatus(lines) }
}
