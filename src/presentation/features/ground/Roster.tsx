import { Link } from 'react-router'
import type { Staff } from '@/domain/model'
import { staffBlocker } from '@/domain/rules'
import { at, diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { LinkButton, PageIntro, RecLink, Status } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Card, CardHeader } from '../../ui/Card'
import { FilterChips } from '../../ui/FilterChips'
import { Select } from '../../ui/Field'
import { EmptyState } from '../../ui/States'
import {liveAssignment, ReassignPicker, staffName } from './parts'

const DAY_START = at('06:00')
const DAY_MIN = 12 * 60
const span = (a: string, b: string) => ({
  left: `${(Math.max(0, diffMin(a, DAY_START)) / DAY_MIN) * 100}%`,
  width: `${(Math.max(0, Math.min(DAY_MIN, diffMin(b, DAY_START)) - Math.max(0, diffMin(a, DAY_START))) / DAY_MIN) * 100}%`,
})
const ROLE_OPTIONS = ['Ground operator', 'Concierge', 'Driver', 'Supervisor', 'Engineer'].map((r) => ({ value: r, label: r }))

export function Roster() {
  const { state } = useDemo()
  const [roleFilter, setRoleFilter] = useParam('role')
  const [taskId, setTaskId] = useParam('task')
  const staff = state.staff.filter((s) => !roleFilter || s.role === roleFilter)
  const counts = Object.fromEntries(ROLE_OPTIONS.map((o) => [o.value, state.staff.filter((s) => s.role === o.value).length]))
  const task = state.tasks.find((t) => t.id === taskId)
  const assigned = (s: Staff) =>
    state.assignments
      .filter((a) => a.staffId === s.id && (a.state === 'Approved' || a.state === 'AtRisk'))
      .map((a) => state.tasks.find((t) => t.id === a.taskId))
      .filter((t) => !!t && t.status !== 'Cancelled')
  const expired = (s: Staff) => Date.parse(s.certificationValidUntil) < Date.parse(state.clock)

  return (
    <>
      <PageIntro action={<LinkButton to="/data/staff">Edit staff list</LinkButton>}>Shifts, skills and certificates decide who can take a task. Every reassignment passes the same constraint check as the plan.</PageIntro>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Shift timeline" action={<span className="font-mono text-xs text-muted">06:00–18:00 WITA</span>} />
          <FilterChips label="Filter by role" options={ROLE_OPTIONS} value={roleFilter} counts={counts} total={state.staff.length} onChange={setRoleFilter} className="mb-4" />
          {staff.length === 0 ? (
            <EmptyState title="Nobody matches this role" action={<button type="button" className="text-sm font-medium text-accent-text underline" onClick={() => setRoleFilter(undefined)}>Clear filters</button>} />
          ) : (
            <div className="-mx-5 overflow-x-auto px-5" role="region" aria-label="Shift timeline" tabIndex={0}>
              <ul className="min-w-[620px] space-y-2">
                {staff.map((s) => {
                  const tasks = assigned(s)
                  const hours = tasks.reduce((n, t) => n + (t ? diffMin(t.endAt, t.startAt) : 0), 0) / 60
                  return (
                    <li key={s.id} className="flex items-center gap-3">
                      <div className="w-44 shrink-0">
                        <p className="truncate text-sm font-medium">{s.name}</p>
                        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                          <span className="font-mono">{s.id}</span>
                          {expired(s) ? <Tag tone="danger">Cert expired</Tag> : <span>cert to {s.certificationValidUntil}</span>}
                        </p>
                      </div>
                      <div className="relative h-9 flex-1 rounded-lg bg-raised">
                        <span className="absolute top-1 bottom-1 rounded-lg bg-control" style={span(s.shiftStart, s.shiftEnd)} title={`Shift ${wita(s.shiftStart)}–${wita(s.shiftEnd)}`} />
                        {tasks.map((t) =>
                          t ? (
                            <Link
                              key={t.id}
                              to={`/ground?task=${t.id}`}
                              title={`${t.id} ${t.name} ${wita(t.startAt)}–${wita(t.endAt)}`}
                              className={cn('absolute top-1.5 bottom-1.5 min-w-2 rounded-md', t.status === 'Blocked' ? 'bg-danger' : 'bg-accent')}
                              style={span(t.startAt, t.endAt)}
                            >
                              <span className="sr-only">{t.id}</span>
                            </Link>
                          ) : null,
                        )}
                      </div>
                      <span className="w-14 shrink-0 text-right text-xs text-muted tabular">{hours.toFixed(1)} h</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Eligible candidates" />
          <Select
            aria-label="Pick a task"
            value={taskId ?? ''}
            onChange={(e) => setTaskId(e.target.value || undefined)}
            options={[{ value: '', label: 'Pick a task' }, ...state.tasks.filter((t) => t.status !== 'Cancelled').map((t) => ({ value: t.id, label: `${t.id} ${t.name} ${wita(t.startAt)}` }))]}
          />
          {!task ? (
            <p className="mt-4 text-sm text-muted">{state.tasks.length ? 'Pick a task to see who can take it and why.' : 'No tasks yet. Confirm a service order on JRN-001 first.'}</p>
          ) : (
            <>
              <p className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                <RecLink id={task.id} /> {wita(task.startAt)}–{wita(task.endAt)} <Status status={task.status} />
              </p>
              <p className="mt-1 text-xs text-muted">Now with {staffName(state, liveAssignment(state, task.id)?.staffId)}. Needs skill "{task.requiredSkill}".</p>
              <ul className="mt-3 space-y-1.5">
                {state.staff.map((s) => {
                  const reason = staffBlocker(state, s, task)
                  return (
                    <li key={s.id} className="rounded-xl bg-raised px-3 py-2 text-sm">
                      <span className="font-medium">{s.name}</span> <span className="font-mono text-xs text-muted">{s.id}</span>
                      <span className={cn('block text-xs', reason ? 'text-muted' : 'text-success')}>{reason ?? 'Eligible'}</span>
                    </li>
                  )
                })}
              </ul>
              <div className="mt-3">
                <ReassignPicker task={task} />
              </div>
            </>
          )}
        </Card>
      </div>
    </>
  )
}
