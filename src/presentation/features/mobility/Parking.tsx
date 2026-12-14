import { useState } from 'react'
import { EV, parkingForecast, parkingTariff, timeFee, waitingAtExit } from '@/domain/parking'
import { parkingCounts } from '@/domain/rules'
import { addMin, at, wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { DeviceStrip } from '../../business/DeviceStrip'
import { Kpi, KpiRow, LinkButton, PageIntro, SimTag } from '../../business/parts'
import { PaymentDialog } from '../../business/Payment'
import { seriesColor } from '../../charts/colors'
import { LineChart } from '../../charts/LineChart'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Card, CardHeader } from '../../ui/Card'
import { BayDialog, BayMap } from './BayMap'
import { GatePanel } from './GatePanel'
import { Reservations, Valet, Waitlist } from './ParkingDesk'
import { GATE_METHODS } from './parts'

function Forecast() {
  const { state } = useDemo()
  const points = parkingForecast(state)
  const capacity = state.parking.length
  const peak = points.reduce((a, b) => (b.cars > a.cars ? b : a))
  return (
    <Card>
      <CardHeader title="Occupancy forecast" action={<SimTag />} />
      <LineChart
        label="Expected cars per hour against the capacity"
        labels={points.map((p) => wita(p.time))}
        format={(v) => `${v} cars`}
        series={[
          { id: 'cars', label: 'Expected cars', values: points.map((p) => p.cars), color: seriesColor(1), area: true },
          { id: 'capacity', label: 'Capacity', values: points.map(() => capacity), color: seriesColor(0), muted: true },
        ]}
      />
      <p className="mt-3 rounded-panel bg-info-soft p-3 text-sm text-info-text">
        Peak of {peak.cars} cars around {wita(peak.time)}. {peak.cars >= capacity ? 'Open the overflow field before that hour.' : `${capacity - peak.cars} bays stay free.`} Rule: a car stays five hours, and one car comes for every three departing passengers.
      </p>
    </Card>
  )
}

function TariffCard() {
  const { state } = useDemo()
  const t = parkingTariff(state)
  return (
    <Card>
      <CardHeader title="Parking tariff" action={<LinkButton to="/finance/tariffs?tab=parking">Change rates</LinkButton>} />
      <dl className="space-y-1.5 text-sm">
        {[
          ['First hour', idr(t.firstHour)],
          ['Each next hour', idr(t.nextHour)],
          ['Day maximum', idr(t.dayMax)],
          [`Entry ${t.peakFrom} to ${t.peakTo}`, `× ${t.peakMultiplier}`],
          [`Charging, ${EV.kw} kW`, `${idr(EV.perKwh)} per kWh`],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="text-muted">{k}</dt>
            <dd className="tabular">{v}</dd>
          </div>
        ))}
      </dl>
      <ul className="mt-3 space-y-1.5 text-xs text-body">
        {[1, 3, 8].map((h) => {
          const fee = timeFee(t, at('10:00'), addMin(at('10:00'), h * 60))
          return (
            <li key={h} className="rounded-xl bg-raised px-3 py-2">
              <span className="font-semibold">{h} h from 10:00:</span> {fee.formula}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export function Parking() {
  const { state } = useDemo()
  const [bayId, setBay] = useParam('bay')
  const [paying, setPaying] = useState<string>()
  const counts = parkingCounts(state)
  const waiting = waitingAtExit(state).length
  const bay = state.parking.find((p) => p.id === bayId)
  return (
    <>
      <PageIntro action={<LinkButton to="/data/parking">Edit bookings</LinkButton>}>Cameras read the plate, the tariff sets the fee, and the exit barrier opens after payment. Plates are fictional.</PageIntro>
      <DeviceStrip module="M7" />
      <KpiRow>
        <Kpi label="Occupied" value={counts.occupied} sub={`of ${counts.capacity} bays`} basis="Bays with a car checked in" to="/mobility/parking?status=Occupied" />
        <Kpi label="Reserved" value={counts.reserved} basis="Bays held for a booking, car not here yet" to="/mobility/parking?status=Reserved" />
        <Kpi label="Available" value={counts.available} tone={counts.available === 0 ? 'danger' : undefined} basis="Capacity less occupied and reserved bays" to="/mobility/parking" />
        <Kpi label="Waiting at the exit" value={waiting} tone={waiting ? 'warning' : undefined} sub={waiting ? 'Fee open, barrier closed' : 'No car waits'} basis="Cars read at the exit that still have to pay" to="/mobility/parking" />
      </KpiRow>
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="min-w-0 space-y-4">
          <BayMap selected={bayId} onPick={setBay} />
          <Reservations onOpen={setBay} onPay={setPaying} />
          <Forecast />
        </div>
        <div className="min-w-0 space-y-4">
          <GatePanel onPay={setPaying} />
          <Waitlist />
          <Valet />
          <TariffCard />
        </div>
      </div>
      {bay && !paying && <BayDialog key={bay.id} bay={bay} onPay={setPaying} onClose={() => setBay()} />}
      {paying && <PaymentDialog target={paying} methods={GATE_METHODS} onClose={() => setPaying(undefined)} />}
    </>
  )
}
