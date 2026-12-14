import type { ReactNode } from 'react'
import type { Charge, DemoState, Invoice, ServiceLine } from '@/domain/model'
import { td } from '../../business/parts'

const ISSUED: readonly Invoice['status'][] = ['Issued', 'PartiallyPaid', 'Paid']

export type Coverage = { kind: 'not-verified' | 'unbilled' | 'draft' | 'issued'; invoiceId?: string; charge?: Charge }

/** Where a service line stands on the way to an invoice. */
export function coverageOf(s: DemoState, line: ServiceLine): Coverage {
  if (line.status !== 'Verified' && line.status !== 'Billed') return { kind: 'not-verified' }
  const charge = s.charges.find((c) => c.sourceType === 'serviceLine' && c.sourceId === line.id)
  if (!charge) return { kind: 'not-verified' }
  const inv = charge.invoiceId ? s.invoices.find((i) => i.id === charge.invoiceId) : undefined
  if (!inv || inv.status === 'Voided') return { kind: 'unbilled', charge }
  return { kind: ISSUED.includes(inv.status) ? 'issued' : 'draft', invoiceId: inv.id, charge }
}

/** Right-aligned number cell. */
export function Num({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return <td className={`${td} text-right tabular ${strong ? 'font-semibold' : ''}`}>{children}</td>
}

export function FieldLabel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 text-xs font-medium text-muted">
      {label}
      <div className="mt-1">{children}</div>
    </label>
  )
}

/** Whole rupiah from a number input. */
export const rupiah = (value: string) => Math.max(0, Math.round(Number(value) || 0))
