import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { contribution, revenue } from '@/domain/kpi'
import { FORECAST } from '@/domain/samples'
import { idr, idrShort, percent } from '@/lib/format'
import { ColumnChart } from '../../charts/ColumnChart'
import { Kpi, KpiRow, PageIntro, RecLink, RecommendationCard, SimTag, Status } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'

export function Revenue() {
  const { state } = useDemo()
  const navigate = useNavigate()
  const r = revenue(state)
  const c = contribution(state)
  const [attach, setAttach] = useState(FORECAST.attachRate)
  const [avg, setAvg] = useState(FORECAST.avgServiceValue)
  const [month, setMonth] = useState<string | null>(null)
  const sum = (list: { amount: number }[]) => list.reduce((t, x) => t + x.amount, 0)
  const aero = sum(state.charges.filter((x) => x.sourceType === 'flightMovement'))
  const services = sum(state.charges.filter((x) => x.sourceType === 'serviceLine'))
  const concessions = state.tenants.reduce((t, x) => t + (x.settlement?.amount ?? 0), 0)
  const forecast = FORECAST.months.map((m, i) => ({ key: m, label: m, value: Math.round((FORECAST.movements[i] ?? 0) * attach * avg) }))
  const exceptions = state.payments.filter((p) => p.status === 'Exception')
  const erpErrors = state.invoices.filter((i) => i.erpStatus === 'Error')
  const pricing = state.recommendations.find((x) => x.id === 'REC-P01')

  return (
    <>
      <PageIntro>Follow service activity to money: eligible, invoiced, paid, and what each service contributes.</PageIntro>
      <KpiRow>
        <Kpi label="Eligible, not invoiced" value={idrShort(r.eligible)} sub={idr(r.eligible)} basis="Charges from verified services and sample movements with no invoice yet" to="/finance/billing" />
        <Kpi label="In draft" value={idrShort(r.draft)} sub={idr(r.draft)} basis="Charges on draft or pending-approval invoices" to="/finance/invoices" />
        <Kpi label="Issued" value={idrShort(r.issued)} sub={idr(r.issued)} basis="Charges on issued, partially paid or paid invoices" to="/finance/invoices" />
        <Kpi label="Paid (simulated)" value={idrShort(r.paid)} sub={idr(r.paid)} tone={r.paid ? 'success' : undefined} basis="Matched or partial mock payments; exceptions excluded" to="/finance/invoices" />
      </KpiRow>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader title="Revenue streams" />
          <p className="mb-3 text-xs text-muted">Three separate ledgers. They are never added into one total.</p>
          <ul className="space-y-2">
            {[
              { label: 'Aeronautical sample charges', note: 'Movement categories, not official rates', value: aero, to: '/finance/billing?account=ACC-002' },
              { label: 'Premium services', note: 'Verified service lines', value: services, to: '/finance/billing' },
              { label: 'Tenant concessions', note: 'Separate concession ledger', value: concessions, to: '/finance/tenants' },
            ].map((x) => (
              <li key={x.label}>
                <Link to={x.to} className="flex items-center justify-between gap-3 rounded-panel bg-raised px-3 py-2.5 hover:bg-control">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{x.label}</span>
                    <span className="block text-xs text-muted">{x.note}</span>
                  </span>
                  <span className="text-sm font-semibold tabular">{idr(x.value)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Service contribution · ACC-001" />
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Issued service revenue</dt><dd className="tabular">{idr(c.revenue)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Matched direct cost</dt><dd className="tabular">−{idr(c.cost)}</dd></div>
            <div className="flex justify-between border-t border-line pt-2 font-semibold"><dt>Contribution</dt><dd className="tabular">{idr(c.contribution)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Margin</dt><dd className="tabular">{c.margin === null ? '— / No data' : percent(c.margin)}</dd></div>
          </dl>
          <p className="mt-3 rounded-xl bg-raised px-3 py-2 text-xs text-muted">Not profit or cash. Issued lines only, illustrative costs, taxes and regulated charges not modelled.</p>
        </Card>
        <Card>
          <CardHeader title="Reconciliation" />
          {exceptions.length === 0 && erpErrors.length === 0 ? (
            <p className="text-sm text-muted">No payment or ERP exceptions.</p>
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
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Premium service forecast" action={<SimTag>Volume × price, no model accuracy claimed</SimTag>} />
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-muted">
              Share of movements that book services
              <Input type="number" min={0} max={1} step={0.05} value={attach} onChange={(e) => setAttach(Math.min(1, Math.max(0, Number(e.target.value))))} className="mt-1 h-10" />
            </label>
            <label className="text-xs font-medium text-muted">
              Average order value (Rp)
              <Input type="number" min={0} step={250000} value={avg} onChange={(e) => setAvg(Math.max(0, Math.round(Number(e.target.value))))} className="mt-1 h-10" />
            </label>
          </div>
          <ColumnChart
            className="h-48"
            label="Forecast premium service revenue by month"
            data={forecast}
            selected={month}
            onSelect={(key) => (month === key ? navigate('/finance/tariffs') : setMonth(key))}
            format={idrShort}
          />
          <p className="mt-2 text-xs text-muted">Movements per month: {FORECAST.movements.join(', ')}. Click a month twice to review its tariffs.</p>
        </Card>
        <Card>
          <CardHeader title="Pricing proposal" />
          {pricing ? <RecommendationCard rec={pricing} /> : <p className="text-sm text-muted">No pricing proposal.</p>}
        </Card>
      </div>
    </>
  )
}
