import { useState } from 'react'
import { addMin, at, wita } from '@/domain/time'
import { DESTINATIONS, destination, driveMinutes, fareFor, PAD_HOURS, padSlots, SERVICE_IDS, SERVICES, type TripService } from '@/domain/transport'
import { weatherNow } from '@/domain/airside'
import { idr } from '@/lib/format'
import { RoleHint } from '../../business/parts'
import { useAct, useDemo, useStore } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Input, Select } from '../../ui/Field'
import { Modal } from '../../ui/Modal'
import { Tabs } from '../../ui/Tabs'
import { FieldLabel } from './parts'

export function NewTrip({ onClose, onBooked }: { onClose: () => void; onBooked: (tripId: string) => void }) {
  const { state } = useDemo()
  const store = useStore()
  const { act } = useAct()
  const [service, setService] = useState<TripService>('limousine')
  const [destinationId, setDestination] = useState('negara')
  const [label, setLabel] = useState('')
  const [journeyId, setJourney] = useState('')
  const [passengers, setPassengers] = useState(2)
  const [time, setTime] = useState(wita(addMin(state.clock, 60)))
  const flies = service === 'helicopter'
  const places = DESTINATIONS.filter((d) => !flies || d.flight)
  const to = places.find((d) => d.id === destinationId) ?? places[0]!
  const pads = padSlots(state).map(wita)
  const pickup = flies && !pads.includes(time) ? (pads[0] ?? '') : time
  const minutes = flies ? (to.flight ?? 0) : pickup ? driveMinutes(state, destination(to.id), at(pickup)) : 0
  const fare = fareFor(service, minutes, passengers)
  const weather = weatherNow(state)
  const journeys = state.journeys.filter((j) => j.status !== 'completed')
  return (
    <Modal
      title="New trip"
      size="lg"
      onClose={onClose}
      footer={
        <>
          <RoleHint role="dispatcher" />
          <Button
            variant="accent"
            disabled={!label.trim() || !pickup || passengers < 1}
            onClick={() => {
              if (act({ type: 'bookTrip', service, destinationId: to.id, label, pickupAt: at(pickup), passengers, journeyId: journeyId || undefined }, 'Trip booked')) onBooked(store.get().state.trips.at(-1)!.id)
            }}
          >
            Book for {idr(fare.amount)}
          </Button>
        </>
      }
    >
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <Tabs label="Service" options={SERVICE_IDS.map((id) => ({ value: id, label: SERVICES[id].name }))} value={service} onChange={setService} />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <FieldLabel label="Trip for">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Guest H" className="h-11" />
        </FieldLabel>
        <FieldLabel label="Journey (optional)">
          <Select value={journeyId} onChange={(e) => setJourney(e.target.value)} options={[{ value: '', label: 'No journey' }, ...journeys.map((j) => ({ value: j.id, label: `${j.id} · ${state.flights.find((f) => f.id === j.flightId)?.displayNo ?? ''}` }))]} />
        </FieldLabel>
        <FieldLabel label="Destination">
          <Select value={to.id} onChange={(e) => setDestination(e.target.value)} options={places.map((d) => ({ value: d.id, label: d.name }))} />
        </FieldLabel>
        <FieldLabel label="Passengers">
          <Input type="number" min={1} max={16} value={passengers} onChange={(e) => setPassengers(Math.round(Number(e.target.value)))} className="h-11" />
        </FieldLabel>
        {flies ? (
          <FieldLabel label="Helipad time" hint={`Pad open ${PAD_HOURS.from} to ${PAD_HOURS.to}. Held times are left out.`}>
            <Select value={pickup} onChange={(e) => setTime(e.target.value)} options={pads.map((p) => ({ value: p, label: `${p} WITA` }))} />
          </FieldLabel>
        ) : (
          <FieldLabel label="Pickup (WITA)">
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="h-11" />
          </FieldLabel>
        )}
      </div>
      <dl className="mt-4 space-y-1.5 rounded-panel bg-raised p-4 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted">{flies ? 'Flight time' : 'Drive with the traffic of that hour'}</dt>
          <dd className="tabular">
            {minutes} min{pickup && `, arrives ${wita(addMin(at(pickup), minutes))}`}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">Fare: {fare.formula}</dt>
          <dd className="font-semibold tabular">{idr(fare.amount)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-muted">{flies ? `Weather now: ${weather.label}, ${weather.detail}. The dispatcher checks it again before the flight is confirmed.` : 'The first free vehicle and driver take the trip. You can change both afterwards.'}</p>
    </Modal>
  )
}
