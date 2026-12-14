import { useState } from 'react'
import { ScanLine, Search } from 'lucide-react'
import { valetFor, VALET_STEPS, type ValetStep, type ValetTicket } from '@/domain/landside'
import type { ParkingReservation } from '@/domain/model'
import { cameraDown, entryOf, stayFee } from '@/domain/parking'
import { parkingCounts } from '@/domain/rules'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { RecLink, RoleHint, SimTag, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { bookedBy } from './parts'

const STATUSES = ['Reserved', 'Occupied', 'Released'] as const

/** Check-in at the desk: the camera read arrives prefilled, and a wrong read offers a check by hand. */
function CheckIn({ r }: { r: ParkingReservation }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [plate, setPlate] = useState(r.plate)
  const down = cameraDown(state, 'entry')
  const match = plate.trim().toUpperCase() === r.plate
  const byHand = down || !match
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} aria-label={`Camera read for ${r.id}`} icon={<ScanLine aria-hidden className="size-4" />} className="h-9 w-40" />
      <Button size="sm" variant="solid" onClick={() => act({ type: 'parkingCheckIn', reservationId: r.id, anprPlate: plate, manual: byHand }, `${r.plate} checked in`)}>
        {byHand ? 'Plate checked by hand' : 'Check in (ANPR)'}
      </Button>
      {byHand && <p className="w-full text-xs text-warning">{down ? 'The entry camera is offline.' : `The camera read ${plate || 'nothing'}, the booking says ${r.plate}.`} Compare the plate before check-in.</p>}
    </div>
  )
}

