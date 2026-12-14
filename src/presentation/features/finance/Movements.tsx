import { AERO_CODES, customerName, flown, leakage, movementCharges, type AeroCode } from '@/domain/commerceRules'
import { flightInfo } from '@/domain/airside'
import type { Flight } from '@/domain/model'
import { wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { RecLink, RoleHint, SimTag, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'

function FlightCharges({ flight }: { flight: Flight }) {
  const { state } = useDemo()
  const { act } = useAct()
  const info = flightInfo(flight)
  const rows = movementCharges(state, flight).map((m) => ({ ...m, charge: state.charges.find((c) => c.sourceId === flight.id && c.code === m.code) }))
  const missing = rows.filter((r) => !r.charge)
  return (
    <li className="rounded-panel bg-raised p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <RecLink id={flight.id}>{flight.displayNo}</RecLink>
        <span className="font-medium">{customerName(state, flight.accountId ?? '')}</span>
        <span className="text-xs text-muted">
          {flight.direction}, {wita(flight.estimatedAt)} · {info.mtowTon} t · {info.pax} passengers
        </span>
        {missing.length > 0 && (
          <Button size="sm" variant="soft" className="ml-auto" onClick={() => act({ type: 'generateMovementCharges', flightId: flight.id }, `${flight.displayNo} charged`)}>
            Generate {missing.length}
          </Button>
        )}
      </div>
      <ul className="mt-3 space-y-2">
        {rows.map((r) => (
          <li key={r.code} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="w-36 font-medium">{AERO_CODES[r.code as AeroCode]}</span>
            <span className="min-w-48 flex-1 text-xs text-muted">{r.charge ? (r.charge.formula ?? `${r.charge.quantity} × ${idr(r.charge.unitPrice)}, entered by hand`) : r.formula}</span>
            <span className="tabular">{idr(r.charge?.amount ?? r.amount)}</span>
            {r.charge?.invoiceId ? <RecLink id={r.charge.invoiceId} /> : r.charge ? <Status status={r.charge.status} /> : <Tag tone="danger">No charge</Tag>}
          </li>
        ))}
      </ul>
    </li>
  )
}

export function Movements() {
  const { state } = useDemo()
  const { act } = useAct()
  const [view, setView] = useParam('view')
  const flights = state.flights.filter((f) => flown(f) && f.accountId)
  const lost = leakage(state)
  const missingIds = new Set(lost.map((x) => x.flight.id))
  const open = state.charges.filter((c) => c.sourceType === 'flightMovement' && c.status === 'Eligible')
  const customers = [...new Set(open.map((c) => c.accountId))]
  const shown = view === 'missing' ? flights.filter((f) => missingIds.has(f.id)) : view === 'charged' ? flights.filter((f) => !missingIds.has(f.id)) : flights
  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[2fr_1fr]">
      <Card>
        <CardHeader
          title="Movements and charges"
          action={
            <>
              <RoleHint role="financeMaker" />
              <Button variant="accent" disabled={lost.length === 0} onClick={() => act({ type: 'generateMovementCharges' }, 'Charges generated')}>
                Generate charges from movements
              </Button>
            </>
          }
        />
        <FilterChips label="Charge check" className="mb-3" options={[{ value: 'missing', label: 'Charge missing' }, { value: 'charged', label: 'Complete' }]} value={view} counts={{ missing: lost.length, charged: flights.length - lost.length }} total={flights.length} onChange={setView} />
        {shown.length === 0 ? (
          <EmptyState title={view === 'missing' ? 'Every movement has its charges' : 'No movement here'}>Flights show here after they land or leave.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {shown.map((f) => (
              <FlightCharges key={f.id} flight={f} />
            ))}
          </ul>
        )}
      </Card>
      <div className="min-w-0 space-y-4">
        <Card>
          <CardHeader title="Leakage check" action={<SimTag>Demo rates</SimTag>} />
          <p className="text-2xl font-medium tabular">{idr(lost.reduce((n, x) => n + x.amount, 0))}</p>
          <p className="mt-1 text-sm text-body">{lost.length ? `${lost.length} movement${lost.length > 1 ? 's miss' : ' misses'} at least one charge.` : 'No movement is missing a charge.'}</p>
          <ul className="mt-3 space-y-1.5 text-xs">
            {lost.map((x) => (
              <li key={x.flight.id} className="flex justify-between gap-2 rounded-xl bg-raised px-3 py-2">
                <span>
                  {x.flight.displayNo}: {x.missing.map((m) => AERO_CODES[m.code].toLowerCase()).join(', ')}
                </span>
                <span className="tabular">{idr(x.amount)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Ready to invoice" />
          {customers.length === 0 ? (
            <p className="text-sm text-muted">No open movement charge.</p>
          ) : (
            <ul className="space-y-2">
              {customers.map((id) => {
                const list = open.filter((c) => c.accountId === id)
                return (
                  <li key={id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{customerName(state, id)}</span>
                      <span className="text-xs text-muted tabular">
                        {list.length} charge{list.length > 1 && 's'}, {idr(list.reduce((n, c) => n + c.amount, 0))}
                      </span>
                    </span>
                    <Button size="sm" variant="solid" onClick={() => act({ type: 'generateDraft', accountId: id, chargeIds: list.map((c) => c.id) })}>
                      Draft invoice
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
