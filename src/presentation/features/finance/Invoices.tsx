import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Printer, RotateCw } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import type { Invoice, InvoiceStatus, RoleId } from '@/domain/model'
import { wita, witaDate } from '@/domain/time'
import { idr } from '@/lib/format'
import { PageIntro, ReasonDialog, RecLink, RoleHint, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import {accountName, paidOn } from './parts'

const STATUSES: InvoiceStatus[] = ['Draft', 'PendingApproval', 'Issued', 'PartiallyPaid', 'Paid']
const PRINT_CSS = '@media print { body * { visibility: hidden !important } #invoice-print, #invoice-print * { visibility: visible !important } #invoice-print { position: absolute; inset: 0; padding: 24px } }'

function PaymentForm({ invoice, outstanding }: { invoice: Invoice; outstanding: number }) {

  const { act } = useAct()
  const [reference, setReference] = useState(`PAY-REF-${invoice.id.slice(4)}-1`)
  const [amount, setAmount] = useState(outstanding)
  const [open, setOpen] = useState(false)
  return (
    <form
      className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault()
        setOpen(true)
      }}
    >
      <label className="text-xs font-medium text-muted">
        Payment reference
        <Input value={reference} onChange={(e) => setReference(e.target.value)} className="mt-1 h-10" />
      </label>
      <label className="text-xs font-medium text-muted">
        Amount (Rp)
        <Input type="number" min={1} value={amount} onChange={(e) => setAmount(Math.round(Number(e.target.value)))} className="mt-1 h-10" />
      </label>
      <Button type="submit" variant="solid" disabled={!reference.trim() || amount <= 0}>
        Record mock payment
      </Button>
      <ConfirmDialog
        open={open}
        title={`Record ${idr(amount)} on ${invoice.id}?`}
        confirm="Record payment"
        onClose={() => setOpen(false)}
        onConfirm={() => {
          if (act({ type: 'recordPayment', invoiceId: invoice.id, reference, amount })) setOpen(false)
        }}
      >
        Outstanding is {idr(outstanding)}. Less marks it partially paid; more goes to the reconciliation queue. A reference already used changes nothing. No real money moves.
      </ConfirmDialog>
    </form>
  )
}

