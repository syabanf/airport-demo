import { useState } from 'react'
import { fastTrackPrice } from '@/domain/commerce'
import type { ParkingTariff } from '@/domain/model'
import { entryOf, parkedCars, parkingTariff, timeFee } from '@/domain/parking'
import { addMin, at } from '@/domain/time'
import { idr } from '@/lib/format'
import { LinkButton, RoleHint } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { FieldLabel, rupiah } from './parts'
import { TariffDraft } from './TariffDraft'

const MONEY = { firstHour: 'First hour (Rp)', nextHour: 'Each next hour (Rp)', dayMax: 'Day maximum (Rp)' } as const
const PEAK = { peakFrom: 'Peak starts', peakTo: 'Peak ends' } as const

/** Mount with `key={active version}`, so the form starts from the rates in force. */
export function ParkingRates() {
  const { state } = useDemo()
  const { act } = useAct()
  const now = parkingTariff(state)
  const price = fastTrackPrice(state.tariffs.find((t) => t.status === 'Active'))
  const [rates, setRates] = useState<ParkingTariff>(now)
  const [fastTrack, setFastTrack] = useState(price)
  const draft = state.tariffs.find((t) => t.status === 'Draft')
  const changed = (Object.keys(now) as (keyof ParkingTariff)[]).some((k) => now[k] !== rates[k])
  const cars = parkedCars(state).filter((r) => !r.lineId)
  const feesNow = cars.reduce((n, r) => n + timeFee(now, entryOf(r), state.clock).amount, 0)
  const feesNew = cars.reduce((n, r) => n + timeFee(rates, entryOf(r), state.clock).amount, 0)
  const set = (patch: Partial<ParkingTariff>) => setRates((r) => ({ ...r, ...patch }))
  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[3fr_2fr]">
      <Card>
        <CardHeader title="Parking and fast track rates" action={<LinkButton to="/mobility/parking">Open the car park</LinkButton>} />
        <form
          className="grid gap-3 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault()
            act({ type: 'proposeRates', ...(changed && { parking: rates }), ...(fastTrack !== price && { fastTrack }) }, 'Rates proposed')
          }}
        >
          {(Object.keys(MONEY) as (keyof typeof MONEY)[]).map((k) => (
            <FieldLabel key={k} label={MONEY[k]}>
              <Input type="number" min={0} step={1000} value={rates[k]} onChange={(e) => set({ [k]: rupiah(e.target.value) })} className="h-11" />
            </FieldLabel>
          ))}
          {(Object.keys(PEAK) as (keyof typeof PEAK)[]).map((k) => (
            <FieldLabel key={k} label={PEAK[k]}>
              <Input type="time" value={rates[k]} onChange={(e) => set({ [k]: e.target.value })} className="h-11" />
            </FieldLabel>
          ))}
          <FieldLabel label="Peak multiplier">
            <Input type="number" min={1} max={3} step={0.1} value={rates.peakMultiplier} onChange={(e) => set({ peakMultiplier: Number(e.target.value) })} className="h-11" />
          </FieldLabel>
          <FieldLabel label="Fast track per passenger (Rp)">
            <Input type="number" min={0} step={10000} value={fastTrack} onChange={(e) => setFastTrack(rupiah(e.target.value))} className="h-11" />
          </FieldLabel>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
            <Button type="submit" variant="solid" disabled={!!draft || (!changed && fastTrack === price)}>
              Propose new rates
            </Button>
            <RoleHint role="financeMaker" />
          </div>
        </form>
        {draft && <TariffDraft draft={draft} />}
      </Card>
      <Card>
        <CardHeader title="Effect preview" />
        <ul className="space-y-2 text-sm">
          {[1, 3, 8].map((h) => {
            const fee = (t: ParkingTariff) => timeFee(t, at('10:00'), addMin(at('10:00'), h * 60)).amount
            return (
              <li key={h} className="flex justify-between gap-3 rounded-panel bg-raised px-3 py-2.5">
                {h} h from 10:00
                <span className="tabular">
                  {idr(fee(now))} → <span className="font-semibold">{idr(fee(rates))}</span>
                </span>
              </li>
            )
          })}
        </ul>
        <p className="mt-3 text-sm text-body">
          The {cars.length} paying cars in the car park owe {idr(feesNow)} now. With these rates they would owe <span className="font-semibold">{idr(feesNew)}</span> ({feesNew >= feesNow ? '+' : ''}
          {idr(feesNew - feesNow)}).
        </p>
        <p className="mt-2 text-xs text-muted">A valet line on an order includes the parking time, so it never changes.</p>
      </Card>
    </div>
  )
}
