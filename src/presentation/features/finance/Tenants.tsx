import { useSearchParams } from 'react-router'
import { daysUntil, EXPIRING_DAYS } from '@/domain/commerceRules'
import { tenantSales } from '@/domain/lounge'
import { idr, idrShort } from '@/lib/format'
import { Kpi, KpiRow, LinkButton, PageIntro } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tabs } from '../../ui/Tabs'
import { Advertising, Leases } from './Leases'
import { TenantCard } from './TenantCard'

const TABS = [
  { value: 'tenants', label: 'Concessions' },
  { value: 'leases', label: 'Leases' },
  { value: 'advertising', label: 'Advertising' },
] as const

export function Tenants() {
  const { state } = useDemo()
  const [, setParams] = useSearchParams()
  const [tabParam] = useParam('tab')
  const [id] = useParam('id')
  const tab = TABS.find((t) => t.value === tabParam)?.value ?? 'tenants'
  const sum = (of: (t: (typeof state.tenants)[number]) => number) => state.tenants.reduce((n, t) => n + of(t), 0)
  const reported = sum((t) => t.reportedSales)
  const verified = state.tenants.filter((t) => t.settlement?.status === 'Verified').length
  const expiring = state.leases.filter((l) => daysUntil(state, l.to) <= EXPIRING_DAYS).length
  const tenants = id ? state.tenants.toSorted((a, b) => Number(b.id === id) - Number(a.id === id)) : state.tenants
  return (
    <>
      <PageIntro action={<LinkButton to="/data/tenants">Edit tenant list</LinkButton>}>Each tenant pays rent and a share of its sales. The checker verifies the share before it goes on an invoice.</PageIntro>
      <KpiRow>
        <Kpi label="Reported sales, July" value={idrShort(reported)} sub={`${idrShort(sum((t) => tenantSales(state, t)))} in the POS today`} basis="Sales the tenants reported for the month" to="/finance/tenants" />
        <Kpi label="Expected concession" value={idrShort(sum((t) => (t.reportedSales * t.sharePct) / 100))} sub={`${state.tenants.length} tenants`} basis="Reported sales × contract share, per tenant" to="/finance/tenants" />
        <Kpi label="Verified settlements" value={`${verified} / ${state.tenants.length}`} tone={verified ? 'success' : undefined} basis="Settlements checked by the finance checker" to="/finance/tenants" />
        <Kpi label="Leases ending soon" value={expiring} tone={expiring ? 'warning' : undefined} sub={`${idr(state.leases.reduce((n, l) => n + l.rent, 0))} rent per month`} basis={`Leases that end within ${EXPIRING_DAYS} days`} to="/finance/tenants?tab=leases&view=expiring" />
      </KpiRow>
      <div className="mb-4 max-w-full overflow-x-auto">
        <Tabs label="Tenant views" options={TABS} value={tab} onChange={(t) => setParams(t === 'tenants' ? {} : { tab: t }, { replace: true })} />
      </div>
      {tab === 'tenants' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {tenants.map((t) => (
            <TenantCard key={t.id} tenant={t} selected={t.id === id} />
          ))}
        </div>
      )}
      {tab === 'leases' && <Leases />}
      {tab === 'advertising' && <Advertising />}
    </>
  )
}
