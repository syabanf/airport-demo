import { Link } from 'react-router'
import { standardPlan } from '@/domain/control'
import type { Task } from '@/domain/model'
import { addMin, diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { statusLabel } from '../../links'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { tasksOf } from './flightRecords'

const BAR: Record<Task['status'], string> = {
  Unassigned: 'bg-warning-soft text-warning',
  Scheduled: 'bg-info-soft text-info-text',
  Blocked: 'bg-danger text-white',
  InProgress: 'bg-invert text-on-invert',
  Submitted: 'bg-invert text-on-invert',
  Verified: 'bg-success-soft text-success',
  Cancelled: 'bg-control text-muted',
}
interface Row {
  key: string
  name: string
  startAt: string
  endAt: string
  next?: { startAt: string; endAt: string }
  text: string
  tone: string
  to: string
}

/** Jobs around one flight. A flight without a confirmed order shows the usual steps in grey. */
export function ServiceTimeline() {
  const { state } = useDemo()
  const [picked, setPicked] = useParam('timeline')
  const [open] = useParam('flight')
  const flight = state.flights.find((f) => f.id === (picked ?? open)) ?? state.flights[0]
  if (!flight) return null
  const journey = state.journeys.find((j) => j.flightId === flight.id)
  const tasks = tasksOf(state, flight)
  const proposed = new Map(state.proposals.filter((p) => p.status === 'Pending' && p.kind === 'task-reschedule').flatMap((p) => p.items.map((i) => [i.targetId, i] as const)))
  const rows: Row[] = tasks.length
    ? tasks.map((t) => {
        const move = proposed.get(t.id)
        return { key: t.id, name: t.name, startAt: t.startAt, endAt: t.endAt, next: move?.newStart && move.newEnd ? { startAt: move.newStart, endAt: move.newEnd } : undefined, text: statusLabel(t.status), tone: BAR[t.status], to: `/ground?task=${t.id}` }
      })
    : standardPlan(flight).map((p) => ({ key: p.name, ...p, text: 'Usual time', tone: 'bg-control text-muted', to: journey ? `/passengers/${journey.id}` : `?flight=${flight.id}` }))

  const starts = rows.flatMap((r) => [r.startAt, r.next?.startAt ?? r.startAt])
  const ends = rows.flatMap((r) => [r.endAt, r.next?.endAt ?? r.endAt])
  const first = starts.reduce((a, b) => (a < b ? a : b))
  const last = ends.reduce((a, b) => (a > b ? a : b))
  const axis = addMin(first, -(Number(wita(first).slice(3)) % 30))
  const steps = Math.max(2, Math.ceil(diffMin(last, axis) / 30))
  const pos = (iso: string) => (diffMin(iso, axis) / (steps * 30)) * 100

  return (
    <Card className="lg:col-span-2">
      <CardHeader
        title="Service timeline"
        action={<Select aria-label="Flight on the timeline" value={flight.id} onChange={(e) => setPicked(e.target.value)} options={state.flights.map((f) => ({ value: f.id, label: `${wita(f.estimatedAt)} ${f.displayNo} ${f.direction}` }))} />}
      />
      <div className="space-y-2">
        <div className="relative mr-4 ml-30 h-4 text-[11px] text-muted sm:ml-42">
          {Array.from({ length: steps + 1 }, (_, i) => addMin(axis, i * 30)).map((t, i) => (
            <span key={t} className={cn('absolute -translate-x-1/2 tabular', i % 2 === 1 && 'max-sm:hidden')} style={{ left: `${pos(t)}%` }}>
              {wita(t)}
            </span>
          ))}
        </div>
        {rows.map((r) => (
          <Link key={r.key} to={r.to} title={`${r.name}, ${wita(r.startAt)} to ${wita(r.endAt)}`} className="flex items-center gap-2 rounded-xl pr-4 hover:bg-raised">
            <span className="w-28 shrink-0 truncate text-xs sm:w-40">{r.name}</span>
            <span className="relative h-7 flex-1 rounded-lg bg-raised">
              {r.next && <span className="absolute inset-y-0.5 rounded-md border-2 border-dashed border-warning" style={{ left: `${pos(r.next.startAt)}%`, width: `${pos(r.next.endAt) - pos(r.next.startAt)}%` }} />}
              <span className={cn('absolute inset-y-1 flex items-center truncate rounded-md px-1.5 text-[11px] font-medium', r.tone)} style={{ left: `${pos(r.startAt)}%`, width: `${Math.max(4, pos(r.endAt) - pos(r.startAt))}%` }}>
                {r.text}
              </span>
            </span>
          </Link>
        ))}
      </div>
      <p className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        {tasks.length ? 'A dashed box is a new time that waits for approval.' : 'No services are confirmed for this flight, so these are the usual steps around it.'}
        {!tasks.length && journey && (
          <Link to={`/passengers/${journey.id}`} className={buttonStyles({ size: 'sm', variant: 'solid' })}>
            Book services for {journey.id}
          </Link>
        )}
      </p>
    </Card>
  )
}
