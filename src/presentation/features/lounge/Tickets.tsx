import { useState } from 'react'
import { unpaid, type PosTicket } from '@/domain/lounge'
import { PAY_METHODS } from '@/domain/payments'
import { wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { ReasonDialog, RecLink, Status, TableWrap, td, th } from '../../business/parts'
import { PaymentDialog, ReceiptDialog } from '../../business/Payment'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { cn } from '@/lib/cn'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'

const FILTERS = {
  open: { label: 'To pay', test: unpaid },
  paid: { label: 'Paid', test: (t: PosTicket) => !!t.receiptId },
  void: { label: 'Void', test: (t: PosTicket) => t.status === 'Void' },
}
type Filter = keyof typeof FILTERS
const KEYS = Object.keys(FILTERS) as Filter[]

export function Tickets() {
  const { state } = useDemo()
  const { act } = useAct()
  const [pay, setPay] = useParam('pay')
  const [id] = useParam('id')
  const [paying, setPaying] = useState<string>()
  const [voiding, setVoiding] = useState<string>()
  const [receiptId, setReceiptId] = useState<string>()
  const filter = KEYS.find((k) => k === pay)
  const rows = state.tickets.filter((t) => !filter || FILTERS[filter].test(t)).toReversed()
  const receiptOf = (t: PosTicket) => state.receipts.find((r) => r.id === t.receiptId)
  const receipt = state.receipts.find((r) => r.id === receiptId)
  return (
    <Card>
      <FilterChips label="Payment" className="mb-4" options={KEYS.map((value) => ({ value, label: FILTERS[value].label }))} value={filter} counts={Object.fromEntries(KEYS.map((k) => [k, state.tickets.filter(FILTERS[k].test).length]))} total={state.tickets.length} onChange={setPay} />
      {rows.length === 0 ? (
        <EmptyState title="No order matches" />
      ) : (
        <TableWrap label="Lounge orders">
          <thead>
            <tr>
              {['Order', 'Time', 'Seat', 'Items', 'Total', 'Payment', 'Status', ''].map((h) => (
                <th key={h} className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} className={cn(t.id === id && 'bg-accent-soft')}>
                <td className={`${td} whitespace-nowrap`}>
                  <span className="font-mono text-xs font-medium">{t.id}</span>
                  {t.reservationId && (
                    <span className="block">
                      <RecLink id={t.reservationId} className="text-[11px]" />
                    </span>
                  )}
                </td>
                <td className={`${td} tabular`}>{wita(t.createdAt)}</td>
                <td className={`${td} whitespace-nowrap`}>{t.seat}</td>
                <td className={`${td} max-w-64`}>
                  {t.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}
                  {t.voidReason && <span className="block text-xs text-muted">Void: {t.voidReason}</span>}
                </td>
                <td className={`${td} tabular`}>{idr(t.total)}</td>
                <td className={td}>{receiptOf(t) ? PAY_METHODS[receiptOf(t)!.method] : t.status === 'Void' ? 'None' : 'To pay'}</td>
                <td className={td}>
                  <Status status={t.status} />
                </td>
                <td className={td}>
                  <span className="flex justify-end gap-1.5">
                    {unpaid(t) && (
                      <>
                        <Button size="sm" variant="solid" onClick={() => setPaying(t.id)}>
                          Pay
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setVoiding(t.id)}>
                          Void
                        </Button>
                      </>
                    )}
                    {t.receiptId && (
                      <Button size="sm" onClick={() => setReceiptId(t.receiptId)}>
                        Receipt
                      </Button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
      {paying && <PaymentDialog target={paying} onClose={() => setPaying(undefined)} />}
      {receipt && <ReceiptDialog receipt={receipt} onClose={() => setReceiptId(undefined)} />}
      <ReasonDialog open={!!voiding} title={`Void ${voiding}?`} label="Reason" confirm="Void the order" onClose={() => setVoiding(undefined)} onConfirm={(reason) => voiding && act({ type: 'posVoid', ticketId: voiding, reason }, 'Order voided') && setVoiding(undefined)} />
    </Card>
  )
}
