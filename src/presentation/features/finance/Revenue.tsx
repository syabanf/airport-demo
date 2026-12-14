import { useState } from 'react'
import { useNavigate } from 'react-router'
import { CATEGORIES, CATEGORY_IDS, earned, openExceptions, spendPerPassenger } from '@/domain/commerceRules'
import { contribution, revenue } from '@/domain/kpi'
import { FORECAST } from '@/domain/samples'
import { idr, idrShort, percent } from '@/lib/format'
import { DeviceStrip } from '../../business/DeviceStrip'
import { Kpi, KpiRow, LinkButton, PageIntro, RecLink, RecommendationCard, RoleHint, SimTag, Status } from '../../business/parts'
import { ColumnChart } from '../../charts/ColumnChart'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { BarList } from '../../ui/BarList'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { Tabs } from '../../ui/Tabs'
import { FieldLabel, rupiah } from './parts'
import { Reports } from './Reports'

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'reports', label: 'Reports' },
] as const

function Mix() {
  const { state } = useDemo()
  const e = earned(state)
  const items = CATEGORY_IDS.map((id) => ({ key: id, label: CATEGORIES[id].label, value: e[id], text: idr(e[id]), to: CATEGORIES[id].to })).toSorted((a, b) => b.value - a.value)
  return (
    <Card>
      <CardHeader title="Revenue mix today" action={<span className="font-semibold tabular">{idrShort(items.reduce((n, x) => n + x.value, 0))}</span>} />
      <BarList items={items} />
      <p className="mt-3 text-xs text-muted">Charges on the books plus sales at the desks, tax left out. Each bar opens its records.</p>
    </Card>
  )
}

function Spend() {
  const { state } = useDemo()
  const { spend, pax, value } = spendPerPassenger(state)
  return (
    <Card>
      <CardHeader title="Spend per passenger" />
      <p className="text-3xl font-medium tabular">{value === null ? 'No data' : idr(value)}</p>
      <p className="mt-2 text-sm text-body">
        {idr(spend)} from services, lounge, parking and transport, divided by {pax} passengers who landed or left today.
      </p>
    </Card>
  )
}

function Contribution() {
  const { state } = useDemo()
  const c = contribution(state)
  return (
    <Card>
      <CardHeader title="Service contribution · ACC-001" />
      <dl className="space-y-2 text-sm">
        {[
          ['Issued service revenue', idr(c.revenue)],
          ['Matched direct cost', `−${idr(c.cost)}`],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between">
            <dt className="text-muted">{k}</dt>
            <dd className="tabular">{v}</dd>
          </div>
        ))}
        <div className="flex justify-between border-t border-line pt-2 font-semibold">
          <dt>Contribution</dt>
          <dd className="tabular">{idr(c.contribution)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">Margin</dt>
          <dd className="tabular">{c.margin === null ? 'No data' : percent(c.margin)}</dd>
        </div>
      </dl>
      <p className="mt-3 rounded-xl bg-raised px-3 py-2 text-xs text-muted">Issued service lines less their direct cost. Costs are demo values, overhead is left out.</p>
    </Card>
  )
}

function Reconciliation() {
  const { state } = useDemo()
  const exceptions = openExceptions(state)
  const erpErrors = state.invoices.filter((i) => i.erpStatus === 'Error')
  return (
    <Card>
      <CardHeader title="Reconciliation" action={exceptions.length > 0 && <LinkButton to="/finance/invoices?tab=corrections">Match payments</LinkButton>} />
      {exceptions.length + erpErrors.length === 0 ? (
        <p className="text-sm text-muted">Every payment is matched and the ERP reports no error.</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {exceptions.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl bg-raised px-3 py-2">
              <span>
                <span className="font-mono text-xs">{p.id}</span> on <RecLink id={p.invoiceId} />
              </span>
              <Status status="Exception" />
            </li>
          ))}
          {erpErrors.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-2 rounded-xl bg-raised px-3 py-2">
              <span>
                ERP posting <RecLink id={i.id} />
              </span>
              <Status status="Error" />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function Forecast() {
  const navigate = useNavigate()
  const [attach, setAttach] = useState(FORECAST.attachRate)
  const [avg, setAvg] = useState(FORECAST.avgServiceValue)
  const [month, setMonth] = useState<string | null>(null)
  const data = FORECAST.months.map((m, i) => ({ key: m, label: m, value: Math.round((FORECAST.movements[i] ?? 0) * attach * avg) }))
  return (
    <Card className="xl:col-span-2">
      <CardHeader title="Premium service forecast" action={<SimTag>Volume × price</SimTag>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <FieldLabel label="Share of movements that book services">
          <Input type="number" min={0} max={1} step={0.05} value={attach} onChange={(e) => setAttach(Math.min(1, Math.max(0, Number(e.target.value))))} className="h-10" />
        </FieldLabel>
        <FieldLabel label="Average order value (Rp)">
          <Input type="number" min={0} step={250000} value={avg} onChange={(e) => setAvg(rupiah(e.target.value))} className="h-10" />
        </FieldLabel>
      </div>
      <ColumnChart className="h-48" label="Forecast premium service revenue by month" data={data} selected={month} onSelect={(key) => (month === key ? navigate('/finance/tariffs') : setMonth(key))} format={idrShort} />
      <p className="mt-2 text-xs text-muted">Movements per month: {FORECAST.movements.join(', ')}. Select a month twice to review the tariffs.</p>
    </Card>
  )
}

function Overview() {
  const { state } = useDemo()
  const r = revenue(state)
  const pricing = state.recommendations.find((x) => x.id === 'REC-P01')
  const draft = state.tariffs.find((t) => t.status === 'Draft')
  return (
    <>
      <KpiRow>
        <Kpi label="Eligible, not invoiced" value={idrShort(r.eligible)} sub={idr(r.eligible)} basis="Charges from services, movements and sales with no invoice yet" to="/finance/billing" />
        <Kpi label="In draft" value={idrShort(r.draft)} sub={idr(r.draft)} basis="Charges on draft or pending-approval invoices" to="/finance/invoices" />
        <Kpi label="Issued" value={idrShort(r.issued)} sub={idr(r.issued)} basis="Charges on issued, partially paid or paid invoices" to="/finance/invoices" />
        <Kpi label="Paid (simulated)" value={idrShort(r.paid)} sub={idr(r.paid)} tone={r.paid ? 'success' : undefined} basis="Matched payments on invoices. Payments waiting for a match are left out" to="/finance/invoices" />
      </KpiRow>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Mix />
        <div className="min-w-0 space-y-4">
          <Spend />
          <Reconciliation />
        </div>
        <Contribution />
        <Forecast />
        <Card>
          <CardHeader title="Pricing proposal" action={<RoleHint role="financeMaker" />} />
          {pricing ? <RecommendationCard rec={pricing} /> : <p className="text-sm text-muted">No pricing proposal.</p>}
          {draft && (
            <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              {draft.id} waits for the finance checker. <LinkButton to="/finance/tariffs">Open tariffs</LinkButton>
            </p>
          )}
        </Card>
      </div>
    </>
  )
}

export function Revenue() {
  const [tab, setTab] = useParam('tab')
  const reports = tab === 'reports'
  return (
    <>
      <PageIntro action={<Tabs label="Revenue views" options={TABS} value={reports ? 'reports' : 'overview'} onChange={(t) => setTab(t === 'reports' ? t : undefined)} />}>Follow each sale to money: eligible, invoiced, paid, and what the state receives.</PageIntro>
      <DeviceStrip module="M8" />
      {reports ? <Reports /> : <Overview />}
    </>
  )
}
