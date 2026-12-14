import { Link } from 'react-router'
import type { Staff } from '@/domain/model'
import { shiftText, workload } from '@/domain/roster'
import { at, diffMin, isBefore, wita } from '@/domain/time'
import { attendanceOf, liveAssignment, openTasksOf, suggestPerson } from '@/domain/workforce'
import { cn } from '@/lib/cn'
import { Kpi, KpiRow, LinkButton, PageIntro, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { CandidateList, canPlan, staffName, windowText } from './parts'
import { RosterProposal } from './RosterPlan'
import { ShiftDialog } from './ShiftDialog'
import { Workload } from './Workload'

const DAY_START = at('06:00')
const DAY_MIN = 16 * 60
const share = (time: string) => Math.min(100, Math.max(0, (diffMin(time, DAY_START) / DAY_MIN) * 100))
const span = (a: string, b: string) => ({ left: `${share(a)}%`, width: `${share(b) - share(a)}%` })
const ROLE_OPTIONS = ['Ground operator', 'Concierge', 'Driver', 'Supervisor', 'Engineer'].map((r) => ({ value: r, label: r }))

/** Every absent person, the tasks that need cover and who could take them. */
function Absences() {
  const { state } = useDemo()
  const { act } = useAct()
  return (
    <Card className="mb-4">
      <CardHeader title="Absent today" action={<RoleHint role="supervisor" />} />
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {state.absences.map((a) => {
          const tasks = openTasksOf(state, a.staffId).filter((t) => !t.mirrorsTripId)
          return (
            <li key={a.staffId} className="rounded-panel bg-raised p-3 text-sm">
              <p className="flex items-center justify-between gap-2 font-medium">
                {staffName(state, a.staffId)} <Tag tone="warning">{a.kind === 'Sick' ? 'Sick' : 'On leave'}</Tag>
              </p>
              <p className="text-xs text-muted">{a.note}</p>
              {tasks.map((t) => (
                <p key={t.id} className="mt-2 text-xs">
                  <RecLink id={t.id} /> {windowText(t)}: {suggestPerson(state, t) ? <span className="font-medium text-success">{suggestPerson(state, t)?.name} can take it</span> : <span className="text-danger">nobody is free</span>}
                </p>
              ))}
              <div className="mt-3 flex flex-wrap gap-2">
                {tasks.length > 0 && (
                  <Button size="sm" variant="solid" onClick={() => act({ type: 'coverAbsence', staffId: a.staffId }, 'Cover assigned')}>
                    Assign the cover
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => act({ type: 'endAbsence', staffId: a.staffId }, `${staffName(state, a.staffId)} is back`)}>
                  Back at work
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function ShiftRow({ staff, onEdit }: { staff: Staff; onEdit: () => void }) {
  const { state } = useDemo()
  const tasks = state.tasks.filter((t) => t.status !== 'Cancelled' && liveAssignment(state, t.id)?.staffId === staff.id)
  const hours = tasks.reduce((n, t) => n + diffMin(t.endAt, t.startAt), 0) / 60
  const absence = state.absences.find((a) => a.staffId === staff.id)
  const clock = attendanceOf(state, staff.id)
  return (
    <li className="flex items-center gap-3">
      <div className="w-44 shrink-0">
        <p className="truncate text-sm font-medium">{staff.name}</p>
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <span className="font-mono">{staff.id}</span>
          {Date.parse(staff.certificationValidUntil) < Date.parse(state.clock) ? <Tag tone="danger">Cert expired</Tag> : <span>{clock ? (clock.outAt ? `out ${wita(clock.outAt)}` : `in ${wita(clock.inAt)}`) : `cert to ${staff.certificationValidUntil}`}</span>}
        </p>
      </div>
      <div className="relative h-9 flex-1 rounded-lg bg-raised">
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit the shift of ${staff.name}, ${shiftText(staff)}${absence ? ', absent' : ''}`}
          title={`Shift ${shiftText(staff)}. Click to edit.`}
          className={cn('absolute inset-y-1 cursor-pointer truncate rounded-lg px-2 text-left text-[11px] hover:ring-2 hover:ring-info', absence ? 'bg-warning-soft text-warning' : 'bg-control text-muted')}
          style={span(staff.shiftStart, staff.shiftEnd)}
        >
          {absence ? (absence.kind === 'Sick' ? 'Sick' : 'On leave') : tasks.length === 0 && shiftText(staff)}
        </button>
        {tasks.map((t) => (
          <Link key={t.id} to={`/ground?task=${t.id}`} title={`${t.id} ${t.name}, ${windowText(t)}`} className={cn('absolute inset-y-1.5 min-w-2 rounded-md', t.status === 'Blocked' ? 'bg-danger' : 'bg-info')} style={span(t.startAt, t.endAt)}>
            <span className="sr-only">{t.id}</span>
          </Link>
        ))}
      </div>
      <span className="w-14 shrink-0 text-right text-xs text-muted tabular">{hours.toFixed(1)} h</span>
    </li>
  )
}

export function Roster() {
  const { state } = useDemo()
  const { act } = useAct()
  const [roleFilter, setRoleFilter] = useParam('role')
  const [taskId, setTaskId] = useParam('task')
  const [staffId, setStaffId] = useParam('staff')
  const staff = state.staff.filter((s) => !roleFilter || s.role === roleFilter)
  const counts = Object.fromEntries(ROLE_OPTIONS.map((o) => [o.value, state.staff.filter((s) => s.role === o.value).length]))
  const editing = state.staff.find((s) => s.id === staffId)
  const open = state.tasks.filter(canPlan)
  const task = open.find((t) => t.id === taskId)
  const plan = state.rosterPlans.find((p) => p.status === 'Pending')
  const onShift = state.staff.filter((s) => !isBefore(state.clock, s.shiftStart) && isBefore(state.clock, s.shiftEnd))
  const clockedIn = onShift.filter((s) => {
    const clock = attendanceOf(state, s.id)
    return clock && !clock.outAt
  }).length
  const short = workload(state).filter((h) => diffMin(state.clock, h.start) < 60 && h.need > h.have)

  return (
    <>
      <PageIntro
        action={
          <>
            <RoleHint role="supervisor" />
            <LinkButton to="/data/staff" variant="card" size="md">
              Edit staff list
            </LinkButton>
            <Button variant="accent" disabled={!!plan} title={plan ? `${plan.id} waits for your decision` : undefined} onClick={() => act({ type: 'proposeRoster' }, 'Roster proposed')}>
              Generate roster
            </Button>
          </>
        }
      >
        Shifts, skills and certificates decide who can take a task. Click a shift to change it.
      </PageIntro>
      <KpiRow>
        <Kpi label="On shift now" value={onShift.length} sub={`of ${state.staff.length} people`} basis="Shift covers the demo clock" to="/data/staff" />
        <Kpi label="Clocked in" value={clockedIn} sub={`of ${onShift.length} on shift`} basis="People who clocked in on the staff app or the terminal" to="/ground/roster" />
        <Kpi label="Hours short" value={short.length} tone={short.length ? 'warning' : undefined} sub={short[0] ? `next at ${short[0].hour}` : 'every hour covered'} basis="Coming hours with fewer ground operators than the flights need" to="/ground/roster" />
        <Kpi label="Absent" value={state.absences.length} tone={state.absences.length ? 'warning' : undefined} basis="Marked sick or on leave today" to="/ground/roster" />
      </KpiRow>
      {plan && <RosterProposal plan={plan} />}
      {state.absences.length > 0 && <Absences />}
      <Workload />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Shift timeline" action={<span className="font-mono text-xs text-muted">06:00 to 22:00 WITA</span>} />
          <FilterChips label="Filter by role" options={ROLE_OPTIONS} value={roleFilter} counts={counts} total={state.staff.length} onChange={setRoleFilter} className="mb-4" />
          {staff.length === 0 ? (
            <EmptyState title="Nobody matches this role" action={<Button size="sm" onClick={() => setRoleFilter(undefined)}>Clear the filter</Button>} />
          ) : (
            <div className="-mx-5 overflow-x-auto px-5" role="region" aria-label="Shift timeline" tabIndex={0}>
              <ul className="min-w-[620px] space-y-2">
                {staff.map((s) => (
                  <ShiftRow key={s.id} staff={s} onEdit={() => setStaffId(s.id)} />
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card className="self-start">
          <CardHeader title="Eligible candidates" />
          <Select aria-label="Pick a task" className="w-full" value={task?.id ?? ''} onChange={(e) => setTaskId(e.target.value || undefined)} options={[{ value: '', label: 'Pick a task' }, ...open.map((t) => ({ value: t.id, label: `${t.id} ${t.name} ${wita(t.startAt)}` }))]} />
          {task ? (
            <>
              <p className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                <RecLink id={task.id} /> {windowText(task)} <Status status={task.status} />
              </p>
              <p className="mt-1 mb-2 text-xs text-muted">Now with {staffName(state, liveAssignment(state, task.id)?.staffId)}. Click a free person to assign the task.</p>
              <CandidateList task={task} />
            </>
          ) : (
            <p className="mt-4 text-sm text-muted">{open.length ? 'Pick a task to see who can take it, and why others cannot.' : 'No task waits for a person. Add one on the dispatch page.'}</p>
          )}
        </Card>
      </div>
      {editing && <ShiftDialog key={editing.id} staff={editing} onClose={() => setStaffId(undefined)} />}
    </>
  )
}
