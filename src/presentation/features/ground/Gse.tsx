import { Link } from 'react-router'
import { gseAvailability } from '@/domain/kpi'
import type { Asset } from '@/domain/model'
import { GSE_TRACK } from '@/domain/samples'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { percent, ratioText } from '@/lib/format'
import { Kpi, KpiRow, PageIntro, RecLink, Status } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { Meter } from '../../ui/Meter'
import {BackupButton } from './parts'

const ZONES = [
  { label: 'GSE park', x: 6, y: 40, w: 30, h: 16 },
  { label: 'Apron demo stands', x: 20, y: 22, w: 46, h: 14 },
  { label: 'Utility', x: 58, y: 4, w: 36, h: 14 },
  { label: 'Runway (generic)', x: 4, y: 2, w: 50, h: 6 },
]

function dotClass(a: Asset) {
  if (a.availability === 'MaintenanceHold' || a.availability === 'UnderMaintenance' || a.availability === 'OutOfService') return 'fill-danger'
  if (a.health === 'Warning') return 'fill-warning'
  return a.availability === 'Assigned' ? 'fill-accent' : 'fill-success'
}

export function Gse() {
  const { state } = useDemo()
  const [selected, setSelected] = useParam('asset')
  const gse = state.assets.filter((a) => a.category === 'GSE')
  const current = gse.find((a) => a.id === selected)
  const avail = gseAvailability(state)
  const assignmentsOf = (id: string) => state.assignments.filter((a) => a.assetId === id && a.state !== 'Replaced')
  const blockedTasks = current ? state.tasks.filter((t) => t.status === 'Blocked' && state.assignments.some((a) => a.taskId === t.id && a.assetId === current.id && a.state === 'AtRisk')) : []
  const workOrder = current ? [...state.workOrders].reverse().find((w) => w.assetId === current.id && w.status !== 'Closed') : undefined

  return (
    <>
      <PageIntro>Track ground equipment on a generic apron plan. Equipment on maintenance hold never counts as available.</PageIntro>
      <KpiRow>
        <Kpi label="GSE availability" value={ratioText(avail.num, avail.den)} sub={`${avail.num} of ${avail.den} units`} basis="Available or assigned, not held / registered GSE" to="/assets/registry" />
        <Kpi label="Assigned now" value={gse.filter((a) => a.availability === 'Assigned').length} basis="GSE with an approved assignment" to="/ground" />
        <Kpi label="On hold" value={gse.filter((a) => a.availability === 'MaintenanceHold' || a.availability === 'UnderMaintenance').length} tone={gse.some((a) => a.availability === 'MaintenanceHold') ? 'danger' : undefined} basis="Engineer-approved maintenance hold" to="/assets/work-orders" />
        <Kpi label="Average utilisation" value={percent(gse.reduce((s, a) => s + a.utilisation, 0) / Math.max(1, gse.length), { digits: 0 })} basis="Productive time / available time, synthetic telematics" to="/ground/performance" />
      </KpiRow>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Apron zone map" action={<span className="text-xs text-muted">Generic layout, not a facility plan · {wita(state.clock)} WITA</span>} />
          <svg viewBox="0 0 100 60" role="img" aria-label="Generic apron plan with GSE positions" className="w-full rounded-panel bg-raised">
            {ZONES.map((z) => (
              <g key={z.label}>
                <rect x={z.x} y={z.y} width={z.w} height={z.h} rx={1.5} className="fill-control stroke-line-strong" strokeWidth={0.2} />
                <text x={z.x + 1} y={z.y + 2.6} className="fill-subtle" fontSize={1.8}>
                  {z.label}
                </text>
              </g>
            ))}
            {gse.map((a) => {
              const track = GSE_TRACK[a.id] ?? []
              return <polyline key={`t-${a.id}`} points={track.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" className="stroke-subtle" strokeWidth={0.3} strokeDasharray="0.8 0.6" />
            })}
            {gse.map((a) => (
              <g key={a.id} role="button" tabIndex={0} aria-label={`${a.name}, ${a.availability}`} className="cursor-pointer outline-none" onClick={() => setSelected(a.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelected(a.id)}>
                <circle cx={a.pos.x} cy={a.pos.y} r={selected === a.id ? 2.2 : 1.6} className={dotClass(a)} stroke="var(--color-card)" strokeWidth={0.5} />
                <text x={a.pos.x + 2.4} y={a.pos.y + 0.6} fontSize={1.8} className="fill-fg">
                  {a.id.replace('AST-', '')}
                </text>
              </g>
            ))}
          </svg>
          <p className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
            <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-success" /> Available</span>
            <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-accent" /> Assigned</span>
            <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-warning" /> Condition warning</span>
            <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-danger" /> On hold</span>
          </p>
        </Card>
        <Card>
          <CardHeader title={current ? current.name : 'Pick a unit'} />
          {!current ? (
            <p className="text-sm text-muted">Click a dot on the map or a card below.</p>
          ) : (
            <div className="space-y-3 text-sm">
              <p className="flex flex-wrap gap-2">
                <Status status={current.availability} />
                <Status status={current.health} />
              </p>
              {current.holdReason && <p className="rounded-xl bg-danger-soft px-3 py-2 text-xs text-danger">Engineer hold: {current.holdReason}</p>}
              {blockedTasks.map((t) => (
                <div key={t.id} className="rounded-xl bg-raised p-3">
                  <p className="text-xs text-muted">
                    <RecLink id={t.id} /> is blocked by this hold.
                  </p>
                  <div className="mt-2">
                    <BackupButton task={t} />
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <Link to={`/assets/${current.id}`} className={buttonStyles({ variant: 'soft', size: 'sm' })}>
                  Open asset
                </Link>
                {workOrder && (
                  <Link to={`/assets/work-orders?id=${workOrder.id}`} className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
                    {workOrder.id} · {workOrder.status}
                  </Link>
                )}
              </div>
              <ul className="space-y-1 text-xs text-muted">
                {assignmentsOf(current.id).map((a) => (
                  <li key={a.id}>
                    <span className="font-mono">{a.id}</span> on <RecLink id={a.taskId} /> · {a.state}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {gse.map((a) => {
          const live = assignmentsOf(a.id).find((x) => x.state === 'Approved' || x.state === 'AtRisk')
          return (
            <button key={a.id} type="button" onClick={() => setSelected(a.id)} aria-pressed={selected === a.id} className={cn('rounded-card border bg-card p-4 text-left shadow-card transition-transform hover:-translate-y-1', selected === a.id ? 'border-accent' : 'border-line')}>
              <span className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-muted">{a.id}</span>
                <Status status={a.availability} />
              </span>
              <span className="mt-2 block font-medium">{a.name}</span>
              <span className="mt-1 block text-xs text-muted">
                Health {a.healthScore}/100 · battery {a.battery ?? '—'}% · {live ? `on ${live.taskId}` : 'no assignment'}
              </span>
              <Meter value={a.utilisation} label={`${a.id} utilisation`} tone={a.availability === 'MaintenanceHold' ? 'accent' : 'fg'} className="mt-3" />
              <span className="mt-1 block text-[11px] text-muted tabular">Utilisation {percent(a.utilisation, { digits: 0 })}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}
