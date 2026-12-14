import { useState } from 'react'
import type { Tenant } from '@/domain/model'
import { idr } from '@/lib/format'
import { Kpi, KpiRow, LinkButton, PageIntro, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { ConfirmDialog } from '../../ui/ConfirmDialog'

export function Tenants() {
  const { state } = useDemo()
  const { act } = useAct()
  const [verifying, setVerifying] = useState<Tenant | null>(null)
  const expected = state.tenants.reduce((t, x) => t + Math.round((x.reportedSales * x.sharePct) / 100), 0)
  const verified = state.tenants.filter((t) => t.settlement?.status === 'Verified')

  return (
    <>
      <PageIntro action={<LinkButton to="/data/tenants">Edit tenant list</LinkButton>}>Concession share from reported tenant sales. This ledger stays apart from service invoices so totals never mix.</PageIntro>
      <KpiRow>
        <Kpi label="Tenants" value={state.tenants.length} basis="Active concession contracts (fictional)" to="/finance/tenants" />
        <Kpi label="Reported sales" value={idr(state.tenants.reduce((t, x) => t + x.reportedSales, 0))} basis="Sales the tenants reported for the period (synthetic)" to="/finance/tenants" />
        <Kpi label="Expected concession" value={idr(expected)} basis="Reported sales × contract share, per tenant" to="/finance/tenants" />
        <Kpi label="Verified settlements" value={`${verified.length} / ${state.tenants.length}`} basis="Settlements checked by the finance checker" to="/finance" tone={verified.length ? 'success' : undefined} />
      </KpiRow>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {state.tenants.map((t) => (
          <Card key={t.id}>
            <CardHeader title={t.name} action={t.settlement ? <Status status={t.settlement.status === 'Verified' ? 'Verified' : 'Pending'} /> : <Status status="Draft" />} />
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-muted">Tenant</dt><dd className="font-mono text-xs">{t.id} · {t.category}</dd></div>
              <div><dt className="text-xs text-muted">Revenue share</dt><dd className="tabular">{t.sharePct}%</dd></div>
              <div><dt className="text-xs text-muted">Reported sales</dt><dd className="tabular">{idr(t.reportedSales)}</dd></div>
              <div><dt className="text-xs text-muted">Concession due</dt><dd className="font-semibold tabular">{idr(Math.round((t.reportedSales * t.sharePct) / 100))}</dd></div>
            </dl>
            {t.settlement && (
              <p className="mt-3 rounded-xl bg-raised px-3 py-2 text-xs text-body">
                <span className="font-mono">{t.settlement.id}</span>: {t.sharePct}% × {idr(t.reportedSales)} = {idr(t.settlement.amount)} ({t.settlement.status.toLowerCase()})
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {!t.settlement && (
                <>
                <RoleHint role="financeMaker" />
                <Button size="sm" variant="solid" onClick={() => act({ type: 'calculateConcession', tenantId: t.id }, `${t.name} concession calculated`)}>
                  Calculate concession
                </Button>
                </>
              )}
              {t.settlement?.status === 'Calculated' && (
                <>
                <RoleHint role="financeChecker" />
                <Button size="sm" variant="accent" onClick={() => setVerifying(t)}>
                  Verify calculation
                </Button>
                </>
              )}
            </div>
          </Card>
        ))}
      </div>
      <ConfirmDialog
        open={!!verifying}
        title={`Verify ${verifying?.settlement?.id}?`}
        confirm="Verify"
        onClose={() => setVerifying(null)}
        onConfirm={() => {
          if (verifying && act({ type: 'verifyConcession', tenantId: verifying.id }, 'Concession verified')) setVerifying(null)
        }}
      >
        {verifying && `${verifying.sharePct}% of ${idr(verifying.reportedSales)} = ${idr(verifying.settlement?.amount ?? 0)}. Illustrative share, not a contract term.`}
      </ConfirmDialog>
    </>
  )
}
