import { billingCompleteness } from '@/domain/kpi'
import { leakage } from '@/domain/commerceRules'
import { idr, idrShort, ratioText } from '@/lib/format'
import { Kpi, KpiRow, PageIntro } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Select } from '../../ui/Field'
import { Tabs } from '../../ui/Tabs'
import { AccountSales } from './AccountSales'
import { Movements } from './Movements'
import { ServiceLines } from './ServiceLines'

const TABS = [
  { value: 'services', label: 'Services' },
  { value: 'movements', label: 'Aircraft movements' },
  { value: 'sales', label: 'Sales on account' },
] as const
type Tab = (typeof TABS)[number]['value']

export function Billing() {
  const { state } = useDemo()
  const [account = 'ACC-001', setAccount] = useParam('account')
  const [tabParam, setTab] = useParam('tab')
  const tab: Tab = TABS.find((t) => t.value === tabParam)?.value ?? 'services'
  const open = state.charges.filter((c) => c.status === 'Eligible')
  const openOf = (type: (typeof open)[number]['sourceType']) => open.filter((c) => c.sourceType === type).reduce((n, c) => n + c.amount, 0)
  const drafts = state.invoices.filter((i) => i.status === 'Draft' || i.status === 'PendingApproval')
  const lost = leakage(state)
  const cover = billingCompleteness(state)
  return (
    <>
      <PageIntro>Verified services, aircraft movements and sales on account become charges. Each charge sits on one active invoice, so a second click never bills twice.</PageIntro>
      <KpiRow>
        <Kpi label="Ready to bill" value={idrShort(open.reduce((n, c) => n + c.amount, 0))} sub={`${idrShort(openOf('serviceLine'))} services, ${idrShort(openOf('flightMovement'))} movements`} basis="Charges of every customer that are not on an invoice" to="/finance/billing" />
        <Kpi label="In draft" value={idrShort(drafts.reduce((n, i) => n + i.subtotal, 0))} sub={`${drafts.length} invoice${drafts.length === 1 ? '' : 's'}`} basis="Drafts and invoices waiting for approval" to="/finance/invoices" />
        <Kpi label="Missing charges" value={idrShort(lost.reduce((n, x) => n + x.amount, 0))} sub={`${lost.length} movements`} tone={lost.length ? 'warning' : undefined} basis="Landed or departed flights without every charge, at demo rates" to="/finance/billing?tab=movements&view=missing" />
        <Kpi label="Issued coverage" value={ratioText(cover.num, cover.den)} sub={`${cover.num} of ${cover.den} verified lines`} basis="Verified service lines on an issued invoice divided by all verified lines" to="/finance/invoices" />
      </KpiRow>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="max-w-full overflow-x-auto">
          <Tabs label="Charge source" options={TABS} value={tab} onChange={(t) => setTab(t === 'services' ? undefined : t)} />
        </div>
        {tab !== 'movements' && <Select aria-label="Customer" tone="card" value={account} onChange={(e) => setAccount(e.target.value)} options={state.accounts.map((a) => ({ value: a.id, label: `${a.id} · ${a.name}` }))} className="w-80 max-w-full" />}
        <span className="text-xs text-muted">Open: {idr(openOf('sale'))} sales on account</span>
      </div>
      {tab === 'services' && <ServiceLines key={account} account={account} />}
      {tab === 'movements' && <Movements />}
      {tab === 'sales' && <AccountSales account={account} />}
    </>
  )
}
