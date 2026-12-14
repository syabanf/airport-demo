import { useState } from 'react'
import { ScanLine } from 'lucide-react'
import type { ParkingReservation } from '@/domain/model'
import { parkingCounts } from '@/domain/rules'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { Kpi, KpiRow, LinkButton, PageIntro, RecLink, SimTag, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { EmptyState } from '../../ui/States'

const SLOT_STYLE = {
  available: 'border-line-strong bg-card text-muted',
  reserved: 'border-info bg-info-soft text-info-text',
  occupied: 'border-transparent bg-invert text-on-invert',
} as const

/** Mock ANPR read: the plate arrives prefilled; a mismatch offers manual verification instead of failing silently. */
function ReservationRow({ r }: { r: ParkingReservation }) {
  const { act } = useAct()
  const [plate, setPlate] = useState(r.plate)
  const [mismatch, setMismatch] = useState(false)
  function checkIn(manual = false) {
    const ok = act({ type: 'parkingCheckIn', reservationId: r.id, anprPlate: plate, manual }, `${r.plate} checked in`)
    setMismatch(!ok && !manual && plate.toUpperCase() !== r.plate)
  }
  return (
    <li className="rounded-panel bg-raised p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <RecLink id={r.id} />
        <span>
          Slot <span className="font-medium">{r.slotId}</span> · plate <span className="font-mono">{r.plate}</span>
        </span>
        {r.lineId && <RecLink id={r.lineId}>valet {r.lineId}</RecLink>}
        <Status status={r.status} className="ml-auto" />
      </div>
      {r.status === 'Reserved' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} aria-label={`ANPR read for ${r.id}`} icon={<ScanLine className="size-4" />} className="h-9 w-44" />
          <Button size="sm" variant="solid" onClick={() => checkIn()}>
            Check in (ANPR)
          </Button>
          {mismatch && (
            <Button size="sm" variant="soft" onClick={() => checkIn(true)}>
              Plate verified by hand
            </Button>
          )}
        </div>
      )}
      {mismatch && <p className="mt-1.5 text-xs text-warning">ANPR read {plate}, reservation says {r.plate}. Check the plate by hand before check-in.</p>}
      {r.status === 'Occupied' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">{r.anpr === 'manual' ? 'Checked in by manual verification' : 'ANPR match (simulated camera)'}</span>
          <Button size="sm" variant="soft" className="ml-auto" onClick={() => act({ type: 'parkingRelease', reservationId: r.id }, `${r.slotId} released`)}>
            Release slot
          </Button>
        </div>
      )}
    </li>
  )
}

export function Parking() {
  const { state } = useDemo()
  const { act } = useAct()
  const [plate, setPlate] = useState('')
  const [zone, setZone] = useState<string | null>(null)
  const [surge, setSurge] = useState(false)
  const counts = parkingCounts(state)
  const active = state.parkingReservations.filter((r) => r.status !== 'Released').reverse()
  const valet = state.parkingReservations.filter((r) => r.lineId)
  const valetTask = state.tasks.find((t) => t.lineId && valet.some((v) => v.lineId === t.lineId))
  const base = 15_000
  return (
    <>
      <PageIntro action={<LinkButton to="/data/parking">Edit bookings</LinkButton>}>Reserved and occupied slots never overlap, so the counts always add up to 30. Plates and camera reads are fictional.</PageIntro>
      <KpiRow>
        <Kpi label="Capacity" value={counts.capacity} basis="Conceptual 30-slot car park" to="/mobility/parking" />
        <Kpi label="Occupied" value={counts.occupied} basis="Slots with a car checked in" to="/mobility/parking" />
        <Kpi label="Reserved" value={counts.reserved} basis="Slots held for a reservation, not yet occupied" to="/mobility/parking" />
        <Kpi label="Available" value={counts.available} tone={counts.available === 0 ? 'danger' : undefined} basis="Capacity − occupied − reserved" to="/mobility/parking" />
      </KpiRow>
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader
            title="Slot map"
            action={
              <span className="flex flex-wrap gap-3 text-xs text-muted">
                {(['available', 'reserved', 'occupied'] as const).map((s) => (
                  <span key={s} className="flex items-center gap-1.5">
                    <span aria-hidden className={cn('size-3 rounded border', SLOT_STYLE[s])} />
                    {s}
                  </span>
                ))}
              </span>
            }
          />
          {(['P1', 'P2', 'P3'] as const).map((z) => (
            <div key={z} className="mb-3">
              <button type="button" onClick={() => setZone(zone === z ? null : z)} className="mb-1.5 cursor-pointer text-xs font-semibold text-muted hover:text-fg" aria-pressed={zone === z}>
                Zone {z}
              </button>
              <ul className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                {state.parking
                  .filter((s) => s.zone === z)
                  .map((s) => (
                    <li key={s.id} title={`${s.id}: ${s.status}${s.plate ? `, ${s.plate}` : ''}`} className={cn('grid h-11 place-items-center rounded-lg border text-[10px] font-medium tabular', SLOT_STYLE[s.status], zone && zone !== z && 'opacity-40')}>
                      {s.id.slice(3)}
                      <span className="sr-only">
                        {s.id} {s.status}
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </Card>
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Reserve a slot" />
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (act({ type: 'reserveParking', plate }, 'Slot reserved')) setPlate('')
              }}
            >
              <Input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder="Plate, e.g. DEMO-777" aria-label="Plate" className="min-w-0 flex-1" />
              <Button type="submit" variant="accent" disabled={!plate.trim()}>
                Reserve
              </Button>
            </form>
            {counts.available === 0 && <p className="mt-2 text-xs text-warning">Parking is full. The reservation is refused; offer a later slot or the waitlist.</p>}
          </Card>
          <Card>
            <CardHeader title="Tariff preview" action={<SimTag />} />
            <p className="text-sm">
              Standard rate <span className="font-semibold tabular">{idr(base)}</span> per hour (demo).
            </p>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={surge} onChange={(e) => setSurge(e.target.checked)} />
              Preview the peak-day recommendation (+20%)
            </label>
            {surge && <p className="mt-2 text-sm">Recommended peak rate {idr(base * 1.2)} per hour. Preview only: confirmed quotations and valet lines keep their price.</p>}
          </Card>
        </div>
        <Card>
          <CardHeader title="Reservations and ANPR" action={<SimTag>Mock ANPR</SimTag>} />
          {active.length === 0 ? (
            <EmptyState title="No active reservations" />
          ) : (
            <ul className="space-y-2">
              {active.map((r) => (
                <ReservationRow key={r.id} r={r} />
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Valet records" />
          {valet.length === 0 ? (
            <EmptyState title="No valet service booked">A valet line on a confirmed order reserves a slot for plate DEMO-001.</EmptyState>
          ) : (
            <ul className="space-y-2">
              {valet.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3 text-sm">
                  <RecLink id={v.id} />
                  <span>
                    {v.plate} · {v.slotId}
                  </span>
                  <Status status={v.status} className="ml-auto" />
                  {valetTask && (
                    <span className="w-full text-xs text-muted">
                      Handover task <RecLink id={valetTask.id} /> is {valetTask.status}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
