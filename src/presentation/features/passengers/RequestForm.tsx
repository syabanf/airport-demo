import { useState } from 'react'
import { PLACES, REQUEST_TYPES, type RequestKind } from '@/domain/care'
import { at, wita } from '@/domain/time'
import { RoleHint } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { areaClass, Input, Select } from '../../ui/Field'
import { Modal } from '../../ui/Modal'
import { Tabs } from '../../ui/Tabs'
import { Stepper } from '../orders/Stepper'
import { maskedGuest } from './journey'
import { kindOptions, kindsFor } from './requestParts'

const AUDIENCES = [
  { value: 'guest', label: 'For a guest' },
  { value: 'fbo', label: 'For a flight' },
] as const
export interface RequestPreset {
  guestId?: string
  flightId?: string
  kind?: RequestKind
}

/** Sends a service request for a guest or a flight. A preset fixes who it is for. */
export function RequestForm({ preset = {}, onClose }: { preset?: RequestPreset; onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const fixed = preset.guestId ?? preset.flightId
  const [audience, setAudience] = useState<'guest' | 'fbo'>(preset.flightId ? 'fbo' : 'guest')
  const kinds = kindsFor(audience)
  const flights = state.flights.filter((f) => f.status !== 'departed')
  const [pickedKind, setKind] = useState<RequestKind | undefined>(preset.kind)
  const kind = pickedKind && kinds.includes(pickedKind) ? pickedKind : kinds[0]!
  const [guestId, setGuestId] = useState(preset.guestId ?? state.guests[0]?.id)
  const [flightId, setFlightId] = useState(preset.flightId ?? flights[0]?.id)
  const [place, setPlace] = useState<string>(preset.flightId ? 'Aircraft stand' : 'Arrival hall')
  const [qty, setQty] = useState(1)
  const [time, setTime] = useState(() => wita(state.clock))
  const [detail, setDetail] = useState('')
  const type = REQUEST_TYPES[kind]
  return (
    <Modal title="New request" kicker={fixed} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          const who = audience === 'guest' ? { guestId } : { flightId }
          if (act({ type: 'requestService', kind, ...who, place, qty, detail, wantedAt: at(time) }, `${type.name} requested`)) onClose()
        }}
      >
        {!fixed && <Tabs label="Who it is for" options={AUDIENCES} value={audience} onChange={setAudience} />}
        {!fixed && (
          <label className="block text-xs font-medium text-muted">
            {audience === 'guest' ? 'Guest' : 'Flight'}
            {audience === 'guest' ? (
              <Select className="mt-1.5 w-full" value={guestId} options={state.guests.map((g) => ({ value: g.id, label: maskedGuest(g) }))} onChange={(e) => setGuestId(e.target.value)} />
            ) : (
              <Select className="mt-1.5 w-full" value={flightId} options={flights.map((f) => ({ value: f.id, label: `${f.displayNo}, ${f.direction} ${wita(f.estimatedAt)}` }))} onChange={(e) => setFlightId(e.target.value)} />
            )}
          </label>
        )}
        <label className="block text-xs font-medium text-muted">
          Service
          <Select className="mt-1.5 w-full" value={kind} options={kindOptions(kinds)} onChange={(e) => setKind(e.target.value as RequestKind)} />
          <span className="mt-1.5 block font-normal">
            {type.hint}. {type.team === 'staff' ? 'Ground staff' : 'The concierge'} responds within {type.minutes} minutes.
          </span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-muted">
            Place
            <Select className="mt-1.5 w-full" value={place} options={PLACES.map((p) => ({ value: p, label: p }))} onChange={(e) => setPlace(e.target.value)} />
          </label>
          <label className="block text-xs font-medium text-muted">
            Time (WITA)
            <Input type="time" required className="mt-1.5 h-10 w-full" value={time} min={wita(state.clock)} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        <div className="flex items-center justify-between text-sm">
          How many
          <Stepper label="How many" value={qty} max={20} onChange={setQty} />
        </div>
        <label className="block text-xs font-medium text-muted">
          Details
          <textarea rows={2} className={`${areaClass} mt-1.5`} value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Names, sizes, flight or room numbers" />
        </label>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <RoleHint role="concierge" />
          <Button type="submit" variant="accent">
            Send request
          </Button>
        </div>
      </form>
    </Modal>
  )
}
