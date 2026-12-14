import { useState } from 'react'
import { Bus, Car, Plane, Ship, type LucideIcon } from 'lucide-react'
import type { Journey } from '@/domain/model'
import { TRAFFIC } from '@/domain/samples'
import { addMin, isBefore, wita } from '@/domain/time'
import { accessMinutes, onwardOptions, sailings, travelAlerts, tripClash, type LegMode, type OnwardOption } from '@/domain/transport'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { PageIntro, RecLink, RoleHint, SimTag, TableWrap, td, th } from '../../business/parts'
import { seriesColor } from '../../charts/colors'
import { LineChart } from '../../charts/LineChart'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { Meter } from '../../ui/Meter'
import { EmptyState } from '../../ui/States'

const ICON: Record<LegMode, LucideIcon> = { car: Car, shuttle: Bus, ferry: Ship, flight: Plane, helicopter: Plane }

/** Moving the pickup makes sense for a car trip that can still change. */
function ApplyToTrip({ option, journey }: { option: OnwardOption; journey: Journey }) {
  const { state } = useDemo()
  const { act } = useAct()
  const trip = state.trips.find((t) => t.journeyId === journey.id && (t.status === 'Confirmed' || t.status === 'Scheduled'))
  const pickupAt = option.pickupAt
  if (!trip || !pickupAt || isBefore(pickupAt, state.clock)) return null
  if (trip.proposedPickupAt)
    return (
      <span className="text-xs text-warning">
        <RecLink id={trip.id} /> has a pickup change to approve
      </span>
    )
  if (trip.pickupAt === pickupAt) return <span className="text-xs text-muted">{trip.id} already fits this option</span>
  const end = addMin(pickupAt, Math.round((Date.parse(trip.dropoffAt) - Date.parse(trip.pickupAt)) / 60_000))
  const clash = tripClash(state, { ...trip, pickupAt, dropoffAt: end }, trip.id)
  return (
    <>
      <Button size="sm" onClick={() => act({ type: 'proposePickup', tripId: trip.id, pickupAt, reason: `Fits "${option.title}" for ${journey.id}.` }, 'Pickup change proposed')}>
        Apply to {trip.id}, pickup {wita(pickupAt)}
      </Button>
      <RoleHint role="dispatcher" />
      {(clash.vehicleId ?? clash.driverId) && <span className="text-xs text-warning">{clash.vehicleId ?? clash.driverId}</span>}
    </>
  )
}

function Option({ option, journey, chosen }: { option: OnwardOption; journey: Journey; chosen: boolean }) {
  const { act } = useAct()
  const Icon = ICON[option.mode]
  const first = option.steps[0]!
  const last = option.steps.at(-1)!
  return (
    <li className={cn('rounded-panel p-4', chosen ? 'bg-accent-soft' : 'bg-raised')}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-control">
          <Icon aria-hidden className="size-4" />
        </span>
        <div className="min-w-40 flex-1">
          <p className="text-sm font-semibold">{option.title}</p>
          <p className="text-xs text-muted">{option.note}</p>
        </div>
        <div className="text-right text-sm">
          <p className="font-semibold tabular">
            {wita(first.from)} → {wita(last.to)}
          </p>
          <p className="text-xs text-muted tabular">{idr(option.fare)}</p>
        </div>
      </div>
      <ol className="mt-3 space-y-1 text-xs text-body">
        {option.steps.map((x) => (
          <li key={x.text} className="flex gap-3">
            <span className="font-mono text-muted tabular">
              {wita(x.from)}-{wita(x.to)}
            </span>
            {x.text}
          </li>
        ))}
      </ol>
      <div className="mt-3 flex items-center gap-3 text-xs">
        <span className="text-muted">Confidence</span>
        <Meter label={`Confidence of ${option.title}`} value={option.confidence / 100} tone={option.confidence >= 70 ? 'success' : 'accent'} className="max-w-40 flex-1" />
        <span className="tabular">{option.confidence}%</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="solid" disabled={chosen} onClick={() => act({ type: 'addLeg', journeyId: journey.id, optionId: option.id }, 'Added to the itinerary')}>
          {chosen ? 'In the itinerary' : 'Add to itinerary'}
        </Button>
        <ApplyToTrip option={option} journey={journey} />
      </div>
    </li>
  )
}

