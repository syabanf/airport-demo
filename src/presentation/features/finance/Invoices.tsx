import { useNavigate, useSearchParams } from 'react-router'
import { Search } from 'lucide-react'
import { customerName, invoiceTotal, openExceptions, receivables } from '@/domain/commerceRules'
import type { InvoiceStatus } from '@/domain/model'
import { idr, idrShort } from '@/lib/format'
import { Kpi, KpiRow, PageIntro, Status } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { statusLabel } from '../../links'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { Corrections } from './Corrections'
import { InvoiceDetail } from './InvoiceDetail'
import { Journal } from './Journal'
import { Receipts } from './Receipts'
import { Receivables } from './Receivables'

const TABS = [
  { value: 'invoices', label: 'Invoices' },
  { value: 'receipts', label: 'Receipts' },
  { value: 'aging', label: 'Aging' },
  { value: 'corrections', label: 'Corrections' },
  { value: 'journal', label: 'ERP journal' },
] as const
type Tab = (typeof TABS)[number]['value']
const STATUSES = (['Draft', 'PendingApproval', 'Issued', 'PartiallyPaid', 'Paid', 'Voided'] as const).map((value) => ({ value, label: statusLabel(value) }))

function InvoiceList() {
  const { state } = useDemo()
  const navigate = useNavigate()
  const [, setParams] = useSearchParams()
  const [id, setId] = useParam('id')
  const [status, setStatus] = useParam('status')
  const [q = '', setQ] = useParam('q')
  const found = state.invoices.filter((i) => `${i.id} ${customerName(state, i.accountId)}`.toLowerCase().includes(q.toLowerCase()))
  const list = found.filter((i) => !status || i.status === status).toReversed()
  const counts = Object.fromEntries(STATUSES.map(({ value }) => [value, found.filter((i) => i.status === value).length]))
  const current = state.invoices.find((i) => i.id === id)
  const any = state.invoices.length > 0
  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-5">
      <Card className="xl:col-span-2">
        <CardHeader title="Invoices" />
        {any && (
          <>
            <Input type="search" aria-label="Search invoices" placeholder="Invoice or customer" icon={<Search aria-hidden className="size-4" />} className="mb-3 h-10" value={q} onChange={(e) => setQ(e.target.value)} />
            <FilterChips label="Filter by status" options={STATUSES} value={status as InvoiceStatus | undefined} counts={counts} total={found.length} onChange={setStatus} className="mb-3" />
          </>
        )}
        {list.length === 0 ? (
          <EmptyState title={any ? 'No invoice matches' : 'No invoices yet'} action={any ? <Button size="sm" onClick={() => setParams({}, { replace: true })}>Clear filters</Button> : <Button size="sm" variant="solid" onClick={() => navigate('/finance/billing')}>Go to billing</Button>}>
            {any ? undefined : 'Generate a draft from verified services, movements or sales in Billing.'}
          </EmptyState>
        ) : (
          <ul className="space-y-2">
            {list.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => setId(i.id)} aria-current={i.id === id || undefined} className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-panel bg-raised px-3 py-2.5 text-left hover:bg-control aria-[current]:ring-2 aria-[current]:ring-accent">
                  <span className="min-w-0">
                    <span className="block font-mono text-xs font-medium">{i.id}</span>
                    <span className="block truncate text-xs text-muted">{customerName(state, i.accountId)}</span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className="text-sm font-semibold tabular">{idr(invoiceTotal(i))}</span>
                    <Status status={i.status} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <div className="min-w-0 xl:col-span-3">
        {current ? (
          <InvoiceDetail key={current.id} invoice={current} />
        ) : (
          <Card>
            <p className="text-sm text-muted">{any ? 'Pick an invoice to see its lines, payments and journal.' : 'An invoice opens here after you generate a draft.'}</p>
          </Card>
        )}
      </div>
    </div>
  )
}

export function Invoices() {
  const { state } = useDemo()
  const [, setParams] = useSearchParams()
  const [tabParam] = useParam('tab')
  const tab: Tab = TABS.find((t) => t.value === tabParam)?.value ?? 'invoices'
  const open = receivables(state)
  const late = open.filter((r) => r.daysLate > 0)
  const sum = (rows: readonly { open: number }[]) => rows.reduce((n, r) => n + r.open, 0)
  const pending = state.corrections.filter((c) => c.status === 'Pending').length + openExceptions(state).length
  return (
    <>
      <PageIntro>The maker drafts, the checker issues, the customer pays, and the ERP gets the journal. Each step stays in the history.</PageIntro>
      <KpiRow>
        <Kpi label="Receivables" value={idrShort(sum(open))} sub={`${open.length} open bills`} basis="Issued invoices and older bills that are not paid" to="/finance/invoices?tab=aging" />
        <Kpi label="Overdue" value={idrShort(sum(late))} tone={late.length ? 'warning' : undefined} sub={`${late.length} past the due date`} basis="Open bills past their due date" to="/finance/invoices?tab=aging" />
        <Kpi label="Receipts today" value={state.receipts.length} sub={idr(state.receipts.reduce((n, r) => n + r.amount, 0))} basis="Payments taken in the lounge, at the gate and on invoices" to="/finance/invoices?tab=receipts" />
        <Kpi label="To decide" value={pending} tone={pending ? 'warning' : undefined} sub="Corrections and unmatched payments" basis="Voids and credit notes for the checker, and payments without a match" to="/finance/invoices?tab=corrections" />
      </KpiRow>
      <div className="mb-4 max-w-full overflow-x-auto">
        <Tabs label="Invoice views" options={TABS} value={tab} onChange={(t) => setParams(t === 'invoices' ? {} : { tab: t }, { replace: true })} />
      </div>
      {tab === 'invoices' && <InvoiceList />}
      {tab === 'receipts' && <Receipts />}
      {tab === 'aging' && <Receivables />}
      {tab === 'corrections' && <Corrections />}
      {tab === 'journal' && <Journal />}
    </>
  )
}
