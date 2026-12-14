import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Camera, Check, MessageSquare, PenLine, StickyNote, TriangleAlert } from 'lucide-react'
import type { Task } from '@/domain/model'
import { isBefore, wita } from '@/domain/time'
import { flightOf, liveAssignment, networkDown, openProblem } from '@/domain/workforce'
import { cn } from '@/lib/cn'
import { ReasonDialog, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { EmptyState } from '../../ui/States'
import { PhoneCard, Screen } from '../phone'
import { EvidenceList } from './Evidence'
import { Countdown, SyncChip } from './parts'
import { PhotoDialog, ProblemDialog, SignatureDialog } from './TaskDialogs'

function Facts({ task }: { task: Task }) {
  const { state } = useDemo()
  const live = liveAssignment(state, task.id)
  const flight = flightOf(state, task)
  const facts = [
    ['Window', `${wita(task.startAt)} to ${wita(task.endAt)}`],
    ['Status', <Status key="s" status={task.status} />],
    ['Flight', flight ? `${flight.displayNo}, ${flight.stand}` : 'None'],
    ['Person', state.staff.find((s) => s.id === live?.staffId)?.name ?? 'Not assigned yet'],
    [
      'Equipment',
      live?.assetId ? (
        <Link key="e" to={`/staff/scan?asset=${live.assetId}`} className="text-accent-text underline">
          {live.assetId.replace('AST-', '')}
        </Link>
      ) : (
        'None needed'
      ),
    ],
  ] as const
  const problem = openProblem(state, task.id)
  return (
    <PhoneCard>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt className="text-xs text-muted">{name}</dt>
            <dd className="font-semibold tabular">{value}</dd>
          </div>
        ))}
      </dl>
      {(task.status === 'Scheduled' || task.status === 'InProgress') && (
        <p className="mt-3">
          {task.status === 'Scheduled' ? <Countdown to={task.startAt} before="Starts" after="late" /> : <Countdown to={task.endAt} before="Ends" after="over" />}
        </p>
      )}
      {task.blockedReason && (
        <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-xs text-danger">
          {task.blockedReason}. {problem ? `The supervisor has ${problem.id}.` : 'The supervisor arranges a replacement.'}
        </p>
      )}
      {task.returnReason && task.status === 'InProgress' && <p className="mt-3 rounded-xl bg-warning-soft px-3 py-2 text-xs text-warning">Returned: {task.returnReason}</p>}
      {task.notes && <p className="mt-3 rounded-xl bg-warning-soft px-3 py-2 text-xs text-warning">{task.notes}</p>}
    </PhoneCard>
  )
}

function Checklist({ task }: { task: Task }) {
  const { act } = useAct()
  const done = task.checklist.filter((c) => c.done).length
  return (
    <PhoneCard>
      <p className="mb-2 flex justify-between text-sm font-semibold">
        Checklist
        <span className="text-muted tabular">
          {done} of {task.checklist.length}
        </span>
      </p>
      <ul className="space-y-2">
        {task.checklist.map((c, i) => (
          <li key={c.label}>
            <button
              type="button"
              disabled={task.status !== 'InProgress'}
              aria-pressed={c.done}
              onClick={() => act({ type: 'toggleChecklist', taskId: task.id, index: i }, c.done ? 'Unticked' : 'Ticked')}
              className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl bg-raised px-3 py-3 text-left text-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className={cn('grid size-6 shrink-0 place-items-center rounded-full border', c.done ? 'border-transparent bg-success text-white' : 'border-line-strong')}>{c.done && <Check aria-hidden className="size-3.5" />}</span>
              {c.label}
            </button>
          </li>
        ))}
      </ul>
      {task.status === 'Scheduled' && <p className="mt-2 text-xs text-muted">Start the task to tick items.</p>}
    </PhoneCard>
  )
}

type Open = 'photo' | 'note' | 'signature' | 'problem'

