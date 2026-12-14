import { lazy, useState } from 'react'
import { Zap } from 'lucide-react'
import type { ParkingSlot } from '@/domain/model'
import { entryOf, EV, EV_BAYS, stayAt, stayFee } from '@/domain/parking'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { Modal } from '../../ui/Modal'
import { View3D } from '../../three/View3D'
import { bookedBy, Fact } from './parts'

const BayScene = lazy(() => import('./BayScene'))

const BAY_STYLE = {
  available: 'border-line-strong bg-card text-muted',
  reserved: 'border-info bg-info-soft text-info-text',
  occupied: 'border-transparent bg-invert text-on-invert',
} as const
const BAY_STATES = ['available', 'reserved', 'occupied'] as const

export function BayMap({ selected, onPick }: { selected?: string; onPick: (bayId: string) => void }) {
  const { state } = useDemo()
  const charging = EV_BAYS.filter((id) => {
    const bay = state.parking.find((p) => p.id === id)
    const session = bay && stayAt(state, bay)?.charging
    return session && !session.to
  })
  const plan = (
    <>
      {(['P1', 'P2', 'P3'] as const).map((zone) => (
        <div key={zone} className="mb-3 last:mb-0">
          <p className="mb-1.5 text-xs font-semibold text-muted">Zone {zone}</p>
          <ul className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
            {state.parking
              .filter((p) => p.zone === zone)
              .map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onPick(p.id)}
                    aria-label={`${p.id}, ${p.status}${p.plate ? `, ${p.plate}` : ''}${EV_BAYS.includes(p.id) ? ', with charger' : ''}`}
                    className={cn('relative grid h-11 w-full cursor-pointer place-items-center rounded-lg border text-xs font-medium tabular transition-transform hover:-translate-y-0.5', BAY_STYLE[p.status], selected === p.id && 'ring-2 ring-accent')}
                  >
                    {p.id.slice(3)}
                    {EV_BAYS.includes(p.id) && <Zap aria-hidden className={cn('absolute top-1 right-1 size-3', charging.includes(p.id) && 'text-success')} />}
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </>
  )
  return (
    <Card>
      <CardHeader
        title="Bay map"
        action={
          <span className="flex flex-wrap gap-3 text-xs text-muted">
            {BAY_STATES.map((s) => (
              <span key={s} className="flex items-center gap-1.5">
                <span aria-hidden className={cn('size-3 rounded border', BAY_STYLE[s])} />
                {s}
              </span>
            ))}
            <span className="flex items-center gap-1">
              <Zap aria-hidden className="size-3" /> charger
            </span>
          </span>
        }
      />
      <View3D plan={plan} scene={(full) => <BayScene bays={state.parking} charging={charging} selected={selected} full={full} onPick={onPick} />} />
    </Card>
  )
}

function FreeBay({ bay, onClose }: { bay: ParkingSlot; onClose: () => void }) {
  const { act } = useAct()
  const [plate, setPlate] = useState('')
  return (
    <Modal title={`Bay ${bay.id}`} kicker={`Zone ${bay.zone}${EV_BAYS.includes(bay.id) ? `, ${EV.kw} kW charger` : ''}`} onClose={onClose}>
      <p className="text-sm text-body">The bay is free. Hold it for a car that is on its way.</p>
      <form
        className="mt-4 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (act({ type: 'reserveParking', plate, slotId: bay.id }, `${bay.id} reserved`)) onClose()
        }}
      >
        <Input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder="Plate, e.g. DEMO-777" aria-label="Plate" className="min-w-0 flex-1" />
        <Button type="submit" variant="accent" className="h-12" disabled={!plate.trim()}>
          Reserve bay
        </Button>
      </form>
      <div className="mt-3">
        <RoleHint role="dispatcher" />
      </div>
    </Modal>
  )
}

/** Everything about one bay: the car, its bill, charging and the next step. */
export function BayDialog({ bay, onPay, onClose }: { bay: ParkingSlot; onPay: (stayId: string) => void; onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const stay = stayAt(state, bay)
  if (!stay) return <FreeBay bay={bay} onClose={onClose} />
  const parked = stay.status === 'Occupied'
  const fee = stayFee(state, stay)
  const charging = !!stay.charging && !stay.charging.to
  return (
    <Modal
      title={`Bay ${bay.id}, ${stay.plate}`}
      kicker={stay.id}
      onClose={onClose}
      footer={
        <>
          <RoleHint role="dispatcher" />
          {!parked && (
            <Button variant="accent" onClick={() => act({ type: 'gateRead', side: 'entry', plate: stay.plate, via: 'typed' }, `${stay.plate} parked`)}>
              Plate checked, let in
            </Button>
          )}
          {parked && EV_BAYS.includes(bay.id) && (
            <Button variant="soft" onClick={() => act({ type: 'toggleCharging', slotId: bay.id }, charging ? 'Charging stopped' : 'Charging started')}>
              <Zap aria-hidden className="size-4" /> {charging ? 'Stop charging' : 'Start charging'}
            </Button>
          )}
          {parked && fee.due > 0 && (
            <Button variant="accent" onClick={() => onPay(stay.id)}>
              Take {idr(fee.due)}
            </Button>
          )}
          {parked && fee.due === 0 && (
            <Button variant="accent" onClick={() => act({ type: 'parkingRelease', reservationId: stay.id }, `${bay.id} is free`) && onClose()}>
              Car has left, free the bay
            </Button>
          )}
        </>
      }
    >
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <Fact label="Status">
          <Status status={stay.status} />
        </Fact>
        <Fact label="Booked by">{bookedBy(stay)}</Fact>
        {parked && <Fact label="Entry">{wita(entryOf(stay))} WITA</Fact>}
        {parked && <Fact label="Plate read">{stay.anpr === 'manual' ? 'Checked by hand' : 'Camera match (simulated)'}</Fact>}
        {stay.lineId && (
          <Fact label="Service line">
            <RecLink id={stay.lineId} />
          </Fact>
        )}
        {stay.receiptId && (
          <Fact label="Receipt">
            <RecLink id={stay.receiptId} />
          </Fact>
        )}
      </dl>
      {parked && (
        <div className="mt-4 rounded-panel bg-raised p-4 text-sm">
          <ul className="space-y-1">
            {fee.lines.map((l) => (
              <li key={l.label} className="flex justify-between gap-3">
                <span>{l.label}</span>
                <span className="tabular">{idr(l.amount)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex justify-between border-t border-line pt-2 font-semibold">
            To pay now <span className="tabular">{idr(fee.due)}</span>
          </p>
          <p className="mt-2 text-xs text-muted">{fee.formula}</p>
        </div>
      )}
    </Modal>
  )
}
