import { useEffect, useState } from 'react'
import { Banknote, CreditCard, Landmark, QrCode as QrIcon, type LucideIcon } from 'lucide-react'
import { methodProblem, PAY_METHODS, payable, type PayMethod, type Receipt } from '@/domain/payments'
import { wita, witaDate } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { useAct, useDemo, useStore } from '../hooks/demo'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { QrCode } from '../ui/QrCode'
import { DocumentDialog, Paper } from './Document'

const ICON: Record<PayMethod, LucideIcon> = { qris: QrIcon, card: CreditCard, cash: Banknote, account: Landmark }
const METHODS = Object.keys(PAY_METHODS) as PayMethod[]
const CONFIRM: Record<PayMethod, string> = { qris: 'Simulate payment received', card: 'Simulate card approved', cash: 'Cash received', account: 'Charge to account' }

/** Counts down from five minutes, then offers a new code. */
function QrisCode({ target, total }: { target: string; total: number }) {
  const [left, setLeft] = useState(300)
  useEffect(() => {
    const timer = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <div className="text-center">
      <div className="relative mx-auto w-fit">
        <QrCode text={`BEA-AIMS DEMO PAYMENT / ${target} / ${total} / NOT A REAL QRIS`} label={`Demo payment code for ${target}, ${idr(total)}`} className={cn(left === 0 && 'opacity-15')} />
        {left === 0 && (
          <Button size="sm" variant="solid" className="absolute inset-0 m-auto h-8 w-fit" onClick={() => setLeft(300)}>
            New code
          </Button>
        )}
      </div>
      <p className="mt-2 text-xs text-muted tabular">
        {left === 0 ? 'The code expired' : `Valid for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`} · Demo code, bank apps refuse it
      </p>
    </div>
  )
}

/** Bill, payment methods and the pay button. Sits inside a page, a phone screen or `PaymentDialog`. */
export function PaymentPanel({ target, methods = METHODS, onPaid }: { target: string; methods?: readonly PayMethod[]; onPaid: (receipt: Receipt) => void }) {
  const { state } = useDemo()
  const store = useStore()
  const { act } = useAct()
  const [method, setMethod] = useState<PayMethod>(methods[0] ?? 'qris')
  const bill = payable(state, target)
  if (!bill) return <p className="text-sm text-muted">There is no bill for {target}.</p>
  if (bill.total <= 0) return <p className="rounded-panel bg-success-soft p-4 text-sm font-medium text-success">This bill is settled.</p>
  const problem = methodProblem(state, method, bill)
  return (
    <div className="space-y-4">
      <ul className="space-y-1.5 text-sm">
        {bill.lines.map((l, i) => (
          <li key={`${l.label}-${i}`} className="flex justify-between gap-3">
            <span className="min-w-0">
              {l.label}
              {l.qty > 1 && <span className="text-muted"> × {l.qty}</span>}
            </span>
            <span className="tabular">{idr(l.amount)}</span>
          </li>
        ))}
        {bill.tax > 0 && (
          <li className="flex justify-between gap-3 text-muted">
            Tax <span className="tabular">{idr(bill.tax)}</span>
          </li>
        )}
        <li className="flex items-baseline justify-between gap-3 border-t border-line pt-2 font-semibold">
          To pay <span className="text-xl tabular">{idr(bill.total)}</span>
        </li>
      </ul>
      <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-2 gap-2">
        {methods.map((m) => {
          const Icon = ICON[m]
          return (
            <button key={m} type="button" role="radio" aria-checked={method === m} onClick={() => setMethod(m)} className={cn('flex cursor-pointer items-center gap-2 rounded-panel border p-3 text-left text-sm font-medium', method === m ? 'border-accent bg-accent-soft text-accent-text' : 'border-line-strong bg-raised')}>
              <Icon aria-hidden className="size-4 shrink-0" />
              {PAY_METHODS[m]}
            </button>
          )
        })}
      </div>
      {problem ? <p className="rounded-panel bg-warning-soft p-3 text-sm text-warning">{problem}</p> : method === 'qris' && <QrisCode target={target} total={bill.total} />}
      <Button
        variant="accent"
        className="w-full"
        disabled={!!problem}
        onClick={() => {
          if (act({ type: 'pay', target, method }, method === 'account' ? 'Charged to account' : 'Payment received')) onPaid(store.get().state.receipts.at(-1)!)
        }}
      >
        {CONFIRM[method]}
      </Button>
    </div>
  )
}

export function ReceiptDialog({ receipt, onClose }: { receipt: Receipt; onClose: () => void }) {
  return (
    <DocumentDialog title={`Receipt ${receipt.id}`} onClose={onClose}>
      <Paper
        kind="Receipt"
        number={receipt.id}
        facts={[
          { label: 'Date', value: `${witaDate(receipt.at)}, ${wita(receipt.at)} WITA` },
          { label: 'For', value: receipt.title },
          { label: 'Paid by', value: PAY_METHODS[receipt.method] },
          { label: 'Reference', value: receipt.reference },
        ]}
        rows={[
          ...receipt.lines.map((l, i) => ({ label: `${i + 1}. ${l.label}${l.qty > 1 ? ` × ${l.qty}` : ''}`, value: idr(l.amount) })),
          ...(receipt.tax ? [{ label: 'Tax', value: idr(receipt.tax) }] : []),
          { label: 'Total', value: idr(receipt.amount), strong: true },
        ]}
        qr={{ text: `BEA-AIMS/RECEIPT/${receipt.id}`, label: `Code of receipt ${receipt.id}` }}
      />
    </DocumentDialog>
  )
}

/** Takes one payment, then shows its receipt. */
export function PaymentDialog({ target, methods, onClose }: { target: string; methods?: readonly PayMethod[]; onClose: () => void }) {
  const [receipt, setReceipt] = useState<Receipt>()
  if (receipt) return <ReceiptDialog receipt={receipt} onClose={onClose} />
  return (
    <Modal title="Take payment" kicker={target} onClose={onClose}>
      <PaymentPanel target={target} methods={methods} onPaid={setReceipt} />
    </Modal>
  )
}
