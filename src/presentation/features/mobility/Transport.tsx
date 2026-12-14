import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Car, Plane, Plus } from 'lucide-react'
import { tripBlocker } from '@/domain/landside'
import type { Trip } from '@/domain/model'
import { diffMin, isBefore, wita } from '@/domain/time'
import { rideInfo } from '@/domain/transport'
import { cn } from '@/lib/cn'
import { idr, idrShort } from '@/lib/format'
import { DeviceStrip } from '../../business/DeviceStrip'
import { Kpi, KpiRow, LinkButton, PageIntro, SimTag, Status } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { NewTrip } from './NewTrip'
import { TripPanel } from './TripPanel'
import { TripTimeline } from './TripTimeline'

const GROUPS = {
  plan: { label: 'To plan', has: (t: Trip) => t.status === 'Confirmed' || t.status === 'Scheduled' },
  road: { label: 'Moving', has: (t: Trip) => t.status === 'Dispatched' || t.status === 'Arrived' || t.status === 'InProgress' },
  done: { label: 'Done', has: (t: Trip) => t.status === 'Completed' || t.status === 'Verified' },
  cancelled: { label: 'Cancelled', has: (t: Trip) => t.status === 'Cancelled' },
} as const
type Group = keyof typeof GROUPS
const GROUP_IDS = Object.keys(GROUPS) as Group[]

