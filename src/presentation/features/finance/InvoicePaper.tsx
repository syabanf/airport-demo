import { chargesOf, customerName, dueDate, invoiceTotal, outstanding, TERMS_DAYS, VAT_RATE } from '@/domain/commerceRules'
import type { Invoice } from '@/domain/model'
import { witaDate } from '@/domain/time'
import { idr, percent } from '@/lib/format'
import { DocumentDialog, Paper } from '../../business/Document'
import { useDemo } from '../../hooks/demo'

export function InvoicePaper({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { state } = useDemo()
  const charges = chargesOf(state, invoice)
  const total = invoiceTotal(invoice)
  const open = outstanding(state, invoice)
  const issued = invoice.issuedAt
  const credits = state.corrections.filter((c) => c.invoiceId === invoice.id && c.kind === 'credit' && c.status === 'Approved')
  const paid = total - open - credits.reduce((n, c) => n + c.amount, 0)
  return (
    <DocumentDialog title={`Invoice ${invoice.id}`} onClose={onClose}>
      <Paper
        kind={invoice.status === 'Voided' ? 'Voided invoice' : issued ? 'Invoice' : 'Draft invoice'}
        number={invoice.id}
        facts={[
          { label: 'Customer', value: customerName(state, invoice.accountId) },
          { label: 'Account', value: invoice.accountId },
          { label: 'Invoice date', value: issued ? witaDate(issued) : 'Not issued' },
          { label: 'Due date', value: issued ? `${witaDate(dueDate(issued))} (${TERMS_DAYS} days)` : 'Set when issued' },
        ]}
        rows={[
          { label: 'Subtotal', value: idr(invoice.subtotal) },
          { label: invoice.tax ? `VAT ${percent(VAT_RATE, { digits: 0 })} on rent, concession and advertising` : 'VAT 0%, exempt in this demo', value: idr(invoice.tax) },
          { label: 'Total', value: idr(total), strong: true },
          ...credits.map((c) => ({ label: `Credit note ${c.id}`, value: idr(-c.amount) })),
          ...(paid > 0 && invoice.status !== 'Voided' ? [{ label: 'Paid', value: idr(-paid) }] : []),
          ...(issued && invoice.status !== 'Voided' ? [{ label: 'To pay', value: idr(open), strong: true }] : []),
        ]}
        qr={issued && open > 0 ? { text: `BEA-AIMS DEMO PAYMENT / ${invoice.id} / ${open} / NOT A REAL QRIS`, label: `Demo payment code for ${invoice.id}, ${idr(open)}` } : undefined}
        note={issued ? 'Pay by QRIS, card or bank transfer with the invoice number as reference.' : undefined}
      >
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-neutral-300 text-xs text-neutral-600">
              <th className="py-1.5 font-medium">Line</th>
              <th className="py-1.5 text-right font-medium">Quantity × price</th>
              <th className="py-1.5 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {charges.map((c) => (
              <tr key={c.id} className="border-b border-neutral-200">
                <td className="py-2 pr-2">
                  {c.label}
                  <span className="block font-mono text-[11px] text-neutral-600">{c.sourceId}</span>
                </td>
                <td className="py-2 text-right tabular">
                  {c.quantity.toLocaleString('en-US')} × {idr(c.unitPrice)}
                </td>
                <td className="py-2 pl-2 text-right tabular">{idr(c.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Paper>
    </DocumentDialog>
  )
}
