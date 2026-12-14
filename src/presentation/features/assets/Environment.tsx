import { Link } from 'react-router'
import { COASTAL, HOURS, RENEWABLE } from '@/domain/samples'
import { count, percent } from '@/lib/format'
import { PageIntro, SimTag, Status, TableWrap, td, th } from '../../business/parts'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { useDemo } from '../../hooks/demo'
import { Card, CardHeader } from '../../ui/Card'
import { FactTiles, type Fact } from './FactTiles'

const POINT_STATUS = { ok: 'Normal', watch: 'Warning', inspect: 'PendingVerification' } as const

export function Environment() {
  const { state } = useDemo()
  const pv = RENEWABLE.pvKw.reduce((s, v) => s + v, 0)
  const load = RENEWABLE.loadKw.reduce((s, v) => s + v, 0)
  const bess = state.assets.find((a) => a.id === 'AST-BESS-001')
  const labels = HOURS.map((h) => `${h}:00`)
  const tiles: readonly Fact[] = [
    ['PV generation', `${count(pv)} kWh`, '06:00–17:00 sample'],
    ['Site load', `${count(load)} kWh`, 'Same window'],
    ['Renewable share', percent(pv / load, { digits: 0 }), 'PV / load'],
    ['Battery state of charge', `${bess?.battery ?? '—'}%`, 'AST-BESS-001 now'],
  ]
  return (
    <>
      <PageIntro>Coastal exposure and inspection records beside PV and battery data. All readings are synthetic samples for the demo.</PageIntro>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Corrosion exposure index" action={<SimTag />} />
          <LineChart label="Corrosion index by week" height={200} labels={COASTAL.weeks} format={(v) => v.toFixed(1)} series={[{ id: 'cor', label: 'Index', values: COASTAL.corrosionIndex, color: seriesColor(3), area: true }]} />
        </Card>
        <Card>
          <CardHeader title="Relative humidity %" action={<SimTag />} />
          <LineChart label="Humidity by week" height={200} labels={COASTAL.weeks} format={(v) => `${v}%`} series={[{ id: 'hum', label: 'Humidity', values: COASTAL.humidityPct, color: seriesColor(2), area: true }]} />
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Inspection points" action={<Link to="/assets/AST-COR-001" className="text-sm font-medium text-accent-text hover:underline">Sensor set AST-COR-001</Link>} />
          <TableWrap label="Coastal inspection points">
            <thead>
              <tr>
                <th className={th}>Point</th>
                <th className={th}>Location</th>
                <th className={th}>Index</th>
                <th className={th}>Last inspected</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody>
              {COASTAL.points.map((p) => (
                <tr key={p.id}>
                  <td className={`${td} font-mono text-xs`}>{p.id}</td>
                  <td className={td}>{p.label}</td>
                  <td className={`${td} tabular`}>{p.index.toFixed(1)}</td>
                  <td className={`${td} tabular`}>{p.lastInspected}</td>
                  <td className={td}>
                    <Status status={POINT_STATUS[p.status]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
        <FactTiles tiles={tiles} className="lg:col-span-2" />
        <Card>
          <CardHeader title="PV generation vs load, kW" action={<SimTag />} />
          <LineChart
            label="PV and load by hour"
            height={220}
            labels={labels}
            format={(v) => `${v} kW`}
            series={[
              { id: 'load', label: 'Load', values: RENEWABLE.loadKw, color: 'var(--color-subtle)', muted: true },
              { id: 'pv', label: 'PV', values: RENEWABLE.pvKw, color: seriesColor(3), area: true },
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="Battery state of charge %" action={<SimTag />} />
          <LineChart label="BESS state of charge" height={220} max={100} labels={labels} format={(v) => `${v}%`} series={[{ id: 'soc', label: 'SOC', values: RENEWABLE.socPct, color: seriesColor(2), area: true }]} />
        </Card>
      </div>
    </>
  )
}
