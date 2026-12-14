import { useState } from 'react'
import { Link } from 'react-router'
import { Check, ExternalLink, Sparkles, X } from 'lucide-react'
import { item } from '@/domain/catalogue'
import { taskReadiness } from '@/domain/kpi'
import type { DemoState, Proposal, Task, TaskStatus } from '@/domain/model'
import { at, diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { ratioText } from '@/lib/format'
import { Kpi, KpiRow, LinkButton, PageIntro, ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'
import {BackupButton, liveAssignment, ReassignPicker, staffName } from './parts'

const KIND_LABEL: Record<Proposal['kind'], string> = {
  assignment: 'Assignment plan',
  'task-reschedule': 'Task reschedule',
  'trip-reschedule': 'Pickup change',
  'backup-asset': 'Backup equipment',
}

function ProposalPanel({ proposal }: { proposal: Proposal }) {
  const { state, role } = useDemo()
  const { act } = useAct()
  const [rejecting, setRejecting] = useState(false)
  const owner = proposal.kind === 'trip-reschedule' ? 'dispatcher' : 'supervisor'
  const canDecide = role === owner
  const conflicts = proposal.items.filter((i) => i.conflict).length
  return (
    <div className="rounded-panel border border-line-strong bg-raised p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-muted">{proposal.id}</span>
        <span className="text-sm font-semibold">{KIND_LABEL[proposal.kind]}</span>
        {conflicts > 0 ? <Tag tone="danger">{conflicts} conflict{conflicts > 1 ? 's' : ''}</Tag> : <Tag tone="success">No conflicts</Tag>}
      </div>
      <p className="mt-1 flex items-start gap-1.5 text-xs text-muted">
        <Sparkles aria-hidden className="mt-0.5 size-3 shrink-0" /> {proposal.reason}. Rule-based check, not an optimiser.
      </p>
      <ul className="mt-3 space-y-1.5">
        {proposal.items.map((i) => {
          const task = state.tasks.find((t) => t.id === i.targetId)
          return (
            <li key={i.targetId} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-card px-3 py-2 text-sm">
              <RecLink id={i.targetId} />
              <span className="min-w-0 flex-1 truncate text-body">{task?.name ?? 'Trip'}</span>
              {i.staffId && <span className="text-xs text-muted">{staffName(state, i.staffId)}</span>}
              {i.assetId && <RecLink id={i.assetId} />}
              {i.newStart && task && (
                <span className="font-mono text-xs tabular">
                  {wita(task.startAt)} → <span className="font-semibold text-fg">{wita(i.newStart)}</span>
                </span>
              )}
              {i.conflict && <span className="w-full text-xs text-danger">{i.conflict}</span>}
            </li>
          )
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="solid"
          disabled={!canDecide || conflicts > 0}
          title={!canDecide ? `Only the ${owner === 'supervisor' ? 'ground supervisor' : 'mobility dispatcher'} decides this` : conflicts ? 'Resolve conflicts first' : undefined}
          onClick={() => act({ type: 'approveProposal', proposalId: proposal.id }, `${proposal.id} approved`)}
        >
          <Check aria-hidden className="size-3.5" /> Approve
        </Button>
        <Button size="sm" variant="ghost" disabled={!canDecide} onClick={() => setRejecting(true)}>
          <X aria-hidden className="size-3.5" /> Reject
        </Button>
        {!canDecide && <span className="text-xs text-muted">Switch to {owner === 'supervisor' ? 'Ground supervisor' : 'Mobility dispatcher'} to decide.</span>}
      </div>
      <ReasonDialog
        open={rejecting}
        title={`Reject ${proposal.id}`}
        label="Why reject it?"
        confirm="Reject"
        onClose={() => setRejecting(false)}
        onConfirm={(reason) => {
          if (act({ type: 'rejectProposal', proposalId: proposal.id, reason }, `${proposal.id} rejected`)) setRejecting(false)
        }}
      />
    </div>
  )
}

const GRID_START = at('09:30')
const GRID_MIN = 120
const TICKS = ['09:30', '10:00', '10:30', '11:00', '11:30']

function pos(start: string, end: string) {
  const left = Math.max(0, diffMin(start, GRID_START))
  const right = Math.min(GRID_MIN, diffMin(end, GRID_START))
  if (right <= 0 || left >= GRID_MIN) return null
  return { left: `${(left / GRID_MIN) * 100}%`, width: `${((right - left) / GRID_MIN) * 100}%` }
}

function Bar({ task, label, hold }: { task: Task; label: string; hold?: boolean }) {
  const p = pos(task.startAt, task.endAt)
  if (!p) return null
  const tone = hold || task.status === 'Blocked' ? 'bg-danger-soft text-danger ring-1 ring-danger/40' : task.status === 'Verified' ? 'bg-success-soft text-success' : 'bg-info-soft text-info-text'
  return (
    <Link to={`?task=${task.id}`} title={`${task.id} ${task.name} ${wita(task.startAt)}–${wita(task.endAt)}`} style={p} className={cn('absolute top-1 bottom-1 flex items-center overflow-hidden rounded-lg px-2 text-[11px] font-medium whitespace-nowrap', tone)}>
      {hold ? 'HOLD · ' : ''}
      {label}
    </Link>
  )
}

function TimeGrid({ s }: { s: DemoState }) {
  const by = (fn: (t: Task) => boolean) => s.tasks.filter((t) => t.status !== 'Cancelled' && fn(t))
  const gpuTasks = (assetId: string) => s.tasks.filter((t) => s.assignments.some((a) => a.taskId === t.id && a.assetId === assetId && a.state !== 'Replaced'))
  const held = (id: string) => s.assets.find((a) => a.id === id)?.availability === 'MaintenanceHold'
  const rows: Array<{ label: string; tasks: Task[]; hold?: boolean }> = [
    { label: 'Ground team', tasks: by((t) => t.requiredSkill === 'ground') },
    { label: 'GPU-001', tasks: gpuTasks('AST-GPU-001'), hold: held('AST-GPU-001') },
    { label: 'GPU-002', tasks: gpuTasks('AST-GPU-002'), hold: held('AST-GPU-002') },
    { label: 'Lounge', tasks: by((t) => ['SVC-LNG', 'SVC-VLT'].includes(s.lines.find((l) => l.id === t.lineId)?.serviceCode ?? '')) },
    { label: 'Mobility', tasks: by((t) => !!t.mirrorsTripId) },
  ]
  const now = diffMin(s.clock, GRID_START)
  return (
    <div className="-mx-5 overflow-x-auto px-5" role="region" aria-label="Task time grid" tabIndex={0}>
      <div className="min-w-[560px]">
        <div className="ml-24 flex justify-between pb-1 font-mono text-[11px] text-muted">
          {TICKS.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <div className="relative space-y-1.5">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center gap-2">
              <span className="w-22 shrink-0 text-xs font-medium text-muted">
                {r.label}
                {r.hold && <span className="ml-1 text-danger">· hold</span>}
              </span>
              <div className="relative h-8 flex-1 rounded-lg bg-raised">
                {r.tasks.map((t) => (
                  <Bar key={t.id} task={t} label={`${t.id} ${t.name}`} hold={r.hold && t.status === 'Blocked'} />
                ))}
                {r.tasks.length === 0 && r.hold && <span className="absolute inset-y-1 left-1 rounded-lg bg-danger-soft px-2 text-[11px] leading-6 font-medium text-danger">HOLD</span>}
              </div>
            </div>
          ))}
          {now >= 0 && now <= GRID_MIN && <span aria-hidden className="pointer-events-none absolute top-0 bottom-0 w-px bg-accent" style={{ left: `calc(6rem + (100% - 6rem) * ${now / GRID_MIN})` }} />}
        </div>
      </div>
    </div>
  )
}

const COLUMNS: Array<{ key: string; label: string; match: TaskStatus[] }> = [
  { key: 'unassigned', label: 'Unassigned', match: ['Unassigned'] },
  { key: 'scheduled', label: 'Scheduled', match: ['Scheduled', 'Blocked'] },
  { key: 'progress', label: 'In progress', match: ['InProgress'] },
  { key: 'submitted', label: 'Submitted', match: ['Submitted'] },
  { key: 'verified', label: 'Verified', match: ['Verified'] },
]

function TaskCard({ task, highlight }: { task: Task; highlight: boolean }) {
  const { state, role } = useDemo()
  const { act } = useAct()
  const [returning, setReturning] = useState(false)
  const line = state.lines.find((l) => l.id === task.lineId)
  const verifier = line ? item(line.serviceCode).verifierRole : 'supervisor'
  const a = liveAssignment(state, task.id)
  return (
    <li id={task.id} className={cn('rounded-panel border bg-card p-3 text-sm', highlight ? 'border-accent shadow-card' : 'border-line')}>
      <div className="flex items-center justify-between gap-2">
        <RecLink id={task.id} />
        <Status status={task.status} />
      </div>
      <p className="mt-1.5 font-medium">{task.name}</p>
      <p className="mt-0.5 text-xs text-muted tabular">
        {wita(task.startAt)}–{wita(task.endAt)} · {staffName(state, a?.staffId)}
        {a?.assetId && <> · {a.assetId.replace('AST-', '')}</>}
      </p>
      {task.blockedReason && <p className="mt-1.5 rounded-lg bg-danger-soft px-2 py-1 text-xs text-danger">{task.blockedReason}</p>}
      {task.returnReason && task.status === 'InProgress' && <p className="mt-1.5 rounded-lg bg-warning-soft px-2 py-1 text-xs text-warning">Returned: {task.returnReason}</p>}
      {task.notes && <p className="mt-1.5 text-xs text-warning">{task.notes}</p>}
      {task.mirrorsTripId && <p className="mt-1.5 text-xs text-muted">Follows <RecLink id={task.mirrorsTripId} /> in Mobility.</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <BackupButton task={task} />
        {task.status === 'Submitted' && !task.mirrorsTripId && (
          <>
            <Button size="sm" variant="solid" disabled={role !== verifier} title={role !== verifier ? `Only the ${verifier} verifies this task` : undefined} onClick={() => act({ type: 'verifyTask', taskId: task.id }, `${task.id} verified`)}>
              Verify
            </Button>
            <Button size="sm" variant="ghost" disabled={role !== verifier} onClick={() => setReturning(true)}>
              Return
            </Button>
          </>
        )}
        <ReassignPicker task={task} />
        {!task.mirrorsTripId && (task.status === 'Scheduled' || task.status === 'InProgress') && (
          <Link to={`/staff/tasks/${task.id}`} className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
            <ExternalLink aria-hidden className="size-3.5" /> Staff app
          </Link>
        )}
      </div>
      <ReasonDialog
        open={returning}
        title={`Return ${task.id} for correction`}
        label="What is missing?"
        confirm="Return task"
        onClose={() => setReturning(false)}
        onConfirm={(reason) => {
          if (act({ type: 'returnTask', taskId: task.id, reason }, `${task.id} returned`)) setReturning(false)
        }}
      />
    </li>
  )
}

export function Dispatch() {
  const { state } = useDemo()
  const { act } = useAct()
  const [selected] = useParam('task')
  const tasks = state.tasks.filter((t) => t.status !== 'Cancelled')
  const proposals = state.proposals.filter((p) => p.status === 'Pending' && p.kind !== 'trip-reschedule')
  const conflicts = tasks.filter((t) => t.status === 'Blocked').length + proposals.reduce((n, p) => n + p.items.filter((i) => i.conflict).length, 0)
  const ready = taskReadiness(state)
  const verified = tasks.filter((t) => t.status === 'Verified').length
  const hasUnassigned = tasks.some((t) => t.status === 'Unassigned' && !t.mirrorsTripId)

  return (
    <>
      <PageIntro
        action={
          <>
            <RoleHint role="supervisor" />
            <Button variant="accent" disabled={!hasUnassigned} title={hasUnassigned ? undefined : 'No unassigned tasks'} onClick={() => act({ type: 'generatePlan' }, 'Assignment plan generated')}>
              Generate plan
            </Button>
            {proposals.length > 0 && (
              <a href="#proposals" className={buttonStyles({ variant: 'card' })}>
                Review & approve ({proposals.length})
              </a>
            )}
          </>
        }
      >
        Confirmed services become tasks. Plan people and equipment, approve, then verify the work staff submit.
      </PageIntro>
      <KpiRow>
        <Kpi label="Required tasks" value={tasks.length} basis="Tasks from confirmed, not cancelled service lines" to="/ground" />
        <Kpi label="Assigned and ready" value={ratioText(ready.num, ready.den)} sub={`${ready.num} of ${ready.den}`} basis="Required tasks with an approved, unblocked resource / required tasks" to="/ground/roster" />
        <Kpi label="Resource conflicts" value={conflicts} tone={conflicts ? 'danger' : undefined} basis="Blocked tasks plus conflicts in pending proposals" to="/ground/gse" />
        <Kpi label="Verified" value={verified} sub={`of ${tasks.length} tasks`} basis="Tasks a supervisor or concierge lead verified" to="/ground/performance" />
      </KpiRow>

      {tasks.length === 0 ? (
        <Card>
          <EmptyState title="No tasks yet" action={<LinkButton to="/passengers/JRN-001" variant="solid">Open JRN-001</LinkButton>}>
            Confirm a service order on JRN-001 first. Its five services become tasks here.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="Flight DEMO-101 timeline" action={<span className="text-xs text-muted">Red line: demo clock {wita(state.clock)} WITA</span>} />
            <TimeGrid s={state} />
          </Card>
          <Card id="proposals">
            <CardHeader title="Waiting for decision" />
            {proposals.length === 0 ? <p className="text-sm text-muted">No pending plans. Generate a plan or wait for an ETA change.</p> : <div className="space-y-3">{proposals.map((p) => <ProposalPanel key={p.id} proposal={p} />)}</div>}
          </Card>
        </div>
      )}

      {tasks.length > 0 && (
        <Card className="mt-4">
          <CardHeader title="Task board" action={<span className="text-xs text-muted">Moves only through valid commands</span>} />
          <div className="-mx-5 overflow-x-auto px-5" role="region" aria-label="Task board" tabIndex={0}>
            <div className="grid min-w-[900px] grid-cols-5 gap-3">
              {COLUMNS.map((col) => {
                const items = tasks.filter((t) => col.match.includes(t.status))
                return (
                  <section key={col.key} aria-label={col.label} className="min-w-0 rounded-panel bg-raised p-2">
                    <p className="flex items-center justify-between px-1 pb-2 text-xs font-semibold text-muted">
                      {col.label} <span className="tabular">{items.length}</span>
                    </p>
                    <ul className="space-y-2">
                      {items.map((t) => (
                        <TaskCard key={t.id} task={t} highlight={selected === t.id} />
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>
          </div>
        </Card>
      )}
    </>
  )
}
