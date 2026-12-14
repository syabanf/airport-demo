import { ChefHat } from 'lucide-react'
import { nextTicketStep, stationsOf, type PosTicket, type Station, type TicketStatus } from '@/domain/lounge'
import { diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { RecLink } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { FilterChips } from '../../ui/FilterChips'

const COLUMNS: { status: TicketStatus; title: string; action: string }[] = [
  { status: 'Sent', title: 'New', action: 'Start' },
  { status: 'Preparing', title: 'Preparing', action: 'Ready' },
  { status: 'Ready', title: 'Ready to serve', action: 'Served' },
]
const STATIONS: readonly Station[] = ['Kitchen', 'Bar', 'Spa', 'Desk']
/** Minutes after which a waiting ticket turns red. */
const LATE = 15

function Ticket({ ticket, action }: { ticket: PosTicket; action: string }) {
  const { state } = useDemo()
  const { act } = useAct()
  const age = diffMin(state.clock, ticket.createdAt)
  return (
    <li className={cn('rounded-panel border bg-raised p-3', age > LATE && ticket.status !== 'Ready' ? 'border-danger' : 'border-line')}>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-lg font-semibold">{ticket.seat}</span>
        <span className={cn('text-xs tabular', age > LATE ? 'font-semibold text-danger' : 'text-muted')}>
          {wita(ticket.createdAt)} · {age} min
        </span>
      </div>
      <p className="flex flex-wrap items-center gap-2">
        <RecLink id={ticket.id} />
        {ticket.source === 'guest' && <Tag tone="info">From the app</Tag>}
        {stationsOf(state, ticket).map((x) => (
          <Tag key={x} tone="neutral">
            {x}
          </Tag>
        ))}
      </p>
      <ul className="my-3 space-y-1 text-sm">
        {ticket.items.map((i) => (
          <li key={i.menuId}>
            <span className="font-semibold tabular">{i.qty} ×</span> {i.name}
            {i.note && <span className="block text-xs text-warning">{i.note}</span>}
          </li>
        ))}
      </ul>
      <Button size="sm" variant="solid" className="w-full" onClick={() => act({ type: 'posAdvance', ticketId: ticket.id }, `${ticket.id}: ${nextTicketStep(ticket)?.toLowerCase()}`)}>
        {action}
      </Button>
    </li>
  )
}

export function Kitchen() {
  const { state } = useDemo()
  const [station, setStation] = useParam('station')
  const active = state.tickets.filter((t) => COLUMNS.some((c) => c.status === t.status))
  const at = (x: Station) => active.filter((t) => stationsOf(state, t).includes(x))
  const shown = station ? at(station as Station) : active
  return (
    <>
      <FilterChips label="Station" className="mb-4" options={STATIONS.map((x) => ({ value: x, label: x }))} value={station as Station | undefined} counts={Object.fromEntries(STATIONS.map((x) => [x, at(x).length]))} total={active.length} onChange={setStation} />
      <div className="grid items-start gap-4 md:grid-cols-3">
        {COLUMNS.map(({ status, title, action }) => {
          const tickets = shown.filter((t) => t.status === status)
          return (
            <section key={status} aria-label={title} className="min-w-0 rounded-card border border-line bg-card p-4 shadow-card">
              <h2 className="mb-3 flex items-center justify-between text-sm font-semibold">
                {title} <span className="text-muted tabular">{tickets.length}</span>
              </h2>
              {tickets.length === 0 ? (
                <p className="flex flex-col items-center gap-2 py-8 text-sm text-muted">
                  <ChefHat aria-hidden className="size-5" /> Nothing here
                </p>
              ) : (
                <ul className="space-y-2">
                  {tickets.map((t) => (
                    <Ticket key={t.id} ticket={t} action={action} />
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </>
  )
}
