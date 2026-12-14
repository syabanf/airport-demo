import { lazy, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Lock, ShieldAlert } from 'lucide-react'
import { allOrders, lastDone, nextDue, orderCost, planStatus } from '@/domain/cmms'
import { conditionAdvice, conditionOf } from '@/domain/condition'
import { dayText, whenText } from '@/domain/days'
import type { Asset, DemoState } from '@/domain/model'
import { LOCATIONS } from '@/domain/records'
import { wita } from '@/domain/time'
import { idr, percent } from '@/lib/format'
import { LinkButton, PageIntro, ReasonDialog, RecLink, RecommendationCard, RoleHint, SimTag, Status } from '../../business/parts'
import { ReportFault } from '../../business/ReportFault'
import { assetObject, STATUS_TOKEN } from '../../business/twinModel'
import { useAct, useDemo } from '../../hooks/demo'
import { View3D } from '../../three/View3D'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { FactGrid } from '../../ui/Headline'
import { EmptyState } from '../../ui/States'
import { AssetDocuments } from './AssetDocuments'
import { ConditionTrend } from './ConditionTrend'
import { newOrderPath } from './shared'

const AssetScene = lazy(() => import('./AssetScene'))

const held = (a: Asset) => a.availability === 'MaintenanceHold' || a.availability === 'UnderMaintenance'

/** Whether release is possible and why, mirroring the domain guard. */
function release(s: DemoState, a: Asset): { ok: boolean; note: string } {
  const wo = [...s.workOrders].reverse().find((w) => w.assetId === a.id)
  if (!wo) return { ok: false, note: 'No work order exists for this hold.' }
  if (wo.status !== 'Closed') return { ok: false, note: `${wo.id} is ${wo.status}. Close it with a passed inspection first.` }
  if (wo.inspectionResult !== 'pass') return { ok: false, note: `${wo.id} failed inspection.` }
  return { ok: true, note: `${wo.id} closed with a passed inspection. Release is allowed.` }
}