function Fleet({ onPick }: { onPick: (tripId: string) => void }) {
  const { state } = useDemo()
  return (
    <Card>
      <CardHeader title="Vehicles" action={<SimTag>Partner fleet</SimTag>} />
      <ul className="grid gap-3 sm:grid-cols-2">
        {state.vehicles.map((v) => {
          const open = state.trips.filter((t) => t.vehicleId === v.id && !GROUPS.done.has(t) && t.status !== 'Cancelled').toSorted((a, b) => a.pickupAt.localeCompare(b.pickupAt))
          const current = open[0]
          const away = current && rideInfo(state, current).minutesAway
          const Icon = v.kind === 'Helicopter (partner)' ? Plane : Car
          const text = current ? `${current.id} at ${wita(current.pickupAt)}${away ? `, ${away} min away` : ''}` : v.status === 'available' ? 'Free' : v.status
          const body = (
            <>
              <span className="flex items-center gap-2">
                <Icon aria-hidden className="size-4 shrink-0 text-muted" />
                <span className="truncate font-medium">{v.name}</span>
                <span className="ml-auto font-mono text-xs text-muted">{v.id}</span>
              </span>
              <span className="mt-1 block text-xs text-muted">
                {v.seats} seats · {text}
              </span>
            </>
          )
          return (
            <li key={v.id} className="rounded-panel bg-raised text-sm">
              {current ? (
                <button type="button" onClick={() => onPick(current.id)} className="w-full cursor-pointer rounded-panel p-3 text-left hover:bg-control">
                  {body}
                </button>
              ) : (
                <div className="p-3">{body}</div>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export function Transport() {
  const { state } = useDemo()
  const navigate = useNavigate()
  const [tripId, pick] = useParam('trip')
  const [group, setGroup] = useParam('status')
  const [booking, setBooking] = useState(false)
  const trips = state.trips.toSorted((a, b) => a.pickupAt.localeCompare(b.pickupAt))
  const live = trips.filter((t) => t.status !== 'Cancelled')
  const shown = group && Object.hasOwn(GROUPS, group) ? trips.filter(GROUPS[group as Group].has) : live
  const selected = trips.find((t) => t.id === tripId) ?? live.find((t) => t.journeyId) ?? live[0]
  const road = state.vehicles.filter((v) => v.kind !== 'Helicopter (partner)')
  const free = road.filter((v) => v.status === 'available' && !live.some((t) => t.vehicleId === v.id && !GROUPS.done.has(t) && !isBefore(state.clock, t.pickupAt) && isBefore(state.clock, t.dropoffAt)))
  const moved = live.filter((t) => t.proposedPickupAt)
  const checks = live.filter((t) => t.status === 'Confirmed' && tripBlocker(state, t))
  const next = live.find((t) => GROUPS.plan.has(t) && isBefore(state.clock, t.pickupAt))
  const fares = live.filter((t) => t.fare)
  return (
    <>
      <PageIntro
        action={
          <>
            <LinkButton to="/data/trips" size="md">
              Edit trips
            </LinkButton>
            <LinkButton to="/data/vehicles" size="md">
              Edit vehicles
            </LinkButton>
            <Button variant="accent" onClick={() => setBooking(true)}>
              <Plus aria-hidden className="size-4" /> New trip
            </Button>
          </>
        }
      >
        Vehicles and pickups follow the flight. A changed arrival proposes a new pickup, and the dispatcher approves it before the guest sees it.
      </PageIntro>
      <DeviceStrip module="M7" />
      <KpiRow>
        <Kpi label="Trips today" value={live.length} sub={next ? `Next in ${diffMin(next.pickupAt, state.clock)} min, ${next.id}` : 'No pickup ahead'} basis="Trips of the demo day that are not cancelled" to="/mobility" />
        <Kpi label="Free road vehicles" value={free.length} sub={`of ${road.length}`} basis="Available road vehicles without a trip at this minute" to="/mobility" />
        <Kpi label="Needs a decision" value={moved.length + checks.length} tone={moved.length + checks.length ? 'warning' : undefined} sub={`Pickup changes ${moved.length}, weather checks ${checks.length}`} basis="Pickup changes to approve and helicopter flights without a weather check" to={`/mobility?trip=${(moved[0] ?? checks[0] ?? selected)?.id ?? ''}`} />
        <Kpi label="Fares booked" value={idrShort(fares.reduce((n, t) => n + (t.fare ?? 0), 0))} sub={`${idr(fares.filter((t) => t.receiptId).reduce((n, t) => n + (t.fare ?? 0), 0))} paid`} basis="Fares of trips booked here. Transfers on a service order bill through the order." to="/mobility" />
      </KpiRow>
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Trips" />
            <FilterChips
              label="Trip status"
              className="mb-3"
              options={GROUP_IDS.map((id) => ({ value: id, label: GROUPS[id].label }))}
              value={group as Group | undefined}
              counts={Object.fromEntries(GROUP_IDS.map((id) => [id, trips.filter(GROUPS[id].has).length]))}
              total={live.length}
              onChange={setGroup}
            />
            {shown.length === 0 ? (
              <EmptyState title="No trip here" action={<Button size="sm" onClick={() => setBooking(true)}>New trip</Button>}>
                Book one, or confirm a transfer line on a journey.
              </EmptyState>
            ) : (
              <ul className="space-y-2">
                {shown.map((t) => (
                  <li key={t.id}>
                    <button type="button" onClick={() => pick(t.id)} aria-current={t.id === selected?.id || undefined} className={cn('flex w-full cursor-pointer flex-wrap items-center gap-2 rounded-panel p-3 text-left text-sm transition-colors', t.id === selected?.id ? 'bg-accent-soft' : 'bg-raised hover:bg-control')}>
                      <span className="font-mono text-xs font-semibold">{t.id}</span>
                      <span className="min-w-24 flex-[1_1_9rem]">
                        {t.label}, {t.destination}
                      </span>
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
            <TripTimeline trips={live} now={state.clock} selected={selected?.id} onPick={pick} />
          </Card>
          <Fleet onPick={pick} />
        </div>
        <div className="min-w-0">
          {selected ? (
            <TripPanel key={selected.id} trip={selected} />
          ) : (
            <Card>
              <EmptyState title="No trip yet" action={<Button size="sm" onClick={() => navigate('/passengers/JRN-001')}>Book a transfer on JRN-001</Button>} />
            </Card>
          )}
        </div>
      </div>
      {booking && (
        <NewTrip
          onClose={() => setBooking(false)}
          onBooked={(id) => {
            setBooking(false)
            pick(id)
          }}
        />
      )}
    </>
  )
}
