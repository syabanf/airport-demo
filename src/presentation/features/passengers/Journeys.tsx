import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowRight, Fingerprint, IdCard } from 'lucide-react'
import { ALL_CODES, CATALOGUE, item } from '@/domain/catalogue'
import type { DemoState, Guest, Journey, ServiceCode } from '@/domain/model'
import { loungeAvailable } from '@/domain/rules'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { EventList, LinkButton, PageIntro, ReasonDialog, RecLink, SimTag, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { StatusPill, type Tone } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { FilterChips } from '../../ui/FilterChips'
import { Meter } from '../../ui/Meter'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { lineAmount, lineInfo } from '../orders/lineInfo'

/** Back-office lists show a guest by alias and id only. */
export const maskedGuest = (g: Guest) => `${g.name} · ${g.id}`

const JOURNEY_TONE: Record<Journey['status'], Tone> = { registered: 'neutral', planned: 'info', 'in-service': 'info', completed: 'success' }
function JourneyStatus({ status }: { status: Journey['status'] }) {
  return <StatusPill tone={JOURNEY_TONE[status]}>{status === 'in-service' ? 'In service' : status[0]?.toUpperCase() + status.slice(1)}</StatusPill>
}

function journeyProgress(s: DemoState, j: Journey) {
  const order = s.orders.find((o) => o.journeyId === j.id)
  const lines = order ? s.lines.filter((l) => l.orderId === order.id && l.status !== 'Cancelled' && l.status !== 'Rejected') : []
  const done = lines.filter((l) => l.status === 'Verified' || l.status === 'Billed').length
  return { order, lines, done }
}

function OneIdPanel() {
  const { state } = useDemo()
  return (
    <Card>
      <CardHeader title="One ID consent" icon={<Fingerprint aria-hidden className="size-5 text-muted" />} action={<SimTag />} />
      <p className="mb-3 text-sm text-muted">Consent decides the path. No face capture, passport input or identity matching happens in this demo.</p>
      <ul className="space-y-2">
        {state.guests.map((g) => (
          <li key={g.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised px-3 py-2.5 text-sm">
            <span className="font-medium">{maskedGuest(g)}</span>
            <StatusPill tone={g.biometricConsent ? 'success' : 'neutral'} className="ml-auto">
              {g.biometricConsent ? 'Consented' : 'No consent'}
            </StatusPill>
            <span className="w-full text-xs text-muted">{g.biometricConsent ? 'Biometric demo path: authorized processing (simulated)' : 'Manual document check by an authorized officer'}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export function Journeys() {
  const { state } = useDemo()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const show = params.get('show') === 'all' ? 'all' : 'upcoming'
  const upcoming = state.journeys.filter((j) => j.status !== 'completed')
  const list = show === 'all' ? state.journeys : upcoming
  return (
    <>
      <PageIntro action={<LinkButton to="/passengers/JRN-001" variant="accent" size="md">Open JRN-001</LinkButton>}>
        Every premium journey with its flight, guests and service progress. Open one to quote and confirm services.
      </PageIntro>
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader
            title="Passenger journeys"
            action={
              <FilterChips
                label="Journey filter"
                options={[{ value: 'upcoming' as const, label: 'Upcoming' }]}
                value={show === 'upcoming' ? 'upcoming' : undefined}
                counts={{ upcoming: upcoming.length }}
                total={state.journeys.length}
                onChange={(v) => setParams(v ? {} : { show: 'all' }, { replace: true })}
              />
            }
          />
          {list.length === 0 ? (
            <EmptyState title="No journeys match" action={<Button size="sm" onClick={() => setParams({ show: 'all' })}>Clear filters</Button>} />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {list.map((j) => {
                const flight = state.flights.find((f) => f.id === j.flightId)
                const p = journeyProgress(state, j)
                return (
                  <li key={j.id}>
                    <button type="button" onClick={() => navigate(`/passengers/${j.id}`)} className="w-full cursor-pointer rounded-panel bg-raised p-4 text-left transition-transform hover:-translate-y-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-accent-text">{j.id}</span>
                        <JourneyStatus status={j.status} />
                      </span>
                      <span className="mt-2 block text-base font-semibold">
                        {flight?.displayNo} · {flight?.direction === 'arrival' ? 'ETA' : 'ETD'} <span className="tabular">{flight ? wita(flight.estimatedAt) : '—'}</span> WITA
                      </span>
                      <span className="mt-1 block text-xs text-muted">
                        {j.guestIds.length} guests · {state.accounts.find((a) => a.id === j.accountId)?.name} · concierge {j.conciergeId}
                      </span>
                      <span className="mt-3 flex items-center gap-2 text-xs text-muted">
                        <Meter value={p.lines.length ? p.done / p.lines.length : 0} tone="success" label={`${j.id} services verified`} className="flex-1" />
                        <span className="tabular">{p.lines.length ? `${p.done}/${p.lines.length} verified` : 'No services'}</span>
                      </span>
                    </button>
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

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'orders', label: 'Service orders' },
  { value: 'preferences', label: 'Preferences' },
  { value: 'clearance', label: 'Clearance reference' },
  { value: 'activity', label: 'Activity' },
] as const
type Tab = (typeof TABS)[number]['value']

/** Pick services, quote, review, confirm. Line prices come from the active tariff, never from free text. */
function ServicePlanner({ journey }: { journey: Journey }) {
  const { state, role } = useDemo()
  const { act } = useAct()
  const [codes, setCodes] = useState<ServiceCode[]>(() => [...ALL_CODES])
  const [confirming, setConfirming] = useState(false)
  const order = state.orders.find((o) => o.journeyId === journey.id)
  const lines = order ? state.lines.filter((l) => l.orderId === order.id) : []
  const quoted = lines.length > 0 && lines.every((l) => l.status === 'Quoted')
  const tariff = state.tariffs.find((t) => t.status === 'Active')
  const total = lines.reduce((t, l) => t + lineAmount(l), 0)
  const lounge = lines.find((l) => l.serviceCode === 'SVC-LNG')
  const freeA = loungeAvailable(state, 'LNG-A')
  const freeB = loungeAvailable(state, 'LNG-B')
  const shortA = !!lounge && quoted && freeA < lounge.qty

  if (order?.confirmedAt) return null

  function confirm(loungeId?: string) {
    if (!order) return
    if (act({ type: 'confirmOrder', orderId: order.id, quoteVersion: order.quoteVersion, loungeId }, `${order.id} confirmed`)) setConfirming(false)
  }

  return (
    <Card>
      <CardHeader title="Request services" action={role !== 'concierge' && <span className="text-xs text-muted">Concierge role confirms for the account</span>} />
      <fieldset>
        <legend className="sr-only">Services</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {CATALOGUE.map((c) => {
            const on = codes.includes(c.code)
            return (
              <label key={c.code} className={cn('flex cursor-pointer items-center gap-3 rounded-panel border p-3 text-sm transition-colors', on ? 'border-accent bg-accent-soft' : 'border-line bg-raised')}>
                <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={on} onChange={() => setCodes(on ? codes.filter((x) => x !== c.code) : [...codes, c.code])} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{c.name}</span>
                  <span className="block text-xs text-muted">
                    {c.defaultQty} × {tariff ? idr(tariff.prices[c.code]) : '—'}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant={quoted ? 'soft' : 'accent'} disabled={codes.length === 0} onClick={() => act({ type: 'quoteOrder', journeyId: journey.id, codes }, quoted ? 'Quotation updated' : 'Quotation created')}>
          {quoted ? 'Update quotation' : 'Create quotation'}
        </Button>
      </div>

      {quoted && order && (
        <div className="mt-5 rounded-panel border border-line-strong bg-raised p-4">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            Quotation {order.id} · version {order.quoteVersion}
            <span className="text-xs font-normal text-muted">valid until {wita(order.quoteValidUntil)} WITA · tariff {lines[0]?.tariffVersionId}</span>
          </p>
          <ul className="mt-3 divide-y divide-line text-sm">
            {lines.map((l) => (
              <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{item(l.serviceCode).name}</span>
                <span className="tabular text-muted">
                  {l.qty} × {idr(l.unitPrice)} = <span className="font-medium text-fg">{idr(lineAmount(l))}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex justify-between border-t border-line-strong pt-2 text-base font-semibold">
            <span>Total</span>
            <span className="tabular">{idr(total)}</span>
          </p>
          <p className="mt-1 text-xs text-muted">Demo subtotal: taxes and regulated charges not modelled.</p>
          {shortA && lounge && (
            <div role="alert" className="mt-3 rounded-xl bg-warning-soft p-3 text-sm text-warning">
              Lounge A has {freeA} seat{freeA === 1 ? '' : 's'} left for {lounge.qty} guests. {freeB >= lounge.qty ? `Lounge B has ${freeB} free.` : 'No lounge has room in this window.'}
              {freeB >= lounge.qty && (
                <Button size="sm" variant="soft" className="mt-2 flex" onClick={() => confirm('LNG-B')}>
                  Use Lounge B and confirm
                </Button>
              )}
            </div>
          )}
          <Button variant="accent" className="mt-4" onClick={() => setConfirming(true)}>
            Review and confirm
          </Button>
        </div>
      )}
      <ConfirmDialog open={confirming} title={`Confirm ${order?.id ?? 'order'}?`} confirm="Confirm order" onClose={() => setConfirming(false)} onConfirm={() => confirm()}>
        {lines.length} services for {idr(total)} at tariff {lines[0]?.tariffVersionId}. Confirming reserves lounge seats and a valet slot, creates the trip and the ground tasks once. Changes after this need an authorised amendment.
      </ConfirmDialog>
    </Card>
  )
}

function NextActions({ journey }: { journey: Journey }) {
  const { state } = useDemo()
  const order = state.orders.find((o) => o.journeyId === journey.id)
  if (!order?.confirmedAt) return null
  const trip = state.trips.find((t) => t.journeyId === journey.id)
  const lineIds = state.lines.filter((l) => l.orderId === order.id).map((l) => l.id)
  const invoiceId = state.charges.find((c) => lineIds.includes(c.sourceId) && c.invoiceId)?.invoiceId
  const links: Array<[string, string, string]> = [
    ['Service order', `/orders/${order.id}`, order.id],
    ['Ground tasks', '/ground', `${state.tasks.filter((t) => lineIds.includes(t.lineId)).length} tasks`],
    ['Transfer', trip ? `/mobility?trip=${trip.id}` : '/mobility', trip ? `${trip.id} · ${wita(trip.pickupAt)} WITA` : 'None'],
    ['Billing', invoiceId ? `/finance/invoices?id=${invoiceId}` : '/finance/billing', invoiceId ?? 'Not invoiced yet'],
  ]
  return (
    <Card>
      <CardHeader title="Next actions" />
      <ul className="grid gap-2 sm:grid-cols-2">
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
    </Card>
  )
}

function OrderLines({ journey }: { journey: Journey }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [cancel, setCancel] = useState<string | null>(null)
  const order = state.orders.find((o) => o.journeyId === journey.id)
  if (!order) return <EmptyState title="No service order yet">Pick services on the Overview tab and create a quotation.</EmptyState>
  const lines = state.lines.filter((l) => l.orderId === order.id)
  return (
    <>
      <p className="mb-3 text-sm">
        <RecLink id={order.id} /> · quote v{order.quoteVersion}
      </p>
      <ul className="space-y-2">
        {lines.map((l) => {
          const info = lineInfo(state, l)
          const cancellable = l.status === 'Confirmed' || l.status === 'Scheduled' || l.status === 'Quoted'
          return (
            <li key={l.id} className="rounded-panel bg-raised p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{item(l.serviceCode).name}</span>
                <Status status={l.status} />
                <span className="ml-auto tabular">{idr(lineAmount(l))}</span>
              </div>
              <p className="mt-1 text-xs text-muted">
                {info.waiting}. Next: {info.unlock}.
              </p>
              {cancellable && order.confirmedAt && (
                <Button size="sm" variant="ghost" className="mt-1" onClick={() => setCancel(l.id)}>
                  Cancel line
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      <ReasonDialog
        open={!!cancel}
        title={`Cancel ${cancel}?`}
        label="Reason for the cancellation"
        confirm="Cancel line"
        onClose={() => setCancel(null)}
        onConfirm={(reason) => {
          if (cancel && act({ type: 'cancelLine', lineId: cancel, reason }, `${cancel} cancelled`)) setCancel(null)
        }}
      >
        Reservations, slots and tasks for this line are released. Work that has started needs the exception workflow instead.
      </ReasonDialog>
    </>
  )
}

export function JourneyDetail() {
  const { journeyId = '' } = useParams()
  const { state } = useDemo()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.value === params.get('tab'))?.value ?? 'overview') as Tab
  const journey = state.journeys.find((j) => j.id === journeyId)
  if (!journey) {
    return (
      <EmptyState title="This journey does not exist" action={<Link to="/passengers" className={buttonStyles({ variant: 'solid', size: 'sm' })}>Back to journeys</Link>}>
        Check the id. Seeded journeys are JRN-001 and JRN-002.
      </EmptyState>
    )
  }
  const flight = state.flights.find((f) => f.id === journey.flightId)
  const guests = state.guests.filter((g) => journey.guestIds.includes(g.id))
  const events = state.events.filter((e) => e.correlationId === journey.id || e.entityId === journey.id).reverse()

  return (
    <>
      <PageIntro>
        {journey.id} for {state.accounts.find((a) => a.id === journey.accountId)?.name}: {guests.length} guests, concierge {journey.conciergeId}.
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
              {flight ? wita(flight.estimatedAt) : '—'} WITA
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">Journey</p>
            <JourneyStatus status={journey.status} />
          </div>
          {flight && <RecLink id={flight.id} className="ml-auto">Flight context</RecLink>}
        </div>
      </Card>
      <div className="no-scrollbar mb-4 overflow-x-auto">
        <Tabs label="Journey sections" variant="underline" options={TABS} value={tab} onChange={(v) => setParams({ tab: v }, { replace: true })} />
      </div>
      {tab === 'overview' && (
        <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
          <div className="space-y-4">
            <ServicePlanner journey={journey} />
            <NextActions journey={journey} />
          </div>
          <Card>
            <CardHeader title="Guest notifications" />
            {journey.notifications.length === 0 ? (
              <p className="text-sm text-muted">No notifications sent yet.</p>
            ) : (
              <ol className="space-y-2">
                {[...journey.notifications].reverse().map((n, i) => (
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
          <OrderLines journey={journey} />
        </Card>
      )}
      {tab === 'preferences' && (
        <Card>
          <CardHeader title="Guest preferences" />
          <ul className="grid gap-2 md:grid-cols-2">
            {guests.map((g) => (
              <li key={g.id} className="rounded-panel bg-raised p-3 text-sm">
                <p className="font-medium">
                  {maskedGuest(g)} <span className="text-xs text-muted">· {g.tier} · language {g.language}</span>
                </p>
                <p className="mt-1 text-body">{g.preference}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {tab === 'clearance' && (
        <Card>
          <CardHeader title="Clearance reference" icon={<IdCard aria-hidden className="size-5 text-muted" />} action={<SimTag />} />
          <p className="text-sm text-body">{journey.clearance}</p>
          <p className="mt-2 text-xs text-muted">CIQ and AVSEC decisions stay with the authorised agencies. This screen only shows a read-only reference.</p>
          <ul className="mt-3 space-y-2">
            {guests.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised px-3 py-2.5 text-sm">
                {maskedGuest(g)}
                <span className="ml-auto text-xs text-muted">{g.biometricConsent ? 'Biometric demo path (consented)' : 'Manual document path'}</span>
              </li>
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