export function AssetDetail() {
  const { assetId = '' } = useParams()
  const { state } = useDemo()
  const { act } = useAct()
  const [holding, setHolding] = useState(false)
  const asset = state.assets.find((a) => a.id === assetId)

  if (!asset)
    return (
      <EmptyState title="This asset does not exist" action={<Link to="/assets/registry" className={buttonStyles({ variant: 'solid', size: 'sm' })}>Back to registry</Link>}>
        The link may be old. Search the registry by id.
      </EmptyState>
    )

  const recs = state.recommendations.filter((r) => r.targetId === asset.id)
  const assignments = state.assignments.filter((a) => a.assetId === asset.id)
  const alerts = state.alerts.filter((a) => a.impactRefs.includes(asset.id))
  const incidents = state.incidents.filter((i) => i.impactRefs.includes(asset.id))
  const orders = allOrders(state).filter((w) => w.assetId === asset.id).toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  const devices = state.devices.filter((d) => d.assetId === asset.id)
  const plans = state.pmPlans.filter((p) => p.assetId === asset.id)
  const condition = conditionOf(state, asset)
  const gate = release(state, asset)
  const model = assetObject(state, asset)
  const holdButton = (
    <Button size="sm" variant="accent" onClick={() => setHolding(true)}>
      <ShieldAlert aria-hidden className="size-3.5" /> Approve maintenance hold
    </Button>
  )

  return (
    <>
      <PageIntro
        action={
          <>
            <RoleHint role="engineer" />
            {!asset.readOnly &&
              (held(asset) ? (
                <Button variant="solid" disabled={!gate.ok} title={gate.note} onClick={() => act({ type: 'releaseAsset', assetId: asset.id }, `${asset.id} returned to service`)}>
                  Release to service
                </Button>
              ) : (
                <Button variant="card" onClick={() => setHolding(true)}>
                  Place on hold
                </Button>
              ))}
            <Link to={newOrderPath({ assetId: asset.id })} className={buttonStyles({ variant: 'card' })}>
              Create work order
            </Link>
          </>
        }
      >
        Condition, availability and maintenance for one asset. Availability changes only by an engineer's decision.
      </PageIntro>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={asset.name} action={<><Status status={asset.availability} /><Status status={asset.health} /></>} />
          <FactGrid
            className="grid-cols-2 sm:grid-cols-3"
            facts={[
              ['Asset id', <span key="id" className="font-mono text-xs">{asset.id}</span>],
              ['Type', `${asset.type} · ${asset.category}`],
              ['System', asset.system],
              ['Location', LOCATIONS[asset.locationId] ?? asset.locationId],
              ['Criticality', asset.criticality],
              ['OEM', asset.oem],
              ['Commissioned', asset.commissioned],
              ['Utilisation', percent(asset.utilisation, { digits: 0 })],
              ['Health score', `${asset.healthScore} of 100`],
              ['Anomaly score', `${condition.score} of 100`],
              ['Remaining life', condition.life],
              ['Last telemetry', `${wita(asset.lastTelemetryAt)} WITA`],
            ]}
          />
          {asset.readOnly && (
            <p className="mt-4 flex items-center gap-2 rounded-panel bg-raised px-4 py-3 text-sm text-body">
              <Lock aria-hidden className="size-4 text-muted" /> Monitored read-only. Control stays with the approved OEM system.
            </p>
          )}
          {held(asset) && (
            <p className="mt-4 rounded-panel bg-danger-soft px-4 py-3 text-sm text-danger">
              On hold: {asset.holdReason ?? 'maintenance'}. {gate.note}
            </p>
          )}
        </Card>
        {model && (
          <Card>
            <CardHeader title="Model" action={<LinkButton to={`/operations/twin?asset=${asset.id}`}>Show in digital twin</LinkButton>} />
            <View3D className="aspect-[4/3]" plan={
                <svg viewBox={`${-model.w} ${-model.d * 1.2} ${model.w * 2} ${model.d * 2.4}`} role="img" aria-label={`${model.label} from above`} className="aspect-[4/3] w-full rounded-panel bg-raised">
                  <rect x={-model.w / 2} y={-model.d / 2} width={model.w} height={model.d} rx={model.d / 10} fill={`var(${STATUS_TOKEN[model.status]})`} />
                </svg>
              } scene={(full) => <AssetScene object={model} full={full} />} />
          </Card>
        )}
        <Card>
          <CardHeader title="Related records" />
          <ul className="space-y-2 text-sm">
            {assignments.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 rounded-panel bg-raised px-3 py-2">
                <span>
                  <RecLink id={a.taskId} /> <span className="font-mono text-xs text-muted">{a.id}</span>
                </span>
                <Status status={a.state} />
              </li>
            ))}
            {alerts.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 rounded-panel bg-raised px-3 py-2">
                <RecLink id={a.id}>{a.title}</RecLink>
                <Status status={a.status} />
              </li>
            ))}
            {incidents.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 rounded-panel bg-raised px-3 py-2">
                <RecLink id={i.id} />
                <Status status={i.status} />
              </li>
            ))}
            {assignments.length + alerts.length + incidents.length === 0 && <li className="text-muted">No assignments, alerts or incidents.</li>}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <ReportFault module="M6" location={LOCATIONS[asset.locationId] ?? asset.locationId} assetId={asset.id} subject={`${asset.name} (${asset.id})`} />
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title={asset.type === 'GPU' ? 'Temperature & vibration' : condition.signals.map((s) => s.label).join(' & ')} action={<><SimTag /><Link to={`/assets/predictive?asset=${asset.id}`} className={buttonStyles({ size: 'sm' })}>Assessment</Link></>} />
          <ConditionTrend asset={asset} />
        </Card>
        <Card>
          <CardHeader title="Condition recommendation" />
          {recs.length === 0 ? (
            <p className="text-sm text-body">
              {conditionAdvice(state, asset) ? `${condition.failure} is likely, ${condition.life.toLowerCase()} left. ${condition.action}.` : 'Every signal is in its normal band. No action needed.'}
            </p>
          ) : (
            <div className="space-y-3">
              {recs.map((r) => (
                <RecommendationCard key={r.id} rec={r} accept={r.targetId.startsWith('AST-GPU') ? holdButton : undefined} />
              ))}
            </div>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Maintenance history" action={<Link to={`/assets/work-orders?q=${asset.id}`} className={buttonStyles({ size: 'sm' })}>Work orders</Link>} />
          {orders.length === 0 ? (
            <p className="text-sm text-muted">No work orders yet. Create the first one from the top of this page.</p>
          ) : (
            <ul className="space-y-2">
              {orders.map((w) => (
                <li key={w.id} className="rounded-panel bg-raised p-3 text-sm">
                  <p className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <RecLink id={w.id} /> {w.title}
                    </span>
                    <Status status={w.status} />
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {w.type}, opened {whenText(w.createdAt, state.clock)}
                    {w.downtimeMin ? `, ${w.downtimeMin} min downtime` : ''}
                    {orderCost(w) ? `, ${idr(orderCost(w))}` : ''}
                  </p>
                  {w.rootCause && <p className="mt-1 text-xs">Cause: {w.rootCause}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Preventive plan" action={<Link to="/assets/pm" className={buttonStyles({ size: 'sm' })}>All plans</Link>} />
            {plans.length === 0 ? (
              <p className="text-sm text-muted">
                No plan yet. <Link to="/data/pmPlans" className="font-medium text-accent-text hover:underline">Add one in the plan list</Link>
              </p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {plans.map((p) => (
                  <li key={p.id} className="rounded-panel bg-raised px-3 py-2">
                    <span className="flex items-center justify-between gap-2">
                      <RecLink id={p.id} className="font-sans text-sm">{p.title}</RecLink> <Status status={planStatus(state, p)} />
                    </span>
                    <span className="text-xs text-muted">
                      Next {dayText(nextDue(p))}, last {dayText(lastDone(p))}, every {p.intervalDays} days
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Linked devices" />
            {devices.length === 0 ? (
              <p className="text-sm text-muted">
                No device reports on this asset. <Link to="/devices" className="font-medium text-accent-text hover:underline">All devices</Link>
              </p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {devices.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 rounded-panel bg-raised px-3 py-2">
                    <RecLink id={d.id} className="min-w-0 truncate font-sans text-sm">{d.name}</RecLink> <Status status={d.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <AssetDocuments asset={asset} />
        </div>
      </div>
      <ReasonDialog
        open={holding}
        title={`Maintenance hold for ${asset.id}`}
        label="Reason for the hold"
        confirm="Approve hold"
        initial={asset.health === 'Warning' ? 'Temperature and vibration above demo threshold' : ''}
        onClose={() => setHolding(false)}
        onConfirm={(reason) => {
          if (act({ type: 'approveHold', assetId: asset.id, reason })) setHolding(false)
        }}
      >
        The asset becomes unavailable, its tasks are blocked and a work order opens. No equipment is controlled.
      </ReasonDialog>
    </>
  )
}
