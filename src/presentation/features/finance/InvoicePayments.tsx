import { useState } from 'react'
import { invoiceTotal, openExceptions, outstanding } from '@/domain/commerceRules'
import type { Invoice, Payment } from '@/domain/model'
import { idr } from '@/lib/format'
import { ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { PaymentDialog } from '../../business/Payment'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Input, Select } from '../../ui/Field'
import { FieldLabel, rupiah } from './parts'

/** Bank transfer as it stands on the statement. */
function TransferForm({ invoice, open }: { invoice: Invoice; open: number }) {
  const { act } = useAct()
  const [reference, setReference] = useState(`PAY-REF-${invoice.id.slice(4)}-1`)
  const [amount, setAmount] = useState(open)
  const [confirming, setConfirming] = useState(false)
  return (
    <form
      className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault()
        setConfirming(true)
      }}
    >
      <FieldLabel label="Bank reference">
        <Input value={reference} onChange={(e) => setReference(e.target.value)} className="h-10" />
      </FieldLabel>
      <FieldLabel label="Amount received (Rp)">
        <Input type="number" min={1} value={amount} onChange={(e) => setAmount(rupiah(e.target.value))} className="h-10" />
      </FieldLabel>
      <Button type="submit" variant="soft" disabled={!reference.trim() || amount <= 0}>
        Record transfer
      </Button>
      <ConfirmDialog
        open={confirming}
        title={`Record ${idr(amount)} on ${invoice.id}?`}
        confirm="Record transfer"
        onClose={() => setConfirming(false)}
        onConfirm={() => {
          if (act({ type: 'recordPayment', invoiceId: invoice.id, reference, amount })) setConfirming(false)
        }}
      >
        {amount < open ? `${idr(open - amount)} stays open.` : amount > open ? `This is ${idr(amount - open)} too much, so the payment waits for a match.` : 'This settles the invoice.'} A reference that was used before changes nothing. No real money moves.
      </ConfirmDialog>
    </form>
  )
}

/** A payment over the open amount: match it to an invoice or pay it back. */
export function ExceptionRow({ payment }: { payment: Payment }) {
  const { state } = useDemo()
  const { act } = useAct()
  const targets = state.invoices.filter((i) => i.issuedAt && outstanding(state, i) > 0)
  const [invoiceId, setInvoice] = useState(targets.find((i) => i.id === payment.invoiceId)?.id ?? targets[0]?.id ?? '')
  const [refunding, setRefunding] = useState(false)
  return (
    <li className="rounded-panel bg-warning-soft p-3 text-sm">
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs">{payment.id}</span> {idr(payment.amount)} on <RecLink id={payment.invoiceId} />
        <span className="text-xs text-muted">{payment.reference}</span>
        <Status status={payment.status} className="ml-auto" />
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {targets.length > 0 && (
          <>
            <Select aria-label={`Match ${payment.id} to`} value={invoiceId} onChange={(e) => setInvoice(e.target.value)} options={targets.map((i) => ({ value: i.id, label: `${i.id}, ${idr(outstanding(state, i))} open` }))} />
            <Button size="sm" variant="solid" onClick={() => act({ type: 'matchPayment', paymentId: payment.id, invoiceId }, 'Payment matched')}>
              Match
            </Button>
          </>
        )}
        <Button size="sm" variant="soft" onClick={() => setRefunding(true)}>
          Pay back
        </Button>
        <RoleHint role="financeMaker" />
      </div>
      <ReasonDialog
        open={refunding}
        title={`Pay back ${idr(payment.amount)}?`}
        label="Why does the money go back?"
        confirm="Pay back"
        onClose={() => setRefunding(false)}
        onConfirm={(reason) => {
          if (act({ type: 'refundPayment', paymentId: payment.id, reason }, 'Payment returned')) setRefunding(false)
        }}
      />
    </li>
  )
}

export function InvoicePayments({ invoice }: { invoice: Invoice }) {
  const { state } = useDemo()
  const [paying, setPaying] = useState(false)
  const open = outstanding(state, invoice)
  const payments = state.payments.filter((p) => p.invoiceId === invoice.id)
  const exceptions = openExceptions(state).filter((p) => p.invoiceId === invoice.id)
  const payable = invoice.status === 'Issued' || invoice.status === 'PartiallyPaid'
  return (
    <div className="mt-4 space-y-3">
      {payable && (
        <div className="space-y-3 rounded-panel bg-raised p-3">
          <p className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>
              <span className="font-semibold tabular">{idr(open)}</span> open of {idr(invoiceTotal(invoice))}
            </span>
            <span className="flex items-center gap-2">
              <RoleHint role="financeMaker" />
              <Button size="sm" variant="accent" onClick={() => setPaying(true)}>
                Take payment
              </Button>
            </span>
          </p>
          <TransferForm key={open} invoice={invoice} open={open} />
        </div>
      )}
      {exceptions.length > 0 && (
        <ul className="space-y-2">
          {exceptions.map((p) => (
            <ExceptionRow key={p.id} payment={p} />
          ))}
        </ul>
      )}
      <div>
        <h3 className="mb-2 text-xs font-semibold text-muted">Payments</h3>
        {payments.length === 0 ? (
          <p className="text-sm text-muted">No payment yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-raised px-3 py-2 text-xs">
                <span className="font-mono">{p.id}</span>
                {p.receiptId ? <RecLink id={p.receiptId} /> : <span>{p.reference}</span>}
                <span className="ml-auto tabular">{idr(p.amount)}</span>
                <Status status={p.status === 'Exception' && p.resolution ? 'Closed' : p.status} />
                {p.resolution && <span className="w-full text-muted">{p.resolution}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {paying && <PaymentDialog target={invoice.id} methods={['qris', 'card']} onClose={() => setPaying(false)} />}
    </div>
  )
}
