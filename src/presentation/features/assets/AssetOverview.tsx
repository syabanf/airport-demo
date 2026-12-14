import { Link } from 'react-router'
import { assetAvailability } from '@/domain/kpi'
import type { Asset, Availability } from '@/domain/model'
import { ENERGY, HOURS } from '@/domain/samples'
import { wita } from '@/domain/time'
import { ratioText } from '@/lib/format'
import { Kpi, KpiRow, PageIntro, RecLink, SimTag, Status } from '../../business/parts'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { useDemo } from '../../hooks/demo'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'

const STATES: ReadonlyArray<{ id: Availability; label: string }> = [
  { id: 'Available', label: 'Ready' },
  { id: 'Assigned', label: 'Assigned' },
  { id: 'MaintenanceHold', label: 'On hold' },
  { id: 'UnderMaintenance', label: 'Under maintenance' },
]
const CATEGORIES: ReadonlyArray<Asset['category']> = ['GSE', 'Facility', 'Energy', 'Structure']

export function AssetOverview() {
  const { state } = useDemo()
  const avail = assetAvailability(state)
  const openWo = state.workOrders.filter((w) => w.status !== 'Closed')
  const warnings = state.assets.filter((a) => a.health === 'Warning' || a.health === 'Critical')
  return (
    <>
      <PageIntro action={<Link to="/assets/registry" className={buttonStyles({ variant: 'accent' })}>Asset registry</Link>}>
        Asset readiness linked to service work: a held asset blocks its tasks until an engineer releases it. Availability is {ratioText(avail.num, avail.den)} today.
      </PageIntro>
      <KpiRow>
        {STATES.map((s) => {
          const n = state.assets.filter((a) => a.availability === s.id).length
          return <Kpi key={s.id} label={s.label} value={n} basis={`Assets with availability ${s.id}`} to={`/assets/registry?availability=${s.id}`} tone={s.id === 'MaintenanceHold' && n > 0 ? 'danger' : undefined} />
        })}
      </KpiRow>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Condition alerts" />
          {warnings.length === 0 ? (
            <EmptyState title="No condition warnings" action={<Link to="/assets/predictive" className={buttonStyles({ size: 'sm' })}>Predictive maintenance</Link>}>
              Module M6 of the guided flow sends the GPU-001 sample.
            </EmptyState>
          ) : (
            <ul className="space-y-2">
              {warnings.map((a) => (
                <li key={a.id}>
                  <Link to={`/assets/${a.id}`} className="block rounded-panel bg-accent-soft p-3 text-sm">
                    <span className="flex items-center justify-between gap-2 font-medium">
                      {a.name} <Status status={a.health} />
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      Health {a.healthScore}/100 (illustrative) · last sample {wita(a.lastTelemetryAt)} WITA · {a.availability}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Open work orders" action={<Link to="/assets/work-orders" className={buttonStyles({ size: 'sm' })}>All</Link>} />
          {openWo.length === 0 ? (
            <p className="text-sm text-muted">No open work orders. A maintenance hold opens one.</p>
          ) : (
            <ul className="space-y-2">
              {openWo.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-2 rounded-panel bg-raised p-3 text-sm">
                  <span className="min-w-0">
                    <RecLink id={w.id} />
                    <span className="block truncate">{w.title}</span>
                  </span>
                  <Status status={w.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Categories" />
          <ul className="grid grid-cols-2 gap-2">
            {CATEGORIES.map((c) => {
              const list = state.assets.filter((a) => a.category === c)
              const held = list.filter((a) => a.availability === 'MaintenanceHold' || a.availability === 'UnderMaintenance').length
              return (
                <li key={c}>
                  <Link to={`/assets/registry?category=${c}`} className="block rounded-panel bg-raised p-3 hover:bg-control">
                    <span className="text-xs text-muted">{c}</span>
                    <span className="block text-2xl font-medium tabular">{list.length}</span>
                    <span className="text-xs text-muted">{held ? `${held} not available` : 'All ready'}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title="Energy today, kWh per hour" action={<><SimTag /><Link to="/assets/energy" className={buttonStyles({ size: 'sm' })}>Energy & BMS</Link></>} />
          <LineChart
            label="Energy baseline and projection"
            height={180}
            labels={HOURS.map((h) => `${h}:00`)}
            format={(v) => `${v} kWh`}
            series={[
              { id: 'base', label: 'Normalised baseline', values: ENERGY.baseline, color: 'var(--color-subtle)', muted: true },
              { id: 'proj', label: 'Scenario projection', values: ENERGY.projected, color: seriesColor(2), area: true },
            ]}
          />
        </Card>
      </div>
    </>
  )
}
