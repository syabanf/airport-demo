import type { Task } from '@/domain/model'
import { addMin, diffMin, wita } from '@/domain/time'
import { liveAssignment } from '@/domain/workforce'
import { cn } from '@/lib/cn'
import { useDemo } from '../../hooks/demo'
import { staffName, windowText } from './parts'

interface Lane {
  key: string
  label: string
  tasks: Task[]
  hold?: boolean
}
const STEP = 30
const barTone = (t: Task) => (t.status === 'Blocked' ? 'bg-danger-soft text-danger ring-1 ring-danger/40' : t.status === 'Verified' ? 'bg-success-soft text-success' : t.status === 'Unassigned' ? 'border border-dashed border-line-strong bg-card text-body' : 'bg-info-soft text-info-text')

/** One lane per open task without a person, then one per assigned person and per unit. The window follows the tasks shown. */
export function TimeGrid({ tasks, onPick }: { tasks: Task[]; onPick: (taskId: string) => void }) {
  const { state } = useDemo()
  const live = tasks.map((task) => ({ task, assignment: liveAssignment(state, task.id) }))
  const unique = (ids: Array<string | undefined>) => [...new Set(ids.filter((x) => x !== undefined))]
  const lanes: Lane[] = [
    ...live.filter((x) => !x.assignment).map((x) => ({ key: x.task.id, label: 'No person yet', tasks: [x.task] })),
    ...unique(live.map((x) => x.assignment?.staffId)).map((id) => ({ key: id, label: staffName(state, id), tasks: live.filter((x) => x.assignment?.staffId === id).map((x) => x.task) })),
    ...unique(live.map((x) => x.assignment?.assetId)).map((id) => ({
      key: id,
      label: id.replace('AST-', ''),
      tasks: live.filter((x) => x.assignment?.assetId === id).map((x) => x.task),
      hold: state.assets.find((a) => a.id === id)?.availability === 'MaintenanceHold',
    })),
  ]
  const starts = tasks.map((t) => t.startAt).toSorted()
  const ends = tasks.map((t) => t.endAt).toSorted()
  const from = addMin(starts[0]!, -STEP - (Number(wita(starts[0]!).slice(3)) % STEP))
  const span = Math.max(4, Math.ceil((diffMin(ends.at(-1)!, from) + 10) / STEP)) * STEP
  const share = (time: string) => (diffMin(time, from) / span) * 100
  const now = share(state.clock)
  return (
    <div className="-mx-5 overflow-x-auto px-5" role="region" aria-label="Task time grid" tabIndex={0}>
      <div style={{ minWidth: `${Math.max(560, 112 + (span / STEP) * 90)}px` }}>
        <div className="relative ml-28 h-5 font-mono text-[11px] text-muted">
          {Array.from({ length: span / STEP }, (_, i) => (
            <span key={i} className="absolute" style={{ left: `${((i * STEP) / span) * 100}%` }}>
              {wita(addMin(from, i * STEP))}
            </span>
          ))}
        </div>
        <div className="relative space-y-1.5">
          {lanes.map((lane) => (
            <div key={lane.key} className="flex items-center">
              <span className="w-28 shrink-0 truncate pr-2 text-xs font-medium text-muted" title={lane.label}>
                {lane.label}
                {lane.hold && <span className="text-danger"> · hold</span>}
              </span>
              <div className="relative h-8 flex-1 rounded-lg bg-raised">
                {lane.tasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    title={`${t.id} ${t.name}, ${windowText(t)}`}
                    onClick={() => onPick(t.id)}
                    style={{ left: `${share(t.startAt)}%`, width: `${share(t.endAt) - share(t.startAt)}%` }}
                    className={cn('absolute inset-y-1 cursor-pointer truncate rounded-lg px-2 text-left text-[11px] font-medium', barTone(t))}
                  >
                    {t.id} {t.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {now >= 0 && now <= 100 && <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-accent" style={{ left: `calc(7rem + (100% - 7rem) * ${now / 100})` }} />}
        </div>
      </div>
    </div>
  )
}
