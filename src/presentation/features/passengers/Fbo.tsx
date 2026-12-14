import { useState } from 'react'
import { Link } from 'react-router'
import { BedDouble, Bus, CarFront, ChefHat, Luggage, Printer, type LucideIcon } from 'lucide-react'
import { fboChecklist, REQUEST_TYPES, type FboItem, type RequestKind } from '@/domain/care'
import { CATALOGUE, item, ROLES } from '@/domain/catalogue'
import type { DemoState, Flight } from '@/domain/model'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { LinkButton, PageIntro, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { EmptyState } from '../../ui/States'
import { orderSummary } from '../orders/lineInfo'
import { HandlingSheet } from './HandlingSheet'
import { AdvanceRequest } from './RequestDialog'
import { RequestForm } from './RequestForm'

const ICON: Partial<Record<RequestKind, LucideIcon>> = { crew: Bus, hotel: BedDouble, baggage: Luggage, catering: ChefHat, onward: CarFront }
const settled = (s: DemoState, flightId: string) => {
  const list = fboChecklist(s, flightId)
  return { done: list.filter((x) => x.progress !== 'Missing').length, total: list.length }
}
const label = (f: Flight) => `${f.displayNo}, ${f.direction} ${wita(f.estimatedAt)}`

function FlightPicker({ flights, value, onPick }: { flights: readonly Flight[]; value: string; onPick: (id: string) => void }) {
  const { state } = useDemo()
  return (
    <Card>
      <CardHeader title="Flights today" />
      <Select className="w-full lg:hidden" aria-label="Flight" value={value} options={flights.map((f) => ({ value: f.id, label: label(f) }))} onChange={(e) => onPick(e.target.value)} />
      <ul className="hidden space-y-1.5 lg:block">
        {flights.map((f) => {
          const { done, total } = settled(state, f.id)
          const gone = f.status === 'landed' || f.status === 'departed'
          return (
            <li key={f.id}>
              <button type="button" aria-pressed={f.id === value} onClick={() => onPick(f.id)} className={cn('flex w-full cursor-pointer items-center gap-3 rounded-panel px-3 py-2 text-left text-sm', f.id === value ? 'bg-invert text-on-invert' : 'bg-raised hover:bg-control')}>
                <span className="w-11 font-mono text-xs tabular">{wita(f.estimatedAt)}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{f.displayNo}</span>
                <span className="text-xs opacity-70">{gone ? f.status : `${done}/${total} set`}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function ChecklistRow({ entry, flight, onAsk }: { entry: FboItem; flight: Flight; onAsk: () => void }) {
  const { act } = useAct()
  const { kind, progress, request, lineId } = entry
  const type = REQUEST_TYPES[kind]
  const Icon = ICON[kind] ?? Bus
  const skip = () => act({ type: 'skipFbo', flightId: flight.id, kind }, 'Checklist updated')
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-panel bg-raised p-3 text-sm">
      <Icon aria-hidden className="size-5 shrink-0 text-muted" />
      <span className="min-w-40 flex-1">
        <span className="block font-semibold">{type.name}</span>
        <span className="block text-xs text-muted">
          {request ? (
            <>
              <RecLink id={request.id} /> {request.qty} × {request.detail || type.hint}, {wita(request.wantedAt)}
            </>
          ) : lineId ? (
            <>
              Covered by <RecLink id={lineId} />
            </>
          ) : (
            type.hint
          )}
        </span>
      </span>
      <Status status={progress} />
      {request && <AdvanceRequest request={request} />}
      {progress === 'Missing' && (
        <>
          <Button size="sm" variant="ghost" onClick={skip}>
            Not needed
          </Button>
          <Button size="sm" variant="solid" onClick={onAsk}>
            Request
          </Button>
        </>
      )}
      {progress === 'Not needed' && (
        <Button size="sm" variant="ghost" onClick={skip}>
          Needed after all
        </Button>
      )}
    </li>
  )
}

function FlightDesk({ flight }: { flight: Flight }) {
  const { state } = useDemo()
  const [asking, setAsking] = useState<RequestKind>()
  const [printing, setPrinting] = useState(false)
  const list = fboChecklist(state, flight.id)
  const missing = list.filter((x) => x.progress === 'Missing')
  const journey = state.journeys.find((j) => j.flightId === flight.id)
  const facts: [string, React.ReactNode][] = [
    [flight.direction === 'arrival' ? 'Arrives' : 'Departs', `${wita(flight.estimatedAt)} WITA`],
    ['Aircraft', flight.category],
    ['Stand', flight.stand ?? 'Not set'],
    ['Operator', state.accounts.find((a) => a.id === flight.accountId)?.name ?? 'Not set'],
    ['Journey', journey ? <RecLink key="j" id={journey.id} /> : <Link key="n" to="/passengers?new=1" className="text-accent-text hover:underline">Register guests</Link>],
    ['Status', <Status key="s" status={flight.status} />],
  ]
  return (
    <Card>
      <CardHeader
        title={`FBO desk ${flight.displayNo}`}
        action={
          <Button size="sm" onClick={() => setPrinting(true)}>
            <Printer aria-hidden className="size-3.5" /> Handling sheet
          </Button>
        }
      />
      <dl className="mb-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <p className={cn('mb-3 rounded-panel p-3 text-sm', missing.length ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success')}>
        {missing.length ? `Still to arrange: ${missing.map((x) => REQUEST_TYPES[x.kind].name.toLowerCase()).join(', ')}.` : 'Everything this flight needs is arranged.'}
      </p>
      <ul className="space-y-2">
        {list.map((entry) => (
          <ChecklistRow key={entry.kind} entry={entry} flight={flight} onAsk={() => setAsking(entry.kind)} />
        ))}
      </ul>
      {asking && <RequestForm preset={{ flightId: flight.id, kind: asking }} onClose={() => setAsking(undefined)} />}
      {printing && <HandlingSheet flight={flight} onClose={() => setPrinting(false)} />}
    </Card>
  )
}

function ServiceOrders() {
  const { state } = useDemo()
  return (
    <Card>
      <CardHeader title="Service orders" action={<LinkButton to="/orders">All orders</LinkButton>} />
      {state.orders.length === 0 ? (
        <EmptyState title="No service orders yet" action={<LinkButton to="/passengers/JRN-001">Quote JRN-001</LinkButton>} />
      ) : (
        <ul className="space-y-3">
          {state.orders.map((o) => {
            const { live, status } = orderSummary(state, o)
            return (
              <li key={o.id} className="rounded-panel bg-raised p-3 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  <RecLink id={o.id} /> <span className="text-muted">for {o.journeyId}</span>
                  <Status status={status} className="ml-auto" />
                </p>
                <ul className="mt-2 space-y-1.5">
                  {live.map((l) => (
                    <li key={l.id} className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 flex-1">
                        {item(l.serviceCode).name} × {l.qty}
                      </span>
                      <span className="text-xs text-muted">{ROLES[l.ownerRole].name}</span>
                      <Status status={l.status} className="h-6" />
                    </li>
                  ))}
                </ul>
                <p className="mt-2 flex flex-wrap gap-2">
                  <LinkButton to="/ground">Ground work</LinkButton>
                  <LinkButton to="/mobility">Mobility</LinkButton>
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function ConciergeTasks() {
  const { state } = useDemo()
  const { act } = useAct()
  const tasks = state.tasks.filter((t) => t.requiredSkill === 'concierge' && t.status !== 'Cancelled')
  return (
    <Card>
      <CardHeader title="Concierge-managed tasks" action={<RoleHint role="concierge" />} />
      {tasks.length === 0 ? (
        <EmptyState title="No concierge tasks yet">Lounge and valet lines create them when the order is confirmed.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {tasks.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3 text-sm">
              <RecLink id={t.id} />
              <span className="min-w-0 flex-1">
                {t.name} · {wita(t.startAt)}–{wita(t.endAt)} WITA
              </span>
              <Status status={t.status} />
              {t.status === 'Submitted' ? (
                <Button size="sm" variant="solid" onClick={() => act({ type: 'verifyTask', taskId: t.id }, `${t.id} verified`)}>
                  Verify
                </Button>
              ) : (
                <LinkButton to={`/staff/tasks/${t.id}`} variant="ghost">
                  Open in staff app
                </LinkButton>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function Fbo() {
  const { state } = useDemo()
  const [picked, setPicked] = useParam('flight')
  const flights = state.flights.toSorted((a, b) => Date.parse(a.estimatedAt) - Date.parse(b.estimatedAt))
  const flight = flights.find((f) => f.id === picked) ?? flights.find((f) => f.status !== 'landed' && f.status !== 'departed') ?? flights[0]
  const tariff = state.tariffs.find((t) => t.status === 'Active')
  return (
    <>
      <PageIntro action={<LinkButton to="/passengers/requests?for=fbo">All flight requests</LinkButton>}>Pick a flight to see what is arranged for its crew, bags, meals and onward travel, and request what is missing.</PageIntro>
      {flight && (
        <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <FlightPicker flights={flights} value={flight.id} onPick={setPicked} />
          <FlightDesk key={flight.id} flight={flight} />
        </div>
      )}
      <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ServiceOrders />
        <ConciergeTasks />
      </div>
      <Card>
        <CardHeader title="Price list" action={<LinkButton to="/finance/tariffs">{tariff?.id}</LinkButton>} />
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {CATALOGUE.map((c) => (
            <li key={c.code} className="rounded-panel bg-raised p-4 text-sm">
              <p className="font-semibold">{c.name}</p>
              <p className="tabular">{tariff && idr(tariff.prices[c.code])}</p>
              <p className="mt-1 text-xs text-muted">
                Delivered by {ROLES[c.ownerRole].name}, verified by {ROLES[c.verifierRole].name}
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}