export function Reservations({ onOpen, onPay }: { onOpen: (bayId: string) => void; onPay: (stayId: string) => void }) {
  const { state } = useDemo()
  const [status, setStatus] = useParam('status')
  const [q = '', setQ] = useParam('q')
  const found = state.parkingReservations.filter((r) => `${r.id} ${r.plate} ${r.slotId}`.toLowerCase().includes(q.toLowerCase()))
  const counts = Object.fromEntries(STATUSES.map((s) => [s, found.filter((r) => r.status === s).length]))
  const rows = found
    .filter((r) => !status || r.status === status)
    .toReversed()
    .toSorted((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status))
  return (
    <Card>
      <CardHeader title="Reservations and ANPR" action={<SimTag>Simulated ANPR</SimTag>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input type="search" aria-label="Search parking bookings" placeholder="Plate, bay or booking" icon={<Search aria-hidden className="size-4" />} className="h-10 w-full sm:w-56" value={q} onChange={(e) => setQ(e.target.value)} />
        <FilterChips label="Status" options={STATUSES.map((s) => ({ value: s, label: s }))} value={status as ParkingReservation['status'] | undefined} counts={counts} total={found.length} onChange={setStatus} />
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No booking matches">Clear the search or pick another status.</EmptyState>
      ) : (
        <ul className="max-h-[34rem] space-y-2 overflow-y-auto">
          {rows.map((r) => {
            const due = stayFee(state, r).due
            return (
              <li key={r.id} className="rounded-panel bg-raised p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <RecLink id={r.id} />
                  <button type="button" className="cursor-pointer font-medium hover:underline" onClick={() => onOpen(r.slotId)}>
                    Bay {r.slotId}
                  </button>
                  <span className="font-mono">{r.plate}</span>
                  <Status status={r.status} className="ml-auto" />
                </div>
                <p className="mt-1 text-xs text-muted">
                  {bookedBy(r)}
                  {r.lineId && (
                    <>
                      {' '}
                      <RecLink id={r.lineId} />
                    </>
                  )}
                  {r.status !== 'Reserved' && ` · in ${wita(entryOf(r))}`}
                  {r.leftAt && ` · out ${wita(r.leftAt)}`}
                  {r.status === 'Occupied' && ` · ${r.anpr === 'manual' ? 'plate checked by hand' : 'camera match'}`}
                </p>
                {r.status === 'Reserved' && <CheckIn r={r} />}
                {r.status === 'Occupied' && due > 0 && (
                  <Button size="sm" variant="soft" className="mt-2" onClick={() => onPay(r.id)}>
                    Take {idr(due)}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

const NEXT: Partial<Record<ValetStep, string>> = { KeysReceived: 'Car parked', Requested: 'Bring the car', Bringing: 'Hand over the keys' }

function ValetRow({ stay, ticket }: { stay: ParkingReservation; ticket?: ValetTicket }) {
  const { act } = useAct()
  const reached = ticket ? VALET_STEPS.findIndex((x) => x.step === ticket.step) : -1
  const next = ticket ? NEXT[ticket.step] : 'Keys received'
  return (
    <li className="rounded-panel bg-raised p-3 text-sm">
      <p className="flex flex-wrap items-center gap-2">
        <RecLink id={stay.id} />
        <span className="font-mono">{stay.plate}</span>
        <span className="text-xs text-muted">bay {stay.slotId}</span>
      </p>
      <ol className="mt-2 grid grid-cols-5 gap-1" aria-label={`Valet steps of ${stay.plate}`}>
        {VALET_STEPS.map(({ step, text }, i) => (
          <li key={step} title={text}>
            <span aria-hidden className={cn('block h-1.5 rounded-full', i <= reached ? 'bg-success' : 'bg-control')} />
            <span className="sr-only">
              {text}: {i <= reached ? 'done' : 'open'}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-muted">{ticket ? `${wita(ticket.log.at(-1)!.at)} ${ticket.log.at(-1)!.text}` : 'Waiting for the keys at the curb'}</p>
      {next && stay.status !== 'Released' && (
        <Button size="sm" variant="solid" className="mt-2" onClick={() => act({ type: 'valetStep', reservationId: stay.id })}>
          {next}
        </Button>
      )}
      {ticket?.step === 'Parked' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="soft" onClick={() => act({ type: 'requestValetCar', reservationId: stay.id }, 'Car requested')}>
            Guest asks for the car
          </Button>
          <RoleHint role="concierge" />
        </div>
      )}
    </li>
  )
}

export function Valet() {
  const { state } = useDemo()
  const stays = state.parkingReservations.filter((r) => r.lineId || valetFor(state, r.id))
  return (
    <Card>
      <CardHeader title="Valet" />
      {stays.length === 0 ? (
        <EmptyState title="No valet car yet">A valet line on a confirmed order reserves a bay. The steps start when the driver receives the keys.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {stays.toReversed().map((r) => (
            <ValetRow key={r.id} stay={r} ticket={valetFor(state, r.id)} />
          ))}
        </ul>
      )}
    </Card>
  )
}

export function Waitlist() {
  const { state } = useDemo()
  const { act } = useAct()
  const [name, setName] = useState('')
  const [plate, setPlate] = useState('')
  const full = parkingCounts(state).available === 0
  const waiting = state.waitlist.filter((w) => w.status === 'Waiting')
  return (
    <Card>
      <CardHeader title={full ? 'Waitlist' : 'Reserve a bay'} />
      <form
        className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault()
          const ok = full ? act({ type: 'joinWaitlist', name, plate }, `${plate} is on the waitlist`) : act({ type: 'reserveParking', plate }, 'Bay reserved')
          if (ok) {
            setName('')
            setPlate('')
          }
        }}
      >
        {full && <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. Guest H" aria-label="Name" className="h-10" />}
        <Input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder="Plate, e.g. DEMO-777" aria-label="Plate" className={cn('h-10', !full && 'sm:col-span-2')} />
        <Button type="submit" variant="solid" disabled={!plate.trim() || (full && !name.trim())}>
          {full ? 'Add to waitlist' : 'Reserve'}
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted">{full ? 'Every bay is taken. The first car in line gets the next free bay.' : 'The first free bay is held. Pick a bay on the map to choose one. The waitlist opens when the car park is full.'}</p>
      {state.waitlist.length > 0 && (
        <ul className="mt-3 space-y-2">
          {state.waitlist.map((w) => (
            <li key={w.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3 text-sm">
              <span className="font-medium">{w.name}</span>
              <span className="font-mono text-xs">{w.plate}</span>
              <span className="text-xs text-muted">{w.status === 'Waiting' ? `number ${waiting.indexOf(w) + 1}, since ${wita(w.since)}` : w.reservationId && <RecLink id={w.reservationId} />}</span>
              <Status status={w.status} className="ml-auto" />
              {w.status === 'Waiting' && (
                <span className="flex w-full gap-2">
                  <Button size="sm" variant="soft" onClick={() => act({ type: 'placeWaiting', waitingId: w.id })}>
                    Give a bay
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => act({ type: 'leaveWaitlist', waitingId: w.id }, `${w.plate} removed`)}>
                    Remove
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
