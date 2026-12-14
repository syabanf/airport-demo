import { useState } from 'react'
import { ENERGY, HOURS, SRS_TARGETS } from '@/domain/samples'
import { count, percent } from '@/lib/format'
import { PageIntro, RecommendationCard, SimTag } from '../../business/parts'
import { Donut } from '../../charts/Donut'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { useDemo } from '../../hooks/demo'
import { Card, CardHeader } from '../../ui/Card'
import { FactTiles, type Fact } from './FactTiles'

const saving = (ENERGY.baselineDay - ENERGY.projectedDay) / ENERGY.baselineDay
const target = SRS_TARGETS.find((t) => t.label === 'Building energy saving')?.target

export function Energy() {
  const { state } = useDemo()
  const [zone, setZone] = useState<string | null>(null)
  const rec = state.recommendations.find((r) => r.id === 'REC-E01')
  const total = ENERGY.byZone.reduce((s, z) => s + z.value, 0)
  const tiles: readonly Fact[] = [
    ['Normalised baseline', `${count(ENERGY.baselineDay)} kWh/day`, 'Weather and occupancy normalised (synthetic)'],
    ['Scenario projection', `${count(ENERGY.projectedDay)} kWh/day`, 'If the HVAC proposal is approved'],
    ['Simulated saving', percent(saving, { digits: 0 }), 'Demo projection, not a measured saving'],
    ['SRS target', target ?? '≥ 15%', 'Target only, not a demo result'],
  ]
  return (
    <>
      <PageIntro>BMS metering against a normalised baseline, with occupancy beside it. Proposals are records for an engineer to approve; nothing controls equipment.</PageIntro>
      <FactTiles tiles={tiles} className="mb-4" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Hourly kWh and occupancy %" action={<SimTag />} />
          <LineChart
            label="Energy baseline, projection and occupancy"
            labels={HOURS.map((h) => `${h}:00`)}
            format={(v) => `${v}`}
            series={[
              { id: 'base', label: 'Baseline kWh', values: ENERGY.baseline, color: 'var(--color-subtle)', muted: true },
              { id: 'proj', label: 'Projection kWh', values: ENERGY.projected, color: seriesColor(1), area: true },
              { id: 'occ', label: 'Occupancy %', values: ENERGY.occupancy, color: seriesColor(2) },
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="Consumption by zone" action={<SimTag />} />
          <Donut
            label="Daily kWh by zone"
            slices={ENERGY.byZone.map((z) => ({ id: z.key, label: z.label, value: z.value, color: seriesColor(z.slot) }))}
            active={zone}
            onActive={setZone}
            chip={(s) => `${s.label} ${s.value} kWh (${percent(s.value / total, { digits: 0 })})`}
          >
            <span className="text-2xl font-medium tabular">{count(total)}</span>
            <span className="block text-xs text-muted">kWh/day</span>
          </Donut>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title="Optimisation proposal" />
          {rec ? <RecommendationCard rec={rec} /> : <p className="text-sm text-muted">No proposal.</p>}
        </Card>
      </div>
    </>
  )
}
