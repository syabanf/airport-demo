import { useState } from 'react'
import { FileText, RotateCw } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import { chargesOf, creditedOn, customerName, dueDate, invoiceJournal, invoiceTotal, outstanding, paidOn, VAT_RATE } from '@/domain/commerceRules'
import type { Invoice, RoleId } from '@/domain/model'
import { wita, witaDate } from '@/domain/time'
import { idr, percent } from '@/lib/format'
import { ReasonDialog, RecLink, RoleHint, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Input } from '../../ui/Field'
import { InvoicePaper } from './InvoicePaper'
import { InvoicePayments } from './InvoicePayments'
import { JournalTable } from './Journal'
import { FieldLabel, Num, rupiah } from './parts'

function Lines({ invoice }: { invoice: Invoice }) {
  const { state } = useDemo()
  const credited = creditedOn(state, invoice.id)
  const foot = (label: string, amount: number, strong = false) => (
    <tr>
      <td colSpan={3} className={`pt-2 ${strong ? 'font-semibold' : 'text-xs text-muted'}`}>
        {label}
      </td>
      <td className={`pt-2 pr-3 text-right tabular ${strong ? 'font-semibold' : ''}`}>{idr(amount)}</td>
    </tr>
  )
  return (
    <TableWrap label="Invoice lines">
      <thead>
        <tr>
          <th className={th}>Line</th>
          <th className={th}>Source</th>
          <th className={`${th} pr-3 text-right`}>Quantity × price</th>
          <th className={`${th} pr-3 text-right`}>Amount</th>
        </tr>
      </thead>
      <tbody>
        {chargesOf(state, invoice).map((c) => (
          <tr key={c.id}>
            <td className={td}>
              {c.label}
              <span className="block text-xs text-muted">{c.formula ?? `Tariff ${c.tariffVersionId}`}</span>
            </td>
            <td className={td}>
              <RecLink id={c.sourceId} />
            </td>
            <Num>
              {c.quantity.toLocaleString('en-US')} × {idr(c.unitPrice)}
            </Num>
            <Num>{idr(c.amount)}</Num>
          </tr>
        ))}
      </tbody>
      <tfoot>
        {foot('Subtotal', invoice.subtotal)}
        {foot(invoice.tax ? `VAT ${percent(VAT_RATE, { digits: 0 })}` : 'VAT 0%, exempt in this demo', invoice.tax)}
        {credited > 0 && foot('Approved credit notes', -credited)}
        {foot('Total', invoiceTotal(invoice) - credited, true)}
      </tfoot>
    </TableWrap>
  )
}

/** Credit note or void. An issued invoice needs the checker; a draft is voided at once. */
function CorrectionActions({ invoice }: { invoice: Invoice }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [kind, setKind] = useState<'credit' | 'void'>()
  const [amount, setAmount] = useState(0)
  const pending = state.corrections.find((c) => c.invoiceId === invoice.id && c.status === 'Pending')
  if (invoice.status === 'Voided') return null
  if (pending)
    return (
      <span className="text-xs text-warning">
        <RecLink id={pending.id} /> waits for the finance checker
      </span>
    )
  return (
    <>
      {invoice.issuedAt && (
        <Button
          size="sm"
          onClick={() => {
            setAmount(Math.round(invoiceTotal(invoice) / 10))
            setKind('credit')
          }}
        >
          Credit note
        </Button>
      )}
      {paidOn(state, invoice.id) === 0 && (
        <Button size="sm" variant="ghost" onClick={() => setKind('void')}>
          Void
        </Button>
      )}
      <ReasonDialog
        open={!!kind}
        title={kind === 'void' ? `Void ${invoice.id}?` : `Credit note on ${invoice.id}`}
        label="Reason"
        confirm={invoice.issuedAt ? 'Send to the checker' : 'Void draft'}
        onClose={() => setKind(undefined)}
        onConfirm={(reason) => {
          if (kind && act({ type: 'requestCorrection', invoiceId: invoice.id, kind, amount, reason }, kind === 'void' && !invoice.issuedAt ? `${invoice.id} voided` : 'Correction requested')) setKind(undefined)
        }}
      >
        {kind === 'credit' ? (
          <FieldLabel label="Credit (Rp)">
            <Input type="number" min={1} value={amount} onChange={(e) => setAmount(rupiah(e.target.value))} className="h-11" />
          </FieldLabel>
        ) : (
          'The charges go back to billing, so you can put them on a new invoice.'
        )}
      </ReasonDialog>
    </>
  )
}

