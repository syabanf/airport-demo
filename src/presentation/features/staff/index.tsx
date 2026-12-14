import { Link, useParams } from 'react-router'
import { Camera, Check, ChevronRight, CloudOff, RefreshCw, Wifi } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import type { Task } from '@/domain/model'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { EmptyState } from '../../ui/States'
import { PhoneCard, Screen } from '../phone'

/** Ground staff see ground tasks; the concierge sees concierge tasks. Trip tasks belong to the driver's own app. */
function useMyTasks() {
  const { state, role } = useDemo()
  const skill = role === 'concierge' ? 'concierge' : 'ground'
  const tasks = state.tasks.filter((t) => t.requiredSkill === skill && t.status !== 'Cancelled').sort((a, b) => a.startAt.localeCompare(b.startAt))
  return { state, role, tasks }
}

function SyncChip() {
  const { state } = useDemo()
  const offline = state.feeds.find((f) => f.id === 'staffNetwork')?.status === 'offline'
  const queued = state.offlineQueue.length
  return (
    <Link to="/staff/sync" className={cn('inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold', offline ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success')}>
      {offline ? <CloudOff aria-hidden className="size-3.5" /> : <Wifi aria-hidden className="size-3.5" />}
      {offline ? `Offline${queued ? ` · ${queued} queued` : ''}` : queued ? `${queued} to sync` : 'Synced'}
    </Link>
  )
}

function assigneeOf(state: ReturnType<typeof useDemo>['state'], task: Task) {
  const a = state.assignments.find((x) => x.taskId === task.id && (x.state === 'Approved' || x.state === 'AtRisk'))
  return {
    staff: state.staff.find((s) => s.id === a?.staffId),
    asset: state.assets.find((s) => s.id === a?.assetId),
  }
}

export function StaffHome() {
  const { state, role, tasks } = useMyTasks()
  const open = tasks.filter((t) => t.status !== 'Verified')
  return (
    <Screen title="My tasks" kicker={`${ROLES[role].person} · ${wita(state.clock)} WITA`} actions={<SyncChip />}>
      <PhoneCard className="flex items-center justify-between">
        <span>
          <span className="block text-xs text-muted">Shift</span>
          <span className="text-sm font-semibold">06:00–14:00 WITA</span>
        </span>
        <span className="text-right">
          <span className="block text-xs text-muted">Open</span>
          <span className="text-[28px] leading-none font-semibold tabular">{open.length}</span>
        </span>
      </PhoneCard>
      {tasks.length === 0 ? (
        <EmptyState title="No tasks yet">Tasks appear once the supervisor approves the plan for a confirmed order.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {tasks.map((t) => {
            const { staff, asset } = assigneeOf(state, t)
            return (
              <li key={t.id}>
                <Link to={`/staff/tasks/${t.id}`} className={cn('flex items-center gap-3 rounded-[22px] bg-card p-4 shadow-card', t.status === 'Blocked' && 'ring-2 ring-danger')}>
                  <span className="w-14 shrink-0 text-center">
                    <span className="block text-lg leading-none font-semibold tabular">{wita(t.startAt)}</span>
                    <span className="text-[11px] text-muted">to {wita(t.endAt)}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{t.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {t.id} · {staff?.name ?? 'Unassigned'}
                      {asset ? ` · ${asset.id}` : ''}
                    </span>
                    <Status status={t.status} className="mt-1.5" />
                  </span>
                  <ChevronRight aria-hidden className="size-4 text-muted" />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Screen>
  )
}

export function StaffTask() {
  const { taskId = '' } = useParams()
  const { state } = useDemo()
  const { act } = useAct()
  const task = state.tasks.find((t) => t.id === taskId)
  if (!task) {
    return (
      <Screen title="Task" back="/staff">
        <EmptyState title="This task does not exist" action={<Link to="/staff" className={buttonStyles({ variant: 'solid', size: 'sm' })}>Back to my tasks</Link>} />
      </Screen>
    )
  }
  const { staff, asset } = assigneeOf(state, task)
  const offline = state.feeds.find((f) => f.id === 'staffNetwork')?.status === 'offline'
  const allTicked = task.checklist.every((i) => i.done)
  return (
    <Screen title={task.name} kicker={task.id} band={task.status === 'Blocked' ? 'red' : 'blue'} back="/staff">
      <PhoneCard>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted">Window</dt>
            <dd className="font-semibold tabular">
              {wita(task.startAt)}–{wita(task.endAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Status</dt>
            <dd>
              <Status status={task.status} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Assigned</dt>
            <dd>{staff?.name ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Equipment</dt>
            <dd>{asset ? `${asset.id}` : 'None needed'}</dd>
          </div>
        </dl>
        {task.blockedReason && <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-xs text-danger">Blocked: {task.blockedReason}. Wait for the supervisor to assign backup equipment.</p>}
        {task.returnReason && task.status === 'InProgress' && <p className="mt-3 rounded-xl bg-warning-soft px-3 py-2 text-xs text-warning">Returned: {task.returnReason}</p>}
        {task.notes && <p className="mt-3 rounded-xl bg-warning-soft px-3 py-2 text-xs text-warning">{task.notes}</p>}
      </PhoneCard>

      {task.mirrorsTripId ? (
        <PhoneCard>
          <p className="text-sm">This task follows trip {task.mirrorsTripId}. The driver and dispatcher record it in Mobility.</p>
        </PhoneCard>
      ) : (
        <>
          {task.status === 'Scheduled' && (
            <Button variant="accent" className="w-full" onClick={() => act({ type: 'startTask', taskId: task.id }, `${task.id} started`)}>
              Start task
            </Button>
          )}
          <PhoneCard>
            <p className="mb-2 text-sm font-semibold">Checklist</p>
            <ul className="space-y-2">
              {task.checklist.map((c, i) => (
                <li key={c.label}>
                  <button
                    type="button"
                    disabled={task.status !== 'InProgress'}
                    aria-pressed={c.done}
                    onClick={() => act({ type: 'toggleChecklist', taskId: task.id, index: i }, c.done ? 'Unticked' : 'Ticked')}
                    className="flex w-full items-center gap-3 rounded-xl bg-raised px-3 py-3 text-left text-sm disabled:opacity-60"
                  >
                    <span className={cn('grid size-6 place-items-center rounded-full border', c.done ? 'border-transparent bg-success text-white' : 'border-line-strong')}>{c.done && <Check aria-hidden className="size-3.5" />}</span>
                    {c.label}
                  </button>
                </li>
              ))}
            </ul>
            {task.status !== 'InProgress' && task.status !== 'Submitted' && task.status !== 'Verified' && <p className="mt-2 text-xs text-muted">Start the task to tick items.</p>}
          </PhoneCard>
          <PhoneCard className="flex items-center gap-3">
            <Camera aria-hidden className="size-5 text-muted" />
            <p className="text-xs text-muted">Photo evidence is a placeholder in this demo. Nothing is captured or uploaded.</p>
          </PhoneCard>
          {task.status === 'InProgress' && (
            <Button variant="solid" className="w-full" disabled={!allTicked} title={allTicked ? undefined : 'Tick every checklist item first'} onClick={() => act({ type: 'submitTask', taskId: task.id })}>
              {offline ? 'Save offline and submit later' : 'Submit for verification'}
            </Button>
          )}
          {task.status === 'Submitted' && <p className="text-center text-sm text-muted">Waiting for the supervisor to verify.</p>}
          {task.status === 'Verified' && <p className="text-center text-sm font-medium text-success">Verified. Thank you.</p>}
        </>
      )}
    </Screen>
  )
}

export function StaffMessages() {
  const { state, role } = useDemo()
  const list = state.notifications.filter((n) => n.roles.includes(role)).reverse()
  return (
    <Screen title="Messages" kicker="From AOCC and supervisors" back="/staff">
      {list.length === 0 ? (
        <EmptyState title="No messages yet">New assignments and time changes appear here.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {list.map((n) => (
            <li key={n.id} className="rounded-[22px] bg-card p-4 shadow-card">
              <p className="font-mono text-xs text-muted">{wita(n.at)} WITA</p>
              <p className="mt-1 text-sm font-medium">{n.title}</p>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  )
}

export function StaffSync() {
  const { state } = useDemo()
  const { act, actAs } = useAct()
  const offline = state.feeds.find((f) => f.id === 'staffNetwork')?.status === 'offline'
  return (
    <Screen title="Sync" kicker="Offline queue" band={offline ? 'ink' : undefined} back="/staff">
      <PhoneCard>
        <p className="flex items-center gap-2 text-sm font-semibold">
          {offline ? <CloudOff aria-hidden className="size-4" /> : <Wifi aria-hidden className="size-4" />}
          {offline ? 'No network (simulated)' : 'Connected'}
        </p>
        <p className="mt-1 text-xs text-muted">Completions saved offline wait here. Syncing sends each one once, so a retry never doubles a submission.</p>
        <Button size="sm" variant="soft" className="mt-3" onClick={() => actAs('system', { type: 'setFeed', feed: 'staffNetwork', status: offline ? 'live' : 'offline' }, offline ? 'Network restored' : 'Network loss simulated')}>
          {offline ? 'Restore network' : 'Simulate network loss'}
        </Button>
      </PhoneCard>
      <PhoneCard>
        <p className="mb-2 text-sm font-semibold">{state.offlineQueue.length} waiting</p>
        {state.offlineQueue.length === 0 ? (
          <p className="text-xs text-muted">Nothing waiting to sync.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {state.offlineQueue.map((q) => (
              <li key={q.requestId} className="flex justify-between">
                <span>{q.taskId} completion</span>
                <span className="text-xs text-warning">Pending sync</span>
              </li>
            ))}
          </ul>
        )}
        <Button variant="solid" className="mt-3 w-full" disabled={offline || state.offlineQueue.length === 0} title={offline ? 'Restore the network first' : undefined} onClick={() => act({ type: 'syncOffline' })}>
          <RefreshCw aria-hidden className="size-4" /> Sync now
        </Button>
      </PhoneCard>
    </Screen>
  )
}