function Onward() {
  const { state } = useDemo()
  const { act } = useAct()
  const [picked, setJourney] = useParam('journey')
  const arriving = state.journeys.filter((j) => state.flights.some((f) => f.id === j.flightId && f.direction === 'arrival'))
  const journey = arriving.find((j) => j.id === picked) ?? arriving[0]
  if (!journey) return <EmptyState title="No arriving journey">Register a guest on an arriving flight first.</EmptyState>
  const flight = state.flights.find((f) => f.id === journey.flightId)
  const leg = state.legs.find((l) => l.journeyId === journey.id)
  return (
    <Card>
      <CardHeader
        title="Onward journey"
        action={<Select aria-label="Journey" value={journey.id} onChange={(e) => setJourney(e.target.value)} options={arriving.map((j) => ({ value: j.id, label: `${j.id} · ${state.guests.find((g) => g.id === j.guestIds[0])?.name ?? 'Guest'} · ${state.flights.find((f) => f.id === j.flightId)?.displayNo ?? ''}` }))} />}
      />
      <p className="mb-3 text-sm text-body">
        {flight?.displayNo} lands at <span className="font-semibold tabular">{wita(flight?.estimatedAt ?? state.clock)}</span> WITA. Every time below follows that arrival, the traffic and the ferry.
      </p>
      {leg && (
        <p className="mb-3 flex flex-wrap items-center gap-2 rounded-panel bg-success-soft p-3 text-sm text-success">
          {leg.title} is in the itinerary, {wita(leg.departAt)} to {wita(leg.arriveAt)}.
          <Button size="sm" variant="ghost" onClick={() => act({ type: 'removeLeg', legId: leg.id }, 'Removed from the itinerary')}>
            Remove
          </Button>
        </p>
      )}
      <ul className="space-y-2">
        {onwardOptions(state, journey).map((o) => (
          <Option key={o.id} option={o} journey={journey} chosen={leg?.optionId === o.id} />
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">Confidence is a rule: the waiting time before each connection less today's delays. Flight and ferry seats are booked with the operator.</p>
    </Card>
  )
}

function RoadTime() {
  const { state } = useDemo()
  const [hour, setHour] = useState<number>()
  const index = hour ?? Math.max(0, TRAFFIC.hours.findIndex((h) => h === wita(state.clock).slice(0, 2)))
  const delay = state.travel.roadDelay
  const minutes = (TRAFFIC.minutes[index] ?? TRAFFIC.free) + delay
  return (
    <Card>
      <CardHeader title="Access-road travel time" action={<SimTag />} />
      <LineChart
        label="Minutes from Negara to the curb by hour"
        labels={TRAFFIC.hours.map((h) => `${h}:00`)}
        format={(v) => `${v} min`}
        onPick={setHour}
        series={[
          { id: 'forecast', label: delay ? 'Forecast with delay' : 'Forecast', values: TRAFFIC.minutes.map((m) => m + delay), color: seriesColor(1), area: true },
          { id: 'free', label: 'Free road', values: TRAFFIC.minutes.map(() => TRAFFIC.free), color: seriesColor(0), muted: true },
        ]}
      />
      <p className="mt-3 rounded-panel bg-info-soft p-3 text-sm text-info-text">
        {TRAFFIC.hours[index]}:00 takes {minutes} min, {minutes - TRAFFIC.free} min more than a free road. Leave Negara {minutes} min before the pickup. Select an hour to compare.
      </p>
    </Card>
  )
}

function Ferry() {
  const { state } = useDemo()
  const boats = sailings(state).filter((f) => isBefore(state.clock, f.departAt))
  const boatOf = (j: Journey) => onwardOptions(state, j).find((o) => o.mode === 'ferry')?.steps.at(-1)?.from
  return (
    <Card className="xl:col-span-2">
      <CardHeader title="Ferry Gilimanuk–Ketapang" action={<SimTag>Simulated partner feed</SimTag>} />
      <TableWrap label="Ferry timetable">
        <thead>
          <tr>
            {['Sailing', 'Departs', 'Arrives', 'Status', 'First boat for'].map((h) => (
              <th key={h} className={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {boats.slice(0, 8).map((f) => (
            <tr key={f.id}>
              <td className={`${td} font-mono text-xs`}>{f.id}</td>
              <td className={`${td} tabular`}>{wita(f.departAt)}</td>
              <td className={`${td} tabular`}>{wita(f.arriveAt)}</td>
              <td className={td}>{f.delay ? `${f.delay} min late` : 'On time'}</td>
              <td className={td}>
                <span className="flex flex-wrap gap-2">
                  {state.journeys
                    .filter((j) => boatOf(j) === f.departAt)
                    .map((j) => (
                      <RecLink key={j.id} id={j.id} />
                    ))}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      {boats.length === 0 && <p className="mt-3 text-sm text-muted">No boat is left today.</p>}
      <p className="mt-2 text-xs text-muted">Times are WITA at both ports. The crossing takes one hour.</p>
    </Card>
  )
}

export function Connections() {
  const { state } = useDemo()
  return (
    <>
      <PageIntro>Plan the way on after landing: by car, shuttle, ferry or flight. Times and fares are demo values, so tickets stay with the operator.</PageIntro>
      <ul className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Travel alerts">
        {travelAlerts(state).map((a) => (
          <li key={a.id} className={cn('rounded-panel p-3 text-sm', a.tone === 'warning' ? 'bg-warning-soft text-warning' : 'bg-info-soft text-info-text')}>
            <p className="font-semibold">{a.title}</p>
            <p className="mt-0.5 text-xs">{a.detail}</p>
          </li>
        ))}
        <li className="rounded-panel bg-raised p-3 text-sm">
          <p className="font-semibold">Road now: {accessMinutes(state, state.clock)} min</p>
          <p className="mt-0.5 text-xs text-muted">Negara to the curb, free road {TRAFFIC.free} min.</p>
        </li>
      </ul>
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <Onward />
        <RoadTime />
        <Ferry />
      </div>
    </>
  )
}
