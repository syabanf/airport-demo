import { Link, useNavigate } from 'react-router'
import { Fingerprint, Search } from 'lucide-react'
import { requestOpen } from '@/domain/care'
import type { Journey } from '@/domain/model'
import { wita } from '@/domain/time'
import { DeviceStrip } from '../../business/DeviceStrip'
import { Kpi, KpiRow, PageIntro, RoleHint, SimTag } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { Meter } from '../../ui/Meter'
import { EmptyState } from '../../ui/States'
import { JOURNEY_STATUS, journeyProgress, JourneyStatus, maskedGuest } from './journey'
import { NewJourney } from './NewJourney'

const STATUSES = Object.keys(JOURNEY_STATUS) as Journey['status'][]

function OneIdPanel() {
  const { state } = useDemo()
  return (
    <Card>
      <CardHeader title="One ID consent" icon={<Fingerprint aria-hidden className="size-5 text-muted" />} action={<SimTag />} />
      <p className="mb-3 text-sm text-muted">The guest decides in the app. Without consent an officer checks the documents. This demo captures no faces.</p>
      <ul className="max-h-[560px] space-y-2 overflow-y-auto">
        {state.guests.map((g) => {
          const journey = state.journeys.find((j) => j.guestIds.includes(g.id))
          const passed = state.touchpoints.filter((t) => t.guestId === g.id).length
          return (
            <li key={g.id}>
              <Link to={journey ? `/passengers/${journey.id}?tab=clearance` : `/data/guests?q=${g.id}`} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised px-3 py-2.5 text-sm hover:bg-control">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{maskedGuest(g)}</span>
                  <span className="block text-xs text-muted">{journey ? `${passed} of 4 touchpoints` : 'No journey today'}</span>
                </span>
                <StatusPill tone={g.biometricConsent ? 'success' : 'neutral'}>{g.biometricConsent ? 'Consented' : 'No consent'}</StatusPill>
              </Link>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export function Journeys() {
  const { state } = useDemo()
  const navigate = useNavigate()
  const [q = '', setQ] = useParam('q')
  const [status, setStatus] = useParam('status')
  const [creating, setCreating] = useParam('new')
  const rows = state.journeys
    .map((journey) => ({ journey, flight: state.flights.find((f) => f.id === journey.flightId), account: state.accounts.find((a) => a.id === journey.accountId)?.name ?? '', guests: state.guests.filter((g) => journey.guestIds.includes(g.id)) }))
    .toSorted((a, b) => Date.parse(a.flight?.estimatedAt ?? '') - Date.parse(b.flight?.estimatedAt ?? ''))
  const found = rows.filter((r) => `${r.journey.id} ${r.flight?.displayNo} ${r.account} ${r.guests.map(maskedGuest).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()))
  const counts = Object.fromEntries(STATUSES.map((x) => [x, found.filter((r) => r.journey.status === x).length]))
  const shown = found.filter((r) => !status || r.journey.status === status)
  const open = state.journeys.filter((j) => j.status !== 'completed')
  return (
    <>
      <PageIntro
        action={
          <>
            <RoleHint role="concierge" />
            <Button variant="accent" onClick={() => setCreating('1')}>
              New journey
            </Button>
          </>
        }
      >
        Every premium journey with its flight, guests and services. Open one to quote, confirm and look after the guests.
      </PageIntro>
      {creating && <NewJourney onClose={() => setCreating()} />}
      <DeviceStrip module="M3" />
      <KpiRow>
        <Kpi label="Open journeys" value={open.length} sub={`${open.reduce((t, j) => t + j.guestIds.length, 0)} guests`} basis="Journeys not completed yet" to="/passengers" />
        <Kpi label="Open requests" value={state.serviceRequests.filter(requestOpen).length} basis="Guest and FBO requests not done or cancelled" to="/passengers/requests" />
        <Kpi label="Waiting in chat" value={state.conversations.filter((c) => c.waitingSince).length} tone={state.conversations.some((c) => c.waitingSince) ? 'warning' : undefined} basis="Guests who wait for a person" to="/passengers/concierge" />
        <Kpi label="In the lounges" value={state.reservations.filter((r) => r.status === 'CheckedIn').reduce((t, r) => t + r.quantity, 0)} basis="Guests checked in to Lounge A and B" to="/passengers/lounge" />
      </KpiRow>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Passenger journeys" />
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Input className="h-10 w-full sm:w-64" icon={<Search aria-hidden className="size-4" />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Journey, flight, guest or account" aria-label="Search journeys" />
            <FilterChips label="Journey status" options={STATUSES.map((value) => ({ value, label: JOURNEY_STATUS[value].label }))} value={status as Journey['status'] | undefined} counts={counts} total={found.length} onChange={setStatus} />
          </div>
          {shown.length === 0 ? (
            <EmptyState
              title="No journey matches"
              action={
                <Button size="sm" onClick={() => navigate('/passengers', { replace: true })}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {shown.map(({ journey, flight, account }) => {
                const { lines, done } = journeyProgress(state, journey)
                return (
                  <li key={journey.id}>
                    <Link to={`/passengers/${journey.id}`} className="block rounded-panel bg-raised p-4 transition-transform hover:-translate-y-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-accent-text">{journey.id}</span>
                        <JourneyStatus status={journey.status} />
                      </span>
                      <span className="mt-2 block text-base font-semibold">
                        {flight?.displayNo} · {flight?.direction === 'arrival' ? 'ETA' : 'ETD'} <span className="tabular">{flight ? wita(flight.estimatedAt) : 'not set'}</span> WITA
                      </span>
                      <span className="mt-1 block text-xs text-muted">
                        {journey.guestIds.length} {journey.guestIds.length === 1 ? 'guest' : 'guests'} · {account}
                      </span>
                      <span className="mt-3 flex items-center gap-2 text-xs text-muted">
                        <Meter value={lines.length ? done / lines.length : 0} tone="success" label={`${journey.id} services verified`} className="flex-1" />
                        <span className="tabular">{lines.length ? `${done}/${lines.length} verified` : 'No services'}</span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
        <OneIdPanel />
      </div>
    </>
  )
}