export function InvoiceDetail({ invoice }: { invoice: Invoice }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [dialog, setDialog] = useState<'issue' | 'reject' | 'paper'>()
  const close = () => setDialog(undefined)
  const open = outstanding(state, invoice)
  const entries = invoiceJournal(state, invoice)
  return (
    <Card>
      <CardHeader
        title={invoice.id}
        action={
          <>
            <Status status={invoice.status} />
            <Button size="sm" onClick={() => setDialog('paper')}>
              <FileText aria-hidden className="size-3.5" /> Open document
            </Button>
          </>
        }
      />
      <dl className="mb-4 grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted">Customer</dt>
          <dd>{customerName(state, invoice.accountId)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Maker and checker</dt>
          <dd>
            {ROLES[invoice.makerRole].name}, {invoice.checkerRole ? ROLES[invoice.checkerRole as RoleId].name : 'checker pending'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Issued and due</dt>
          <dd>{invoice.issuedAt ? `${witaDate(invoice.issuedAt)}, due ${witaDate(dueDate(invoice.issuedAt))}` : 'Not issued'}</dd>
        </div>
      </dl>
      <Lines invoice={invoice} />
      {invoice.status === 'Draft' && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3">
          <Button variant="accent" size="sm" onClick={() => act({ type: 'requestApproval', invoiceId: invoice.id }, `${invoice.id} sent for approval`)}>
            Request approval
          </Button>
          <RoleHint role="financeMaker" />
          {invoice.rejectReason && <p className="w-full text-xs text-warning">Returned: {invoice.rejectReason}</p>}
        </div>
      )}
      {invoice.status === 'PendingApproval' && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3">
          <Button variant="accent" size="sm" onClick={() => setDialog('issue')}>
            Approve and issue
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setDialog('reject')}>
            Reject
          </Button>
          <RoleHint role="financeChecker" />
        </div>
      )}
      {invoice.issuedAt && <InvoicePayments invoice={invoice} />}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {invoice.issuedAt && open > 0 && (
          <Button size="sm" disabled={!!invoice.remindedAt} onClick={() => act({ type: 'sendReminder', targetId: invoice.id }, 'Reminder sent')}>
            {invoice.remindedAt ? `Reminded at ${wita(invoice.remindedAt)}` : 'Send reminder'}
          </Button>
        )}
        <CorrectionActions invoice={invoice} />
      </div>
      {invoice.issuedAt && (
        <div className="mt-5">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-semibold text-muted">ERP journal (simulated)</h3>
            <Status status={invoice.erpStatus === 'NotReady' ? 'Draft' : invoice.erpStatus} />
            {invoice.status === 'Paid' && invoice.erpStatus !== 'Posted' && (
              <Button size="sm" variant="solid" onClick={() => act({ type: 'postErp', invoiceId: invoice.id })}>
                <RotateCw aria-hidden className="size-3.5" /> {invoice.erpStatus === 'Error' ? `Retry posting, attempt ${invoice.erpAttempts + 1}` : 'Post to ERP'}
              </Button>
            )}
            {invoice.status !== 'Paid' && invoice.status !== 'Voided' && <span className="text-xs text-muted">Posting opens when the invoice is paid.</span>}
          </div>
          <JournalTable entries={entries} />
        </div>
      )}
      <h3 className="mt-5 mb-2 text-xs font-semibold text-muted">History</h3>
      <ol className="space-y-1.5">
        {invoice.history.map((h, i) => (
          <li key={i} className="flex gap-2 text-xs">
            <span className="w-10 shrink-0 font-mono text-muted">{wita(h.at)}</span>
            <span className="text-body">
              {h.text} <span className="text-muted">· {h.actor}</span>
            </span>
          </li>
        ))}
      </ol>
      <ConfirmDialog
        open={dialog === 'issue'}
        title={`Issue ${invoice.id} for ${idr(invoiceTotal(invoice))}?`}
        confirm="Approve and issue"
        onClose={close}
        onConfirm={() => {
          if (act({ type: 'issueInvoice', invoiceId: invoice.id }, `${invoice.id} issued`)) close()
        }}
      >
        The prices are fixed from now. Later corrections need a credit note.
      </ConfirmDialog>
      <ReasonDialog
        open={dialog === 'reject'}
        title={`Reject ${invoice.id}`}
        label="What should the maker correct?"
        confirm="Return to draft"
        onClose={close}
        onConfirm={(reason) => {
          if (act({ type: 'rejectInvoice', invoiceId: invoice.id, reason }, `${invoice.id} returned to draft`)) close()
        }}
      />
      {dialog === 'paper' && <InvoicePaper invoice={invoice} onClose={close} />}
    </Card>
  )
}
