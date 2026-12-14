import { Link } from 'react-router'
import { CloudOff, Timer, Wifi } from 'lucide-react'
import type { Task } from '@/domain/model'
import { diffMin } from '@/domain/time'
import { liveAssignment, networkDown, personId } from '@/domain/workforce'
import { cn } from '@/lib/cn'
import { useDemo } from '../../hooks/demo'

export const label = 'block text-xs font-medium text-muted'

/** The concierge and the ground team each see the tasks of their own skill. Trip tasks belong to the dispatcher. */
export function useMyTasks() {
  const { state, role } = useDemo()
  const skill = role === 'concierge' ? 'concierge' : 'ground'
  const me = personId(role)
  const tasks = state.tasks.filter((t) => t.requiredSkill === skill && t.status !== 'Cancelled').toSorted((a, b) => a.startAt.localeCompare(b.startAt))
  const isMine = (t: Task) => liveAssignment(state, t.id)?.staffId === me
  return { me, tasks, isMine }
}

export function SyncChip() {
  const { state } = useDemo()
  const offline = networkDown(state)
  const waiting = state.offlineQueue.length + state.taskEvidence.filter((e) => e.onDevice).length
  const Icon = offline ? CloudOff : Wifi
  return (
    <Link to="/staff/sync" className={cn('inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold', offline ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success')}>
      <Icon aria-hidden className="size-3.5" />
      {offline ? `Offline${waiting ? ` · ${waiting} waiting` : ''}` : waiting ? `${waiting} to sync` : 'Synced'}
    </Link>
  )
}

const lengthText = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`)

/** Time left until `to`, red once it has passed. */
export function Countdown({ to, before, after }: { to: string; before: string; after: string }) {
  const { state } = useDemo()
  const left = diffMin(to, state.clock)
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-semibold tabular', left < 0 ? 'text-danger' : left <= 10 ? 'text-warning' : 'text-muted')}>
      <Timer aria-hidden className="size-3.5" />
      {left === 0 ? `${before} now` : left > 0 ? `${before} in ${lengthText(left)}` : `${lengthText(-left)} ${after}`}
    </span>
  )
}
