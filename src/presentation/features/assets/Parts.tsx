import { useState } from 'react'
import { Search, ShoppingCart } from 'lucide-react'
import { allOrders, partStatus, type SparePart } from '@/domain/cmms'
import { dayText, whenText } from '@/domain/days'
import { sum } from '@/domain/recordKit'
import { cn } from '@/lib/cn'
import { idr, idrShort } from '@/lib/format'
import { Kpi, KpiRow, LinkButton, PageIntro, RecLink, RoleHint, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { Meter } from '../../ui/Meter'
import { EmptyState } from '../../ui/States'

const STATUSES = [
  { value: 'LowStock', label: 'Low stock' },
  { value: 'OnOrder', label: 'On order' },
  { value: 'InStock', label: 'In stock' },
] as const

function PartDetail({ part }: { part: SparePart }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [qty, setQty] = useState(String(part.order?.qty ?? Math.max(1, part.minimum * 2 - part.stock + 1)))
  const moves = [
    ...allOrders(state).flatMap((w) => (w.parts ?? []).filter((p) => p.partId === part.id).map((p) => ({ key: w.id, at: w.closedAt ?? state.clock, qty: -p.qty, ref: w.id, text: w.title }))),
    ...part.receipts.map((r, i) => ({ key: `${r.orderId}-${i}`, at: r.at, qty: r.qty, ref: undefined, text: `Received on ${r.orderId}` })),
  ].toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at))
  return (
    <Card>
      <CardHeader title={part.name} action={<Status status={partStatus(part)} />} />
      <p className="text-sm text-body">
        Bin {part.bin}. Fits {part.fits.join(', ')}. {idr(part.price)} each, {part.leadDays} days to deliver.
      </p>
      <p className="mt-4 flex items-baseline justify-between text-sm">
        <span className="text-3xl font-medium tabular">{part.stock}</span>
        <span className="text-muted">minimum {part.minimum}</span>
      </p>
      <Meter className="mt-2" label={`Stock of ${part.name}`} value={part.stock / Math.max(1, part.minimum * 3)} tone={part.stock <= part.minimum ? 'accent' : 'success'} />
      {part.order && (
        <p className="mt-4 rounded-panel bg-info-soft p-3 text-sm text-info-text">
          {part.order.id}: {part.order.qty} on the way, expected {dayText(part.order.dueOn)} (simulated supplier).
        </p>
      )}
      <form
        className="mt-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (part.order) act({ type: 'receivePart', partId: part.id, qty: Number(qty) }, 'Delivery received')
          else act({ type: 'reorderPart', partId: part.id, qty: Number(qty) }, 'Part ordered')
        }}
      >
        <label className="w-28 text-xs font-medium text-muted">
          {part.order ? 'Received' : 'Order quantity'}
          <Input type="number" min={1} className="mt-1.5 h-10" value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        <Button type="submit" variant="accent">
          <ShoppingCart aria-hidden className="size-4" /> {part.order ? 'Receive delivery' : `Order for ${idr(Math.max(0, Number(qty)) * part.price)}`}
        </Button>
        <RoleHint role="engineer" />
      </form>
      <h3 className="mt-5 mb-2 text-sm font-semibold">Movements</h3>
      {moves.length === 0 ? (
        <p className="text-sm text-muted">Nothing taken or received yet.</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {moves.map((m) => (
            <li key={m.key} className="flex items-center gap-3 rounded-panel bg-raised px-3 py-2">
              <span className={cn('w-8 shrink-0 font-semibold tabular', m.qty > 0 ? 'text-success' : 'text-fg')}>{m.qty > 0 ? `+${m.qty}` : m.qty}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{m.text}</span>
                <span className="text-xs text-muted">{whenText(m.at, state.clock)}</span>
              </span>
              {m.ref && <RecLink id={m.ref} />}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function Parts() {
  const { state } = useDemo()
  const [status, setStatus] = useParam('status')
  const [q = '', setQ] = useParam('q')
  const [id, setId] = useParam('id')
  const found = state.spareParts.filter((p) => !q || `${p.id} ${p.name} ${p.bin} ${p.fits.join(' ')}`.toLowerCase().includes(q.toLowerCase()))
  const tally = (list: readonly SparePart[]) => Object.fromEntries(STATUSES.map((s) => [s.value, list.filter((p) => partStatus(p) === s.value).length])) as Record<(typeof STATUSES)[number]['value'], number>
  const shown = found.filter((p) => !status || partStatus(p) === status)
  const selected = shown.find((p) => p.id === id) ?? shown[0]
  const all = tally(state.spareParts)
  return (
    <>
      <PageIntro action={<LinkButton to="/data/spareParts" size="md">Add or edit parts</LinkButton>}>The maintenance store. Work orders take parts out, deliveries put them back.</PageIntro>
      <KpiRow>
        <Kpi label="Low stock" value={all.LowStock} tone={all.LowStock ? 'warning' : 'success'} basis="Stock at or below the minimum, nothing on order" to="/assets/parts?status=LowStock" />
        <Kpi label="On order" value={all.OnOrder} basis="Parts with an open purchase order" to="/assets/parts?status=OnOrder" />
        <Kpi label="Parts in store" value={state.spareParts.length} basis="Different parts with a bin" to="/data/spareParts" />
        <Kpi label="Stock value" value={idrShort(sum(state.spareParts, (p) => p.stock * p.price))} basis="Stock × price of every part" to="/data/spareParts" />
      </KpiRow>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Card>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Input className="h-10 w-full sm:w-64" icon={<Search className="size-4" />} placeholder="Search part, bin or asset type" aria-label="Search parts" value={q} onChange={(e) => setQ(e.target.value || undefined)} />
            <FilterChips label="Stock" options={STATUSES} value={STATUSES.find((s) => s.value === status)?.value} counts={tally(found)} total={found.length} onChange={setStatus} />
          </div>
          {shown.length === 0 ? (
            <EmptyState title="No parts match" action={<LinkButton to="/assets/parts">Clear filters</LinkButton>} />
          ) : (
            <TableWrap label="Spare parts">
              <thead>
                <tr>
                  {['Part', 'Fits', 'Bin', 'Stock', 'Minimum', 'Price', 'Status'].map((h) => (
                    <th key={h} className={th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id} className={p.id === selected?.id ? 'bg-raised' : undefined}>
                    <td className={td}>
                      <button type="button" aria-pressed={p.id === selected?.id} className="cursor-pointer text-left font-medium hover:underline" onClick={() => setId(p.id)}>
                        {p.name}
                        <span className="block font-mono text-xs font-normal text-muted">{p.id}</span>
                      </button>
                    </td>
                    <td className={td}>{p.fits.join(', ')}</td>
                    <td className={`${td} font-mono text-xs whitespace-nowrap`}>{p.bin}</td>
                    <td className={cn(td, 'font-semibold tabular', p.stock <= p.minimum && 'text-warning')}>{p.stock}</td>
                    <td className={`${td} tabular`}>{p.minimum}</td>
                    <td className={`${td} tabular`}>{idr(p.price)}</td>
                    <td className={td}><Status status={partStatus(p)} /></td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>
        {selected && <PartDetail key={`${selected.id}-${selected.order?.qty ?? selected.stock}`} part={selected} />}
      </div>
    </>
  )
}
