import { Link } from 'react-router'
import { ChevronRight, MessageSquare } from 'lucide-react'
import { nextRequestStep, REQUEST_TYPES, requestDue, requestOpen, requestsFor, type ServiceRequest } from '@/domain/care'
import { nextTicketStep, type TicketStatus } from '@/domain/lounge'
import { wita } from '@/domain/time'
import { TicketProgress } from '../../business/LoungeParts'
import { Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { EmptyState } from '../../ui/States'
import { FilterChips } from '../../ui/FilterChips'
import { requester, STEP_LABEL } from '../passengers/requestParts'
import { PhoneCard, Screen } from '../phone'
import { Countdown, SyncChip } from './parts'

const TOAST: typeof STEP_LABEL = { New: 'Request accepted', Accepted: 'The guest sees you are on the way', OnTheWay: 'Request done' }
const ORDER_STEP: Partial<Record<TicketStatus, string>> = { Preparing: 'Start preparing', Ready: 'Mark ready', Served: 'Mark served' }

type Group = 'new' | 'working' | 'done'
const GROUPS: ReadonlyArray<{ value: Group; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'working', label: 'Working' },
  { value: 'done', label: 'Done' },
]
const groupOf = (r: ServiceRequest): Group => (r.status === 'New' ? 'new' : requestOpen(r) ? 'working' : 'done')

function StepButton({ request, big }: { request: ServiceRequest; big?: boolean }) {
  const { act } = useAct()
  if (!nextRequestStep(request)) return null
  return (
    <Button size={big ? 'md' : 'sm'} variant={big ? 'accent' : 'solid'} className={big ? 'h-12 w-full' : undefined} onClick={() => act({ type: 'advanceRequest', serviceRequestId: request.id }, TOAST[request.status])}>
      {STEP_LABEL[request.status]}
    </Button>
  )
}

function Detail({ request }: { request: ServiceRequest }) {
  const { state } = useDemo()
  const flight = state.flights.find((f) => f.id === request.flightId)
  const facts = [
    ['For', requester(state, request)],
    ['Place', request.place],
    ['Quantity', request.qty],
    ['Wanted at', `${wita(request.wantedAt)} WITA`],
    ['Flight', flight ? `${flight.displayNo}, ${flight.stand}` : 'None'],
    ['Officer', request.officer ?? 'Nobody yet'],
  ] as const
  return (
    <Screen title={REQUEST_TYPES[request.kind].name} kicker={request.id} band="blue" back="/staff/requests" actions={<SyncChip />}>
      <PhoneCard>
        <div className="flex items-center justify-between gap-2">
          <Status status={request.status} />
          {requestOpen(request) && <Countdown to={requestDue(request)} before="Due" after="late" />}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          {facts.map(([name, value]) => (
            <div key={name}>
              <dt className="text-xs text-muted">{name}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {request.detail && <p className="mt-4 rounded-xl bg-raised px-3 py-2.5 text-sm">{request.detail}</p>}
      </PhoneCard>
      <StepButton request={request} big />
      <PhoneCard>
        <p className="mb-2 text-sm font-semibold">Steps</p>
        <ol className="space-y-2 text-sm">
          {request.steps.map((s) => (
            <li key={`${s.at}${s.text}`} className="flex gap-3">
              <span className="font-mono text-xs leading-5 text-muted tabular">{wita(s.at)}</span> {s.text}
            </li>
          ))}
        </ol>
        {request.rating && <p className="mt-3 text-sm font-medium">The guest gave {request.rating} of 5.</p>}
      </PhoneCard>
      <Link to="/staff/messages" className={buttonStyles({ variant: 'soft', className: 'h-11 w-full' })}>
        <MessageSquare aria-hidden className="size-4" /> Ask the desk
      </Link>
    </Screen>
  )
}

/** Food and drinks on their way to a seat. The concierge moves them on from the phone. */
function LoungeOrders() {
  const { state } = useDemo()
  const { act } = useAct()
  const orders = state.tickets.filter(nextTicketStep)
  if (!orders.length) return null
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold">Lounge orders</h2>
      <ul className="space-y-2">
        {orders.map((t) => {
          const next = nextTicketStep(t)
          return (
            <li key={t.id}>
              <PhoneCard>
                <p className="flex items-center justify-between gap-2 text-sm font-semibold">
                  {t.seat ? `Seat ${t.seat}` : 'Counter'}
                  <Status status={t.status} />
                </p>
                <p className="mt-1 mb-3 text-sm text-body">{t.items.map((i) => `${i.qty} × ${i.name}${i.note ? ` (${i.note})` : ''}`).join(', ')}</p>
                <TicketProgress status={t.status} />
                {next && (
                  <Button size="sm" variant="solid" className="mt-3" onClick={() => act({ type: 'posAdvance', ticketId: t.id }, `${t.id} moved on`)}>
                    {ORDER_STEP[next]}
                  </Button>
                )}
              </PhoneCard>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function StaffRequests() {
  const { state, role } = useDemo()
  const [id] = useParam('id')
  const [show, setShow] = useParam('show')
  const all = requestsFor(state, role === 'concierge' ? 'concierge' : 'staff').toSorted((a, b) => Number(requestOpen(b)) - Number(requestOpen(a)) || requestDue(a).localeCompare(requestDue(b)))
  const request = all.find((r) => r.id === id)
  if (request) return <Detail request={request} />
  const group = GROUPS.find((g) => g.value === show)?.value
  const list = all.filter((r) => !group || groupOf(r) === group)
  const counts = Object.fromEntries(GROUPS.map((g) => [g.value, all.filter((r) => groupOf(r) === g.value).length]))
  return (
    <Screen title="Requests" kicker={`For my team · ${wita(state.clock)} WITA`} actions={<SyncChip />}>
      <FilterChips label="Filter requests" options={GROUPS} value={group} counts={counts} total={all.length} onChange={setShow} />
      {list.length === 0 ? (
        <EmptyState
          title="No requests here"
          action={
            group && (
              <Button size="sm" onClick={() => setShow(undefined)}>
                Show all
              </Button>
            )
          }
        >
          A request from a guest or a crew appears here with its due time.
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {list.map((r) => (
            <li key={r.id} className="rounded-[22px] bg-card p-4 shadow-card">
              <Link to={`?id=${r.id}`} className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{REQUEST_TYPES[r.kind].name}</span>
                  <span className="block text-xs text-muted">
                    {requester(state, r)} · {r.place}
                    {r.qty > 1 && ` · ${r.qty}`}
                  </span>
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
              </Link>
              <div className="mt-3 flex items-center justify-between gap-2">
                {requestOpen(r) ? <Countdown to={requestDue(r)} before="Due" after="late" /> : <Status status={r.status} />}
                <StepButton request={r} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {role === 'concierge' && <LoungeOrders />}
    </Screen>
  )
}
