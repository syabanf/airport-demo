import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { FileText, Lock, ShieldAlert } from 'lucide-react'
import type { Asset, DemoState } from '@/domain/model'
import { wita } from '@/domain/time'
import { percent } from '@/lib/format'
import { PageIntro, ReasonDialog, RecLink, RecommendationCard, SimTag, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { FactGrid } from '../../ui/Headline'
import { EmptyState } from '../../ui/States'
import { GpuTrend } from './GpuTrend'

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
  const orders = state.workOrders.filter((w) => w.assetId === asset.id)
  const gate = release(state, asset)
  const holdButton = (
    <Button size="sm" variant="accent" onClick={() => setHolding(true)}>
      <ShieldAlert aria-hidden className="size-3.5" /> Approve maintenance hold
    </Button>
  )

  return (
    <>
      <PageIntro
        action={
          asset.readOnly ? undefined : held(asset) ? (
            <Button variant="solid" disabled={!gate.ok} title={gate.note} onClick={() => act({ type: 'releaseAsset', assetId: asset.id }, `${asset.id} returned to service`)}>
              Release to service
            </Button>
          ) : (
            <Button variant="soft" onClick={() => setHolding(true)}>
              Place on hold
            </Button>
          )
        }
      >
        Condition, availability and maintenance for one asset. Health score is illustrative; availability changes only by an engineer's decision.
      </PageIntro>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={asset.name} action={<><Status status={asset.availability} /><Status status={asset.health} /></>} />
          <FactGrid
            facts={[
              ['Asset id', <span key="id" className="font-mono text-xs">{asset.id}</span>],
              ['Type', `${asset.type} · ${asset.category}`],
              ['System', asset.system],
              ['Location', <span key="loc" className="font-mono text-xs">{asset.locationId}</span>],
              ['Criticality', asset.criticality],
              ['OEM', asset.oem],
              ['Commissioned', asset.commissioned],
              ['Utilisation', percent(asset.utilisation, { digits: 0 })],
              ['Health score', `${asset.healthScore}/100 (illustrative)`],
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
          <Link to="/operations/twin" className={buttonStyles({ size: 'sm', className: 'mt-3' })}>
            Show in digital twin
          </Link>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Temperature & vibration" action={<SimTag />} />
          <GpuTrend assetId={asset.id} />
        </Card>
        <Card>
          <CardHeader title="Condition recommendation" />
          {recs.length === 0 ? (
            <p className="text-sm text-muted">No recommendation for this asset.</p>
          ) : (
            <div className="space-y-3">
              {recs.map((r) => (
                <RecommendationCard key={r.id} rec={r} accept={r.targetId.startsWith('AST-GPU') ? holdButton : undefined} />
              ))}
            </div>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Maintenance history" action={<Link to="/assets/work-orders" className={buttonStyles({ size: 'sm' })}>Work orders</Link>} />
          {orders.length === 0 ? (
            <p className="text-sm text-muted">No work orders yet.</p>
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
                    {w.type} · {w.history.map((h) => `${wita(h.at)} ${h.text}`).join(' · ')}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Documents" />
          <ul className="space-y-2 text-sm text-muted">
            {['OEM manual', 'Commissioning sheet', 'Warranty certificate'].map((d) => (
              <li key={d} className="flex items-center gap-2 rounded-panel bg-raised px-3 py-2">
                <FileText aria-hidden className="size-4" /> {d} <span className="ml-auto text-xs">Placeholder</span>
              </li>
            ))}
          </ul>
        </Card>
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
