import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { energyNow } from '@/domain/bms'
import { cmmsKpis, isLate, isLow, isOpen, openRequests, planStatus, targetName } from '@/domain/cmms'
import { conditionOf } from '@/domain/condition'
import { whenText } from '@/domain/days'
import { assetAvailability } from '@/domain/kpi'
import type { Asset, Availability } from '@/domain/model'
import { ENERGY, HOURS } from '@/domain/samples'
import { count, idrShort, ratioText } from '@/lib/format'
import { DeviceStrip } from '../../business/DeviceStrip'
import { Kpi, KpiRow, PageIntro, SimTag, Status } from '../../business/parts'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { useDemo } from '../../hooks/demo'
import { Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { PriorityTag } from './shared'

const STATES: ReadonlyArray<{ id: Availability; label: string }> = [
  { id: 'Available', label: 'Ready' },
  { id: 'Assigned', label: 'Assigned' },
  { id: 'MaintenanceHold', label: 'On hold' },
  { id: 'UnderMaintenance', label: 'Under maintenance' },
]
const CATEGORIES: ReadonlyArray<Asset['category']> = ['GSE', 'Facility', 'Energy', 'Structure']
const ROWS = 5

interface Row {
  id: string
  to: string
  title: string
  detail: string
  end: ReactNode
}
/** The first few records of one queue, with a link to all of them. */
function Queue({ title, to, rows, total, empty }: { title: string; to: string; rows: readonly Row[]; total: number; empty: string }) {
  return (
    <Card>
      <CardHeader title={title} action={<Link to={to} className={buttonStyles({ size: 'sm' })}>All {total}</Link>} />
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.id}>
              <Link to={r.to} className="flex items-center justify-between gap-3 rounded-panel bg-raised p-3 text-sm hover:bg-control">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{r.title}</span>
                  <span className="block truncate text-xs text-muted">{r.detail}</span>
                </span>
                {r.end}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function AssetOverview() {
  const { state } = useDemo()
  const avail = assetAvailability(state)
  const k = cmmsKpis(state)
  const open = state.workOrders.filter(isOpen).toSorted((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
  const requests = openRequests(state)
  const watched = state.assets.map((a) => ({ a, c: conditionOf(state, a) })).filter((x) => x.c.state !== 'Normal').sort((x, y) => y.c.score - x.c.score)
  const overduePlans = state.pmPlans.filter((p) => planStatus(state, p) === 'Overdue').length
  const lowParts = state.spareParts.filter((p) => isLow(p) && !p.order).length
  const { day, hourly } = energyNow(state)
  return (
    <>
      <PageIntro
        action={
          <>
            <Link to="/assets/registry" className={buttonStyles({ variant: 'card' })}>Asset registry</Link>
            <Link to="/assets/work-orders?new=1" className={buttonStyles({ variant: 'accent' })}>New work order</Link>
          </>
        }
      >
        Equipment, buildings and energy in one place. A held asset blocks its tasks until an engineer releases it.
      </PageIntro>
      <DeviceStrip module="M6" />
      <KpiRow>
        <Kpi label="Open work orders" value={k.backlog} sub={k.late ? `${k.late} late` : 'None late'} tone={k.late ? 'danger' : undefined} basis="Work orders that are not closed. Late: due time passed." to={k.late ? '/assets/work-orders?late=1' : '/assets/work-orders'} />
        <Kpi label="Requests waiting" value={requests.length} sub="Reported faults, not decided" tone={requests.length ? 'warning' : undefined} basis="Maintenance requests with status new" to="/assets/requests?status=New" />
        <Kpi label="Service compliance" value={ratioText(k.compliance.num, k.compliance.den)} sub={`${overduePlans} plan${overduePlans === 1 ? '' : 's'} overdue`} tone={overduePlans ? 'warning' : 'success'} basis="Preventive runs finished on time / runs due in the last 90 days, overdue plans included" to="/assets/pm" />
        <Kpi label="Asset availability" value={ratioText(avail.num, avail.den)} sub={`${avail.num} of ${avail.den} assets`} basis="Available or assigned assets / registered assets" to="/assets/registry" />
        <Kpi label="Mean time to repair" value={`${count(k.mttrMin / 60)} h`} sub={`${k.failures} failures in 90 days`} basis="Downtime of closed corrective orders / number of them" to="/assets/work-orders?view=archive&type=Corrective" />
        <Kpi label="Mean time between failures" value={`${count(k.mtbfHours / 24)} days`} sub="Per asset, 90 days" basis="Assets × 90 days / closed corrective orders with downtime" to="/assets/work-orders?view=archive&type=Corrective" />
        <Kpi label="Maintenance cost" value={idrShort(k.cost)} sub="Parts and labour, July" basis="Parts used and labour logged on work orders this month" to="/assets/work-orders?view=archive" />
        <Kpi label="Parts to reorder" value={lowParts} tone={lowParts ? 'warning' : 'success'} sub="At or below the minimum" basis="Parts with stock at or below the minimum and no open purchase order" to="/assets/parts?status=LowStock" />
      </KpiRow>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Queue
          title="Next work orders"
          to="/assets/work-orders"
          total={open.length}
          empty="No open work orders. Convert a request or open a new one."
          rows={open.slice(0, ROWS).map((w) => ({ id: w.id, to: `/assets/work-orders/${w.id}`, title: w.title, detail: `${w.id} · ${targetName(state, w)} · due ${whenText(w.dueAt, state.clock)}`, end: isLate(w, state.clock) ? <Tag tone="danger">Late</Tag> : <Status status={w.status} /> }))}
        />
        <Queue
          title="Requests waiting"
          to="/assets/requests"
          total={state.requests.length}
          empty="No requests wait. Staff report faults from their own pages."
          rows={requests.slice(0, ROWS).map((r) => ({ id: r.id, to: `/assets/requests?id=${r.id}`, title: r.title, detail: `${r.id} · ${r.location}`, end: <PriorityTag priority={r.priority} /> }))}
        />
        <Queue
          title="Condition alerts"
          to="/assets/predictive"
          total={watched.length}
          empty="Every asset reads inside its normal band."
          rows={watched.slice(0, ROWS).map(({ a, c }) => ({ id: a.id, to: `/assets/predictive?asset=${a.id}`, title: a.name, detail: `Score ${c.score} · ${c.failure}`, end: <Status status={c.state} /> }))}
        />
        <Card className="lg:col-span-2">
          <CardHeader title="Energy today, kWh per hour" action={<><SimTag /><Link to="/assets/energy" className={buttonStyles({ size: 'sm' })}>Energy & BMS</Link></>} />
          <LineChart
            label={`Energy baseline and plan for today, ${day} kWh`}
            height={200}
            labels={HOURS.map((h) => `${h}:00`)}
            format={(v) => `${v} kWh`}
            series={[
              { id: 'base', label: 'Normalised baseline', values: ENERGY.baseline, color: 'var(--color-subtle)', muted: true },
              { id: 'plan', label: 'Plan for today', values: hourly, color: seriesColor(2), area: true },
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="Assets" />
          <ul className="grid grid-cols-2 gap-2">
            {CATEGORIES.map((c) => (
              <li key={c}>
                <Link to={`/assets/registry?category=${c}`} className="block rounded-panel bg-raised p-3 hover:bg-control">
                  <span className="text-xs text-muted">{c}</span>
                  <span className="block text-2xl font-medium tabular">{state.assets.filter((a) => a.category === c).length}</span>
                </Link>
              </li>
            ))}
          </ul>
          <ul className="mt-3 flex flex-wrap gap-2">
            {STATES.map((s) => (
              <li key={s.id}>
                <Link to={`/assets/registry?availability=${s.id}`} className={buttonStyles({ size: 'sm' })}>
                  {s.label} <span className="text-muted tabular">{state.assets.filter((a) => a.availability === s.id).length}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}
