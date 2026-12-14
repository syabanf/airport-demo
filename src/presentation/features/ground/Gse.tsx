import { Link } from 'react-router'
import { ClipboardPlus, MapPin, Undo2 } from 'lucide-react'
import { batteryOf, returning, unitFix, type UnitFix } from '@/domain/gse'
import { gseAvailability } from '@/domain/kpi'
import type { Asset } from '@/domain/model'
import { wita } from '@/domain/time'
import { liveAssignment } from '@/domain/workforce'
import { cn } from '@/lib/cn'
import { percent, ratioText } from '@/lib/format'
import { Kpi, KpiRow, PageIntro, RecLink, RoleHint, SimTag, Status } from '../../business/parts'
import { ReportFault } from '../../business/ReportFault'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { Meter } from '../../ui/Meter'
import { menuItem, Popover } from '../../ui/Popover'
import { GseMap } from './GseMap'
import { BackupButton, canPlan, staffName, windowText } from './parts'

const ZONE_TEXT: Record<UnitFix['zone'], string> = { yard: 'In the GSE yard', apron: 'On the apron', outside: 'Outside the geofence' }

/** Tasks that can take this unit: the type fits and nobody works on them yet. */
function AssignToTask({ unit }: { unit: Asset }) {
  const { state } = useDemo()
  const { act } = useAct()
  const tasks = state.tasks.filter((t) => canPlan(t) && (!t.assetType || t.assetType === unit.type) && liveAssignment(state, t.id)?.assetId !== unit.id)
  return (
    <Popover
      width="w-72"
      align="left"
      trigger={(props) => (
        <Button {...props} size="sm" variant="solid" disabled={unit.availability !== 'Available'} title={unit.availability === 'Available' ? undefined : 'Only an available unit can take a task'}>
          <ClipboardPlus aria-hidden className="size-3.5" /> Assign to task
        </Button>
      )}
    >
      {(close) =>
        tasks.length ? (
          tasks.map((t) => (
            <button
              key={t.id}
              type="button"
              className={menuItem}
              onClick={() => {
                close()
                act({ type: 'assignTask', taskId: t.id, assetId: unit.id }, `${unit.id} set for ${t.id}`)
              }}
            >
              <span>
                <span className="block font-medium text-fg">{t.name}</span>
                <span className="block text-xs text-muted">
                  {t.id} · {windowText(t)} · {staffName(state, liveAssignment(state, t.id)?.staffId)}
                </span>
              </span>
            </button>
          ))
        ) : (
          <p className="p-3 text-sm text-body">
            No open task needs a {unit.type}.{' '}
            <Link to="/ground" className="font-medium text-accent-text underline">
              Add one in Dispatch
            </Link>
          </p>
        )
      }
    </Popover>
  )
}