function Work({ task }: { task: Task }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [open, setOpen] = useState<Open>()
  const close = () => setOpen(undefined)
  const running = task.status === 'InProgress'
  const saved = state.offlineQueue.some((q) => q.taskId === task.id)
  const left = task.checklist.filter((i) => !i.done).length
  const early = isBefore(state.clock, task.startAt)
  return (
    <>
      {task.status === 'Scheduled' && (
        <Button variant="accent" className="h-12 w-full" onClick={() => act({ type: 'startTask', taskId: task.id }, `${task.id} started`)}>
          {early ? `Start task (opens at ${wita(task.startAt)})` : 'Start task'}
        </Button>
      )}
      <Checklist task={task} />
      <PhoneCard>
        <p className="mb-2 text-sm font-semibold">Evidence and notes</p>
        <EvidenceList task={task} />
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Button size="sm" className="h-11" disabled={!running} onClick={() => setOpen('photo')}>
            <Camera aria-hidden className="size-4" /> Photo
          </Button>
          <Button size="sm" className="h-11" disabled={task.status === 'Verified'} onClick={() => setOpen('note')}>
            <StickyNote aria-hidden className="size-4" /> Note
          </Button>
          <Button size="sm" className="h-11" disabled={!running} onClick={() => setOpen('signature')}>
            <PenLine aria-hidden className="size-4" /> Sign
          </Button>
        </div>
        {!running && task.status !== 'Verified' && <p className="mt-2 text-xs text-muted">Photos and signatures open while the task runs.</p>}
      </PhoneCard>
      {running && (
        <Button variant="solid" className="h-12 w-full" disabled={left > 0 || saved} onClick={() => act({ type: 'submitTask', taskId: task.id })}>
          {saved ? 'Saved on this phone' : left ? `Tick ${left} more to submit` : networkDown(state) ? 'Save offline and submit later' : 'Submit for verification'}
        </Button>
      )}
      {saved && (
        <Link to="/staff/sync" className={buttonStyles({ variant: 'soft', className: 'w-full' })}>
          Open sync
        </Link>
      )}
      {task.status === 'Submitted' && <p className="text-center text-sm text-muted">Waiting for verification.</p>}
      {task.status === 'Verified' && <p className="text-center text-sm font-medium text-success">Verified. Thank you.</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button className="h-11" disabled={!running && task.status !== 'Scheduled'} onClick={() => setOpen('problem')}>
          <TriangleAlert aria-hidden className="size-4" /> Problem
        </Button>
        <Link to="/staff/messages" className={buttonStyles({ variant: 'soft', className: 'h-11' })}>
          <MessageSquare aria-hidden className="size-4" /> Supervisor
        </Link>
      </div>
      {open === 'photo' && <PhotoDialog task={task} onClose={close} />}
      {open === 'signature' && <SignatureDialog task={task} onClose={close} />}
      {open === 'problem' && <ProblemDialog task={task} onClose={close} />}
      <ReasonDialog open={open === 'note'} title={`Note on ${task.id}`} label="Note" confirm="Save note" onClose={close} onConfirm={(text) => act({ type: 'addEvidence', taskId: task.id, kind: 'note', text }, 'Note saved') && close()} />
    </>
  )
}

export function StaffTask() {
  const { taskId = '' } = useParams()
  const { state } = useDemo()
  const task = state.tasks.find((t) => t.id === taskId)
  if (!task) {
    return (
      <Screen title="Task" back="/staff">
        <EmptyState
          title="This task does not exist"
          action={
            <Link to="/staff" className={buttonStyles({ variant: 'solid', size: 'sm' })}>
              Back to my tasks
            </Link>
          }
        />
      </Screen>
    )
  }
  return (
    <Screen title={task.name} kicker={task.id} band={task.status === 'Blocked' ? 'red' : 'blue'} back="/staff" actions={<SyncChip />}>
      <Facts task={task} />
      {task.mirrorsTripId ? (
        <PhoneCard>
          <p className="text-sm">This task follows trip {task.mirrorsTripId}. The driver and dispatcher record it in Mobility.</p>
        </PhoneCard>
      ) : task.status === 'Cancelled' ? (
        <p className="text-center text-sm text-muted">The supervisor cancelled this task.</p>
      ) : (
        <Work task={task} />
      )}
    </Screen>
  )
}
