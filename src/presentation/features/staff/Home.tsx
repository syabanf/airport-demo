import { Link } from 'react-router'
import { ChevronRight, ConciergeBell, LogIn, LogOut, MessageSquare } from 'lucide-react'
import { REQUEST_TYPES, requestDue, requestOpen, requestsFor } from '@/domain/care'
import type { Task } from '@/domain/model'
import { shiftText } from '@/domain/roster'
import { diffMin, wita } from '@/domain/time'
import { attendanceOf, flightOf, liveAssignment, unreadFor } from '@/domain/workforce'
import { cn } from '@/lib/cn'
import { Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { PhoneCard, Screen } from '../phone'
import { Countdown, SyncChip, useMyTasks } from './parts'

const DONE: readonly Task['status'][] = ['Submitted', 'Verified']
const TABS = [
  { value: 'today', label: 'Today' },
  { value: 'done', label: 'Done' },
] as const

function ShiftCard({ staffId }: { staffId: string }) {
  const { state } = useDemo()
  const { act } = useAct()
  const staff = state.staff.find((s) => s.id === staffId)
  if (!staff) return null
  const clock = attendanceOf(state, staffId)
  const working = !!clock && !clock.outAt
  const minutes = working ? diffMin(state.clock, clock.inAt) : 0
  return (
    <PhoneCard className="flex items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="block text-xs text-muted">My shift</span>
        <span className="block text-sm font-semibold tabular">{shiftText(staff)} WITA</span>
        <span className="block text-xs text-muted tabular">{working ? `In since ${wita(clock.inAt)}, ${Math.floor(minutes / 60)} h ${minutes % 60} min` : clock?.outAt ? `Clocked out at ${wita(clock.outAt)}` : 'Not clocked in yet'}</span>
      </span>
      <Button size="sm" variant={working ? 'soft' : 'accent'} onClick={() => act({ type: working ? 'clockOut' : 'clockIn' }, working ? 'Clocked out' : 'Clocked in')}>
        {working ? <LogOut aria-hidden className="size-3.5" /> : <LogIn aria-hidden className="size-3.5" />}
        {working ? 'Clock out' : 'Clock in'}
      </Button>
    </PhoneCard>
  )
}

function NextTask({ task }: { task: Task }) {
  const { state } = useDemo()
  const flight = flightOf(state, task)
  const running = task.status === 'InProgress'
  return (
    <PhoneCard>
      <p className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-muted">{running ? 'You are working on' : 'Your next task'}</span>
        {task.status === 'Blocked' ? <Status status={task.status} /> : <Countdown to={running ? task.endAt : task.startAt} before={running ? 'Ends' : 'Starts'} after={running ? 'over' : 'late'} />}
      </p>
      <p className="mt-2 text-xl leading-tight font-semibold">{task.name}</p>
      <p className="mt-1 text-sm text-muted tabular">
        {wita(task.startAt)} to {wita(task.endAt)}
        {flight && ` · ${flight.displayNo} · ${flight.stand}`}
      </p>
      <Link to={`/staff/tasks/${task.id}`} className={buttonStyles({ variant: 'accent', className: 'mt-4 w-full' })}>
        {running ? 'Continue' : 'Open task'}
      </Link>
    </PhoneCard>
  )
}

function TaskRow({ task }: { task: Task }) {
  const { state } = useDemo()
  const live = liveAssignment(state, task.id)
  const person = state.staff.find((s) => s.id === live?.staffId)
  return (
    <li>
      <Link to={`/staff/tasks/${task.id}`} className={cn('flex items-center gap-3 rounded-[22px] bg-card p-4 shadow-card', task.status === 'Blocked' && 'ring-2 ring-danger')}>
        <span className="w-14 shrink-0 text-center">
          <span className="block text-lg leading-none font-semibold tabular">{wita(task.startAt)}</span>
          <span className="text-[11px] text-muted">to {wita(task.endAt)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{task.name}</span>
          <span className="block truncate text-xs text-muted">
            {person?.name ?? 'No person yet'}
            {live?.assetId && ` · ${live.assetId.replace('AST-', '')}`}
          </span>
          <Status status={task.status} className="mt-1.5" />
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
      </Link>
    </li>
  )
}

function TaskList({ title, tasks }: { title: string; tasks: Task[] }) {
  if (!tasks.length) return null
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      <ul className="space-y-2">
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} />
        ))}
      </ul>
    </section>
  )
}

export function StaffHome() {
  const { state, role } = useDemo()
  const { me, tasks, isMine } = useMyTasks()
  const [show, setShow] = useParam('show')
  const name = state.staff.find((s) => s.id === me)?.name
  const hour = Number(wita(state.clock).slice(0, 2))
  const done = show === 'done'
  const listed = tasks.filter((t) => DONE.includes(t.status) === done)
  const mine = tasks.filter((t) => isMine(t) && !DONE.includes(t.status))
  const next = mine.find((t) => t.status === 'InProgress') ?? mine[0]
  const requests = requestsFor(state, role === 'concierge' ? 'concierge' : 'staff')
    .filter(requestOpen)
    .toSorted((a, b) => requestDue(a).localeCompare(requestDue(b)))
  const unread = unreadFor(state, 'staff', me)
  const shortcut = 'flex items-center gap-3 rounded-[22px] bg-card p-4 shadow-card'
  return (
    <Screen title={hour < 11 ? 'Good morning' : hour < 15 ? 'Good day' : 'Good evening'} kicker={`${name} · ${wita(state.clock)} WITA`} actions={<SyncChip />}>
      <ShiftCard staffId={me} />
      {next && <NextTask task={next} />}
      {unread.length > 0 && (
        <Link to="/staff/messages" className={shortcut}>
          <MessageSquare aria-hidden className="size-5 shrink-0 text-info-text" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{unread.length === 1 ? 'New message' : `${unread.length} new messages`}</span>
            <span className="block truncate text-xs text-muted">{unread.at(-1)?.text}</span>
          </span>
          <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
        </Link>
      )}
      {requests[0] && (
        <Link to="/staff/requests" className={shortcut}>
          <ConciergeBell aria-hidden className="size-5 shrink-0 text-accent-text" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">
              {requests.length} open guest request{requests.length > 1 && 's'}
            </span>
            <span className="block truncate text-xs text-muted">
              {REQUEST_TYPES[requests[0].kind].name}, {requests[0].place}
            </span>
            <Countdown to={requestDue(requests[0])} before="Due" after="late" />
          </span>
          <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
        </Link>
      )}
      <Tabs label="Tasks" options={TABS} value={done ? 'done' : 'today'} onChange={(v) => setShow(v === 'done' ? v : undefined)} />
      {listed.length === 0 ? (
        <EmptyState title={done ? 'Nothing finished yet' : 'No tasks yet'}>{done ? 'Tasks you submit appear here.' : 'Tasks appear once the supervisor assigns them.'}</EmptyState>
      ) : (
        <>
          <TaskList title="Mine" tasks={listed.filter(isMine)} />
          <TaskList title="My team" tasks={listed.filter((t) => !isMine(t))} />
        </>
      )}
    </Screen>
  )
}
