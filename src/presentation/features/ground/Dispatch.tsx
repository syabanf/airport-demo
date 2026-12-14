import { useState } from 'react'
import { Plus } from 'lucide-react'
import { taskReadiness } from '@/domain/kpi'
import type { Task, TaskStatus } from '@/domain/model'
import { wita } from '@/domain/time'
import { evidenceOf, flightOf, liveAssignment } from '@/domain/workforce'
import { cn } from '@/lib/cn'
import { ratioText } from '@/lib/format'
import { DeviceStrip } from '../../business/DeviceStrip'
import { Kpi, KpiRow, LinkButton, PageIntro, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { EmptyState } from '../../ui/States'
import { AddTask } from './AddTask'
import { BackupButton, staffName, windowText } from './parts'
import { ProposalPanel } from './Proposals'
import { StaffChat } from './StaffChat'
import { ReturnDialog, TaskPanel, VerifyButtons } from './TaskPanel'
import { TimeGrid } from './TimeGrid'

const COLUMNS: Array<{ label: string; match: TaskStatus[] }> = [
  { label: 'Unassigned', match: ['Unassigned'] },
  { label: 'Scheduled', match: ['Scheduled', 'Blocked'] },
  { label: 'In progress', match: ['InProgress'] },
  { label: 'Submitted', match: ['Submitted'] },
  { label: 'Verified', match: ['Verified'] },
]

function TaskCard({ task, selected, onOpen }: { task: Task; selected: boolean; onOpen: () => void }) {
  const { state } = useDemo()
  const [returning, setReturning] = useState(false)
  const live = liveAssignment(state, task.id)
  const evidence = evidenceOf(state, task.id).length
  return (
    <li className={cn('rounded-panel border bg-card p-3 text-sm', selected ? 'border-accent shadow-card' : 'border-line')}>
      <button type="button" aria-pressed={selected} onClick={onOpen} className="block w-full cursor-pointer text-left">
        <span className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-medium text-accent-text">{task.id}</span>
          <Status status={task.status} />
        </span>
        <span className="mt-1.5 block font-medium">{task.name}</span>
        <span className="mt-0.5 block text-xs text-muted tabular">
          {windowText(task)} · {staffName(state, live?.staffId)}
          {live?.assetId && ` · ${live.assetId.replace('AST-', '')}`}
        </span>
        {evidence > 0 && <span className="mt-0.5 block text-xs text-muted">{evidence} evidence entries</span>}
      </button>
      {task.blockedReason && <p className="mt-1.5 rounded-lg bg-danger-soft px-2 py-1 text-xs text-danger">{task.blockedReason}</p>}
      {task.returnReason && task.status === 'InProgress' && <p className="mt-1.5 rounded-lg bg-warning-soft px-2 py-1 text-xs text-warning">Returned: {task.returnReason}</p>}
      {task.notes && <p className="mt-1.5 text-xs text-warning">{task.notes}</p>}
      {task.mirrorsTripId && (
        <p className="mt-1.5 text-xs text-muted">
          Follows <RecLink id={task.mirrorsTripId} /> in Mobility.
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 empty:hidden">
        <BackupButton task={task} />
        <VerifyButtons task={task} onReturn={() => setReturning(true)} />
      </div>
      {returning && <ReturnDialog task={task} onClose={() => setReturning(false)} />}
    </li>
  )
}

export function Dispatch() {
  const { state } = useDemo()
  const { act } = useAct()
  const [taskId, setTaskId] = useParam('task')
  const [flight, setFlight] = useParam('flight')
  const [adding, setAdding] = useState(false)
  const all = state.tasks.filter((t) => t.status !== 'Cancelled')
  const tasks = all.filter((t) => !flight || flightOf(state, t)?.id === flight)
  const selected = all.find((t) => t.id === taskId)
  const proposals = state.proposals.filter((p) => p.status === 'Pending' && p.kind !== 'trip-reschedule')
  const conflicts = all.filter((t) => t.status === 'Blocked').length + proposals.reduce((n, p) => n + p.items.filter((i) => i.conflict).length, 0)
  const ready = taskReadiness(state)
  const canGenerate = all.some((t) => t.status === 'Unassigned' && !t.mirrorsTripId)
  const flightName = state.flights.find((f) => f.id === flight)?.displayNo
  const addButton = (
    <Button variant="card" onClick={() => setAdding(true)}>
      <Plus aria-hidden className="size-4" /> Add task
    </Button>
  )
  return (
    <>
      <PageIntro
        action={
          <>
            <RoleHint role="supervisor" />
            {addButton}
            <Button variant="accent" disabled={!canGenerate} title={canGenerate ? undefined : 'No unassigned tasks'} onClick={() => act({ type: 'generatePlan' }, 'Assignment plan generated')}>
              Generate plan
            </Button>
            {proposals.length > 0 && (
              <a href="#proposals" className={buttonStyles({ variant: 'card' })}>
                Review and approve ({proposals.length})
              </a>
            )}
          </>
        }
      >
        Confirmed services become tasks. Plan people and equipment, approve, then verify the work staff submit.
      </PageIntro>
      <DeviceStrip module="M5" />
      <KpiRow>
        <Kpi label="Required tasks" value={all.length} basis="Tasks from confirmed services and tasks added by hand" to="/ground" />
        <Kpi label="Assigned and ready" value={ratioText(ready.num, ready.den)} sub={`${ready.num} of ${ready.den}`} basis="Required tasks with an approved, unblocked resource / required tasks" to="/ground/roster" />
        <Kpi label="Resource conflicts" value={conflicts} tone={conflicts ? 'danger' : undefined} basis="Blocked tasks plus conflicts in pending proposals" to="/ground/gse" />
        <Kpi label="Verified" value={all.filter((t) => t.status === 'Verified').length} sub={`of ${all.length} tasks`} basis="Tasks a supervisor or concierge lead verified" to="/ground/performance" />
      </KpiRow>

      {all.length === 0 ? (
        <Card>
          <EmptyState title="No tasks yet" action={<LinkButton to="/passengers/JRN-001" variant="solid">Open JRN-001</LinkButton>}>
            Confirm a service order on JRN-001, or add a task by hand.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader
              title={flightName ? `Timeline of ${flightName}` : 'Timeline'}
              action={
                <>
                  <span className="hidden text-xs text-muted sm:inline">Red line: {wita(state.clock)} WITA</span>
                  <Select compact aria-label="Flight" value={flight ?? ''} options={[{ value: '', label: `All flights (${all.length})` }, ...state.flights.map((f) => ({ value: f.id, label: `${f.displayNo} (${all.filter((t) => flightOf(state, t)?.id === f.id).length})` }))]} onChange={(e) => setFlight(e.target.value || undefined)} />
                </>
              }
            />
            {tasks.length ? (
              <TimeGrid tasks={tasks} onPick={setTaskId} />
            ) : (
              <EmptyState title={`No tasks for ${flightName}`} action={addButton}>
                Add one by hand, or pick another flight.
              </EmptyState>
            )}
          </Card>
          <Card id="proposals">
            <CardHeader title="Waiting for decision" />
            {proposals.length === 0 ? (
              <p className="text-sm text-muted">No pending plans. Generate a plan or wait for an ETA change.</p>
            ) : (
              <div className="space-y-3">
                {proposals.map((p) => (
                  <ProposalPanel key={p.id} proposal={p} />
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tasks.length > 0 && (
        <div className={cn('mt-4 grid grid-cols-1 gap-4', selected && 'xl:grid-cols-[minmax(0,1fr)_23rem]')}>
          {selected && (
            <div className="min-w-0 xl:order-last">
              <TaskPanel key={selected.id} task={selected} onClose={() => setTaskId(undefined)} />
            </div>
          )}
          <Card className="self-start">
            <CardHeader title="Task board" action={<span className="text-xs text-muted">Click a task for its evidence, notes and messages</span>} />
            <div className="-mx-5 overflow-x-auto px-5" role="region" aria-label="Task board" tabIndex={0}>
              <div className="grid min-w-[900px] grid-cols-5 gap-3">
                {COLUMNS.map((col) => {
                  const items = tasks.filter((t) => col.match.includes(t.status))
                  return (
                    <section key={col.label} aria-label={col.label} className="min-w-0 rounded-panel bg-raised p-2">
                      <p className="flex items-center justify-between px-1 pb-2 text-xs font-semibold text-muted">
                        {col.label} <span className="tabular">{items.length}</span>
                      </p>
                      <ul className="space-y-2">
                        {items.map((t) => (
                          <TaskCard key={t.id} task={t} selected={taskId === t.id} onOpen={() => setTaskId(t.id)} />
                        ))}
                      </ul>
                    </section>
                  )
                })}
              </div>
            </div>
          </Card>
        </div>
      )}
      <StaffChat />
      {adding && (
        <AddTask
          flightId={flight}
          onClose={() => setAdding(false)}
          onAdded={(id) => {
            setAdding(false)
            setTaskId(id)
          }}
        />
      )}
    </>
  )
}
