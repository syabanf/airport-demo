import { Link } from 'react-router'
import { CloudSun, PlaneTakeoff, ShieldCheck, TriangleAlert } from 'lucide-react'
import { airfieldStatus, flightInfo, weatherNow, type Condition } from '@/domain/airside'
import { securityStatus } from '@/domain/avsec'
import { ladder } from '@/domain/control'
import { flightReadiness, gseAvailability, openIncidents, taskReadiness } from '@/domain/kpi'
import { seatedIn } from '@/domain/lounge'
import type { DemoState, Feed, FeedId, Flight } from '@/domain/model'
import { openFlights } from '@/domain/simulate'
import { diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { ratioText } from '@/lib/format'
import { DeviceStrip } from '../../business/DeviceStrip'
import { Kpi, KpiRow, PageIntro, RecLink, SimTag, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Dot, Tag } from '../../ui/Badge'
import { BarList } from '../../ui/BarList'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'
import { EscalationTag, ORIGIN, severityTone } from './AlertParts'
import { FlightPanel } from './FlightPanel'
import { ServiceTimeline } from './ServiceTimeline'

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
  const [focus] = useParam('flight')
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
                <td className={cn(td, 'tabular')}>{delta === 0 ? <span className="text-xs text-muted">On time</span> : <Tag tone={delta > 0 ? 'warning' : 'info'}>{`${delta > 0 ? '+' : ''}${delta} min`}</Tag>}</td>
                <td className={td}>
                  <Status status={flightReadiness(state, f)} />
                </td>
                <td className={td}>{journey ? <RecLink id={journey.id} /> : <span className="text-xs text-muted">No guests booked</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </TableWrap>
    </Card>
  )
}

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
          {alerts.map((a, i) => (
            <li key={a.id} className={cn('rounded-panel p-3', i === 0 && a.status === 'New' ? 'bg-accent-soft' : 'bg-raised')}>
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                {a.title}
                <Tag tone={severityTone(a.severity)}>{a.severity}</Tag>
              </p>
              <p className="mt-1 text-xs text-body">{a.detail}</p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="tabular">{wita(a.raisedAt)} WITA</span>· {ORIGIN[a.origin]}
                <EscalationTag step={ladder(a, state.clock)} />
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
          ))}
        </ul>
      )}
    </Card>
  )
}

const CONDITION_ICON = { weather: CloudSun, airfield: PlaneTakeoff, security: ShieldCheck }

function ConditionTile({ icon, to, condition, feed, stale }: { icon: keyof typeof CONDITION_ICON; to: string; condition: Condition; feed: Feed; stale: string }) {
  const { state } = useDemo()
  const Icon = CONDITION_ICON[icon]
  return (
    <Link to={to} className="flex items-start gap-3 rounded-panel bg-raised p-3 text-sm hover:bg-control">
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 font-medium">
          <Dot tone={feedStale(feed) ? 'warning' : condition.tone} /> {condition.label}
        </span>
        <span className="mt-0.5 block text-body">{condition.detail}</span>
        <span className="block text-xs text-muted">{feedStale(feed) ? stale : `Updated ${age(state, feed)} min ago`}</span>
      </span>
    </Link>
  )
}

/** People on today's flights, from the passenger count of each aircraft. */
function PassengersToday() {
  const { state } = useDemo()
  const pax = (flights: readonly Flight[]) => flights.reduce((t, f) => t + flightInfo(f).pax, 0)
  const next = openFlights(state)
  const done = state.flights.filter((f) => !next.includes(f))
  const tiles: ReadonlyArray<readonly [string, number, string]> = [
    ['On today\'s list', pax(state.flights), '/data/flights'],
    ['Landed or left', pax(done), '/data/flights'],
    ['Still to come', pax(next), '/data/flights'],
    ['In the lounges now', state.lounges.reduce((t, l) => t + seatedIn(state, l.id), 0), '/passengers/lounge'],
  ]
  return (
    <Card>
      <CardHeader title="Passengers today" action={<Link to="/passengers" className={buttonStyles({ size: 'sm' })}>Journeys</Link>} />
      <ul className="mb-4 grid grid-cols-2 gap-2">
        {tiles.map(([label, value, to]) => (
          <li key={label}>
            <Link to={to} className="block rounded-panel bg-raised px-3 py-2 hover:bg-control">
              <span className="block text-xl font-medium tabular">{value}</span>
              <span className="block text-xs text-muted">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
      <BarList empty="No more flights today." items={next.slice(0, 5).map((f) => ({ key: f.id, label: `${wita(f.estimatedAt)} ${f.displayNo} ${f.direction}`, value: flightInfo(f).pax, text: `${flightInfo(f).pax} guests`, to: `?flight=${f.id}` }))} />
    </Card>
  )
}

export function LiveOps() {
  const { state } = useDemo()
  const ready = taskReadiness(state)
  const gse = gseAvailability(state)
  const staleFeeds = state.feeds.filter(feedStale)
  const [flightId, setFlight] = useParam('flight')
  const flight = state.flights.find((f) => f.id === flightId)
  const feed = (id: FeedId) => state.feeds.find((f) => f.id === id) as Feed
  return (
    <>
      <PageIntro action={<Link to="/operations/incidents" className={buttonStyles({ variant: 'accent' })}>Alerts & incidents</Link>}>
        One view of flights, guests, machines and feeds. The control room coordinates. Each owner approves their own change.
      </PageIntro>
      <DeviceStrip module="M1" />
      <KpiRow>
        <Kpi label="Movements today" value={state.flights.length} sub={`${state.flights.filter((f) => f.status === 'delayed').length} delayed`} basis="Flight movements from the simulated AODB feed" to="/operations" />
        <Kpi label="Task readiness" value={ratioText(ready.num, ready.den)} sub={`${ready.num} of ${ready.den} tasks with a valid resource`} basis="Required tasks assigned with available, unheld resources / required tasks" to="/ground" tone={ready.num < ready.den ? 'warning' : undefined} />
        <Kpi label="Open incidents" value={openIncidents(state).length} sub={`${state.alerts.filter((a) => a.status === 'New').length} alerts not acknowledged`} basis="Incidents not closed" to="/operations/incidents" tone={openIncidents(state).length ? 'danger' : undefined} />
        <Kpi label="Feeds" value={`${state.feeds.length - staleFeeds.length}/${state.feeds.length}`} sub={staleFeeds.length ? `${staleFeeds.length} stale or offline` : 'All current (simulated)'} basis="Feeds updated within their window" to="/demo" tone={staleFeeds.length ? 'warning' : undefined} />
      </KpiRow>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {flight && <FlightPanel key={flight.id} flight={flight} onClose={() => setFlight(undefined)} />}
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
        <PassengersToday />
        <Card>
          <CardHeader title="Weather & security" action={<SimTag />} />
          <div className="space-y-2">
            <ConditionTile icon="weather" to="/airside/weather" condition={weatherNow(state)} feed={feed('weather')} stale="Feed is stale: call the weather office to confirm" />
            <ConditionTile icon="airfield" to="/airside/safety" condition={airfieldStatus(state)} feed={feed('aodb')} stale="Feed is stale: ask the tower to confirm" />
            <ConditionTile icon="security" to="/security" condition={securityStatus(state)} feed={feed('avsec')} stale="Feed is stale: call the security supervisor" />
          </div>
          <p className="mt-3 text-xs text-muted">The control room reads these. Airside and security officers decide.</p>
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
                      {flight?.displayNo} · {j.guestIds.length} guests · ETA {flight ? wita(flight.estimatedAt) : 'not known'}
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
