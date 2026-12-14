import { useState } from 'react'
import { Link } from 'react-router'
import { Minus, Plus } from 'lucide-react'
import { ENERGY_REC, energyNow, occupancyOf, ZONE_MODES, zoneAdvice, zoneKwh, type BmsZone, type ZoneMode } from '@/domain/bms'
import { ENERGY, HOURS, SRS_TARGETS } from '@/domain/samples'
import { wita } from '@/domain/time'
import { count, percent } from '@/lib/format'
import { PageIntro, RecommendationCard, RoleHint, SimTag, TableWrap, td, th } from '../../business/parts'
import { Donut } from '../../charts/Donut'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { Meter } from '../../ui/Meter'
import { FactTiles, type Fact } from './FactTiles'
import { AdviceCard } from './shared'

const target = SRS_TARGETS.find((t) => t.label === 'Building energy saving')?.target ?? ''

/** Baseline and plan as two bars, so an accepted change shows at once. */
function BeforeAfter({ day }: { day: number }) {
  return (
    <dl className="space-y-3 text-sm">
      {([['Baseline', ENERGY.baselineDay], ['Plan for today', day]] as const).map(([label, value]) => (
        <div key={label}>
          <div className="mb-1.5 flex justify-between gap-3">
            <dt className="text-muted">{label}</dt>
            <dd className="font-medium tabular">{count(value)} kWh</dd>
          </div>
          <Meter label={label} value={value / ENERGY.baselineDay} tone={label === 'Baseline' ? 'fg' : 'success'} />
        </div>
      ))}
    </dl>
  )
}

function ZoneRow({ zone }: { zone: BmsZone }) {
  const { state } = useDemo()
  const { act } = useAct()
  const set = (setpointC: number, mode: ZoneMode) => act({ type: 'setZone', zoneId: zone.id, setpointC, mode }, `${zone.name} changed`)
  const last = zone.log.at(-1)
  return (
    <tr>
      <td className={td}>
        <span className="font-medium">{zone.name}</span>
        <span className="block text-xs text-muted">{last ? `${wita(last.at)} ${last.text}` : zone.id}</span>
      </td>
      <td className={`${td} tabular`}>{zone.temperatureC.toFixed(1)} °C</td>
      <td className={td}>
        <span className="flex items-center gap-2 tabular">
          <Meter label={`Occupancy of ${zone.name}`} value={occupancyOf(state, zone) / 100} tone="info" className="w-14" /> {occupancyOf(state, zone)}%
        </span>
      </td>
      <td className={td}>
        <span className="flex items-center gap-1.5">
          <Button size="icon-sm" aria-label={`Lower the setpoint of ${zone.name}`} onClick={() => set(zone.setpointC - 0.5, zone.mode)}>
            <Minus aria-hidden className="size-3.5" />
          </Button>
          <span className="w-14 text-center font-medium tabular">{zone.setpointC.toFixed(1)} °C</span>
          <Button size="icon-sm" aria-label={`Raise the setpoint of ${zone.name}`} onClick={() => set(zone.setpointC + 0.5, zone.mode)}>
            <Plus aria-hidden className="size-3.5" />
          </Button>
        </span>
      </td>
      <td className={td}>
        <Select compact aria-label={`Mode of ${zone.name}`} value={zone.mode} options={ZONE_MODES.map((m) => ({ value: m, label: m }))} onChange={(e) => set(zone.setpointC, e.target.value as ZoneMode)} />
      </td>
      <td className={`${td} tabular`}>{zone.coolFrom}</td>
      <td className={`${td} text-right tabular`}>{count(zoneKwh(zone))}</td>
    </tr>
  )
}