function UnitPanel({ unit }: { unit: Asset }) {
  const { state } = useDemo()
  const { act, actAs } = useAct()
  const fix = unitFix(state, unit)
  const move = returning(state, unit.id)
  const battery = batteryOf(state, unit)
  const history = state.assignments.filter((a) => a.assetId === unit.id).toReversed()
  const blocked = state.tasks.filter((t) => t.status === 'Blocked' && liveAssignment(state, t.id)?.assetId === unit.id)
  const workOrder = state.workOrders.findLast((w) => w.assetId === unit.id && w.status !== 'Closed')
  const facts = [
    ['Last fix', `${wita(fix.at)} WITA, ${fix.source}`],
    ['Place', move ? `Returns to the yard, there at ${wita(move.arriveAt)}` : ZONE_TEXT[fix.zone]],
    ['Battery', battery === undefined ? 'No battery' : `${battery}%`],
    ['Tracker', fix.tracker ? <RecLink key="d" id={fix.tracker.id} /> : 'None, staff scan the tag'],
  ] as const
  return (
    <div className="space-y-4 text-sm">
      <p className="flex flex-wrap gap-2">
        <Status status={unit.availability} />
        <Status status={unit.health} />
        {fix.zone === 'outside' && <Tag tone="danger">Outside the geofence</Tag>}
      </p>
      {unit.holdReason && <p className="rounded-panel bg-danger-soft px-3 py-2 text-xs text-danger">Engineer hold: {unit.holdReason}</p>}
      {fix.tracker && !fix.live && <p className="rounded-panel bg-warning-soft px-3 py-2 text-xs text-warning">The tracker is silent. The map shows the last position.</p>}
      <dl className="grid grid-cols-2 gap-3">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt className="text-xs text-muted">{name}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {blocked.map((t) => (
        <div key={t.id} className="rounded-panel bg-raised p-3">
          <p className="mb-2 text-xs text-muted">
            <RecLink id={t.id} /> is blocked: {t.blockedReason}
          </p>
          <BackupButton task={t} />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <AssignToTask unit={unit} />
        <Button size="sm" disabled={fix.zone === 'yard' || !!move} title={fix.zone === 'yard' ? 'The unit is in the yard' : undefined} onClick={() => act({ type: 'callToYard', assetId: unit.id }, `${unit.id} called back`)}>
          <Undo2 aria-hidden className="size-3.5" /> Call back to yard
        </Button>
        <ReportFault module="M5" location="Apron" assetId={unit.id} subject={`${unit.name} (${unit.id})`} />
        <RoleHint role="supervisor" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Link to={`/assets/${unit.id}`} className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
          Open asset
        </Link>
        {workOrder && (
          <Link to={`/assets/work-orders/${workOrder.id}`} className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
            {workOrder.id}
          </Link>
        )}
        {fix.tracker && fix.zone !== 'outside' && (
          <Button size="sm" variant="ghost" onClick={() => actAs('system', { type: 'strayUnit', assetId: unit.id }, `${unit.id} left the geofence`)}>
            Let it leave the geofence <SimTag />
          </Button>
        )}
      </div>
      {history.length > 0 && (
        <ul className="space-y-1 border-t border-line pt-3 text-xs text-muted">
          {history.map((a) => (
            <li key={a.id} className="flex justify-between gap-2">
              <RecLink id={a.taskId} /> {staffName(state, a.staffId)} <span>{a.state === 'AtRisk' ? 'At risk' : a.state}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function Gse() {
  const { state } = useDemo()
  const [selected, setSelected] = useParam('asset')
  const gse = state.assets.filter((a) => a.category === 'GSE')
  const current = gse.find((a) => a.id === selected)
  const avail = gseAvailability(state)
  const outside = gse.filter((a) => unitFix(state, a).zone === 'outside').length
  return (
    <>
      <PageIntro>Every unit on a generic apron plan. Positions follow the demo clock, and a unit on maintenance hold never counts as available.</PageIntro>
      <KpiRow>
        <Kpi label="GSE availability" value={ratioText(avail.num, avail.den)} sub={`${avail.num} of ${avail.den} units`} basis="Available or assigned, not held / registered GSE" to="/assets/registry" />
        <Kpi label="Assigned now" value={gse.filter((a) => a.availability === 'Assigned').length} basis="GSE with an approved assignment" to="/ground" />
        <Kpi label="On hold" value={gse.filter((a) => a.availability === 'MaintenanceHold' || a.availability === 'UnderMaintenance').length} tone={gse.some((a) => a.availability === 'MaintenanceHold') ? 'danger' : undefined} basis="Held or under maintenance by the engineers" to="/assets/work-orders" />
        <Kpi label="Outside the geofence" value={outside} tone={outside ? 'danger' : undefined} sub={outside ? 'call it back' : 'all units inside'} basis="Units with a last position off the apron and the yard" to="/ground/gse" />
      </KpiRow>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Apron zone map" action={<span className="text-xs text-muted">Generic layout · {wita(state.clock)} WITA</span>} />
          <GseMap units={gse} selected={selected} onPick={setSelected} />
        </Card>
        <Card className="self-start">
          <CardHeader title={current?.name ?? 'Pick a unit'} action={current && <span className="font-mono text-xs text-muted">{current.id}</span>} />
          {current ? <UnitPanel key={current.id} unit={current} /> : <p className="text-sm text-muted">Click a dot on the map or a card below.</p>}
        </Card>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {gse.map((a) => {
          const fix = unitFix(state, a)
          const task = state.tasks.find((t) => t.status !== 'Verified' && t.status !== 'Cancelled' && liveAssignment(state, t.id)?.assetId === a.id)
          const battery = batteryOf(state, a)
          return (
            <button key={a.id} type="button" onClick={() => setSelected(a.id)} aria-pressed={selected === a.id} className={cn('min-w-0 cursor-pointer rounded-card border bg-card p-4 text-left shadow-card transition-transform hover:-translate-y-1', selected === a.id ? 'border-accent' : 'border-line')}>
              <span className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-xs text-muted">{a.id}</span>
                <Status status={a.availability} />
              </span>
              <span className="mt-2 block font-medium">{a.name}</span>
              <span className={cn('mt-1 flex items-center gap-1 text-xs', fix.zone === 'outside' ? 'text-danger' : 'text-muted')}>
                <MapPin aria-hidden className="size-3.5" /> {ZONE_TEXT[fix.zone]} · {wita(fix.at)}
              </span>
              <span className="mt-1 block text-xs text-muted">
                {battery !== undefined && `Battery ${battery}% · `}
                {task ? `on ${task.id}` : 'no task'}
              </span>
              <Meter value={a.utilisation} label={`${a.id} utilisation`} className="mt-3" />
              <span className="mt-1 block text-[11px] text-muted tabular">Utilisation {percent(a.utilisation, { digits: 0 })}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}
