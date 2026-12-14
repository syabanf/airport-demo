import { Link, useSearchParams } from 'react-router'
import { CloudSun, ShieldCheck, TriangleAlert } from 'lucide-react'
import { flightReadiness, gseAvailability, openIncidents, taskReadiness } from '@/domain/kpi'
import type { DemoState, Feed, Task } from '@/domain/model'
import { escalation } from '@/domain/rules'
import { at, diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { ratioText } from '@/lib/format'
import { Kpi, KpiRow, PageIntro, RecLink, SimTag, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'

const feedStale = (f: Feed) => f.status === 'stale' || f.status === 'offline'
const age = (s: DemoState, f: Feed) => Math.max(0, diffMin(s.clock, f.updatedAt))

function FeedChip({ feed }: { feed: Feed }) {
  const { state } = useDemo()
  return (
    <span className="flex items-center justify-between gap-3 rounded-panel bg-raised px-3 py-2 text-sm">
      <span className="min-w-0 truncate">{feed.name}</span>
      <span className="flex shrink-0 items-center gap-2 text-xs text-muted tabular">
        {age(state, feed)} min ago
        {feedStale(feed) ? <Status status={feed.status === 'offline' ? 'Error' : 'Warning'} /> : <Tag tone="info">{feed.status}</Tag>}
      </span>
    </span>
  )
}

function FlightTable() {
  const { state } = useDemo()
  const [params] = useSearchParams()
  const focus = params.get('flight')
  const aodbStale = feedStale(state.feeds.find((f) => f.id === 'aodb') as Feed)
  return (
    <Card className="lg:col-span-2">
      <CardHeader title="Flight monitoring" action={aodbStale ? <Tag tone="warning">AODB stale: times may be out of date</Tag> : <SimTag>AODB mock</SimTag>} />
      <TableWrap label="Flights today">
        <thead>
          <tr>
            <th className={th}>Flight</th>
            <th className={th}>Type</th>
            <th className={th}>Scheduled</th>
            <th className={th}>ETA / ETD</th>
            <th className={th}>Change</th>
            <th className={th}>Readiness</th>
            <th className={th}>Journey</th>
          </tr>
        </thead>
        <tbody>
          {state.flights.map((f) => {
            const delta = diffMin(f.estimatedAt, f.scheduledAt)
            const journey = state.journeys.find((j) => j.flightId === f.id)
            return (
              <tr key={f.id} className={cn(focus === f.id && 'bg-accent-soft')} aria-current={focus === f.id || undefined}>
                <td className={td}>
                  <Link to={`?flight=${f.id}`} className="font-semibold hover:underline">
                    {f.displayNo}
                  </Link>
                  <span className="block font-mono text-[11px] text-muted">{f.id}</span>
                </td>
                <td className={cn(td, 'text-muted')}>
                  {f.direction === 'arrival' ? 'Arrival' : 'Departure'}
                  <span className="block text-xs">{f.category}</span>
                </td>
                <td className={cn(td, 'tabular')}>{wita(f.scheduledAt)}</td>
                <td className={cn(td, 'tabular')}>
                  {f.previousEstimate && <span className="mr-1 text-muted line-through">{wita(f.previousEstimate)}</span>}
                  <span className="font-semibold">{wita(f.estimatedAt)}</span>
                </td>
                <td className={cn(td, 'tabular')}>{delta === 0 ? '—' : <Tag tone={delta > 0 ? 'warning' : 'info'}>{`${delta > 0 ? '+' : ''}${delta} min`}</Tag>}</td>
                <td className={td}>
                  <Status status={flightReadiness(state, f.id)} />
                </td>
                <td className={td}>{journey ? <RecLink id={journey.id} /> : <span className="text-xs text-muted">None</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </TableWrap>
    </Card>
  )
}

const ESCALATION = ['', 'Escalated to duty lead', 'Escalated to airport GM'] as const

function AlertQueue() {
  const { state } = useDemo()
  const { act } = useAct()
  const alerts = state.alerts.filter((a) => a.status !== 'Resolved' && a.severity !== 'info').sort((a, b) => Number(b.status === 'New') - Number(a.status === 'New'))
  return (
    <Card>
      <CardHeader title="Alerts & coordination" icon={<TriangleAlert aria-hidden className="size-4 text-muted" />} action={<Link to="/operations/incidents" className={buttonStyles({ size: 'sm' })}>All alerts</Link>} />
      {alerts.length === 0 ? (
        <EmptyState title="No open alerts">Demo Studio can send the AODB ETA change or a telemetry sample.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {alerts.map((a, i) => {
            const level = escalation(a, state.clock)
            return (
              <li key={a.id} className={cn('rounded-panel p-3', i === 0 && a.status === 'New' ? 'bg-accent-soft' : 'bg-raised')}>
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {a.title}
                  <Tag tone={a.severity === 'critical' ? 'danger' : 'warning'}>{a.severity}</Tag>
                </p>
                <p className="mt-1 text-xs text-body">{a.detail}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span className="tabular">{wita(a.raisedAt)} WITA</span>· {a.origin}
                  {level > 0 && <Tag tone="danger">{ESCALATION[level]}</Tag>}
                </p>
                {a.impactRefs.length > 0 && (
                  <p className="mt-1.5 flex flex-wrap gap-2">
                    {a.impactRefs.slice(0, 5).map((r) => (
                      <RecLink key={r} id={r} />
                    ))}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  {a.status === 'New' && (
                    <Button size="sm" variant="solid" onClick={() => act({ type: 'acknowledgeAlert', alertId: a.id }, `${a.id} acknowledged`)}>
                      Acknowledge
                    </Button>
                  )}
                  <Link to={a.incidentId ? `/operations/incidents?id=${a.incidentId}` : `/operations/incidents?alert=${a.id}`} className={buttonStyles({ size: 'sm' })}>
                    {a.incidentId ? `Open ${a.incidentId}` : 'Review impact'}
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

const AXIS_START = at('09:30')
const AXIS_MIN = 120
const pos = (iso: string) => Math.min(100, Math.max(0, (diffMin(iso, AXIS_START) / AXIS_MIN) * 100))
const BAR: Record<Task['status'], string> = {
  Unassigned: 'bg-warning-soft text-warning',
  Scheduled: 'bg-info-soft text-info-text',
  Blocked: 'bg-danger text-white',
  InProgress: 'bg-invert text-on-invert',
  Submitted: 'bg-invert text-on-invert',
  Verified: 'bg-success-soft text-success',
  Cancelled: 'bg-control text-muted',
}

function ServiceTimeline() {
  const { state } = useDemo()
  const proposed = new Map(state.proposals.filter((p) => p.status === 'Pending' && p.kind === 'task-reschedule').flatMap((p) => p.items.map((i) => [i.targetId, i] as const)))
  const ticks = ['09:30', '10:00', '10:30', '11:00', '11:30']
  return (
    <Card className="lg:col-span-2">
      <CardHeader title="DEMO-101 service timeline" action={<span className="text-xs text-muted">Pending changes shown dashed</span>} />
      {state.tasks.length === 0 ? (
        <EmptyState title="No tasks yet" action={<Link to="/passengers/JRN-001" className={buttonStyles({ size: 'sm', variant: 'solid' })}>Confirm the JRN-001 order</Link>}>
          Tasks appear once the concierge confirms the service order.
        </EmptyState>
      ) : (
        <div className="space-y-2">
          <div className="relative ml-28 h-4 text-[11px] text-muted">
            {ticks.map((t) => (
              <span key={t} className="absolute -translate-x-1/2 tabular" style={{ left: `${pos(at(t))}%` }}>
                {t}
              </span>
            ))}
          </div>
          {state.tasks.map((t) => {
            const next = proposed.get(t.id)
            return (
              <Link key={t.id} to={`/ground?task=${t.id}`} className="flex items-center gap-2 rounded-xl hover:bg-raised">
                <span className="w-26 shrink-0 truncate text-xs">
                  <span className="font-mono text-muted">{t.id}</span> {t.name}
                </span>
                <span className="relative h-7 flex-1 rounded-lg bg-raised">
                  {next?.newStart && next.newEnd && (
                    <span className="absolute inset-y-0.5 rounded-md border-2 border-dashed border-warning" style={{ left: `${pos(next.newStart)}%`, width: `${pos(next.newEnd) - pos(next.newStart)}%` }} />
                  )}
                  <span className={cn('absolute inset-y-1 flex items-center truncate rounded-md px-1.5 text-[11px] font-medium', BAR[t.status])} style={{ left: `${pos(t.startAt)}%`, width: `${Math.max(4, pos(t.endAt) - pos(t.startAt))}%` }}>
                    {t.status}
                  </span>
                </span>
              </Link>
            )
          })}
        </div>
      )}
    </Card>
  )
}

export function LiveOps() {
  const { state } = useDemo()
  const ready = taskReadiness(state)
  const gse = gseAvailability(state)
  const staleFeeds = state.feeds.filter(feedStale)
  const weather = state.feeds.find((f) => f.id === 'weather') as Feed
  const avsec = state.feeds.find((f) => f.id === 'avsec') as Feed
  return (
    <>
      <PageIntro action={<Link to="/operations/incidents" className={buttonStyles({ variant: 'accent' })}>Alerts & incidents</Link>}>
        One view of flights, service readiness, equipment and feeds. AOCC coordinates; each domain owner approves its own change.
      </PageIntro>
      <KpiRow>
        <Kpi label="Movements today" value={state.flights.length} sub={`${state.flights.filter((f) => f.status === 'delayed').length} delayed`} basis="Flight movements from the simulated AODB feed" to="/operations" />
        <Kpi label="Task readiness" value={ratioText(ready.num, ready.den)} sub={`${ready.num} of ${ready.den} tasks with a valid resource`} basis="Required tasks assigned with available, unheld resources / required tasks" to="/ground" tone={ready.num < ready.den ? 'warning' : undefined} />
        <Kpi label="Open incidents" value={openIncidents(state).length} sub={`${state.alerts.filter((a) => a.status === 'New').length} alerts not acknowledged`} basis="Incidents not closed" to="/operations/incidents" tone={openIncidents(state).length ? 'danger' : undefined} />
        <Kpi label="Feeds" value={`${state.feeds.length - staleFeeds.length}/${state.feeds.length}`} sub={staleFeeds.length ? `${staleFeeds.length} stale or offline` : 'All current (simulated)'} basis="Feeds updated within their window" to="/demo" tone={staleFeeds.length ? 'warning' : undefined} />
      </KpiRow>
      <div className="grid gap-4 lg:grid-cols-3">
        <FlightTable />
        <AlertQueue />
        <ServiceTimeline />
        <Card>
          <CardHeader title="Equipment readiness" action={<Link to="/ground/gse" className={buttonStyles({ size: 'sm' })}>Fleet</Link>} />
          <p className="mb-3 text-sm text-muted">{ratioText(gse.num, gse.den)} of ground equipment available</p>
          <ul className="space-y-1.5">
            {state.assets
              .filter((a) => a.category === 'GSE')
              .map((a) => (
                <li key={a.id}>
                  <Link to={`/assets/${a.id}`} className="flex items-center justify-between gap-2 rounded-xl bg-raised px-3 py-2 text-sm hover:bg-control">
                    <span className="min-w-0 truncate">{a.name}</span>
                    <Status status={a.health === 'Warning' && a.availability !== 'MaintenanceHold' ? 'Warning' : a.availability} />
                  </Link>
                </li>
              ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Weather & security" action={<SimTag />} />
          <div className="space-y-2 text-sm">
            <p className="flex items-start gap-3 rounded-panel bg-raised p-3">
              <CloudSun aria-hidden className="mt-0.5 size-4 text-muted" />
              <span>
                29 °C, light crosswind, no advisory above informational.
                <span className="block text-xs text-muted">{feedStale(weather) ? 'Stale: confirm with BMKG manually' : `Updated ${age(state, weather)} min ago`}</span>
              </span>
            </p>
            <p className="flex items-start gap-3 rounded-panel bg-raised p-3">
              <ShieldCheck aria-hidden className="mt-0.5 size-4 text-muted" />
              <span>
                AVSEC aggregate status: normal. Read-only reference from M4; AOCC makes no access decisions.
                <span className="block text-xs text-muted">{feedStale(avsec) ? 'Stale: status unknown' : `Updated ${age(state, avsec)} min ago`}</span>
              </span>
            </p>
          </div>
        </Card>
        <Card>
          <CardHeader title="Passenger journeys" action={<Link to="/passengers" className={buttonStyles({ size: 'sm' })}>All</Link>} />
          <ul className="space-y-2">
            {state.journeys.map((j) => {
              const flight = state.flights.find((f) => f.id === j.flightId)
              return (
                <li key={j.id}>
                  <Link to={`/passengers/${j.id}`} className="block rounded-panel bg-raised p-3 text-sm hover:bg-control">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium">{j.id}</span>
                      <Status status={j.status === 'planned' ? 'Scheduled' : j.status === 'registered' ? 'Not planned' : 'InProgress'} />
                    </span>
                    <span className="mt-1 block text-muted">
                      {flight?.displayNo} · {j.guestIds.length} guests · ETA {flight ? wita(flight.estimatedAt) : '—'}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title="Feed health" action={<Link to="/demo" className={buttonStyles({ size: 'sm' })}>Change in Demo Studio</Link>} />
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {state.feeds.map((f) => (
              <FeedChip key={f.id} feed={f} />
            ))}
          </div>
        </Card>
      </div>
    </>
  )
}
