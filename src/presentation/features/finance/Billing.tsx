import { useState } from 'react'
import { Link } from 'react-router'
import { FlaskConical } from 'lucide-react'
import { item, ROLES } from '@/domain/catalogue'
import { billingCompleteness } from '@/domain/kpi'
import type { RoleId } from '@/domain/model'
import { idr, ratioText } from '@/lib/format'
import { Kpi, KpiRow, LinkButton, PageIntro, RecLink, RoleHint, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Select } from '../../ui/Field'
import { EmptyState } from '../../ui/States'
import {accountName, coverageOf, type Coverage } from './parts'

function CoverageTag({ c }: { c: Coverage }) {
  if (c.kind === 'not-verified') return <Tag tone="warning">Not verified</Tag>
  if (c.kind === 'unbilled') return <Tag tone="info">Unbilled</Tag>
  return (
    <span className="inline-flex items-center gap-1.5">
      <Tag tone={c.kind === 'issued' ? 'success' : 'neutral'}>{c.kind === 'issued' ? 'Issued' : 'Draft'}</Tag>
      {c.invoiceId && <RecLink id={c.invoiceId} />}
    </span>
  )
}

export function Billing() {
  const { state } = useDemo()
  const { act } = useAct()
  const [account = 'ACC-001', setAccount] = useParam('account')
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [confirming, setConfirming] = useState(false)
  const orderIds = new Set(state.orders.filter((o) => o.accountId === account).map((o) => o.id))
  const lines = state.lines.filter((l) => orderIds.has(l.orderId) && l.status !== 'Cancelled' && l.status !== 'Rejected')
  const rows = lines.map((l) => ({ line: l, cov: coverageOf(state, l) }))
  const eligible = rows.filter((r) => r.cov.kind === 'unbilled')
  const selected = eligible.filter((r) => !excluded.has(r.line.id))
  const selectedTotal = selected.reduce((t, r) => t + (r.cov.charge?.amount ?? 0), 0)
  const movementCharges = state.charges.filter((c) => c.sourceType === 'flightMovement' && c.accountId === account)
  const openMovement = movementCharges.filter((c) => c.status === 'Eligible')
  const draft = state.invoices.find((i) => i.accountId === account && (i.status === 'Draft' || i.status === 'PendingApproval'))
  const cover = billingCompleteness(state)

  function toggle(id: string) {
    const next = new Set(excluded)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setExcluded(next)
  }

  return (
    <>
      <PageIntro
        action={
          <>
          <RoleHint role="financeMaker" />
          <Button variant="accent" disabled={selected.length === 0} title={selected.length === 0 ? 'Select at least one verified, unbilled line' : undefined} onClick={() => setConfirming(true)}>
            Generate draft invoice
          </Button>
          </>
        }
      >
        Only verified services become charges. Each charge can sit on one active invoice, so a second click never bills twice.
      </PageIntro>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select
          aria-label="Account"
          tone="card"
          value={account}
          onChange={(e) => {
            setExcluded(new Set())
            setAccount(e.target.value)
          }}
          options={state.accounts.map((a) => ({ value: a.id, label: `${a.id} · ${a.name}` }))}
          className="w-80 max-w-full"
        />
        <span className="text-xs text-muted">Demo subtotal. Taxes and regulated charges not modelled.</span>
      </div>
      <KpiRow>
        <Kpi label="Eligible verified" value={rows.filter((r) => r.cov.kind !== 'not-verified').length} sub={`of ${rows.length} lines`} basis="Verified service lines with a charge" to="/orders" />
        <Kpi label="Unbilled" value={idr(eligible.reduce((t, r) => t + (r.cov.charge?.amount ?? 0), 0))} sub={`${eligible.length} lines`} basis="Verified charges not yet on an invoice" to="/finance/billing" tone={eligible.length ? 'warning' : undefined} />
        <Kpi label="In draft" value={draft ? idr(draft.subtotal) : idr(0)} sub={draft?.id ?? 'No draft'} basis="Draft or pending-approval invoice for this account" to={draft ? `/finance/invoices?id=${draft.id}` : '/finance/invoices'} />
        <Kpi label="Issued coverage" value={ratioText(cover.num, cover.den)} sub={`${cover.num} of ${cover.den} verified lines`} basis="Verified lines on an issued invoice / verified lines, all accounts" to="/finance/invoices" />
      </KpiRow>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title={`Service lines · ${accountName(state, account)}`}
            action={
              rows.some((r) => r.cov.kind === 'not-verified') ? (
                <Button size="sm" variant="ghost" onClick={() => act({ type: 'generateDraft', accountId: account, lineIds: lines.map((l) => l.id) })}>
                  <FlaskConical aria-hidden className="size-3.5" /> Try including unverified lines
                </Button>
              ) : undefined
            }
          />
          {rows.length === 0 ? (
            <EmptyState title="No service lines for this account" action={<LinkButton to="/passengers/JRN-001" variant="solid">Open JRN-001</LinkButton>}>
              Quote and confirm services on a journey first. They show here once verified.
            </EmptyState>
          ) : (
            <TableWrap label="Billable service lines">
              <thead>
                <tr>
                  <th className={th}>
                    <span className="sr-only">Include</span>
                  </th>
                  <th className={th}>Service</th>
                  <th className={th}>Verified by</th>
                  <th className={th}>Tariff</th>
                  <th className={`${th} text-right`}>Amount</th>
                  <th className={th}>Coverage</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ line, cov }) => {
                  const pickable = cov.kind === 'unbilled'
                  const why = cov.kind === 'not-verified' ? `${line.status}: verify the service first` : cov.kind === 'unbilled' ? undefined : `Already on ${cov.invoiceId}`
                  return (
                    <tr key={line.id}>
                      <td className={td}>
                        <input
                          type="checkbox"
                          aria-label={`Include ${line.id}`}
                          className="size-4 accent-[var(--color-accent)]"
                          disabled={!pickable}
                          title={why}
                          checked={pickable && !excluded.has(line.id)}
                          onChange={() => toggle(line.id)}
                        />
                      </td>
                      <td className={td}>
                        <span className="block font-medium">
                          {item(line.serviceCode).name} {line.qty > 1 && <span className="text-muted">× {line.qty}</span>}
                        </span>
                        <RecLink id={line.id} />
                      </td>
                      <td className={td}>{line.verifiedBy ? (ROLES[line.verifiedBy as RoleId]?.name ?? line.verifiedBy) : <span className="text-muted">{why}</span>}</td>
                      <td className={`${td} font-mono text-xs`}>{line.tariffVersionId}</td>
                      <td className={`${td} text-right tabular`}>{idr(line.qty * line.unitPrice)}</td>
                      <td className={td}>
                        <CoverageTag c={cov} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td className="pt-3" colSpan={4}>
                    <span className="text-xs text-muted">Selected subtotal ({selected.length} lines)</span>
                  </td>
                  <td className="pt-3 text-right font-semibold tabular">{idr(selectedTotal)}</td>
                  <td />
                </tr>
              </tfoot>
            </TableWrap>
          )}
        </Card>

        <Card>
          <CardHeader title="Invoice preview" />
          {draft ? (
            <div className="space-y-3 text-sm">
              <p className="flex items-center justify-between">
                <RecLink id={draft.id} />
                <Status status={draft.status} />
              </p>
              <ul className="space-y-1">
                {draft.chargeIds.map((id) => {
                  const c = state.charges.find((x) => x.id === id)
                  return c ? (
                    <li key={id} className="flex justify-between gap-2 text-xs">
                      <span className="truncate">{c.label}</span>
                      <span className="tabular">{idr(c.amount)}</span>
                    </li>
                  ) : null
                })}
              </ul>
              <p className="flex justify-between border-t border-line pt-2 font-semibold">
                Subtotal <span className="tabular">{idr(draft.subtotal)}</span>
              </p>
              {draft.rejectReason && draft.status === 'Draft' && <p className="rounded-xl bg-warning-soft px-3 py-2 text-xs text-warning">Returned: {draft.rejectReason}</p>}
              {draft.status === 'Draft' ? (
                <Button variant="solid" size="sm" onClick={() => act({ type: 'requestApproval', invoiceId: draft.id }, `${draft.id} sent for approval`)}>
                  Request approval
                </Button>
              ) : (
                <p className="text-xs text-muted">Waiting for the finance checker. The maker cannot approve their own invoice.</p>
              )}
              <Link to={`/finance/invoices?id=${draft.id}`} className="block text-xs font-medium text-accent-text hover:underline">
                Open invoice and evidence
              </Link>
            </div>
          ) : (
            <p className="text-sm text-muted">No draft for this account. Select verified lines and generate one.</p>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Aircraft movement sample charges"
          action={
            openMovement.length > 0 && (
              <Button size="sm" variant="soft" onClick={() => act({ type: 'generateDraft', accountId: account, chargeIds: openMovement.map((c) => c.id) })}>
                Draft movement invoice
              </Button>
            )
          }
        />
        <p className="mb-3 text-xs text-muted">Sample billing categories from the AODB mock, not official airport rates. Kept apart from service invoices.</p>
        {movementCharges.length === 0 ? (
          <p className="text-sm text-muted">No movement charges for {account}. Sample charges sit on ACC-002.</p>
        ) : (
          <ul className="space-y-2">
            {movementCharges.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-panel bg-raised px-3 py-2 text-sm">
                <span>
                  <span className="font-medium">{c.label}</span> <span className="text-xs text-muted">· <RecLink id={c.sourceId} /> · {c.quantity} × {idr(c.unitPrice)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="tabular">{idr(c.amount)}</span>
                  {c.invoiceId ? <RecLink id={c.invoiceId} /> : <Status status={c.status} />}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ConfirmDialog
        open={confirming}
        title={`Draft an invoice for ${idr(selectedTotal)}?`}
        confirm="Generate draft"
        onClose={() => setConfirming(false)}
        onConfirm={() => {
          if (act({ type: 'generateDraft', accountId: account, lineIds: selected.map((r) => r.line.id) })) setConfirming(false)
        }}
      >
        {selected.length} verified lines for {accountName(state, account)}. The charges are reserved for this draft until it is issued or voided.
      </ConfirmDialog>
    </>
  )
}
