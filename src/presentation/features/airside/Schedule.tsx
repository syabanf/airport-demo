import { useState } from 'react'
import { Clock, PlaneLanding, PlaneTakeoff, Radio, Search, X } from 'lucide-react'
import { flightInfo } from '@/domain/airside'
import { followsFeed, isDone, isLate, STANDS, stays, stayWith } from '@/domain/airsideRules'
import type { DemoState, Flight } from '@/domain/model'
import { nameIn } from '@/domain/recordKit'
import { addMin, isBefore, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { ratioText } from '@/lib/format'
import { DeviceStrip } from '../../business/DeviceStrip'
import { Kpi, KpiRow, LinkButton, PageIntro, RecLink, RoleHint, SimTag, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { Facts, MilestoneList, TimeDialog } from './parts'

const STATUSES = ['scheduled', 'delayed', 'landed', 'departed'] as const
const DIRECTIONS = [
  { value: 'all', label: 'All' },
  { value: 'arrival', label: 'Arrivals' },
  { value: 'departure', label: 'Departures' },
] as const

/** Estimated time, with the one before it when it moved. */
function Estimate({ flight }: { flight: Flight }) {
  const moved = flight.previousEstimate && flight.previousEstimate !== flight.estimatedAt
  return (
    <span className="whitespace-nowrap tabular">
      <span className={cn(isLate(flight) && 'font-semibold text-warning')}>{wita(flight.estimatedAt)}</span>
      {moved && flight.previousEstimate && <span className="ml-1.5 text-xs text-muted line-through">{wita(flight.previousEstimate)}</span>}
    </span>
  )
}

/** The two decisions on a flight. Flights with planned guest services take a new estimate through the AODB feed, so their tasks move with it. */
function FlightActions({ flight }: { flight: Flight }) {
  const { state } = useDemo()
  const { act, actAs } = useAct()
  const [dialog, setDialog] = useState<'estimate' | 'actual'>()
  if (isDone(flight)) return <p className="text-xs text-muted">This flight has {flight.status}. Its times stay as they are.</p>
  const feed = followsFeed(state, flight)
  const landing = flight.direction === 'arrival'
  const close = () => setDialog(undefined)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" onClick={() => setDialog('estimate')}>
        {feed ? <Radio aria-hidden className="size-3.5" /> : <Clock aria-hidden className="size-3.5" />} {feed ? 'Send AODB update' : 'Change estimate'}
      </Button>
      <Button size="sm" variant="solid" onClick={() => setDialog('actual')}>
        {landing ? <PlaneLanding aria-hidden className="size-3.5" /> : <PlaneTakeoff aria-hidden className="size-3.5" />} {landing ? 'Set landed' : 'Set departed'}
      </Button>
      <RoleHint role="airside" />
      {dialog === 'estimate' && feed && (
        <TimeDialog
          title={`New estimate for ${flight.displayNo}`} kicker="Simulated AODB feed" label="New estimate (WITA)" confirm="Send update" initial={addMin(flight.estimatedAt, 30)} earliest={state.clock} onClose={close}
          onSubmit={(newEta) => actAs('system', { type: 'updateFlightMock', flightId: flight.id, newEta, sourceVersion: flight.sourceVersion + 1 }, 'AODB update received')}
        >
          Guest services follow this flight. The airport database sends its estimate, and the ground tasks and the pickup get proposals for the new time.
        </TimeDialog>
      )}
      {dialog === 'estimate' && !feed && (
        <TimeDialog title={`New estimate for ${flight.displayNo}`} kicker={`Planned ${wita(flight.scheduledAt)}`} label="New estimate (WITA)" reasonLabel="Reason" confirm="Save estimate" initial={flight.estimatedAt} earliest={state.clock} onClose={close} onSubmit={(time, reason) => act({ type: 'changeEstimate', flightId: flight.id, time, reason }, 'Estimate changed')} />
      )}
      {dialog === 'actual' && (
        <TimeDialog
          title={`${flight.displayNo} ${landing ? 'landed' : 'departed'}`} kicker={`Expected ${wita(flight.estimatedAt)}`} label={landing ? 'Landing time (WITA)' : 'Time off the stand (WITA)'} confirm={landing ? 'Set landed' : 'Set departed'} onClose={close}
          initial={isBefore(state.clock, flight.estimatedAt) ? state.clock : flight.estimatedAt} onSubmit={(time) => act({ type: 'setFlightActual', flightId: flight.id, time }, `${flight.displayNo} ${landing ? 'landed' : 'departed'}`)}
        >
          The demo clock says {wita(state.clock)}. Enter that time or an earlier one.
        </TimeDialog>
      )}
    </div>
  )
}

function FlightPanel({ flight, onClose }: { flight: Flight; onClose: () => void }) {
  const { state } = useDemo()
  const info = flightInfo(flight)
  const stay = stayWith(state, flight.id)
  const journeys = state.journeys.filter((j) => j.flightId === flight.id)
  const slot = state.slots.find((r) => r.flightId === flight.id)
  const partner = stay?.arrival?.id === flight.id ? stay.departure : stay?.arrival
  return (
    <Card className="order-first h-fit xl:order-none">
      <CardHeader
        title={flight.displayNo}
        action={
          <>
            <Status status={flight.status} />
            <Button size="icon-sm" aria-label="Close flight details" onClick={onClose}>
              <X aria-hidden className="size-4" />
            </Button>
          </>
        }
      />
      <div className="space-y-4">
        <FlightActions key={flight.id} flight={flight} />
        <Facts
          rows={[
            ['Aircraft', `${info.aircraft}, ${info.size}`],
            ['Registration', info.registration],
            [flight.direction === 'arrival' ? 'From' : 'To', info.place],
            ['Passengers', info.pax],
            ['Operator', nameIn(state.accounts, flight.accountId)],
            ['Maximum take-off weight', `${info.mtowTon} t`],
            ['Planned', wita(flight.scheduledAt)],
            ['Estimated', <Estimate key="e" flight={flight} />],
          ]}
        />
        {stay && (
          <section>
            <h3 className="mb-2 text-sm font-semibold">Milestones</h3>
            <MilestoneList stay={stay} />
          </section>
        )}
        <section>
          <h3 className="mb-2 text-sm font-semibold">Linked records</h3>
          <div className="flex flex-wrap gap-2">
            <LinkButton to={`/airside/stands?id=${flight.id}`}>{flight.stand ?? 'Needs a stand'}</LinkButton>
            <LinkButton to={`/airside/acdm?id=${flight.id}`}>Turnaround</LinkButton>
            {partner && <LinkButton to={`/airside?id=${partner.id}`}>Same aircraft: {partner.displayNo}</LinkButton>}
            {slot && <LinkButton to={`/airside/slots?id=${slot.id}`}>Slot {slot.id}</LinkButton>}
            {journeys.map((j) => (
              <LinkButton key={j.id} to={`/passengers/${j.id}`}>
                Journey {j.id}
              </LinkButton>
            ))}
            <LinkButton to={`/operations?flight=${flight.id}`}>Live map</LinkButton>
          </div>
        </section>
      </div>
    </Card>
  )
}

const textOf = (f: Flight, s: DemoState) => {
  const info = flightInfo(f)
  return [f.id, f.displayNo, f.category, f.stand, info.registration, info.place, nameIn(s.accounts, f.accountId)].join(' ').toLowerCase()
}

/** Airport operational database: every movement of the day, with its estimates and actual times. */
export function Schedule() {
  const { state } = useDemo()
  const [direction = 'all', setDirection] = useParam('dir')
  const [status, setStatus] = useParam('status')
  const [q = '', setQ] = useParam('q')
  const [id, setId] = useParam('id')
  const flights = state.flights.toSorted((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
  const found = flights.filter((f) => (direction === 'all' || f.direction === direction) && textOf(f, state).includes(q.trim().toLowerCase()))
  const rows = found.filter((f) => !status || f.status === status)
  const selected = flights.find((f) => f.id === id)
  const late = flights.filter(isLate).length
  const delayed = flights.filter((f) => f.status === 'delayed').length
  const inUse = stays(state).filter((x) => x.stand && !x.tentative && x.departure?.status !== 'departed' && !isBefore(state.clock, x.from) && isBefore(state.clock, x.to)).length
  return (
    <>
      <PageIntro>Every flight of the day from the airport database (AODB). Open a flight to change its estimate or log when it moved.</PageIntro>
      <DeviceStrip module="M2" />
      <KpiRow>
        <Kpi label="Movements today" value={flights.length} sub={`${flights.filter(isDone).length} done`} basis="All arrivals and departures in the schedule" to="/airside" />
        <Kpi label="On time" value={ratioText(flights.length - late, flights.length)} sub="Within 15 min of plan" basis="Flights whose latest time is at most 15 minutes after the plan, divided by all flights" to="/airside" />
        <Kpi label="Delayed" value={delayed} tone={delayed ? 'warning' : undefined} basis="Flights still to come that run more than 15 minutes after the plan" to="/airside?status=delayed" />
        <Kpi label="Stands in use" value={`${inUse} of ${STANDS.length}`} basis="Stands that hold an aircraft at the demo clock" to="/airside/stands" />
      </KpiRow>
      <div className={cn('grid grid-cols-1 gap-4', selected && 'xl:grid-cols-[minmax(0,1fr)_400px]')}>
        <Card>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Tabs label="Direction" options={DIRECTIONS} value={DIRECTIONS.find((d) => d.value === direction)?.value ?? 'all'} onChange={(v) => setDirection(v === 'all' ? undefined : v)} />
            <Input className="h-10 w-full sm:w-64" icon={<Search className="size-4" />} placeholder="Flight, registration, city" aria-label="Search flights" value={q} onChange={(e) => setQ(e.target.value)} />
            <FilterChips label="Filter by status" options={STATUSES.map((value) => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) }))} value={STATUSES.find((x) => x === status)} counts={Object.fromEntries(STATUSES.map((x) => [x, found.filter((f) => f.status === x).length]))} total={found.length} onChange={setStatus} />
          </div>
          {rows.length === 0 ? (
            <EmptyState title="No flights match" action={<LinkButton to="/airside">Clear filters</LinkButton>}>
              Try another number, city or status.
            </EmptyState>
          ) : (
            <TableWrap label="Flight schedule">
              <thead>
                <tr>
                  {['Flight', 'Aircraft', 'From / to', 'Pax', 'Stand', 'Planned', 'Estimated', 'Status'].map((h) => (
                    <th key={h} className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => {
                  const info = flightInfo(f)
                  const Icon = f.direction === 'arrival' ? PlaneLanding : PlaneTakeoff
                  return (
                    <tr key={f.id} onClick={() => setId(f.id)} className={cn('cursor-pointer hover:bg-raised', f.id === id && 'bg-raised')}>
                      <td className={td}>
                        <button type="button" aria-pressed={f.id === id} className="flex cursor-pointer items-center gap-2 font-medium whitespace-nowrap hover:underline">
                          <Icon aria-label={f.direction} className="size-4 text-muted" /> {f.displayNo}
                        </button>
                      </td>
                      <td className={td}>
                        <span className="block whitespace-nowrap">{info.aircraft}</span>
                        <span className="font-mono text-xs text-muted">{info.registration}</span>
                      </td>
                      <td className={td}>{info.place}</td>
                      <td className={cn(td, 'tabular')}>{info.pax}</td>
                      <td className={cn(td, 'whitespace-nowrap')}>{f.stand ?? <span className="text-warning">Needs a stand</span>}</td>
                      <td className={cn(td, 'tabular')}>{wita(f.scheduledAt)}</td>
                      <td className={td}>
                        <Estimate flight={f} />
                      </td>
                      <td className={td}>
                        <Status status={f.status} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </TableWrap>
          )}
          <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
            <SimTag>AODB feed</SimTag> Updated {wita(state.feeds.find((f) => f.id === 'aodb')?.updatedAt ?? state.clock)} WITA. Story flight <RecLink id="FLT-001">DEMO-101</RecLink> follows the feed.
          </p>
        </Card>
        {selected && <FlightPanel flight={selected} onClose={() => setId(undefined)} />}
      </div>
    </>
  )
}
