import { useState } from 'react'
import { ChevronRight, ReceiptText } from 'lucide-react'
import { PAY_METHODS, type Receipt } from '@/domain/payments'
import { wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { PaymentPanel, ReceiptDialog } from '../../business/Payment'
import { Button } from '../../ui/Button'
import { EmptyState } from '../../ui/States'
import { PhoneCard, Screen } from '../phone'
import { useMyJourney } from './useMyJourney'

export function GuestBills() {
  const { state, bills, bookings, tickets, invoices, valet } = useMyJourney()
  const [paying, setPaying] = useState<string>()
  const [receipt, setReceipt] = useState<Receipt>()
  const mine = new Set([...bookings.flatMap((b) => [b.id, `TAB-${b.id}`]), ...tickets.map((t) => t.id), ...invoices.map((i) => i.id), valet?.id])
  const receipts = state.receipts.filter((r) => mine.has(r.target)).toReversed()
  return (
    <Screen title="Bills" kicker="Pay and keep receipts" back="/guest">
      {bills.length === 0 && <EmptyState title="Nothing to pay">New bills from the lounge, parking and your services appear here.</EmptyState>}
      {bills.map((b) => (
        <PhoneCard key={b.id}>
          <p className="text-sm font-semibold">{b.title}</p>
          <p className="text-xs text-muted">{b.id}</p>
          {paying === b.id ? (
            <div className="mt-3">
              <PaymentPanel
                target={b.id}
                methods={b.id.startsWith('INV') ? ['qris', 'card'] : ['qris', 'card', 'account']}
                onPaid={(r) => {
                  setPaying(undefined)
                  setReceipt(r)
                }}
              />
            </div>
          ) : (
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[28px] leading-none font-medium tabular">{idr(b.total)}</span>
              <Button variant="accent" onClick={() => setPaying(b.id)}>
                Pay
              </Button>
            </div>
          )}
        </PhoneCard>
      ))}
      <PhoneCard>
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <ReceiptText aria-hidden className="size-4" /> Receipts
        </p>
        {receipts.length === 0 ? (
          <p className="text-xs text-muted">Your receipts stay here after each payment.</p>
        ) : (
          <ul className="divide-y divide-line">
            {receipts.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setReceipt(r)} className="flex w-full cursor-pointer items-center gap-2 py-2.5 text-left text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.title}</span>
                    <span className="text-xs text-muted">
                      {wita(r.at)} · {PAY_METHODS[r.method]} · {r.id}
                    </span>
                  </span>
                  <span className="tabular">{idr(r.amount)}</span>
                  <ChevronRight aria-hidden className="size-4 text-muted" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </PhoneCard>
      {receipt && <ReceiptDialog receipt={receipt} onClose={() => setReceipt(undefined)} />}
    </Screen>
  )
}