export function Energy() {
  const { state } = useDemo()
  const { act } = useAct()
  const [group, setGroup] = useState<string | null>(null)
  const rec = state.recommendations.find((r) => r.id === ENERGY_REC)
  const { accepted, day, groups, hourly } = energyNow(state)
  const saved = ENERGY.baselineDay - day
  const tiles: readonly Fact[] = [
    ['Normalised baseline', `${count(ENERGY.baselineDay)} kWh`, 'Per day, corrected for weather and guests'],
    ['Plan for today', `${count(day)} kWh`, accepted ? 'With the accepted plan and setpoints' : 'With the setpoints below'],
    ['Saving', percent(saved / ENERGY.baselineDay, { digits: 1 }), saved ? `${count(saved)} kWh less than the baseline` : 'Accept a proposal to save energy'],
    ['Airport target', target, 'Measured over a full year'],
  ]
  const advice = state.bmsZones.flatMap((z) => {
    const a = zoneAdvice(state, z)
    return a ? [{ zone: z, a }] : []
  })
  return (
    <>
      <PageIntro action={<Link to="/devices?module=M6&kind=BMS%20controller" className="text-sm font-medium text-accent-text hover:underline">BMS controller</Link>}>Cooling per zone, how full each zone is and what it uses. Accepted changes update the plan, the chart and the zone table.</PageIntro>
      <FactTiles tiles={tiles} className="mb-4" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Hourly kWh and occupancy %" action={<SimTag />} />
          <LineChart
            label="Energy baseline, plan for today and occupancy"
            labels={HOURS.map((h) => `${h}:00`)}
            format={(v) => `${v}`}
            series={[
              { id: 'base', label: 'Baseline kWh', values: ENERGY.baseline, color: 'var(--color-subtle)', muted: true },
              { id: 'plan', label: 'Plan kWh', values: hourly, color: seriesColor(1), area: true },
              { id: 'occ', label: 'Occupancy %', values: ENERGY.occupancy, color: seriesColor(2) },
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="Plan by meter group" action={<SimTag />} />
          <Donut
            label="Daily kWh by meter group"
            slices={groups.map((z) => ({ id: z.key, label: z.label, value: z.value, color: seriesColor(z.slot) }))}
            active={group}
            onActive={setGroup}
            chip={(s) => `${s.label} ${s.value} kWh (${percent(s.value / day, { digits: 0 })})`}
          >
            <span className="text-2xl font-medium tabular">{count(day)}</span>
            <span className="block text-xs text-muted">kWh/day</span>
          </Donut>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Optimisation proposal" action={<RoleHint role="engineer" />} />
          {rec ? <RecommendationCard rec={rec} /> : <p className="text-sm text-muted">No proposal today. Adjust a zone below.</p>}
        </Card>
        <Card>
          <CardHeader title="Before and after" />
          <BeforeAfter day={day} />
          <p className="mt-4 text-sm text-body">{accepted ? 'Lounge A now starts cooling at 10:00. The guests of the first arrival find it cool.' : 'Lounge A starts cooling at 09:40. The proposal moves this to 10:00.'}</p>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title="Zones" action={<><RoleHint role="engineer" /><SimTag /></>} />
          <TableWrap label="Cooling zones">
            <thead>
              <tr>
                {['Zone', 'Temperature', 'Occupancy', 'Setpoint', 'Mode', 'Cooling starts'].map((h) => (
                  <th key={h} className={th}>{h}</th>
                ))}
                <th className={`${th} text-right`}>kWh/day</th>
              </tr>
            </thead>
            <tbody>
              {state.bmsZones.map((z) => (
                <ZoneRow key={z.id} zone={z} />
              ))}
            </tbody>
          </TableWrap>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title="Setpoint proposals" />
          {advice.length === 0 ? (
            <p className="text-sm text-muted">Every quiet zone already runs at its warmest comfortable setpoint.</p>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {advice.map(({ zone, a }) => (
                <AdviceCard
                  key={a.id}
                  advice={a}
                  accept={
                    <Button size="sm" variant="solid" onClick={() => act({ type: 'setZone', zoneId: zone.id, setpointC: a.setpointC, mode: zone.mode }, 'Setpoint accepted')}>
                      Set {a.setpointC} °C
                    </Button>
                  }
                />
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
