import { Link } from 'react-router'
import { ArrowRight, CircleCheck, Zap, Boxes, Car, ListChecks, Plane, Radar, ShieldCheck, Wallet, Wind } from 'lucide-react'
import { airfieldStatus } from '@/domain/airside'
import { securityStatus } from '@/domain/avsec'
import { assetAvailability, contribution, flightReadiness, funnel, openAlerts, openIncidents, revenue, taskReadiness } from '@/domain/kpi'
import { SRS_TARGETS } from '@/domain/samples'
import { diffMin, wita } from '@/domain/time'
import { ROLES } from '@/domain/catalogue'
import { workFor } from '@/domain/work'
import { idr, percent, ratioText } from '@/lib/format'
import { Kpi, KpiRow, LinkButton, PageIntro, RecLink, Status, TableWrap, td, th } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { Card, CardHeader } from '../../ui/Card'
import { BarList } from '../../ui/BarList'

/** What needs attention: at most three items, by severity then age. */
function useAttention() {
  const { state } = useDemo()
  const rank = { critical: 0, warning: 1, info: 2 } as const
  const alerts = openAlerts(state)
    .filter((a) => !a.incidentId || state.incidents.find((i) => i.id === a.incidentId)?.status !== 'Closed')
    .sort((a, b) => rank[a.severity] - rank[b.severity])
    .map((a) => ({ id: a.id, title: a.title, why: a.detail, to: a.incidentId ?? a.id, tone: a.severity }))
  const proposals = state.proposals
    .filter((p) => p.status === 'Pending')
    .map((p) => ({ id: p.id, title: `${p.id} waits for ${p.kind === 'trip-reschedule' ? 'the dispatcher' : 'the ground supervisor'}`, why: p.reason, to: p.id, tone: 'warning' as const }))
  return [...alerts, ...proposals].slice(0, 3)
}

