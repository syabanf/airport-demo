import { Link } from 'react-router'
import { Wrench } from 'lucide-react'
import { batteryAdvice, dispatch, DISPATCH_MODES, pvStrings } from '@/domain/bms'
import { dayOf } from '@/domain/days'
import { COASTAL, HOURS, RENEWABLE } from '@/domain/samples'
import { addMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { count, percent } from '@/lib/format'
import { PageIntro, RecLink, RoleHint, SimTag, Status, TableWrap, td, th } from '../../business/parts'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { FactTiles, type Fact } from './FactTiles'
import { AdviceCard, newOrderPath } from './shared'

const POINT_STATUS = { ok: 'Normal', watch: 'Watch', inspect: 'InspectionDue' } as const
const PROBE_ASSET = 'AST-COR-001'
const labels = HOURS.map((h) => `${h}:00`)

/** The four coastal points. An inspection order moves the point to planned, and its closing date becomes the last inspection. */
function InspectionPoints() {
  const { state } = useDemo()
  const { act } = useAct()
  return (
    <TableWrap label="Coastal inspection points">
      <thead>
        <tr>
          {['Point', 'Location', 'Index', 'Last inspected', 'Status', 'Work order'].map((h) => (
            <th key={h} className={th}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {COASTAL.points.map((p) => {
          const order = state.workOrders.findLast((w) => w.pointId === p.id)
          const done = order?.status === 'Closed'
          return (
            <tr key={p.id}>
              <td className={`${td} font-mono text-xs`}>{p.id}</td>
              <td className={td}>{p.label}</td>
              <td className={`${td} tabular`}>{p.index.toFixed(1)}</td>
              <td className={`${td} tabular`}>{done && order.closedAt ? dayOf(order.closedAt) : p.lastInspected}</td>
              <td className={td}>
                <Status status={!order ? POINT_STATUS[p.status] : done ? 'Normal' : 'Planned'} />
              </td>
              <td className={td}>
                {order && !done ? (
                  <RecLink id={order.id} />
                ) : (
                  <Button
                    size="sm"
                    variant={p.status === 'inspect' && !order ? 'solid' : 'soft'}
                    onClick={() =>
                      act(
                        {
                          type: 'createWorkOrder', workType: 'Condition-based', priority: p.status === 'inspect' ? 'High' : 'Medium', title: `Inspect ${p.id} ${p.label}`, assetId: PROBE_ASSET, pointId: p.id, dueAt: addMin(state.clock, 240),
                          note: `Corrosion index ${p.index}, last inspected ${p.lastInspected}. Measure the coating and the metal thickness.`,
                        },
                        'Inspection work order opened',
                      )
                    }
                  >
                    <Wrench aria-hidden className="size-3.5" /> Create inspection
                  </Button>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </TableWrap>
  )
}

function Strings() {
  const { state } = useDemo()
  const strings = pvStrings(state)
  return (
    <TableWrap label="PV strings">
      <thead>
        <tr>
          {['String', 'Inverter', 'Output now', 'Status', 'Repair'].map((h) => (
            <th key={h} className={th}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {strings.map((x) => {
          const order = state.workOrders.find((w) => w.deviceId === x.inverter.id && w.status !== 'Closed')
          return (
            <tr key={x.id}>
              <td className={`${td} font-mono text-xs`}>{x.id}</td>
              <td className={td}><RecLink id={x.inverter.id} className="font-sans text-sm">{x.inverter.name}</RecLink></td>
              <td className={cn(td, 'tabular', x.status === 'degraded' && 'font-semibold text-warning')}>{x.kw} kW</td>
              <td className={td}><Status status={x.status} /></td>
              <td className={td}>
                {x.status === 'online' ? (
                  <span className="text-muted">–</span>
                ) : order ? (
                  <RecLink id={order.id} />
                ) : (
                  <Link to={newOrderPath({ deviceId: x.inverter.id })} className={buttonStyles({ size: 'sm', variant: 'solid' })}>
                    Create work order
                  </Link>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </TableWrap>
  )
}

export function Environment() {
  const { state } = useDemo()
  const { act } = useAct()
  const { mode, log } = state.bess
  const plan = dispatch(mode)
  const advice = batteryAdvice(state)
  const pv = RENEWABLE.pvKw.reduce((s, v) => s + v, 0)
  const load = RENEWABLE.loadKw.reduce((s, v) => s + v, 0)
  const bess = state.assets.find((a) => a.id === 'AST-BESS-001')
  const probe = state.devices.find((d) => d.assetId === PROBE_ASSET)
  const changed = log.at(-1)
  const tiles: readonly Fact[] = [
    ['PV generation', `${count(pv)} kWh`, '06:00 to 17:00'],
    ['Renewable share', percent(pv / load, { digits: 0 }), `PV of ${count(load)} kWh site load`],
    ['Battery state of charge', `${bess?.battery ?? '–'}%`, 'AST-BESS-001 now'],
    ['Highest grid import', `${Math.max(...plan.gridKw)} kW`, `Battery mode ${mode}`],
  ]
  return (
    <>
      <PageIntro action={<RoleHint role="engineer" />}>Rust along the coast, and the power from the sun and the battery. Order an inspection or change the battery mode from here.</PageIntro>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Corrosion exposure index" action={<SimTag />} />
          <LineChart label="Corrosion index by week" height={200} labels={COASTAL.weeks} format={(v) => v.toFixed(1)} series={[{ id: 'cor', label: 'Index', values: COASTAL.corrosionIndex, color: seriesColor(3), area: true }]} />
        </Card>
        <Card>
          <CardHeader title="Relative humidity %" action={<SimTag />} />
          <LineChart label="Humidity by week" height={200} labels={COASTAL.weeks} format={(v) => `${v}%`} series={[{ id: 'hum', label: 'Humidity', values: COASTAL.humidityPct, color: seriesColor(2), area: true }]} />
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Inspection points" action={<Link to={`/assets/${PROBE_ASSET}`} className="text-sm font-medium text-accent-text hover:underline">Sensor set {PROBE_ASSET}</Link>} />
          {probe && (
            <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-body">
              <RecLink id={probe.id} className="font-sans text-sm">{probe.name}</RecLink> reads {probe.metrics.map((m) => `${m.label.toLowerCase()} ${m.value} ${m.unit}`).join(', ')} <Status status={probe.status} />
            </p>
          )}
          <InspectionPoints />
        </Card>
        <FactTiles tiles={tiles} className="lg:col-span-2" />
        <Card>
          <CardHeader title="PV generation vs load, kW" action={<SimTag />} />
          <LineChart
            label="PV, load and grid import by hour"
            height={220}
            labels={labels}
            format={(v) => `${v} kW`}
            series={[
              { id: 'load', label: 'Load', values: RENEWABLE.loadKw, color: 'var(--color-subtle)', muted: true },
              { id: 'pv', label: 'PV', values: RENEWABLE.pvKw, color: seriesColor(3), area: true },
              { id: 'grid', label: 'Grid import', values: plan.gridKw, color: seriesColor(2) },
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="Battery state of charge %" action={<SimTag />} />
          <LineChart label={`Battery state of charge in ${mode}`} height={220} max={100} labels={labels} format={(v) => `${v}%`} series={[{ id: 'soc', label: 'State of charge', values: plan.socPct, color: seriesColor(2), area: true }]} />
        </Card>
        <Card>
          <CardHeader title="Battery mode" />
          <div role="group" aria-label="Battery mode" className="space-y-2">
            {DISPATCH_MODES.map((m) => (
              <button key={m.id} type="button" aria-pressed={m.id === mode} onClick={() => m.id !== mode && act({ type: 'setDispatch', mode: m.id }, 'Battery mode changed')} className={cn('block w-full cursor-pointer rounded-panel border px-4 py-3 text-left text-sm', m.id === mode ? 'border-fg bg-raised' : 'border-line hover:bg-raised')}>
                <span className="flex items-center justify-between gap-2 font-medium">
                  {m.id} <span className="text-xs text-muted tabular">peak {Math.max(...dispatch(m.id).gridKw)} kW</span>
                </span>
                <span className="mt-0.5 block text-xs text-muted">{m.about}</span>
              </button>
            ))}
          </div>
          {changed && <p className="mt-3 text-xs text-muted">{wita(changed.at)} {changed.text}</p>}
        </Card>
        <Card>
          <CardHeader title="Battery proposal" />
          {advice ? (
            <AdviceCard
              advice={advice}
              accept={
                <Button size="sm" variant="solid" onClick={() => act({ type: 'setDispatch', mode: 'Peak shaving' }, 'Battery proposal accepted')}>
                  Switch to peak shaving
                </Button>
              }
            />
          ) : (
            <p className="text-sm text-muted">The battery runs in {mode}. Switch back to self-use to see the proposal again.</p>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="PV strings" action={<SimTag />} />
          <Strings />
        </Card>
      </div>
    </>
  )
}
