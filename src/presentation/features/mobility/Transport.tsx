import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Car, Plane, TriangleAlert } from 'lucide-react'
import type { DemoState, Trip, TripStatus } from '@/domain/model'
import { parkingCounts } from '@/domain/rules'
import { at, diffMin, isBefore, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { Kpi, KpiRow, LinkButton, PageIntro, ReasonDialog, RecLink, SimTag, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'

const NEXT_LABEL: Partial<Record<TripStatus, string>> = { Scheduled: 'Dispatch', Dispatched: 'Mark arrived', Arrived: 'Start trip', InProgress: 'Complete trip' }
const pendingFor = (s: DemoState, trip: Trip) => s.proposals.find((p) => p.kind === 'trip-reschedule' && p.status === 'Pending' && p.items[0]?.targetId === trip.id)

function TripPanel({ trip }: { trip: Trip }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [rejecting, setRejecting] = useState(false)
  const proposal = pendingFor(state, trip)
  const change = proposal?.items[0]
  const vehicle = state.vehicles.find((v) => v.id === trip.vehicleId)
  const driver = state.staff.find((s) => s.id === trip.driverId)
  const flight = trip.journeyId ? state.flights.find((f) => f.id === state.journeys.find((j) => j.id === trip.journeyId)?.flightId) : undefined
  const next = NEXT_LABEL[trip.status]
  return (
    <Card>
      <CardHeader title={`Trip ${trip.id}`} action={<Status status={trip.status} />} />
      <dl className="grid grid-cols-2 gap-3 text-sm">
        {[
          ['Pickup', `${wita(trip.pickupAt)} WITA`],
          ['Drop-off', `${wita(trip.dropoffAt)} WITA`],
          ['Vehicle', `${vehicle?.name ?? trip.vehicleId} · ${trip.vehicleId}`],
          ['Driver', driver ? `${driver.name} · ${driver.id}` : trip.driverId],
          ['Destination', trip.destination],
          ['Journey', trip.journeyId ?? 'Other service'],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {proposal && change?.newStart && (
        <div className="mt-4 rounded-panel border border-warning bg-warning-soft p-4 text-sm">
          <p className="flex items-center gap-2 font-semibold text-warning">
            <TriangleAlert aria-hidden className="size-4" />
            {flight ? `${flight.displayNo} ETA changed` : 'Pickup change proposed'}
          </p>
          <p className="mt-1 text-body">
            Pickup <span className="tabular">{wita(trip.pickupAt)}</span> → proposed <span className="font-semibold tabular">{wita(change.newStart)}</span> WITA ({diffMin(change.newStart, trip.pickupAt) > 0 ? '+' : ''}
            {diffMin(change.newStart, trip.pickupAt)} min). {change.conflict ? `Conflict: ${change.conflict}.` : `No conflict on ${trip.vehicleId}.`}
          </p>
          <p className="mt-1 text-xs text-muted">The guest sees the new pickup only after you approve. {proposal.id}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="accent" size="sm" onClick={() => act({ type: 'approveProposal', proposalId: proposal.id }, 'Pickup change approved')}>
              Approve adjustment
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setRejecting(true)}>
              Reject
            </Button>
          </div>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {trip.status === 'Confirmed' && (
          <Button variant="solid" size="sm" onClick={() => act({ type: 'confirmTrip', tripId: trip.id }, `${trip.id} scheduled`)}>
            Confirm trip
          </Button>
        )}
        {next && (
          <Button variant="solid" size="sm" onClick={() => act({ type: 'advanceTrip', tripId: trip.id }, `${trip.id}: ${next.toLowerCase()}`)}>
            {next}
          </Button>
        )}
        {trip.status === 'Completed' && (
          <Button variant="accent" size="sm" onClick={() => act({ type: 'verifyTrip', tripId: trip.id }, `${trip.id} verified`)}>
            Verify completion
          </Button>
        )}
        {trip.lineId && <RecLink id={trip.lineId} className="self-center">Service line {trip.lineId}</RecLink>}
      </div>
      <p className="mt-2 text-xs text-muted">Dispatch opens 30 min before pickup. Start and complete follow the demo clock. Verification creates the one transfer charge.</p>
      <RouteSketch trip={trip} />
      <ReasonDialog
        open={rejecting}
        title={`Reject the pickup change for ${trip.id}?`}
        label="Why reject it?"
        confirm="Reject change"
        onClose={() => setRejecting(false)}
        onConfirm={(reason) => {
          if (proposal && act({ type: 'rejectProposal', proposalId: proposal.id, reason }, 'Pickup change rejected')) setRejecting(false)
        }}
      />
    </Card>
  )
}

/** Generic, fictional route: airport curb to the partner hotel. Not a map. */
function RouteSketch({ trip }: { trip: Trip }) {
  const progress = { Dispatched: 0.05, Arrived: 0.05, InProgress: 0.55, Completed: 1, Verified: 1 }[trip.status as string] ?? 0
  const x = 30 + progress * 260
  const y = 60 - Math.sin(progress * Math.PI) * 30
  return (
    <figure className="mt-4 rounded-panel bg-raised p-3">
      <svg viewBox="0 0 320 90" role="img" aria-label={`Generic route preview, ${Math.round(progress * 100)}% along`} className="h-24 w-full">
        <path d="M30 60 Q 160 0 290 60" fill="none" stroke="var(--color-line-strong)" strokeWidth="4" strokeLinecap="round" strokeDasharray="2 8" />
        <circle cx="30" cy="60" r="7" fill="var(--color-invert)" />
        <circle cx="290" cy="60" r="7" fill="var(--color-info)" />
        <circle cx={x} cy={y} r="6" fill="var(--color-accent)" />
        <text x="30" y="84" textAnchor="middle" fontSize="10" fill="var(--color-muted)">
          BEA curb
        </text>
        <text x="290" y="84" textAnchor="middle" fontSize="10" fill="var(--color-muted)">
          Hotel (demo)
        </text>
      </svg>
      <figcaption className="text-xs text-muted">Generic route preview, about 30 min simulated drive. No live map or traffic feed.</figcaption>
    </figure>
  )
}

/** Trip bars on a 09:00–12:00 axis. */
function TripTimeline({ trips, selected, onPick }: { trips: readonly Trip[]; selected?: string; onPick: (id: string) => void }) {
  const start = at('09:00')
  const span = 180
  const pos = (iso: string) => Math.min(100, Math.max(0, (diffMin(iso, start) / span) * 100))
  return (
    <div>
      <div className="mb-2 flex justify-between text-xs text-subtle tabular">
        {['09:00', '10:00', '11:00', '12:00'].map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <ul className="space-y-2">
        {trips.map((t) => (
          <li key={t.id} className="relative h-9 rounded-xl bg-raised">
            <button
              type="button"
              onClick={() => onPick(t.id)}
              aria-label={`${t.id} ${wita(t.pickupAt)} to ${wita(t.dropoffAt)}`}
              className={cn('absolute inset-y-1 cursor-pointer rounded-lg px-2 text-left text-xs font-medium whitespace-nowrap', t.id === selected ? 'bg-accent-strong text-white' : 'bg-invert text-on-invert')}
              style={{ left: `${pos(t.pickupAt)}%`, width: `${Math.max(8, pos(t.dropoffAt) - pos(t.pickupAt))}%` }}
            >
              {t.id}
            </button>
            {t.proposedPickupAt && <span aria-hidden className="absolute inset-y-1 rounded-lg border-2 border-dashed border-warning" style={{ left: `${pos(t.proposedPickupAt)}%`, width: `${Math.max(8, pos(t.dropoffAt) - pos(t.pickupAt))}%` }} />}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Transport() {
  const { state } = useDemo()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const trips = state.trips.filter((t) => t.status !== 'Cancelled')
  const selectedId = params.get('trip') ?? trips.find((t) => t.journeyId)?.id ?? trips[0]?.id
  const selected = trips.find((t) => t.id === selectedId)
  const ready = state.vehicles.filter((v) => v.status === 'available' && v.kind !== 'Helicopter (partner)').length
  const atRisk = trips.filter((t) => t.proposedPickupAt).length
  const park = parkingCounts(state)
  const pick = (id: string) => setParams({ trip: id }, { replace: true })

  return (
    <>
      <PageIntro action={<><LinkButton to="/data/trips">Edit trips</LinkButton><LinkButton to="/data/vehicles">Edit vehicles</LinkButton></>}>Vehicles and pickups follow the flight. A changed ETA proposes a new pickup that the dispatcher approves before the guest sees it.</PageIntro>
      <KpiRow>
        <Kpi label="Trips today" value={trips.length} sub={`${trips.filter((t) => t.status === 'Verified').length} verified`} basis="Trips not cancelled on the demo day" to="/mobility" />
        <Kpi label="Ready vehicles" value={ready} sub={`of ${state.vehicles.filter((v) => v.kind !== 'Helicopter (partner)').length} road vehicles`} basis="Road vehicles with status available" to="/mobility" />
        <Kpi label="At-risk pickups" value={atRisk} tone={atRisk ? 'warning' : undefined} sub={atRisk ? 'Change waiting for approval' : 'None'} basis="Trips with a proposed pickup change not yet approved" to={atRisk ? `/mobility?trip=${trips.find((t) => t.proposedPickupAt)?.id}` : '/mobility'} />
        <Kpi label="Parking available" value={park.available} sub={`${park.occupied} occupied · ${park.reserved} reserved`} basis="Capacity − occupied − reserved" to="/mobility/parking" />
      </KpiRow>
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Trips" />
            {trips.length === 0 ? (
              <EmptyState title="No trips yet">Confirming a transfer line on a journey creates its trip.</EmptyState>
            ) : (
              <ul className="space-y-2">
                {trips.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => pick(t.id)}
                      aria-current={t.id === selected?.id || undefined}
                      className={cn('flex w-full cursor-pointer flex-wrap items-center gap-2 rounded-panel p-3 text-left text-sm transition-colors', t.id === selected?.id ? 'bg-accent-soft' : 'bg-raised hover:bg-control')}
                    >
                      <span className="font-mono text-xs font-semibold">{t.id}</span>
                      <span className="min-w-0 flex-1 truncate">{t.label}</span>
                      <span className="tabular">
                        {wita(t.pickupAt)}
                        {t.proposedPickupAt && <span className="text-warning"> → {wita(t.proposedPickupAt)}</span>}
                      </span>
                      <Status status={t.status} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Trip timeline" />
            <TripTimeline trips={trips.filter((t) => isBefore(t.pickupAt, at('12:00')) && isBefore(at('09:00'), t.dropoffAt))} selected={selected?.id} onPick={pick} />
          </Card>
          <Card>
            <CardHeader title="Vehicles" action={<SimTag>Partner fleet</SimTag>} />
            <ul className="grid gap-3 sm:grid-cols-2">
              {state.vehicles.map((v) => {
                const concept = v.kind === 'Helicopter (partner)'
                const current = trips.find((t) => t.vehicleId === v.id && t.status !== 'Verified')
                return (
                  <li key={v.id}>
                    <button type="button" disabled={!current} onClick={() => current && pick(current.id)} className="w-full rounded-panel bg-raised p-3 text-left text-sm enabled:cursor-pointer enabled:hover:bg-control">
                      <span className="flex items-center gap-2">
                        {concept ? <Plane aria-hidden className="size-4 text-muted" /> : <Car aria-hidden className="size-4 text-muted" />}
                        <span className="font-medium">{v.name}</span>
                        <span className="ml-auto font-mono text-xs text-muted">{v.id}</span>
                      </span>
                      <span className="mt-1 block text-xs text-muted">
                        {concept ? 'Concept only: no reservation is made in this demo' : `${v.seats} seats · ${v.status}${current ? ` · on ${current.id}` : ''}`}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </Card>
        </div>
        <div className="min-w-0">
          {selected ? (
            <TripPanel key={selected.id} trip={selected} />
          ) : (
            <Card>
              <EmptyState title="Pick a trip" action={<Button size="sm" onClick={() => navigate('/passengers/JRN-001')}>Book a transfer on JRN-001</Button>} />
            </Card>
          )}
        </div>
      </div>
    </>
  )
}
