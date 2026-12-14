import { Link } from 'react-router'
import { Car, KeyRound, LocateFixed } from 'lucide-react'
import { rideInfo, valetFor } from '@/domain/landside'
import { wita } from '@/domain/time'
import { Status } from '../../business/parts'
import { useAct } from '../../hooks/demo'
import { statusLabel } from '../../links'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { QrCode } from '../../ui/QrCode'
import { EmptyState } from '../../ui/States'
import { PhoneCard, Screen } from '../phone'
import { GUEST, useMyJourney } from './useMyJourney'

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  )
}

/** The booked car with driver and plate, and the guest's own car with the valet. */
export function GuestRide() {
  const { state, trip, valet } = useMyJourney()
  const { act } = useAct()
  const ride = trip && rideInfo(state, trip)
  const ticket = valet && valetFor(state, valet.id)
  return (
    <Screen title="Car & valet" back="/guest">
      {!trip && !valet && (
        <EmptyState title="No car booked yet" action={<Link to="/guest/services" className={buttonStyles({ variant: 'accent', size: 'sm' })}>Choose services</Link>}>
          Add the executive transfer or valet to your services.
        </EmptyState>
      )}
      {trip && ride && (
        <PhoneCard>
          <p className="flex items-center justify-between gap-2 font-semibold">
            <span className="flex items-center gap-2">
              <Car aria-hidden className="size-5" /> {ride.vehicle}
            </span>
            <Status status={trip.status} />
          </p>
          <p className="mt-3 rounded-xl border-2 border-fg px-3 py-2 text-center font-mono text-2xl font-bold tracking-wider">{ride.plate}</p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <Fact label="Driver" value={ride.driver} />
            <Fact label="Pickup" value={`${wita(trip.pickupAt)} WITA`} />
            <Fact label="To" value={trip.destination} />
            <Fact label="Car" value={ride.minutesAway === null ? 'Not on the way yet' : ride.minutesAway === 0 ? 'At the curb' : `${ride.minutesAway} min away`} />
          </dl>
          {trip.proposedPickupAt && <p className="mt-3 rounded-xl bg-warning-soft px-3 py-2 text-xs text-warning">New pickup {wita(trip.proposedPickupAt)}, waiting for the dispatcher.</p>}
          <Link to={`/guest/track?id=${trip.id}`} className={buttonStyles({ variant: 'accent', className: 'mt-4 w-full' })}>
            <LocateFixed aria-hidden className="size-4" /> Follow the car
          </Link>
          <QrCode text={`BEA-AIMS/TRIP/${trip.id}`} label={`Boarding code for trip ${trip.id}`} className="mx-auto mt-4 w-36" />
          <p className="mt-1 text-center text-xs text-muted">Show this code to the driver. {trip.id}</p>
          <Button className="mt-3 w-full" onClick={() => act({ type: 'requestService', kind: 'porter', guestId: GUEST, place: 'Curb side', qty: 1, detail: `Meet me for ${trip.id}` }, 'An officer meets you at the curb')}>
            Meet me at the curb
          </Button>
        </PhoneCard>
      )}
      {valet && (
        <PhoneCard>
          <p className="flex items-center justify-between gap-2 font-semibold">
            <span className="flex items-center gap-2">
              <KeyRound aria-hidden className="size-5" /> Valet
            </span>
            <Status status={ticket?.step ?? valet.status} />
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <Fact label="Plate" value={valet.plate} />
            <Fact label="Bay" value={valet.slotId} />
          </dl>
          <QrCode text={`BEA-AIMS/VALET/${valet.id}`} label={`Valet ticket ${valet.id}`} className="mx-auto mt-4 w-36" />
          <p className="mt-1 text-center text-xs text-muted">Valet ticket {valet.id}</p>
          {ticket && (
            <ol className="mt-3 space-y-1.5 text-sm">
              {ticket.log.map((x) => (
                <li key={x.at + x.text}>
                  <span className="mr-2 font-mono text-xs text-muted">{wita(x.at)}</span>
                  {x.text}
                </li>
              ))}
            </ol>
          )}
          {ticket?.step === 'Parked' ? (
            <Button variant="accent" className="mt-3 w-full" onClick={() => act({ type: 'requestValetCar', reservationId: valet.id }, 'The valet brings your car')}>
              Bring my car
            </Button>
          ) : ticket && ticket.step !== 'Returned' ? (
            <Link to={`/guest/track?id=${valet.id}`} className={buttonStyles({ variant: 'accent', className: 'mt-3 w-full' })}>
              <LocateFixed aria-hidden className="size-4" /> Follow my car
            </Link>
          ) : (
            <p className="mt-3 text-center text-xs text-muted">{ticket ? statusLabel(ticket.step) : 'Show the ticket to the valet at the curb.'}</p>
          )}
        </PhoneCard>
      )}
    </Screen>
  )
}