function InvoiceDetail({ invoice }: { invoice: Invoice }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [issuing, setIssuing] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const charges = invoice.chargeIds.map((id) => state.charges.find((c) => c.id === id)).filter((c) => !!c)
  const payments = state.payments.filter((p) => p.invoiceId === invoice.id)
  const outstanding = invoice.subtotal - paidOn(state, invoice.id)

  return (
    <Card>
      <style>{PRINT_CSS}</style>
      <CardHeader
        title={invoice.id}
        action={
          <>
            <Status status={invoice.status} />
            <Button size="sm" variant="ghost" onClick={() => window.print()}>
              <Printer aria-hidden className="size-3.5" /> Print sample
            </Button>
          </>
        }
      />
      <div id="invoice-print" className="space-y-4 text-sm">
        <p className="hidden text-center text-lg font-bold print:block">SAMPLE – NOT FOR PAYMENT</p>
        <dl className="grid gap-2 sm:grid-cols-3">
          <div><dt className="text-xs text-muted">Account</dt><dd>{accountName(state, invoice.accountId)}</dd></div>
          <div><dt className="text-xs text-muted">Maker / checker</dt><dd>{ROLES[invoice.makerRole].name} / {invoice.checkerRole ? ROLES[invoice.checkerRole as RoleId].name : 'pending'}</dd></div>
          <div><dt className="text-xs text-muted">Issued</dt><dd>{invoice.issuedAt ? `${witaDate(invoice.issuedAt)} ${wita(invoice.issuedAt)} WITA` : 'Not issued'}</dd></div>
        </dl>
        <TableWrap label="Invoice lines">
          <thead>
            <tr>
              <th className={th}>Line</th>
              <th className={th}>Source</th>
              <th className={th}>Tariff</th>
              <th className={`${th} text-right`}>Qty × price</th>
              <th className={`${th} text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {charges.map((c) => (
              <tr key={c.id}>
                <td className={td}>{c.label}</td>
                <td className={td}><RecLink id={c.sourceId} /></td>
                <td className={`${td} font-mono text-xs`}>{c.tariffVersionId}</td>
                <td className={`${td} text-right tabular`}>{c.quantity} × {idr(c.unitPrice)}</td>
                <td className={`${td} text-right tabular`}>{idr(c.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={4} className="pt-3 text-xs text-muted">Demo subtotal. Taxes and regulated charges not modelled.</td>
              <td className="pt-3 text-right font-semibold tabular">{idr(invoice.subtotal)}</td>
            </tr>
          </tfoot>
        </TableWrap>
      </div>

      {invoice.status === 'PendingApproval' && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3">
          <Button variant="accent" size="sm" onClick={() => setIssuing(true)}>
            Approve and issue
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setRejecting(true)}>
            Reject
          </Button>
          <RoleHint role="financeChecker" />
        </div>
      )}
      {(invoice.status === 'Issued' || invoice.status === 'PartiallyPaid') && (
        <div className="mt-4 rounded-panel bg-raised p-3">
          <p className="mb-2 text-xs text-muted">Outstanding {idr(outstanding)}. Issuing alone never marks an invoice paid.</p>
          <PaymentForm key={outstanding} invoice={invoice} outstanding={outstanding} />
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted">Mock ERP:</span>
        <Status status={invoice.erpStatus === 'NotReady' ? 'Draft' : invoice.erpStatus} />
        {invoice.status === 'Paid' && invoice.erpStatus !== 'Posted' && (
          <Button size="sm" variant="soft" onClick={() => act({ type: 'postErp', invoiceId: invoice.id })}>
            <RotateCw aria-hidden className="size-3.5" /> {invoice.erpStatus === 'Error' ? `Retry posting (attempt ${invoice.erpAttempts + 1})` : 'Post to mock ERP'}
          </Button>
        )}
        {invoice.status !== 'Paid' && invoice.erpStatus !== 'Posted' && <span className="text-xs text-muted">Posting opens once the payment is reconciled.</span>}
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-semibold text-muted">Payments</p>
          {payments.length === 0 ? (
            <p className="text-sm text-muted">None recorded.</p>
          ) : (
            <ul className="space-y-1.5">
              {payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl bg-raised px-3 py-2 text-xs">
                  <span><span className="font-mono">{p.id}</span> · {p.reference}</span>
                  <span className="flex items-center gap-2"><span className="tabular">{idr(p.amount)}</span><Status status={p.status} /></span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold text-muted">History</p>
          <ol className="space-y-1.5">
            {invoice.history.map((h, i) => (
              <li key={i} className="flex gap-2 text-xs">
                <span className="w-10 shrink-0 font-mono text-muted">{wita(h.at)}</span>
                <span className="text-body">{h.text} <span className="text-muted">· {h.actor}</span></span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <ConfirmDialog
        open={issuing}
        title={`Issue ${invoice.id} for ${idr(invoice.subtotal)}?`}
        confirm="Approve and issue"
        onClose={() => setIssuing(false)}
        onConfirm={() => {
          if (act({ type: 'issueInvoice', invoiceId: invoice.id }, `${invoice.id} issued`)) setIssuing(false)
        }}
      >
        Prices and evidence are snapshotted. Corrections later need a credit note, never an edit.
      </ConfirmDialog>
      <ReasonDialog
        open={rejecting}
        title={`Reject ${invoice.id}`}
        label="What should the maker correct?"
        confirm="Return to draft"
        onClose={() => setRejecting(false)}
        onConfirm={(reason) => {
          if (act({ type: 'rejectInvoice', invoiceId: invoice.id, reason }, `${invoice.id} returned to draft`)) setRejecting(false)
        }}
      />
    </Card>
  )
}

export function Invoices() {
  const { state } = useDemo()
  const navigate = useNavigate()
  const [id, setId] = useParam('id')
  const [status, setStatus] = useParam('status')
  const list = state.invoices.filter((i) => !status || i.status === status)
  const counts = Object.fromEntries(STATUSES.map((s) => [s, state.invoices.filter((i) => i.status === s).length]))
  const current = state.invoices.find((i) => i.id === id)

  return (
    <>
      <PageIntro>Maker drafts, checker issues, a mock payment settles, then the mock ERP posts. Each step is logged.</PageIntro>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardHeader title="Invoices" />
          <FilterChips label="Filter by status" options={STATUSES.map((s) => ({ value: s, label: s.replace(/([a-z])([A-Z])/g, '$1 $2') }))} value={status as InvoiceStatus | undefined} counts={counts} total={state.invoices.length} onChange={setStatus} className="mb-3" />
          {list.length === 0 ? (
            <EmptyState title={state.invoices.length ? 'No invoice has this status' : 'No invoices yet'} action={state.invoices.length ? <Button size="sm" variant="soft" onClick={() => setStatus(undefined)}>Clear filters</Button> : <Button size="sm" variant="solid" onClick={() => navigate('/finance/billing')}>Go to billing</Button>}>
              {state.invoices.length ? undefined : 'Generate a draft from verified services in Billing.'}
            </EmptyState>
          ) : (
            <ul className="space-y-2">
              {list.map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => setId(i.id)} aria-current={i.id === id || undefined} className="flex w-full items-center justify-between gap-3 rounded-panel bg-raised px-3 py-2.5 text-left hover:bg-control aria-[current]:ring-2 aria-[current]:ring-accent">
                    <span className="min-w-0">
                      <span className="block font-mono text-xs font-medium">{i.id}</span>
                      <span className="block truncate text-xs text-muted">{accountName(state, i.accountId)}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <span className="text-sm font-semibold tabular">{idr(i.subtotal)}</span>
                      <Status status={i.status} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="xl:col-span-3">{current ? <InvoiceDetail invoice={current} /> : <Card><p className="text-sm text-muted">{state.invoices.length ? 'Pick an invoice to see its lines, approvals and payments.' : 'Invoices appear here after a draft is generated.'}</p></Card>}</div>
      </div>
    </>
  )
}
