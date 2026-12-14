import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowRight, IdCard, Printer } from 'lucide-react'
import type { Journey, ServiceOrder } from '@/domain/model'
import { wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { EventList, LinkButton, PageIntro, RecLink, RoleHint, SimTag, Status } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { AmendOrder } from '../orders/AmendOrder'
import { orderSummary } from '../orders/lineInfo'
import { OrderLines } from '../orders/OrderLines'
import { QuotationDialog } from '../orders/Quotation'
import { GuestPreferences } from './GuestPreferences'
import { JourneyStatus } from './journey'
import { JourneyBookings } from './JourneyBookings'
import { MessageGuest } from './MessageGuest'
import { OneIdStrip } from './OneId'
import { ServicePlanner } from './ServicePlanner'

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'orders', label: 'Service order' },
  { value: 'bookings', label: 'Bookings and requests' },
  { value: 'preferences', label: 'Guests' },
  { value: 'clearance', label: 'One ID and clearance' },
  { value: 'activity', label: 'Activity' },
] as const
type Tab = (typeof TABS)[number]['value']

/** The confirmed order with its records and the actions that still make sense. */
function ConfirmedOrder({ journey, order }: { journey: Journey; order: ServiceOrder }) {
  const { state } = useDemo()
  const [printing, setPrinting] = useState(false)
  const { live, total, status, invoice } = orderSummary(state, order)
  const trip = state.trips.find((t) => t.journeyId === journey.id)
  const links: [string, string, string][] = [
    ['Service order', `/orders/${order.id}`, `${order.id} · ${live.length} services`],
    ['Ground tasks', '/ground', `${state.tasks.filter((t) => live.some((l) => l.id === t.lineId)).length} tasks`],
    ['Transfer', trip ? `/mobility?trip=${trip.id}` : '/mobility', trip ? `${trip.id} · ${wita(trip.pickupAt)} WITA` : 'None'],
    ['Billing', invoice ? `/finance/invoices?id=${invoice.id}` : '/finance/billing', invoice?.id ?? 'Not invoiced yet'],
  ]
  return (
    <Card>
      <CardHeader title="Confirmed services" action={<Status status={status} />} />
      <p className="text-[28px] leading-none font-medium tabular">{idr(total)}</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {links.map(([label, to, value]) => (
          <li key={label}>
            <Link to={to} className="flex items-center justify-between gap-2 rounded-panel bg-raised px-3 py-2.5 text-sm hover:bg-control">
              <span>
                <span className="block text-xs text-muted">{label}</span>
                <span className="font-medium">{value}</span>
              </span>
              <ArrowRight aria-hidden className="size-4 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <AmendOrder order={order} />
        <Button onClick={() => setPrinting(true)}>
          <Printer aria-hidden className="size-4" /> Print order
        </Button>
        <RoleHint role="concierge" />
      </div>
      {printing && <QuotationDialog order={order} onClose={() => setPrinting(false)} />}
    </Card>
  )
}

export function JourneyDetail() {
  const { journeyId = '' } = useParams()
  const { state } = useDemo()
  const [tabParam, setTab] = useParam('tab')
  const tab: Tab = TABS.find((t) => t.value === tabParam)?.value ?? 'overview'
  const journey = state.journeys.find((j) => j.id === journeyId)
  if (!journey) {
    return (
      <EmptyState title="This journey does not exist" action={<Link to="/passengers" className={buttonStyles({ variant: 'solid', size: 'sm' })}>Back to journeys</Link>}>
        A demo reset removes journeys that were added by hand.
      </EmptyState>
    )
  }
  const order = state.orders.find((o) => o.journeyId === journey.id)
  const flight = state.flights.find((f) => f.id === journey.flightId)
  const guests = state.guests.filter((g) => journey.guestIds.includes(g.id))
  const events = state.events.filter((e) => e.correlationId === journey.id || e.entityId === journey.id || journey.guestIds.includes(e.entityId)).reverse()

  return (
    <>
      <PageIntro action={<MessageGuest guestIds={journey.guestIds} />}>
        {journey.id} for {state.accounts.find((a) => a.id === journey.accountId)?.name}: {guests.map((g) => g.name).join(', ')}. Concierge {journey.conciergeId}.
      </PageIntro>
      <Card className="mb-4">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <div>
            <p className="text-xs text-muted">Flight</p>
            <p className="text-lg font-semibold">
              {flight?.displayNo} <span className="text-sm font-normal text-muted">{flight?.category}</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">{flight?.direction === 'arrival' ? 'ETA' : 'ETD'} (AODB, simulated)</p>
            <p className="text-lg font-semibold tabular">
              {flight?.previousEstimate && <span className="mr-2 text-muted line-through">{wita(flight.previousEstimate)}</span>}
              {flight ? wita(flight.estimatedAt) : 'Not set'} WITA
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">Journey</p>
            <JourneyStatus status={journey.status} />
          </div>
          {flight && (
            <span className="ml-auto flex flex-wrap gap-2">
              <LinkButton to={`/passengers/fbo?flight=${flight.id}`}>FBO desk</LinkButton>
              <LinkButton to={`/operations?flight=${flight.id}`}>Flight context</LinkButton>
            </span>
          )}
        </div>
      </Card>
      <div className="no-scrollbar mb-4 overflow-x-auto">
        <Tabs label="Journey sections" variant="underline" options={TABS} value={tab} onChange={setTab} />
      </div>
      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          {order?.confirmedAt ? <ConfirmedOrder journey={journey} order={order} /> : <ServicePlanner key={journey.id} journey={journey} />}
          <Card>
            <CardHeader title="Guest notifications" />
            {journey.notifications.length === 0 ? (
              <p className="text-sm text-muted">No notifications sent yet. The guest hears about every confirmed change.</p>
            ) : (
              <ol className="space-y-2">
                {journey.notifications.toReversed().map((n, i) => (
                  <li key={i} className="flex gap-3 rounded-panel bg-raised px-3 py-2.5 text-sm">
                    <span className="w-12 shrink-0 font-mono text-xs text-muted">{wita(n.at)}</span>
                    {n.text}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      )}
      {tab === 'orders' && (
        <Card>
          {order ? (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                <RecLink id={order.id} /> quote v{order.quoteVersion}
                {order.confirmedAt && (
                  <span className="ml-auto">
                    <AmendOrder order={order} />
                  </span>
                )}
              </div>
              <OrderLines order={order} />
            </>
          ) : (
            <EmptyState title="No service order yet" action={<Button size="sm" onClick={() => setTab('overview')}>Pick services</Button>} />
          )}
        </Card>
      )}
      {tab === 'bookings' && <JourneyBookings journey={journey} />}
      {tab === 'preferences' && (
        <Card>
          <CardHeader title="Guest preferences" action={<LinkButton to="/data/guests">Guest list</LinkButton>} />
          <ul className="grid gap-3 lg:grid-cols-2">
            {guests.map((g) => (
              <GuestPreferences key={g.id} guest={g} />
            ))}
          </ul>
        </Card>
      )}
      {tab === 'clearance' && (
        <Card>
          <CardHeader title="One ID touchpoints" icon={<IdCard aria-hidden className="size-5 text-muted" />} action={<SimTag />} />
          <p className="mb-4 text-sm text-body">{journey.clearance}. Immigration, customs and security officers decide on clearance. This page records which check the guest passed.</p>
          <ul className="space-y-3">
            {guests.map((g) => (
              <OneIdStrip key={g.id} guest={g} />
            ))}
          </ul>
        </Card>
      )}
      {tab === 'activity' && (
        <Card>
          <CardHeader title="Journey activity" />
          <EventList events={events} empty="No events for this journey yet." />
        </Card>
      )}
    </>
  )
}
