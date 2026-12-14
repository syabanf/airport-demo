import { useState } from 'react'
import { item, ROLES } from '@/domain/catalogue'
import { customerName, invoiceTotal } from '@/domain/commerceRules'
import type { RoleId } from '@/domain/model'
import { idr } from '@/lib/format'
import { LinkButton, RecLink, RoleHint, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { EmptyState } from '../../ui/States'
import { coverageOf, Num, type Coverage } from './parts'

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

/** Drafts and invoices waiting for the checker, for one customer. */
function Drafts({ account }: { account: string }) {
  const { state } = useDemo()
  const { act } = useAct()
  const drafts = state.invoices.filter((i) => i.accountId === account && (i.status === 'Draft' || i.status === 'PendingApproval'))
  return (
    <Card>
      <CardHeader title="Drafts" />
      {drafts.length === 0 ? (
        <p className="text-sm text-muted">No draft for this customer. Select charges and generate one.</p>
      ) : (
        <ul className="space-y-3">
          {drafts.map((d) => (
            <li key={d.id} className="space-y-2 rounded-panel bg-raised p-3 text-sm">
              <p className="flex items-center justify-between gap-2">
                <RecLink id={d.id} />
                <Status status={d.status} />
              </p>
              <p className="flex justify-between gap-2">
                <span className="text-muted">
                  {d.chargeIds.length} line{d.chargeIds.length > 1 && 's'}
                </span>
                <span className="font-semibold tabular">{idr(invoiceTotal(d))}</span>
              </p>
              {d.rejectReason && d.status === 'Draft' && <p className="rounded-xl bg-warning-soft px-3 py-2 text-xs text-warning">Returned: {d.rejectReason}</p>}
              {d.status === 'Draft' ? (
                <Button variant="solid" size="sm" onClick={() => act({ type: 'requestApproval', invoiceId: d.id }, `${d.id} sent for approval`)}>
                  Request approval
                </Button>
              ) : (
                <p className="text-xs text-muted">Waiting for the finance checker.</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** Mount with `key={account}`: the ticked lines belong to one customer. */
export function ServiceLines({ account }: { account: string }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set())
  const [confirming, setConfirming] = useState(false)
  const orderIds = new Set(state.orders.filter((o) => o.accountId === account).map((o) => o.id))
  const rows = state.lines.filter((l) => orderIds.has(l.orderId) && l.status !== 'Cancelled' && l.status !== 'Rejected').map((line) => ({ line, cov: coverageOf(state, line) }))
  const selected = rows.filter((r) => r.cov.kind === 'unbilled' && !excluded.has(r.line.id))
  const total = selected.reduce((t, r) => t + (r.cov.charge?.amount ?? 0), 0)
  const name = customerName(state, account)
  const toggle = (id: string) => setExcluded((old) => (old.has(id) ? new Set([...old].filter((x) => x !== id)) : new Set([...old, id])))

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
      <Card className="xl:col-span-2">
        <CardHeader
          title={`Service lines · ${name}`}
          action={
            <>
              <RoleHint role="financeMaker" />
              <Button variant="accent" disabled={selected.length === 0} title={selected.length === 0 ? 'Select at least one verified, unbilled line' : undefined} onClick={() => setConfirming(true)}>
                Generate draft
              </Button>
            </>
          }
        />
        {rows.length === 0 ? (
          <EmptyState title="No service lines for this customer" action={<LinkButton to="/passengers/JRN-001" variant="solid">Open JRN-001</LinkButton>}>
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
                <th className={`${th} pl-4`}>Coverage</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ line, cov }) => (
                <tr key={line.id}>
                  <td className={td}>
                    <input type="checkbox" aria-label={`Include ${line.id}`} className="size-4 accent-[var(--color-accent)]" disabled={cov.kind !== 'unbilled'} checked={cov.kind === 'unbilled' && !excluded.has(line.id)} onChange={() => toggle(line.id)} />
                  </td>
                  <td className={td}>
                    <span className="block font-medium">
                      {item(line.serviceCode).name} {line.qty > 1 && <span className="text-muted">× {line.qty}</span>}
                    </span>
                    <RecLink id={line.id} />
                  </td>
                  <td className={td}>{line.verifiedBy ? (ROLES[line.verifiedBy as RoleId]?.name ?? line.verifiedBy) : <span className="text-muted">{line.status}, verify it first</span>}</td>
                  <td className={`${td} font-mono text-xs`}>{line.tariffVersionId}</td>
                  <Num>{idr(line.qty * line.unitPrice)}</Num>
                  <td className={`${td} pl-4`}>
                    <CoverageTag c={cov} />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className="pt-3 text-xs text-muted" colSpan={4}>
                  Selected, {selected.length} lines
                </td>
                <td className="pt-3 pr-3 text-right font-semibold tabular">{idr(total)}</td>
                <td />
              </tr>
            </tfoot>
          </TableWrap>
        )}
      </Card>
      <Drafts account={account} />
      <ConfirmDialog
        open={confirming}
        title={`Draft an invoice for ${idr(total)}?`}
        confirm="Generate draft"
        onClose={() => setConfirming(false)}
        onConfirm={() => {
          if (act({ type: 'generateDraft', accountId: account, lineIds: selected.map((r) => r.line.id) })) setConfirming(false)
        }}
      >
        {selected.length} verified lines for {name}. The draft holds these charges until it is issued or voided.
      </ConfirmDialog>
    </div>
  )
}
