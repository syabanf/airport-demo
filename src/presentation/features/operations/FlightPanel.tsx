import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { flightInfo } from '@/domain/airside'
import { item } from '@/domain/catalogue'
import { flightReadiness } from '@/domain/kpi'
import type { Flight } from '@/domain/model'
import { wita } from '@/domain/time'
import { LinkButton, RecLink, RoleHint, Status } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { prefersReducedMotion } from '../../ui/animate'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { linesOf, tasksOf } from './flightRecords'

function Section({ title, empty, rows }: { title: string; empty: ReactNode; rows: ReadonlyArray<{ id: string; text: ReactNode; status: string }> }) {
  return (
    <div className="min-w-0">
      <p className="mb-2 text-xs font-semibold text-muted">{title}</p>
      {rows.length === 0 ? (
        <div className="rounded-panel bg-raised p-3 text-sm text-muted">{empty}</div>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-panel bg-raised px-3 py-2 text-sm">
              <RecLink id={r.id} />
              <span className="min-w-0 flex-1">{r.text}</span>
              <Status status={r.status} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Everything the control room knows about one flight. `?flight=` opens it. */
export function FlightPanel({ flight, onClose }: { flight: Flight; onClose: () => void }) {
  const { state } = useDemo()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    panel.current?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [])
  const info = flightInfo(flight)
  const journeys = state.journeys.filter((j) => j.flightId === flight.id)
  const lines = linesOf(state, flight)
  const tasks = tasksOf(state, flight)
  const person = (taskId: string) => state.staff.find((x) => x.id === state.assignments.find((a) => a.taskId === taskId && a.state === 'Approved')?.staffId)?.name ?? 'Nobody yet'
  const shared = state.flights.filter((f) => f.id !== flight.id && f.stand === flight.stand).map((f) => `${f.displayNo} ${wita(f.estimatedAt)}`)
  const arrival = flight.direction === 'arrival'
  const facts: ReadonlyArray<readonly [string, ReactNode]> = [
    ['Planned', wita(flight.scheduledAt)],
    [arrival ? 'Expected landing' : 'Expected departure', `${wita(flight.estimatedAt)}${flight.previousEstimate ? ` (was ${wita(flight.previousEstimate)})` : ''}`],
    ['Aircraft', `${info.aircraft}, ${info.registration}`],
    ['Passengers', info.pax],
    ['Stand', `${flight.stand ?? 'None'}${shared.length ? `, also ${shared.join(', ')}` : ''}`],
    ['Account', flight.accountId ? <RecLink key="a" id={flight.accountId} /> : 'None'],
  ]
  return (
    <div ref={panel} className="min-w-0 scroll-mt-4 lg:col-span-3">
      <Card>
        <CardHeader
          title={`${flight.displayNo} ${arrival ? 'from' : 'to'} ${info.place}`}
          action={
            <>
              <Status status={flightReadiness(state, flight)} />
              <Button size="icon-sm" aria-label="Close the flight panel" onClick={onClose}>
                <X aria-hidden className="size-4" />
              </Button>
            </>
          }
        />
        <dl className="mb-4 grid grid-cols-2 gap-2 text-sm md:grid-cols-3 xl:grid-cols-6">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0 rounded-panel bg-raised px-3 py-2">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-0.5 tabular">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-4 lg:grid-cols-3">
          <Section
            title="Journey"
            empty="No guest journey on this flight."
            rows={journeys.map((j) => ({ id: j.id, text: `${j.guestIds.map((g) => state.guests.find((x) => x.id === g)?.name ?? g).join(', ')}. ${j.notifications.at(-1)?.text ?? 'No message sent yet.'}`, status: j.status }))}
          />
          <Section
            title="Services"
            empty={
              <span className="flex flex-wrap items-center gap-2">
                {journeys[0] ? <>No services booked yet. <LinkButton to={`/passengers/${journeys[0].id}`}>Quote services</LinkButton> <RoleHint role="concierge" /></> : 'Services need a guest journey first.'}
              </span>
            }
            rows={lines.map((l) => ({ id: l.id, text: item(l.serviceCode).name, status: l.status }))}
          />
          <Section title="Tasks" empty="Tasks appear when the concierge confirms the order." rows={tasks.map((t) => ({ id: t.id, text: `${wita(t.startAt)} ${t.name}, ${person(t.id)}`, status: t.status }))} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <LinkButton to="/airside/stands">Stand plan</LinkButton>
          <LinkButton to={`/operations/twin?asset=${flight.id}`}>Find it in the twin</LinkButton>
          {(flight.status === 'scheduled' || flight.status === 'delayed') && <LinkButton to={`/operations/simulator?kind=delay&flight=${flight.id}`}>Test a delay</LinkButton>}
          <LinkButton to={`/operations/incidents?new=1&ref=${flight.id}`}>Report an incident</LinkButton>
        </div>
      </Card>
    </div>
  )
}
