import { useState } from 'react'
import { FileText, TriangleAlert } from 'lucide-react'
import { tripBlocker } from '@/domain/landside'
import type { Trip, TripStatus } from '@/domain/model'
import { diffMin, wita } from '@/domain/time'
import { roadTo } from '@/domain/tracking'
import { fareFor, isHelicopter, rideInfo, serviceOf, SERVICES, tripClash } from '@/domain/transport'
import { idr } from '@/lib/format'
import { ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { PaymentDialog } from '../../business/Payment'
import { RoadMap } from '../../business/RoadMap'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { Fact, FieldLabel, pendingChange } from './parts'
import { TripSheet } from './TripSheet'

const NEXT_LABEL: Partial<Record<TripStatus, string>> = { Scheduled: 'Dispatch', Dispatched: 'Mark arrived', Arrived: 'Start trip', InProgress: 'Complete trip' }

function PickupChange({ trip }: { trip: Trip }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [rejecting, setRejecting] = useState(false)
  const proposal = pendingChange(state, trip)
  const change = proposal?.items[0]
  if (!proposal || !change?.newStart) return null
  const shift = diffMin(change.newStart, trip.pickupAt)
  return (
    <div className="mt-4 rounded-panel border border-warning bg-warning-soft p-4 text-sm">
      <p className="flex items-center gap-2 font-semibold text-warning">
        <TriangleAlert aria-hidden className="size-4" /> New pickup proposed
      </p>
      <p className="mt-1 text-body">
        Pickup <span className="tabular">{wita(trip.pickupAt)}</span> → <span className="font-semibold tabular">{wita(change.newStart)}</span> WITA ({shift > 0 ? '+' : ''}
        {shift} min). {change.conflict ? `Conflict: ${change.conflict}.` : `No conflict on ${trip.vehicleId}.`}
      </p>
      <p className="mt-1 text-xs text-muted">
        {proposal.reason} The guest sees the new time after you approve. {proposal.id}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="accent" size="sm" onClick={() => act({ type: 'approveProposal', proposalId: proposal.id }, 'Pickup change approved')}>
          Approve adjustment
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setRejecting(true)}>
          Reject
        </Button>
        <RoleHint role="dispatcher" />
      </div>
      <ReasonDialog
        open={rejecting}
        title={`Reject the pickup change for ${trip.id}?`}
        label="Why reject it?"
        confirm="Reject change"
        onClose={() => setRejecting(false)}
        onConfirm={(reason) => {
          if (act({ type: 'rejectProposal', proposalId: proposal.id, reason }, 'Pickup change rejected')) setRejecting(false)
        }}
      />
    </div>
  )
}

