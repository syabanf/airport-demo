import { useState } from 'react'
import { REQUEST_TYPES } from '@/domain/care'
import { passText } from '@/domain/lounge'
import type { Journey } from '@/domain/model'
import { wita } from '@/domain/time'
import { LinkButton, RecLink, Status } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { QrCode } from '../../ui/QrCode'
import { EmptyState } from '../../ui/States'
import { RequestForm } from './RequestForm'
import { due, requester } from './requestParts'

const row = 'flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3 text-sm'

/** Everything booked for the guests of one journey: lounge passes, the trip, valet and service requests. */
export function JourneyBookings({ journey }: { journey: Journey }) {
  const { state } = useDemo()
  const [asking, setAsking] = useState(false)
  const order = state.orders.find((o) => o.journeyId === journey.id)
  const lineIds = state.lines.filter((l) => l.orderId === order?.id).map((l) => l.id)
  const onOrder = (x: { lineId?: string }) => !!x.lineId && lineIds.includes(x.lineId)
  const lounge = state.reservations.filter((r) => onOrder(r) || (r.guestId && journey.guestIds.includes(r.guestId)))
  const trips = state.trips.filter((t) => t.journeyId === journey.id)
  const valet = state.parkingReservations.filter(onOrder)
  const requests = state.serviceRequests.filter((r) => (r.guestId ? journey.guestIds.includes(r.guestId) : r.flightId === journey.flightId))
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader title="Lounge passes" action={<LinkButton to="/passengers/lounge/bookings">All bookings</LinkButton>} />
        {lounge.length === 0 ? (
          <EmptyState title="No lounge booking yet" action={<LinkButton to="/passengers/lounge/bookings">Book a lounge</LinkButton>}>
            A lounge line on the order also books the seats.
          </EmptyState>
        ) : (
          <ul className="space-y-2">
            {lounge.map((r) => (
              <li key={r.id} className={row}>
                <QrCode text={passText(r)} label={`Lounge pass ${r.code}`} className="w-20 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <RecLink id={r.id} />
                    <Status status={r.status} />
                  </p>
                  <p className="mt-1 font-medium">
                    {state.lounges.find((l) => l.id === r.loungeId)?.name}, {wita(r.startAt)}–{wita(r.endAt)}
                  </p>
                  <p className="text-xs text-muted">
                    {r.guestName}, {r.quantity} {r.quantity === 1 ? 'guest' : 'guests'} · pass {r.code}
                    {r.seats.length > 0 && ` · seats ${r.seats.join(', ')}`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title="Trip and valet" action={<LinkButton to="/mobility">Mobility</LinkButton>} />
        {trips.length + valet.length === 0 ? (
          <EmptyState title="No trip or valet yet">Add a transfer or valet service to the order.</EmptyState>
        ) : (
          <ul className="space-y-2">
            {trips.map((t) => (
              <li key={t.id} className={row}>
                <RecLink id={t.id} />
                <span className="min-w-0 flex-1">
                  Pickup {wita(t.pickupAt)} with {state.vehicles.find((v) => v.id === t.vehicleId)?.name ?? t.vehicleId}
                  {t.proposedPickupAt && `, ${wita(t.proposedPickupAt)} proposed`}
                  <span className="block text-xs text-muted">{t.destination}</span>
                </span>
                <Status status={t.status} />
              </li>
            ))}
            {valet.map((p) => (
              <li key={p.id} className={row}>
                <RecLink id={p.id} />
                <span className="min-w-0 flex-1">
                  Bay {p.slotId}, plate {p.plate}
                </span>
                <Status status={p.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="xl:col-span-2">
        <CardHeader
          title="Requests"
          action={
            <Button size="sm" variant="solid" onClick={() => setAsking(true)}>
              New request
            </Button>
          }
        />
        {asking && <RequestForm preset={{ guestId: journey.guestIds[0] }} onClose={() => setAsking(false)} />}
        {requests.length === 0 ? (
          <p className="text-sm text-muted">No requests from these guests or for this flight.</p>
        ) : (
          <ul className="space-y-2">
            {requests.map((r) => (
              <li key={r.id} className={row}>
                <RecLink id={r.id} />
                <span className="min-w-0 flex-1">
                  {REQUEST_TYPES[r.kind].name} for {requester(state, r)} at {r.place}
                </span>
                <span className="text-xs text-muted">{due(state, r).text}</span>
                <Status status={r.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
