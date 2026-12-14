import type { Charge, DemoState, Invoice, ServiceLine } from '@/domain/model'

export const ISSUED: readonly Invoice['status'][] = ['Issued', 'PartiallyPaid', 'Paid']
export const accountName = (s: DemoState, id: string) => s.accounts.find((a) => a.id === id)?.name ?? id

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

export const paidOn = (s: DemoState, invoiceId: string) => s.payments.filter((p) => p.invoiceId === invoiceId && p.status !== 'Exception').reduce((t, p) => t + p.amount, 0)
