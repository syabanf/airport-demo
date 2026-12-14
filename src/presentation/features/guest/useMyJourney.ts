import { unpaid } from '@/domain/lounge'
import { payable } from '@/domain/payments'
import { useDemo } from '../../hooks/demo'

export const JOURNEY = 'JRN-001'
export const GUEST = 'PAX-001'

/** Guest A's own journey, order, bookings and bills. Nothing about other accounts, staff or internal cost. */
export function useMyJourney() {
  const { state } = useDemo()
  const journey = state.journeys.find((j) => j.id === JOURNEY)
  const guest = state.guests.find((g) => g.id === GUEST)
  const flight = state.flights.find((f) => f.id === journey?.flightId)
  const order = state.orders.find((o) => o.journeyId === JOURNEY)
  const lines = order ? state.lines.filter((l) => l.orderId === order.id) : []
  const trip = state.trips.find((t) => t.journeyId === JOURNEY)
  const bookings = state.reservations.filter((r) => r.guestId === GUEST)
  const lounge = bookings.find((r) => r.status === 'CheckedIn') ?? bookings.filter((r) => r.status === 'Reserved').toSorted((a, b) => a.startAt.localeCompare(b.startAt))[0]
  const valet = state.parkingReservations.find((p) => lines.some((l) => l.id === p.lineId))
  const requests = state.serviceRequests.filter((r) => r.guestId === GUEST)
  const thread = state.conversations.find((c) => c.guestId === GUEST)
  const tickets = state.tickets.filter((t) => bookings.some((b) => b.id === t.reservationId))
  const invoices = state.invoices.filter((i) => i.accountId === journey?.accountId && ['Issued', 'PartiallyPaid', 'Paid'].includes(i.status))
  /** Everything this guest can pay now, by target id. */
  const bills = [...bookings.map((b) => b.id), ...bookings.filter((b) => tickets.some((t) => t.reservationId === b.id && unpaid(t))).map((b) => `TAB-${b.id}`), ...invoices.map((i) => i.id)].flatMap((id) => {
    const bill = payable(state, id)
    return bill && bill.total > 0 && !bookings.some((b) => b.id === id && b.status === 'Cancelled') ? [{ id, ...bill }] : []
  })
  return { state, journey, guest, flight, order, lines, trip, bookings, lounge, valet, requests, thread, tickets, invoices, bills }
}
