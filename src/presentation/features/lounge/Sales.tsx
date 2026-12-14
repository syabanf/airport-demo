import { useState } from 'react'
import { Download } from 'lucide-react'
import { MENU_CATEGORIES, tenantSales } from '@/domain/lounge'
import { PAY_METHODS, type PayMethod } from '@/domain/payments'
import { wita } from '@/domain/time'
import { idr, idrShort } from '@/lib/format'
import { downloadCsv } from '../../business/downloadCsv'
import { Kpi, KpiRow } from '../../business/parts'
import { Donut } from '../../charts/Donut'
import { useDemo } from '../../hooks/demo'
import { BarList } from '../../ui/BarList'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'

export function Sales() {
  const { state } = useDemo()
  const [active, setActive] = useState<string | null>(null)
  const paid = state.tickets.filter((t) => t.receiptId)
  const methodOf = (receiptId?: string) => state.receipts.find((r) => r.id === receiptId)?.method
  const items = paid.flatMap((t) => t.items)
  const sum = (rows: readonly { qty: number; price: number }[]) => rows.reduce((n, i) => n + i.qty * i.price, 0)
  const gross = paid.reduce((n, t) => n + t.total, 0)
  const categoryOf = (menuId: string) => state.menu.find((m) => m.id === menuId)?.category
  const categories = MENU_CATEGORIES.map((c, i) => ({ id: c, label: c, value: sum(items.filter((x) => categoryOf(x.menuId) === c)), color: `var(--color-series-${i + 1})` })).filter((x) => x.value > 0)
  const methods = (Object.keys(PAY_METHODS) as PayMethod[]).map((m) => ({ key: m, label: PAY_METHODS[m], value: paid.filter((t) => methodOf(t.receiptId) === m).reduce((n, t) => n + t.total, 0) }))
  const best = state.menu
    .map((m) => ({ key: m.id, label: m.name, rows: items.filter((i) => i.menuId === m.id) }))
    .filter((m) => m.rows.length > 0)
    .map(({ rows, ...m }) => ({ ...m, value: sum(rows), text: `${rows.reduce((n, r) => n + r.qty, 0)} sold, ${idrShort(sum(rows))}` }))
    .toSorted((a, b) => b.value - a.value)
    .slice(0, 6)
  const tenants = state.tenants.map((t) => ({ key: t.id, label: t.name, value: tenantSales(state, t), text: idrShort(tenantSales(state, t)), to: '/finance/tenants' })).filter((t) => t.value > 0)
  const exportCsv = () =>
    downloadCsv('lounge-sales.csv', [
      ['Order', 'Time', 'Seat', 'Items', 'Subtotal', 'Service', 'Tax', 'Total', 'Method', 'Receipt'],
      ...paid.map((t) => [t.id, wita(t.createdAt), t.seat, t.items.map((i) => `${i.qty} x ${i.name}`).join('; '), t.subtotal, t.service, t.tax, t.total, methodOf(t.receiptId) ?? '', t.receiptId ?? '']),
    ])
  if (paid.length === 0) return <EmptyState title="No paid order yet">Take a payment in the terminal to see the sales of the day.</EmptyState>
  return (
    <>
      <KpiRow>
        <Kpi label="Gross sales" value={idrShort(gross)} sub={idr(gross)} basis="Paid orders, service and tax included" to="/passengers/lounge/pos?tab=tickets&pay=paid" />
        <Kpi label="Paid orders" value={paid.length} sub={`${items.reduce((n, i) => n + i.qty, 0)} items`} basis="Orders with a receipt" to="/passengers/lounge/pos?tab=tickets&pay=paid" />
        <Kpi label="Average order" value={idrShort(gross / paid.length)} basis="Gross sales divided by paid orders" to="/passengers/lounge/pos?tab=tickets&pay=paid" />
        <Kpi label="Tax collected" value={idrShort(paid.reduce((n, t) => n + t.tax, 0))} sub="10% restaurant tax, demo rate" basis="Tax on paid orders" to="/passengers/lounge/pos?tab=tickets&pay=paid" />
      </KpiRow>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="By category" action={<Button size="sm" onClick={exportCsv}><Download aria-hidden className="size-3.5" /> Export CSV</Button>} />
          <div className="flex flex-wrap items-center gap-6">
            <Donut label="Net sales by category" slices={categories} active={active} onActive={setActive} chip={(x) => idrShort(x.value)}>
              <span className="text-xs text-muted">Net</span>
              <span className="text-lg font-semibold tabular">{idrShort(sum(items))}</span>
            </Donut>
            <ul className="min-w-40 flex-1 space-y-1 text-sm">
              {categories.map((c) => (
                <li key={c.id} onPointerEnter={() => setActive(c.id)} onPointerLeave={() => setActive(null)} className="flex items-center gap-2 rounded-lg px-2 py-1">
                  <span aria-hidden className="size-2.5 rounded-full" style={{ background: c.color }} />
                  <span className="flex-1">{c.label}</span>
                  <span className="tabular">{idrShort(c.value)}</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
        <Card>
          <CardHeader title="Best sellers" />
          <BarList items={best} />
        </Card>
        <Card>
          <CardHeader title="By payment method" />
          <BarList items={methods.map((m) => ({ ...m, text: idrShort(m.value) }))} />
        </Card>
        <Card>
          <CardHeader title="By tenant" />
          <BarList items={tenants} />
        </Card>
      </div>
    </>
  )
}