/** The current role's open decisions and steps, most urgent first, each one a link to where it is done. */
function YourWork() {
  const { state, role } = useDemo()
  const items = workFor(state, role)
  const others = (Object.keys(ROLES) as (keyof typeof ROLES)[]).filter((r) => r !== role && workFor(state, r).length > 0)
  return (
    <Card className="mb-4">
      <CardHeader title={`Your work as ${ROLES[role].name}`} icon={<Zap aria-hidden className="size-5 text-accent" />} action={items.length > 0 && <span className="text-sm text-muted tabular">{items.length} open</span>} />
      {items.length === 0 ? (
        <p className="flex flex-wrap items-center gap-2 rounded-panel bg-raised px-4 py-3 text-sm text-body">
          <CircleCheck aria-hidden className="size-4 text-success" />
          Nothing waits for this role.
          {others.length > 0 && <span className="text-muted">Work is waiting for {others.map((r) => ROLES[r].name).join(', ')}: switch role in the header.</span>}
        </p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {items.slice(0, 6).map((w) => (
            <li key={w.id}>
              <Link to={w.to} className="group flex h-full items-start gap-3 rounded-panel bg-raised p-3 transition-colors hover:bg-control">
                <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${w.urgent ? 'bg-accent' : 'bg-subtle'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{w.title}</span>
                  <span className="block truncate text-xs text-muted">{w.detail}</span>
                </span>
                <ArrowRight aria-hidden className="mt-1 size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

const CAPABILITIES = [
  { key: 'M1', label: 'Operations Center', icon: Radar, to: '/operations' },
  { key: 'M2', label: 'Flight Ops & Airside', icon: Wind, to: '/airside' },
  { key: 'M3', label: 'Passenger & FBO', icon: Plane, to: '/passengers' },
  { key: 'M4', label: 'Security & Safety', icon: ShieldCheck, to: '/security' },
  { key: 'M5', label: 'Ground Operations', icon: ListChecks, to: '/ground' },
  { key: 'M6', label: 'Asset & Energy', icon: Boxes, to: '/assets' },
  { key: 'M7', label: 'Mobility', icon: Car, to: '/mobility' },
  { key: 'M8', label: 'Commercial & Finance', icon: Wallet, to: '/finance' },
] as const

export function Overview() {
  const { state } = useDemo()
  const ready = taskReadiness(state)
  const assets = assetAvailability(state)
  const money = revenue(state)
  const contrib = contribution(state)
  const attention = useAttention()
  const airfield = airfieldStatus(state)
  const security = securityStatus(state)
  const pendingSlots = state.slots.filter((x) => x.status === 'Requested').length
  const inside = state.reservations.filter((r) => r.status === 'CheckedIn').reduce((n, r) => n + r.quantity, 0)
  const changed = state.flights.filter((f) => f.previousEstimate).length
  const held = state.assets.filter((a) => a.availability === 'MaintenanceHold' || a.availability === 'UnderMaintenance')
  const pendingTrip = state.proposals.find((p) => p.kind === 'trip-reschedule' && p.status === 'Pending')
  const draft = state.invoices.find((i) => i.status === 'Draft' || i.status === 'PendingApproval')

  const capabilityStatus: Record<(typeof CAPABILITIES)[number]['key'], { status: string; next: string }> = {
    M1: { status: `${openIncidents(state).length} open incidents · ${state.alerts.filter((a) => a.status === 'New').length} new alerts`, next: state.alerts.some((a) => a.status === 'New') ? 'Acknowledge the new alert' : 'Monitor flights and feeds' },
    M2: { status: `${airfield.label}: ${airfield.detail}`, next: pendingSlots ? `Decide ${pendingSlots} slot ${pendingSlots > 1 ? 'requests' : 'request'}` : 'Watch milestones and stands' },
    M3: { status: `${state.journeys.length} journeys · ${inside} guests in the lounges`, next: state.orders.length ? 'Track service progress' : 'Quote services for JRN-001' },
    M4: { status: `${security.label}: ${security.detail}`, next: security.tone === 'success' ? 'Review hazards and passes' : 'Review open detections' },
    M5: { status: `Task readiness ${ratioText(ready.num, ready.den)}`, next: state.tasks.some((t) => t.status === 'Blocked') ? 'Assign backup equipment' : state.tasks.some((t) => t.status === 'Unassigned') ? 'Generate the assignment plan' : 'Verify submitted work' },
    M6: { status: held.length ? `${held.map((a) => a.id).join(', ')} on hold` : 'No equipment on hold', next: state.recommendations.some((r) => r.state === 'Pending' && r.targetId.startsWith('AST-GPU')) ? 'Review the GPU condition warning' : 'Review energy proposal' },
    M7: { status: `${state.trips.length} trips today`, next: pendingTrip ? 'Approve the revised pickup' : 'Confirm upcoming trips' },
    M8: { status: `${idr(money.issued)} issued · ${idr(money.paid)} paid`, next: draft ? `Move ${draft.id} through approval` : 'Bill verified services' },
  }

  return (
    <>
      <PageIntro>
        Current operating health, business risk and service value for {wita(state.clock)} WITA, from the shared demo state.
      </PageIntro>

      <YourWork />

      <KpiRow>
        <Kpi label="Flight movements" value={state.flights.length} sub={changed ? `${changed} changed by AODB` : 'All on schedule'} basis="Movements from the AODB mock for the demo day" to="/operations" tone={changed ? 'warning' : undefined} />
        <Kpi label="Services ready" value={ratioText(ready.num, ready.den)} sub={`${ready.num} of ${ready.den} required tasks resourced`} basis="Task readiness = required tasks with an approved, unblocked resource / required tasks" to="/ground" tone={ready.num < ready.den ? 'warning' : undefined} />
        <Kpi label="Assets ready" value={ratioText(assets.num, assets.den)} sub={held.length ? `${held.length} on maintenance hold` : 'No holds'} basis="Asset availability = available or assigned assets / registered assets (health is separate)" to="/assets" tone={held.length ? 'danger' : undefined} />
        <Kpi label="Invoiced revenue" value={idr(money.issued)} sub={`Draft ${idr(money.draft)} · paid ${idr(money.paid)}`} basis="Issued invoices only; draft and paid shown apart" to="/finance" />
      </KpiRow>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Today's flights and journeys" action={<LinkButton to="/data/flights">All {state.flights.length} flights</LinkButton>} />
          <TableWrap label="Flights today">
            <thead>
              <tr>
                <th className={th}>Flight</th>
                <th className={th}>ETA / ETD</th>
                <th className={th}>Change</th>
                <th className={th}>Journey</th>
                <th className={th}>Readiness</th>
              </tr>
            </thead>
            <tbody>
              {state.flights.slice(0, 6).map((f) => {
                const journey = state.journeys.find((j) => j.flightId === f.id)
                const delta = f.previousEstimate ? diffMin(f.estimatedAt, f.scheduledAt) : 0
                return (
                  <tr key={f.id}>
                    <td className={td}>
                      <Link to={`/operations?flight=${f.id}`} className="font-medium hover:underline">
                        {f.displayNo}
                      </Link>
                      <span className="block text-xs text-muted">{f.direction === 'arrival' ? 'Arrival' : 'Departure'} · {f.category}</span>
                    </td>
                    <td className={`${td} tabular`}>
                      {f.previousEstimate && <span className="mr-1 text-muted line-through">{wita(f.previousEstimate)}</span>}
                      {wita(f.estimatedAt)}
                    </td>
                    <td className={`${td} tabular`}>{delta ? <span className="font-semibold text-warning">+{delta} min</span> : '–'}</td>
                    <td className={td}>{journey ? <RecLink id={journey.id} /> : <span className="text-muted">–</span>}</td>
                    <td className={td}>
                      <Status status={flightReadiness(state, f)} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </TableWrap>
        </Card>

        <Card>
          <CardHeader title="What needs attention" />
          {attention.length === 0 ? (
            <p className="rounded-panel bg-success-soft px-4 py-3 text-sm text-success">Nothing needs a decision right now.</p>
          ) : (
            <ul className="space-y-2">
              {attention.map((a) => (
                <li key={a.id} className="rounded-panel bg-raised p-3">
                  <p className="flex items-center justify-between gap-2 text-sm font-semibold">
                    {a.title}
                    <Status status={a.tone === 'critical' ? 'Critical' : 'Pending'} />
                  </p>
                  <p className="mt-1 text-xs text-muted">{a.why}</p>
                  <RecLink id={a.to} className="mt-2 inline-block">
                    Open {a.to} →
                  </RecLink>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Service fulfilment" action={<LinkButton to="/orders">Orders</LinkButton>} />
          <BarList items={funnel(state).map((f) => ({ key: f.key, label: f.label, value: f.value, text: String(f.value), to: '/orders' }))} empty="No confirmed service lines yet. Quote JRN-001 to start." />
        </Card>

        <Card>
          <CardHeader title="Financial visibility" action={<LinkButton to="/finance/billing">Billing</LinkButton>} />
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {(
              [
                ['Eligible, unbilled', idr(money.eligible)],
                ['Draft', idr(money.draft)],
                ['Issued', idr(money.issued)],
                ['Paid (simulated)', idr(money.paid)],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="rounded-panel bg-raised p-3">
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="mt-1 font-medium tabular">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-muted">
            JRN-001 service contribution: <span className="font-semibold text-fg tabular">{idr(contrib.contribution)}</span>
            {contrib.margin !== null && ` (${percent(contrib.margin)} margin)`}. Contribution, not profit or cash.
          </p>
        </Card>

        <Card>
          <CardHeader title="SRS targets" />
          <p className="mb-3 text-xs text-muted">Targets from the SRS for reference only. The demo does not claim to meet them.</p>
          <ul className="space-y-1.5 text-sm">
            {SRS_TARGETS.map((t) => (
              <li key={t.label} className="flex justify-between gap-3">
                <span className="text-body">{t.label}</span>
                <span className="font-medium tabular">{t.target}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <h2 className="mt-6 mb-3 text-lg font-semibold">Eight modules</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {CAPABILITIES.map((c) => {
          const info = capabilityStatus[c.key]
          return (
            <Link key={c.key} to={c.to} data-motion="rise" className="group flex gap-3 rounded-card border border-line bg-card p-4 shadow-card transition-transform hover:-translate-y-1">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-raised">
                <c.icon aria-hidden className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between text-sm font-semibold">
                  {c.label}
                  <span className="font-mono text-[11px] text-muted">{c.key}</span>
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted">{info.status}</span>
                <span className="mt-2 flex items-center gap-1 text-xs font-medium text-accent-text">
                  {info.next} <ArrowRight aria-hidden className="size-3" />
                </span>
              </span>
            </Link>
          )
        })}
      </div>
    </>
  )
}