function CrewForm({ trip, onDone }: { trip: Trip; onDone: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [vehicleId, setVehicle] = useState(trip.vehicleId)
  const [driverId, setDriver] = useState(trip.driverId)
  const clash = tripClash(state, { ...trip, vehicleId, driverId }, trip.id)
  const flies = isHelicopter(state, trip)
  const note = (id: string, problem?: string) => (problem ? `${id}, ${problem.toLowerCase()}` : id)
  const cars = state.vehicles.filter((v) => (v.kind === 'Helicopter (partner)') === flies)
  const drivers = state.staff.filter((x) => x.role === 'Driver')
  const known = drivers.some((d) => d.id === trip.driverId)
  return (
    <form
      className="mt-4 space-y-3 rounded-panel bg-raised p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (act({ type: 'changeTrip', tripId: trip.id, vehicleId, driverId }, `${trip.id} changed`)) onDone()
      }}
    >
      <FieldLabel label="Vehicle">
        <Select value={vehicleId} onChange={(e) => setVehicle(e.target.value)} options={cars.map((v) => ({ value: v.id, label: `${v.name} · ${note(v.id, tripClash(state, { ...trip, vehicleId: v.id }, trip.id).vehicleId)}` }))} />
      </FieldLabel>
      <FieldLabel label="Driver">
        <Select
          value={driverId}
          onChange={(e) => setDriver(e.target.value)}
          options={[...(known ? [] : [{ value: trip.driverId, label: trip.driverId }]), ...(flies ? [] : drivers.map((d) => ({ value: d.id, label: `${d.name} · ${note(d.id, tripClash(state, { ...trip, driverId: d.id }, trip.id).driverId)}` })))]}
        />
      </FieldLabel>
      {(clash.vehicleId ?? clash.driverId) && <p className="text-xs text-warning">{clash.vehicleId ?? clash.driverId}. The change will be refused.</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="solid">
          Save change
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

export function TripPanel({ trip }: { trip: Trip }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [open, setOpen] = useState<'crew' | 'cancel' | 'sheet' | 'pay'>()
  const close = () => setOpen(undefined)
  const ride = rideInfo(state, trip)
  const next = NEXT_LABEL[trip.status]
  const blocker = trip.status === 'Confirmed' ? tripBlocker(state, trip) : undefined
  const editable = trip.status === 'Confirmed' || trip.status === 'Scheduled'
  const service = serviceOf(state.vehicles.find((v) => v.id === trip.vehicleId)?.kind)
  return (
    <Card>
      <CardHeader title={`Trip ${trip.id}`} action={<Status status={trip.status} />} />
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <Fact label="Service">{SERVICES[service].name}</Fact>
        <Fact label="Trip for">{trip.label}</Fact>
        <Fact label="Pickup">{wita(trip.pickupAt)} WITA</Fact>
        <Fact label="Drop-off">{wita(trip.dropoffAt)} WITA</Fact>
        <Fact label="Vehicle">
          {ride.vehicle} · {ride.plate}
        </Fact>
        <Fact label="Driver">{ride.driver}</Fact>
        <Fact label="Destination">{trip.destination}</Fact>
        <Fact label="Journey">{trip.journeyId ? <RecLink id={trip.journeyId} /> : 'Other service'}</Fact>
        {trip.fare && (
          <Fact label="Fare" className="col-span-2">
            {idr(trip.fare)}{' '}
            <span className="text-xs font-normal text-muted">{fareFor(service, diffMin(trip.dropoffAt, trip.pickupAt), trip.passengers ?? 1).formula}</span> {trip.receiptId && <RecLink id={trip.receiptId} />}
          </Fact>
        )}
      </dl>
      {ride.minutesAway !== null && (
        <p className="mt-4 rounded-panel bg-info-soft p-3 text-sm font-medium text-info-text">{trip.status === 'InProgress' ? `${ride.minutesAway} min to the drop-off` : ride.minutesAway ? `${ride.minutesAway} min from the curb` : 'At the curb'}</p>
      )}
      {trip.weather && (
        <p className={`mt-4 rounded-panel p-3 text-sm ${trip.weather.go ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`}>
          {wita(trip.weather.at)} {trip.weather.label}: {trip.weather.detail}. {trip.weather.go ? 'Cleared for the dispatcher to confirm.' : 'The helicopter stays on the ground.'}
        </p>
      )}
      <PickupChange trip={trip} />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {blocker && (
          <Button variant="accent" size="sm" onClick={() => act({ type: 'checkHelicopter', tripId: trip.id }, 'Weather checked')}>
            Check weather
          </Button>
        )}
        {trip.status === 'Confirmed' && !blocker && (
          <Button variant="accent" size="sm" onClick={() => act({ type: 'confirmTrip', tripId: trip.id }, `${trip.id} scheduled`)}>
            Confirm trip
          </Button>
        )}
        {next && (
          <Button variant="solid" size="sm" onClick={() => act({ type: 'advanceTrip', tripId: trip.id }, `${trip.id}: ${next.toLowerCase()}`)}>
            {next}
          </Button>
        )}
        {trip.status === 'Completed' && (
          <Button variant="accent" size="sm" onClick={() => act({ type: 'verifyTrip', tripId: trip.id }, `${trip.id} verified`)}>
            Verify completion
          </Button>
        )}
        {trip.fare && !trip.receiptId && (
          <Button size="sm" onClick={() => setOpen('pay')}>
            Take {idr(trip.fare)}
          </Button>
        )}
        {editable && (
          <Button size="sm" onClick={() => setOpen(open === 'crew' ? undefined : 'crew')} aria-expanded={open === 'crew'}>
            Change vehicle or driver
          </Button>
        )}
        <Button size="sm" onClick={() => setOpen('sheet')}>
          <FileText aria-hidden className="size-3.5" /> Trip sheet
        </Button>
        {editable && !trip.lineId && (
          <Button variant="ghost" size="sm" onClick={() => setOpen('cancel')}>
            Cancel trip
          </Button>
        )}
        {trip.lineId && <RecLink id={trip.lineId}>Service line {trip.lineId}</RecLink>}
        <RoleHint role="dispatcher" />
      </div>
      {open === 'crew' && <CrewForm trip={trip} onDone={close} />}
      <p className="mt-2 text-xs text-muted">Dispatch opens 30 min before pickup. Start and completion follow the demo clock.{trip.lineId && ' Verification creates the one transfer charge.'}</p>
      <RouteSketch trip={trip} />
      <ReasonDialog
        open={open === 'cancel'}
        title={`Cancel ${trip.id}?`}
        label="Why cancel it?"
        confirm="Cancel trip"
        onClose={close}
        onConfirm={(reason) => {
          if (act({ type: 'cancelTrip', tripId: trip.id, reason }, `${trip.id} cancelled`)) close()
        }}
      />
      {open === 'sheet' && <TripSheet trip={trip} onClose={close} />}
      {open === 'pay' && <PaymentDialog target={trip.id} onClose={close} />}
    </Card>
  )
}

/** The road to the destination with the car where the clock says it is. A helicopter flies straight. */
function RouteSketch({ trip }: { trip: Trip }) {
  const { state } = useDemo()
  const total = Math.max(1, diffMin(trip.dropoffAt, trip.pickupAt))
  const gone = Math.min(1, Math.max(0, diffMin(state.clock, trip.pickupAt) / total))
  const share = trip.status === 'InProgress' ? Math.max(0.05, gone) : trip.status === 'Completed' || trip.status === 'Verified' ? 1 : 0
  const road = roadTo(trip.destination)
  const flies = isHelicopter(state, trip)
  return (
    <div className="mt-4">
      <RoadMap key={trip.id} className="aspect-[16/10]" route={flies ? [road[0]!, road.at(-1)!] : road} share={share} kind={flies ? 'flight' : 'car'} name={trip.id} label={`Route to ${trip.destination}, ${Math.round(share * 100)}% done`} />
      <p className="text-xs text-muted">Simulated position, {total} min planned.</p>
    </div>
  )
}
