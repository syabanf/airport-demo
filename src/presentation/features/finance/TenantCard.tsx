import { useState } from 'react'
import { daysUntil, EXPIRING_DAYS, tenantDue, VAT_RATE } from '@/domain/commerceRules'
import { tenantSales } from '@/domain/lounge'
import type { Tenant } from '@/domain/model'
import { cn } from '@/lib/cn'
import { idr, percent } from '@/lib/format'
import { RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Input } from '../../ui/Field'
import { Modal } from '../../ui/Modal'
import { FieldLabel, rupiah } from './parts'

function SalesDialog({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [amount, setAmount] = useState(tenant.reportedSales)
  const today = tenantSales(state, tenant)
  return (
    <Modal
      title="Monthly sales"
      kicker={`${tenant.id} · ${tenant.name}`}
      onClose={onClose}
      footer={
        <>
          <RoleHint role="financeMaker" />
          <Button variant="accent" onClick={() => act({ type: 'reportSales', tenantId: tenant.id, amount }, 'Sales saved') && onClose()}>
            Save sales
          </Button>
        </>
      }
    >
      <FieldLabel label="Sales reported for July 2027 (Rp)">
        <Input type="number" min={0} step={100000} value={amount} onChange={(e) => setAmount(rupiah(e.target.value))} className="h-11" />
      </FieldLabel>
      <p className="mt-3 text-sm text-body">
        Concession {tenant.sharePct}% = <span className="font-semibold tabular">{idr(Math.round((amount * tenant.sharePct) / 100))}</span>
      </p>
      {today > 0 && <p className="mt-1 text-xs text-muted">The lounge POS sold {idr(today)} for this tenant today. Compare it with the report.</p>}
    </Modal>
  )
}

/** One tenant: sales, concession, lease and what is ready to invoice. */
export function TenantCard({ tenant: t, selected }: { tenant: Tenant; selected: boolean }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [dialog, setDialog] = useState<'sales' | 'verify' | 'invoice'>()
  const close = () => setDialog(undefined)
  const lease = state.leases.find((l) => l.tenantId === t.id)
  const left = lease && daysUntil(state, lease.to)
  const due = tenantDue(state, t)
  const net = due.reduce((n, d) => n + d.amount, 0)
  const tax = Math.round(net * VAT_RATE)
  const invoices = state.invoices.filter((i) => i.accountId === t.id && i.status !== 'Voided')
  const concession = Math.round((t.reportedSales * t.sharePct) / 100)
  return (
    <Card className={cn(selected && 'ring-2 ring-accent')}>
      <CardHeader title={t.name} action={<Status status={t.settlement ? (t.settlement.status === 'Verified' ? 'Verified' : 'Pending') : 'Draft'} />} />
      <dl className="grid grid-cols-2 gap-3 text-sm">
        {[
          ['Tenant', `${t.id} · ${t.category}`],
          ['Unit', lease ? `${lease.unit}, ${lease.areaM2} m²` : 'No lease'],
          ['Reported sales, July', idr(t.reportedSales)],
          ['POS sales today', idr(tenantSales(state, t))],
          [`Concession ${t.sharePct}%`, idr(concession)],
          ['Rent per month', lease ? idr(lease.rent) : 'None'],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="font-medium tabular">{v}</dd>
          </div>
        ))}
      </dl>
      {left !== undefined && left <= EXPIRING_DAYS && (
        <p className="mt-3">
          <Tag tone="warning">{left > 0 ? `Lease ends in ${left} days` : 'Lease has ended'}</Tag>
        </p>
      )}
      {t.settlement && (
        <p className="mt-3 rounded-xl bg-raised px-3 py-2 text-xs text-body">
          <span className="font-mono">{t.settlement.id}</span>: {t.sharePct}% × {idr(t.reportedSales)} = {idr(t.settlement.amount)} ({t.settlement.status.toLowerCase()})
        </p>
      )}
      {invoices.length > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
          Invoiced on
          {invoices.map((i) => (
            <RecLink key={i.id} id={i.id} />
          ))}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!t.settlement && (
          <>
            <Button size="sm" variant="solid" onClick={() => act({ type: 'calculateConcession', tenantId: t.id }, `${t.name} concession calculated`)}>
              Calculate concession
            </Button>
            <Button size="sm" onClick={() => setDialog('sales')}>
              Enter sales
            </Button>
            <RoleHint role="financeMaker" />
          </>
        )}
        {t.settlement?.status === 'Calculated' && (
          <>
            <Button size="sm" variant="accent" onClick={() => setDialog('verify')}>
              Verify calculation
            </Button>
            <RoleHint role="financeChecker" />
          </>
        )}
        {due.length > 0 && t.settlement?.status !== 'Calculated' && (
          <Button size="sm" variant="ghost" onClick={() => setDialog('invoice')}>
            Invoice {idr(net)}
          </Button>
        )}
      </div>
      {dialog === 'sales' && <SalesDialog tenant={t} onClose={close} />}
      <ConfirmDialog
        open={dialog === 'verify'}
        title={`Verify ${t.settlement?.id}?`}
        confirm="Verify"
        onClose={close}
        onConfirm={() => {
          if (act({ type: 'verifyConcession', tenantId: t.id }, 'Concession verified')) close()
        }}
      >
        {t.sharePct}% of {idr(t.reportedSales)} = {idr(t.settlement?.amount ?? 0)}. The share is a demo value.
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === 'invoice'}
        title={`Draft an invoice for ${t.name}?`}
        confirm="Generate draft"
        onClose={close}
        onConfirm={() => {
          if (act({ type: 'invoiceTenant', tenantId: t.id })) close()
        }}
      >
        <ul className="space-y-1">
          {due.map((d) => (
            <li key={d.code + d.sourceId} className="flex justify-between gap-3">
              <span>{d.label}</span>
              <span className="tabular">{idr(d.amount)}</span>
            </li>
          ))}
          <li className="flex justify-between gap-3">
            VAT {percent(VAT_RATE, { digits: 0 })} <span className="tabular">{idr(tax)}</span>
          </li>
          <li className="flex justify-between gap-3 border-t border-line pt-1 font-semibold">
            Total <span className="tabular">{idr(net + tax)}</span>
          </li>
        </ul>
      </ConfirmDialog>
    </Card>
  )
}
