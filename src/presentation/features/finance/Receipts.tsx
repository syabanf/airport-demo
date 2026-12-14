import { Download, Search } from 'lucide-react'
import { takings } from '@/domain/commerceRules'
import { PAY_METHODS, type PayMethod } from '@/domain/payments'
import { wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { downloadCsv } from '../../business/downloadCsv'
import { RecLink, RoleHint, TableWrap, td, th } from '../../business/parts'
import { ReceiptDialog } from '../../business/Payment'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { Num } from './parts'

const METHODS = Object.keys(PAY_METHODS) as PayMethod[]

function DailySettlement() {
  const { state } = useDemo()
  const { act } = useAct()
  const rows = takings(state)
  const open = rows.reduce((n, r) => n + r.open, 0)
  return (
    <Card>
      <CardHeader title="Daily settlement" />
      <ul className="space-y-2 text-sm">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 rounded-panel bg-raised px-3 py-2.5">
            <span>
              {r.label}
              <span className="block text-xs text-muted">
                {r.count} payment{r.count === 1 ? '' : 's'}
                {r.open > 0 && `, ${r.open} to settle`}
              </span>
            </span>
            <span className="font-semibold tabular">{idr(r.amount)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex justify-between text-sm font-semibold">
        Taken today <span className="tabular">{idr(rows.reduce((n, r) => n + r.amount, 0))}</span>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="solid" size="sm" disabled={open === 0} onClick={() => act({ type: 'settleTakings' }, 'Takings settled')}>
          {open ? `Settle ${open} receipts` : 'All receipts settled'}
        </Button>
        <RoleHint role="financeMaker" />
      </div>
      {state.settlements.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-muted">
          {state.settlements.map((x) => (
            <li key={x.id}>
              <span className="font-mono">{x.id}</span> {wita(x.at)}: {x.receiptIds.length} receipts, {idr(x.total)}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function Receipts() {
  const { state } = useDemo()
  const [id, setId] = useParam('id')
  const [method, setMethod] = useParam('method')
  const [q = '', setQ] = useParam('q')
  const found = state.receipts.filter((r) => `${r.id} ${r.target} ${r.title} ${r.reference}`.toLowerCase().includes(q.toLowerCase()))
  const rows = found.filter((r) => !method || r.method === method).toReversed()
  const shown = state.receipts.find((r) => r.id === id)
  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[2fr_1fr]">
      <Card>
        <CardHeader
          title="Receipts"
          action={
            <Button size="sm" onClick={() => downloadCsv('receipts.csv', [['Receipt', 'Time', 'Bill', 'For', 'Method', 'Reference', 'Tax', 'Amount'], ...rows.map((r) => [r.id, wita(r.at), r.target, r.title, PAY_METHODS[r.method], r.reference, r.tax, r.amount])])}>
              <Download aria-hidden className="size-3.5" /> Export CSV
            </Button>
          }
        />
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Input type="search" aria-label="Search receipts" placeholder="Receipt, bill or reference" icon={<Search aria-hidden className="size-4" />} className="h-10 w-full sm:w-64" value={q} onChange={(e) => setQ(e.target.value)} />
          <FilterChips label="Payment method" options={METHODS.map((m) => ({ value: m, label: PAY_METHODS[m] }))} value={method as PayMethod | undefined} counts={Object.fromEntries(METHODS.map((m) => [m, found.filter((r) => r.method === m).length]))} total={found.length} onChange={setMethod} />
        </div>
        {rows.length === 0 ? (
          <EmptyState title="No receipt matches">Take a payment in the lounge, at the exit gate or on an invoice.</EmptyState>
        ) : (
          <TableWrap label="Receipts of the day">
            <thead>
              <tr>
                <th className={th}>Receipt</th>
                <th className={th}>For</th>
                <th className={th}>Bill</th>
                <th className={th}>Method</th>
                <th className={`${th} pr-3 text-right`}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-raised">
                  <td className={td}>
                    <button type="button" onClick={() => setId(r.id)} className="cursor-pointer font-mono text-xs font-medium text-accent-text hover:underline">
                      {r.id}
                    </button>
                    <span className="block text-xs text-muted tabular">{wita(r.at)}</span>
                  </td>
                  <td className={td}>{r.title}</td>
                  <td className={td}>
                    <RecLink id={r.target} />
                  </td>
                  <td className={td}>{PAY_METHODS[r.method]}</td>
                  <Num strong>{idr(r.amount)}</Num>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
      <DailySettlement />
      {shown && <ReceiptDialog receipt={shown} onClose={() => setId()} />}
    </div>
  )
}
