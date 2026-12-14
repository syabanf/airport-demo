import { invoicePayable, openItemPayable } from './commerce'
import { deviceDown } from './devices'
import { parkingPayable, tripPayable } from './landside'
import { ticketPayable, reservationPayable, tabPayable } from './lounge'
import type { Actor, DemoState, RoleId } from './model'
import { fail, type Handlers, type Permissions, type Tx } from './tx'
import { idr } from '@/lib/format'

export type PayMethod = 'qris' | 'card' | 'cash' | 'account'
export const PAY_METHODS: Record<PayMethod, string> = { qris: 'QRIS', card: 'Card', cash: 'Cash', account: 'Charge to account' }

export interface BillLine {
  label: string
  qty: number
  amount: number
}
export interface Receipt {
  id: string
  /** The record that was paid: a ticket, a booking, a parking stay or an invoice. */
  target: string
  title: string
  lines: BillLine[]
  tax: number
  amount: number
  method: PayMethod
  reference: string
  at: string
  by: Actor
}
/** Anything with a bill. `payable()` finds it by the prefix of its id. */
export interface Payable {
  title: string
  lines: BillLine[]
  tax: number
  /** What is left to pay, tax included. 0 means settled. */
  total: number
  /** Set when the bill may go on an account. */
  accountId?: string
  /** False when the bill belongs to someone other than the guest persona. */
  guestMayPay?: boolean
  settle: (tx: Tx, receipt: Receipt) => void
}
export interface PaymentsState {
  receipts: Receipt[]
}
export type PaymentsCommand = { type: 'pay'; target: string; method: PayMethod }

/** Bill sources by id prefix. A module that sells something adds its own line here. */
const PAYABLES: Record<string, (s: DemoState, id: string) => Payable | undefined> = {
  POS: ticketPayable,
  TAB: tabPayable,
  RES: reservationPayable,
  PRK: parkingPayable,
  TRP: tripPayable,
  INV: invoicePayable,
  OPN: openItemPayable,
}
export const payable = (s: DemoState, id: string) => PAYABLES[id.slice(0, id.indexOf('-'))]?.(s, id)

/** Why a method cannot be used right now, or undefined when it can. */
export function methodProblem(s: DemoState, method: PayMethod, bill: Payable): string | undefined {
  const gateway = s.feeds.find((f) => f.id === 'payment')?.status === 'offline' || deviceDown(s, 'Payment gateway')
  if (method === 'account') return bill.accountId ? undefined : 'This guest has no account. Take QRIS, card or cash.'
  if (method === 'cash') return undefined
  if (gateway) return 'The payment gateway is offline. Take cash or charge the account.'
  return method === 'card' && deviceDown(s, 'EDC terminal') ? 'The card terminal is offline. Use QRIS or cash.' : undefined
}

export const paymentsPermissions: Permissions<PaymentsCommand> = { pay: ['concierge', 'guest', 'dispatcher', 'financeMaker', 'staff'] }
export const seedPayments = (): PaymentsState => ({ receipts: [] })

export const paymentsHandlers: Handlers<PaymentsCommand> = {
  pay: (tx, c) => {
    const { s } = tx
    const bill = payable(s, c.target) ?? fail('not-found', `${c.target} has no bill`)
    if (tx.actor === 'guest' && bill.guestMayPay === false) fail('forbidden', 'Guests pay their own bills only')
    if (bill.total <= 0) fail('conflict', `${c.target} is already paid. Nothing was charged twice.`)
    const problem = methodProblem(s, c.method, bill)
    if (problem) fail('conflict', problem)
    const id = tx.id('RCP')
    const receipt: Receipt = { id, target: c.target, title: bill.title, lines: bill.lines, tax: bill.tax, amount: bill.total, method: c.method, reference: `${c.method.toUpperCase()}-${id.slice(4)}`, at: s.clock, by: tx.actor }
    s.receipts.push(receipt)
    if (c.method === 'account' && bill.accountId)
      s.charges.push({ id: tx.id('CHG'), sourceType: 'sale', sourceId: c.target, accountId: bill.accountId, code: 'SALE', label: bill.title, quantity: 1, unitPrice: bill.total, tariffVersionId: s.tariffs.find((t) => t.status === 'Active')?.id ?? '', amount: bill.total, cost: 0, status: 'Eligible' })
    bill.settle(tx, receipt)
    const roles: RoleId[] = c.method === 'account' ? ['financeMaker'] : []
    tx.emit('PaymentReceived', receipt.id, `${idr(receipt.amount)} for ${c.target} by ${PAY_METHODS[c.method]}`, roles.length ? { roles, title: `${c.target} charged to account`, to: '/finance/billing' } : undefined)
    tx.message = c.method === 'account' ? `${idr(receipt.amount)} added to the account. Finance bills it later.` : `${idr(receipt.amount)} received by ${PAY_METHODS[c.method]}. Receipt ${id}.`
  },
}
