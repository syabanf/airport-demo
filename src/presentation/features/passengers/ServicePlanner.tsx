import { useState } from 'react'
import { Printer } from 'lucide-react'
import { ALL_CODES, CATALOGUE, item, MAX_QTY } from '@/domain/catalogue'
import type { Journey, ServiceCode } from '@/domain/model'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { LinkButton, RoleHint } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'
import { ConfirmOrder } from '../orders/ConfirmOrder'
import { lineAmount, orderSummary } from '../orders/lineInfo'
import { QuotationDialog } from '../orders/Quotation'
import { Stepper } from '../orders/Stepper'

type Basket = Partial<Record<ServiceCode, number>>

/** Pick services and quantities, quote, review, confirm. Prices come from the active tariff, never from free text. */
export function ServicePlanner({ journey }: { journey: Journey }) {
  const { state } = useDemo()
  const { act } = useAct()
  const order = state.orders.find((o) => o.journeyId === journey.id)
  const sum = order && orderSummary(state, order)
  const quoted = !!sum?.live.length
  const tariff = state.tariffs.find((t) => t.status === 'Active')
  const [basket, setBasket] = useState<Basket>(() => Object.fromEntries(sum?.live.length ? sum.live.map((l) => [l.serviceCode, l.qty]) : CATALOGUE.map((c) => [c.code, c.defaultQty])))
  const [printing, setPrinting] = useState(false)
  const codes = ALL_CODES.filter((code) => basket[code])
  const total = codes.reduce((t, code) => t + (basket[code] ?? 0) * (tariff?.prices[code] ?? 0), 0)

  if (order?.confirmedAt) return null
  if (journey.status === 'completed')
    return (
      <Card>
        <CardHeader title="Request services" />
        <EmptyState title="This journey is complete" action={<LinkButton to="/passengers?new=1">New journey</LinkButton>}>
          The flight has landed. Register the next flight to quote services.
        </EmptyState>
      </Card>
    )

  return (
    <Card>
      <CardHeader title="Request services" action={<RoleHint role="concierge" />} />
      <ul className="grid gap-2 sm:grid-cols-2">
        {CATALOGUE.map((c) => {
          const qty = basket[c.code]
          return (
            <li key={c.code} className={cn('flex items-center gap-3 rounded-panel border p-3 text-sm transition-colors', qty ? 'border-accent bg-accent-soft' : 'border-line bg-raised')}>
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                <input type="checkbox" className="size-4 shrink-0 accent-[var(--color-accent)]" checked={!!qty} onChange={() => setBasket({ ...basket, [c.code]: qty ? undefined : c.defaultQty })} />
                <span className="min-w-0">
                  <span className="block font-medium">{c.name}</span>
                  <span className="block text-xs text-muted">{tariff ? idr(tariff.prices[c.code]) : 'No tariff'} each</span>
                </span>
              </label>
              {qty && MAX_QTY[c.code] > 1 && <Stepper label={c.name} value={qty} max={MAX_QTY[c.code]} onChange={(n) => setBasket({ ...basket, [c.code]: n })} />}
            </li>
          )
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button variant={quoted ? 'soft' : 'accent'} disabled={codes.length === 0} onClick={() => act({ type: 'quoteOrder', journeyId: journey.id, codes, qty: basket }, quoted ? 'Quotation updated' : 'Quotation created')}>
          {quoted ? 'Update quotation' : 'Create quotation'}
        </Button>
        <span className="text-sm text-muted">
          {codes.length} services, <span className="tabular">{idr(total)}</span>
        </span>
      </div>

      {order && quoted && (
        <div className="mt-5 rounded-panel border border-line-strong bg-raised p-4">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            Quotation {order.id} · version {order.quoteVersion}
            <span className="text-xs font-normal text-muted">valid until {wita(order.quoteValidUntil)} WITA · tariff {sum.live[0]?.tariffVersionId}</span>
          </p>
          <ul className="mt-3 divide-y divide-line text-sm">
            {sum.live.map((l) => (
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
            <span className="tabular">{idr(sum.total)}</span>
          </p>
          <p className="mt-1 text-xs text-muted">Taxes and regulated charges are not included.</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <ConfirmOrder order={order} />
            <Button onClick={() => setPrinting(true)}>
              <Printer aria-hidden className="size-4" /> Print quotation
            </Button>
          </div>
          {printing && <QuotationDialog order={order} onClose={() => setPrinting(false)} />}
        </div>
      )}
    </Card>
  )
}
