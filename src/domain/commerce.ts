import { item } from './catalogue'
import { AERO_CODES, chargesOf, flown, invoiceTotal, isPeriod, missingCharges, openExceptions, outstanding, paidOn, PERIODS, taxOn, taxReport, tenantDue, type PeriodId } from './commerceRules'
import type { Charge, DemoState, Invoice, ParkingTariff, RoleId, ServiceCode, TariffVersion } from './model'
import { parkingTariff } from './parking'
import type { Payable } from './payments'
import { sum } from './recordKit'
import { AD_SPACES, LEASES, OPEN_ITEMS } from './seedCommerce'
import { fail, type Handlers, type Permissions, type Tx } from './tx'
import type { WorkItem } from './work'
import { idr } from '@/lib/format'

/** M8 commerce: movement charges, invoices and corrections, tariffs, leases, advertising and reports. The sums sit in `commerceRules.ts`. */
export interface Correction {
  id: string
  kind: 'credit' | 'void'
  invoiceId: string
  amount: number
  reason: string
  status: 'Pending' | 'Approved' | 'Rejected'
  createdAt: string
  decidedAt?: string
  decision?: string
}
/** An unpaid bill from an earlier month. */
export interface OpenItem {
  id: string
  accountId: string
  label: string
  issuedAt: string
  amount: number
  remindedAt?: string
  receiptId?: string
}
export interface Settlement {
  id: string
  at: string
  receiptIds: string[]
  total: number
}
export interface Lease {
  tenantId: string
  unit: string
  areaM2: number
  from: string
  to: string
  /** Per month. */
  rent: number
}
export interface AdSpace {
  id: string
  place: string
  size: string
  monthly: number
  tenantId?: string
  until?: string
}
export interface Filing {
  id: string
  period: PeriodId
  at: string
  vat: number
  regional: number
  state: number
}
export interface CommerceState {
  corrections: Correction[]
  openItems: OpenItem[]
  settlements: Settlement[]
  leases: Lease[]
  adSpaces: AdSpace[]
  filings: Filing[]
}
export type CommerceCommand =
  | { type: 'generateMovementCharges'; flightId?: string }
  | { type: 'sellFastTrack'; accountId: string; passengers: number }
  | { type: 'requestCorrection'; invoiceId: string; kind: Correction['kind']; amount: number; reason: string }
  | { type: 'decideCorrection'; correctionId: string; approve: boolean; reason: string }
  | { type: 'matchPayment'; paymentId: string; invoiceId: string }
  | { type: 'refundPayment'; paymentId: string; reason: string }
  | { type: 'sendReminder'; targetId: string }
  | { type: 'settleTakings' }
  | { type: 'proposeRates'; parking?: ParkingTariff; fastTrack?: number }
  | { type: 'rejectTariff'; tariffId: string; reason: string }
  | { type: 'reportSales'; tenantId: string; amount: number }
  | { type: 'saveLease'; lease: Lease }
  | { type: 'bookAdSpace'; spaceId: string; tenantId: string; until: string }
  | { type: 'releaseAdSpace'; spaceId: string }
  | { type: 'invoiceTenant'; tenantId: string }
  | { type: 'fileTaxReport'; period: PeriodId }

export const commercePermissions: Permissions<CommerceCommand> = {
  generateMovementCharges: ['financeMaker'],
  sellFastTrack: ['concierge', 'financeMaker'],
  requestCorrection: ['financeMaker'],
  decideCorrection: ['financeChecker'],
  matchPayment: ['financeMaker'],
  refundPayment: ['financeMaker'],
  sendReminder: ['financeMaker'],
  settleTakings: ['financeMaker'],
  proposeRates: ['financeMaker'],
  rejectTariff: ['financeChecker'],
  reportSales: ['financeMaker'],
  saveLease: ['financeMaker'],
  bookAdSpace: ['financeMaker'],
  releaseAdSpace: ['financeMaker'],
  invoiceTenant: ['financeMaker'],
  fileTaxReport: ['financeMaker'],
}

export const seedCommerce = (): CommerceState => structuredClone({ corrections: [], openItems: [...OPEN_ITEMS], settlements: [], leases: [...LEASES], adSpaces: [...AD_SPACES], filings: [] })

const GUEST_ACCOUNT = 'ACC-001'
const activeTariff = (s: DemoState) => s.tariffs.find((t) => t.status === 'Active') ?? fail('invalid', 'No active tariff version')
const newCharge = (tx: Tx, c: Pick<Charge, 'sourceType' | 'sourceId' | 'accountId' | 'code' | 'label' | 'quantity' | 'unitPrice' | 'amount'> & { formula?: string }): Charge => {
  const charge: Charge = { id: tx.id('CHG'), tariffVersionId: activeTariff(tx.s).id, cost: 0, status: 'Eligible', ...c }
  tx.s.charges.push(charge)
  return charge
}

// ---------------------------------------------------------------- invoices and payments

/** Puts free charges of one customer on a new draft. */
export function draftInvoice(tx: Tx, accountId: string, charges: Charge[], how: string): Invoice {
  const { s } = tx
  const inv: Invoice = { id: tx.id('INV'), accountId, status: 'Draft', chargeIds: charges.map((x) => x.id), subtotal: sum(charges, (x) => x.amount), tax: taxOn(charges), makerRole: 'financeMaker', createdAt: s.clock, erpStatus: 'NotReady', erpAttempts: 0, history: [{ at: s.clock, actor: tx.actor, text: how }] }
  for (const x of charges) Object.assign(x, { status: 'Reserved', invoiceId: inv.id })
  s.invoices.push(inv)
  tx.emit('InvoiceDrafted', inv.id, `${inv.id} drafted: ${charges.length} lines, ${idr(invoiceTotal(inv))}`)
  tx.message = `${inv.id} drafted`
  return inv
}

/** Books money on an invoice: a bank transfer typed by finance, or a receipt from the payment dialog. */
export function applyPayment(tx: Tx, c: { invoiceId: string; reference: string; amount: number; receiptId?: string }) {
  const { s } = tx
  const inv = tx.get(s.invoices, c.invoiceId, 'Invoice')
  const reference = c.reference.trim()
  if (!reference) fail('invalid', 'Enter the payment reference')
  if (s.payments.some((p) => p.reference === reference)) {
    tx.emit('DuplicatePaymentIgnored', inv.id, `Reference ${reference} was already recorded. Paid amount unchanged.`)
    tx.message = `Reference ${reference} already recorded. Nothing changed.`
    return
  }
  if (inv.status !== 'Issued' && inv.status !== 'PartiallyPaid') fail('conflict', `${inv.id} is ${inv.status}. Only issued invoices take payments.`)
  if (c.amount <= 0) fail('invalid', 'Amount must be above zero')
  const open = outstanding(s, inv)
  const payment = { id: tx.id('PAY'), invoiceId: inv.id, reference, amount: c.amount, recordedAt: s.clock, receiptId: c.receiptId }
  if (c.amount > open) {
    s.payments.push({ ...payment, status: 'Exception' })
    tx.emit('PaymentException', inv.id, `${payment.id} exceeds the outstanding amount. Sent to reconciliation.`, { roles: ['financeMaker', 'financeChecker'], title: `${payment.id} needs reconciliation`, to: `/finance/invoices?id=${inv.id}` })
    tx.message = `${payment.id} is more than the outstanding amount. It went to the reconciliation queue.`
    return
  }
  s.payments.push({ ...payment, status: c.amount === open ? 'Matched' : 'Partial' })
  closeIfPaid(tx, inv, payment.id, c.amount)
}

function closeIfPaid(tx: Tx, inv: Invoice, paymentId: string, amount: number) {
  inv.status = outstanding(tx.s, inv) === 0 ? 'Paid' : 'PartiallyPaid'
  inv.history.push({ at: tx.s.clock, actor: tx.actor, text: `${paymentId} ${idr(amount)} recorded (${inv.status === 'Paid' ? 'paid in full' : 'partial'}, simulated)` })
  tx.emit('PaymentReconciled', inv.id, `${paymentId} matched to ${inv.id}: ${inv.status}`, { roles: ['financeMaker', 'executive'], title: `${inv.id} ${inv.status === 'Paid' ? 'paid' : 'partially paid'}`, to: `/finance/invoices?id=${inv.id}` })
}

export function invoicePayable(s: DemoState, id: string): Payable | undefined {
  const inv = s.invoices.find((i) => i.id === id)
  if (!inv || (inv.status !== 'Issued' && inv.status !== 'PartiallyPaid' && inv.status !== 'Paid')) return undefined
  const total = outstanding(s, inv)
  const before = invoiceTotal(inv) - total
  return {
    title: `Invoice ${inv.id}`,
    lines: [...chargesOf(s, inv).map((c) => ({ label: c.label, qty: c.quantity, amount: c.amount })), ...(before > 0 && total > 0 ? [{ label: 'Paid or credited before', qty: 1, amount: -before }] : [])],
    tax: inv.tax,
    total,
    guestMayPay: inv.accountId === GUEST_ACCOUNT,
    settle: (tx, receipt) => applyPayment(tx, { invoiceId: id, reference: receipt.reference, amount: receipt.amount, receiptId: receipt.id }),
  }
}
export function openItemPayable(s: DemoState, id: string): Payable | undefined {
  const item = s.openItems.find((o) => o.id === id)
  return item && { title: item.label, lines: [{ label: item.label, qty: 1, amount: item.amount }], tax: 0, total: item.receiptId ? 0 : item.amount, guestMayPay: false, settle: (_, receipt) => void (item.receiptId = receipt.id) }
}

/** Gives the charges of a cancelled invoice back to billing. */
function voidNow(tx: Tx, inv: Invoice, reason: string) {
  const { s } = tx
  inv.status = 'Voided'
  for (const charge of chargesOf(s, inv)) {
    Object.assign(charge, { status: 'Eligible', invoiceId: undefined })
    const line = s.lines.find((l) => l.id === charge.sourceId)
    if (line?.status === 'Billed') line.status = 'Verified'
  }
  inv.history.push({ at: s.clock, actor: tx.actor, text: `Voided: ${reason}. Its charges can be billed again.` })
  tx.emit('InvoiceVoided', inv.id, `${inv.id} voided: ${reason}`)
}

// ---------------------------------------------------------------- tariffs

type PriceChange = { prices?: Partial<Record<ServiceCode, number>>; parking?: ParkingTariff; fastTrack?: number }
/** Copies the active version with the change on top. One draft waits at a time. */
export function draftTariff(tx: Tx, change: PriceChange, note: string): TariffVersion {
  const { s } = tx
  const active = activeTariff(s)
  const waiting = s.tariffs.find((t) => t.status === 'Draft')
  if (waiting) fail('conflict', `${waiting.id} is already waiting for approval. Decide it first.`)
  const draft: TariffVersion = { ...active, ...change, id: `TRF-V${s.tariffs.length + 1}`, validFrom: s.clock, status: 'Draft', prices: { ...active.prices, ...change.prices }, note }
  s.tariffs.push(draft)
  tx.emit('TariffProposed', draft.id, `${draft.id} proposed: ${note}`, { roles: ['financeChecker'], title: `${draft.id} waiting for approval`, to: '/finance/tariffs' })
  return draft
}
export const priceNote = (code: ServiceCode, from: number, to: number) => `${item(code).short} ${idr(from)} → ${idr(to)}`
/** REC-P01: an accepted price proposal becomes a draft, and the checker still decides it. */
export function draftFromRecommendation(tx: Tx, code: ServiceCode) {
  const now = activeTariff(tx.s).prices[code]
  const draft = draftTariff(tx, { prices: { [code]: Math.round((now * 1.1) / 1000) * 1000 } }, priceNote(code, now, Math.round((now * 1.1) / 1000) * 1000))
  tx.message = `${draft.id} drafted: ${draft.note}. The finance checker approves it.`
}
const FAST_TRACK_BASE = 300_000
export const fastTrackPrice = (t?: TariffVersion) => t?.fastTrack ?? FAST_TRACK_BASE

function checkParkingRates(p: ParkingTariff) {
  if ([p.firstHour, p.nextHour, p.dayMax].some((n) => !Number.isInteger(n) || n <= 0)) fail('invalid', 'Parking rates are whole rupiah amounts above zero')
  if (p.dayMax < p.firstHour) fail('invalid', 'The day maximum must cover the first hour')
  if (p.peakTo <= p.peakFrom) fail('invalid', 'The peak must end after it starts')
  if (p.peakMultiplier < 1 || p.peakMultiplier > 3) fail('invalid', 'The peak multiplier is 1 to 3')
}

// ---------------------------------------------------------------- commands

export const commerceHandlers: Handlers<CommerceCommand> = {
  generateMovementCharges: (tx, c) => {
    const { s } = tx
    const picked = c.flightId ? [tx.get(s.flights, c.flightId, 'Flight')] : s.flights
    const one = c.flightId ? picked[0] : undefined
    if (one && !flown(one)) fail('conflict', `${one.displayNo} is ${one.status}. Charges follow once it has landed or left.`)
    if (one && !one.accountId) fail('invalid', `${one.displayNo} has no customer account`)
    let made = 0
    let total = 0
    const flights = picked.filter((f) => missingCharges(s, f).length)
    for (const f of flights)
      for (const m of missingCharges(s, f)) {
        newCharge(tx, { sourceType: 'flightMovement', sourceId: f.id, accountId: f.accountId!, code: m.code, label: `${AERO_CODES[m.code]} ${f.displayNo}`, quantity: m.quantity, unitPrice: m.unitPrice, amount: m.amount, formula: m.formula })
        made++
        total += m.amount
      }
    if (made === 0) {
      tx.message = 'Every finished movement already has its charges. Nothing was added.'
      return
    }
    tx.emit('MovementChargesCreated', flights[0]!.id, `${made} charges for ${flights.map((f) => f.displayNo).join(', ')}, ${idr(total)}`)
    tx.message = `${made} charges for ${flights.length} movement${flights.length > 1 ? 's' : ''}, ${idr(total)}`
  },
  sellFastTrack: (tx, c) => {
    const { s } = tx
    const account = tx.get(s.accounts, c.accountId, 'Account')
    if (!Number.isInteger(c.passengers) || c.passengers < 1 || c.passengers > 20) fail('invalid', 'Enter 1 to 20 passengers')
    const price = fastTrackPrice(activeTariff(s))
    const charge = newCharge(tx, { sourceType: 'sale', sourceId: tx.id('FST'), accountId: account.id, code: 'FAST', label: 'Fast track at security', quantity: c.passengers, unitPrice: price, amount: c.passengers * price, formula: `${c.passengers} × ${idr(price)}` })
    tx.emit('FastTrackSold', charge.id, `Fast track for ${c.passengers} on ${account.name}, ${idr(charge.amount)}`)
  },
  requestCorrection: (tx, c) => {
    const { s } = tx
    const inv = tx.get(s.invoices, c.invoiceId, 'Invoice')
    if (!c.reason.trim()) fail('invalid', 'Give a reason for the correction')
    if (inv.status === 'Voided') fail('conflict', `${inv.id} is already voided`)
    if (c.kind === 'void' && (inv.status === 'Draft' || inv.status === 'PendingApproval')) {
      voidNow(tx, inv, c.reason)
      return
    }
    if (!inv.issuedAt) fail('conflict', `${inv.id} is not issued. Void the draft and make a new one.`)
    const waiting = s.corrections.find((x) => x.invoiceId === inv.id && x.status === 'Pending')
    if (waiting) fail('conflict', `${waiting.id} already waits for the checker`)
    if (c.kind === 'void' && paidOn(s, inv.id) > 0) fail('conflict', `${inv.id} has payments. Use a credit note.`)
    const most = invoiceTotal(inv) - sum(s.corrections.filter((x) => x.invoiceId === inv.id && x.status === 'Approved'), (x) => x.amount)
    if (c.kind === 'credit' && (!Number.isInteger(c.amount) || c.amount <= 0 || c.amount > most)) fail('invalid', `Enter a credit from Rp1 to ${idr(most)}`)
    const id = tx.id(c.kind === 'void' ? 'VD' : 'CN')
    s.corrections.push({ id, kind: c.kind, invoiceId: inv.id, amount: c.kind === 'void' ? invoiceTotal(inv) : c.amount, reason: c.reason, status: 'Pending', createdAt: s.clock })
    inv.history.push({ at: s.clock, actor: tx.actor, text: `${id} requested: ${c.reason}` })
    tx.emit('CorrectionRequested', inv.id, `${id} for ${inv.id}: ${c.reason}`, { roles: ['financeChecker'], title: `${id} waits for your decision`, to: `/finance/invoices?tab=corrections&id=${id}` })
    tx.message = `${id} waits for the finance checker`
  },
  decideCorrection: (tx, c) => {
    const { s } = tx
    const x = tx.get(s.corrections, c.correctionId, 'Correction')
    if (x.status !== 'Pending') fail('conflict', `${x.id} is already ${x.status.toLowerCase()}`)
    if (!c.approve && !c.reason.trim()) fail('invalid', 'Give a reason for the rejection')
    const inv = tx.get(s.invoices, x.invoiceId, 'Invoice')
    if (c.approve && x.kind === 'void' && paidOn(s, inv.id) > 0) fail('conflict', `${inv.id} was paid after the request. Reject ${x.id} and use a credit note.`)
    Object.assign(x, { status: c.approve ? 'Approved' : 'Rejected', decidedAt: s.clock, decision: c.reason })
    inv.history.push({ at: s.clock, actor: tx.actor, text: `${x.id} ${x.status.toLowerCase()}${c.reason ? `: ${c.reason}` : ''}` })
    if (c.approve && x.kind === 'void') voidNow(tx, inv, x.reason)
    if (c.approve && x.kind === 'credit' && outstanding(s, inv) === 0) inv.status = 'Paid'
    tx.emit('CorrectionDecided', inv.id, `${x.id} ${x.status.toLowerCase()}, ${idr(x.amount)} on ${inv.id}`, { roles: ['financeMaker'], title: `${x.id} ${x.status.toLowerCase()}`, to: `/finance/invoices?id=${inv.id}` })
  },
  matchPayment: (tx, c) => {
    const { s } = tx
    const p = tx.get(openExceptions(s), c.paymentId, 'Open exception')
    const inv = tx.get(s.invoices, c.invoiceId, 'Invoice')
    const open = outstanding(s, inv)
    if (!inv.issuedAt || open === 0) fail('conflict', `${inv.id} has nothing left to pay. Pick another invoice or pay the money back.`)
    const applied = Math.min(p.amount, open)
    const rest = p.amount - applied
    Object.assign(p, { invoiceId: inv.id, amount: applied, status: applied === open ? 'Matched' : 'Partial', resolution: rest ? `${idr(rest)} paid back to the customer` : 'Matched by hand' })
    closeIfPaid(tx, inv, p.id, applied)
    tx.message = `${idr(applied)} matched to ${inv.id}${rest ? `, ${idr(rest)} goes back to the customer` : ''}`
  },
  refundPayment: (tx, c) => {
    const p = tx.get(openExceptions(tx.s), c.paymentId, 'Open exception')
    if (!c.reason.trim()) fail('invalid', 'Give a reason for the refund')
    p.resolution = `Paid back: ${c.reason}`
    tx.emit('PaymentRefunded', p.invoiceId, `${p.id} ${idr(p.amount)} paid back: ${c.reason}`)
  },
  sendReminder: (tx, c) => {
    const { s } = tx
    const inv = s.invoices.find((i) => i.id === c.targetId)
    const open = inv ?? s.openItems.find((o) => o.id === c.targetId) ?? fail('not-found', `${c.targetId} does not exist`)
    if (inv ? outstanding(s, inv) === 0 || !inv.issuedAt : 'receiptId' in open && open.receiptId) fail('conflict', `${open.id} has nothing to collect`)
    if (open.remindedAt) fail('conflict', `A reminder for ${open.id} already went out today`)
    open.remindedAt = s.clock
    inv?.history.push({ at: s.clock, actor: tx.actor, text: 'Payment reminder sent to the customer' })
    tx.emit('PaymentReminderSent', open.id, `Reminder for ${open.id} sent (simulated)`, open.accountId === GUEST_ACCOUNT ? { roles: ['guest'], title: `${open.id} is waiting for payment`, to: '/guest' } : undefined)
  },
  settleTakings: (tx) => {
    const { s } = tx
    const open = s.receipts.filter((r) => !s.settlements.some((x) => x.receiptIds.includes(r.id)))
    if (open.length === 0) fail('conflict', 'Every receipt is settled already')
    const x: Settlement = { id: tx.id('STL'), at: s.clock, receiptIds: open.map((r) => r.id), total: sum(open, (r) => r.amount) }
    s.settlements.push(x)
    tx.emit('TakingsSettled', x.id, `${x.id}: ${open.length} receipts, ${idr(x.total)} checked against the methods`)
  },
  proposeRates: (tx, c) => {
    const { s } = tx
    const active = activeTariff(s)
    if (c.parking) checkParkingRates(c.parking)
    if (c.fastTrack !== undefined && (!Number.isInteger(c.fastTrack) || c.fastTrack <= 0)) fail('invalid', 'Price must be a whole rupiah amount above zero')
    const now = parkingTariff(s)
    const parts = [
      c.parking && `Parking ${idr(now.firstHour)} + ${idr(now.nextHour)}/h → ${idr(c.parking.firstHour)} + ${idr(c.parking.nextHour)}/h, peak ${c.parking.peakFrom} to ${c.parking.peakTo} × ${c.parking.peakMultiplier}`,
      c.fastTrack !== undefined && `Fast track ${idr(fastTrackPrice(active))} → ${idr(c.fastTrack)}`,
    ].filter(Boolean)
    if (parts.length === 0) fail('invalid', 'Change a price first')
    const draft = draftTariff(tx, { ...(c.parking && { parking: c.parking }), ...(c.fastTrack !== undefined && { fastTrack: c.fastTrack }) }, parts.join('; '))
    tx.message = `${draft.id} waits for the finance checker`
  },
  rejectTariff: (tx, c) => {
    const draft = tx.get(tx.s.tariffs, c.tariffId, 'Tariff')
    if (draft.status !== 'Draft') fail('conflict', `${draft.id} is ${draft.status}`)
    if (!c.reason.trim()) fail('invalid', 'Give a reason for the rejection')
    Object.assign(draft, { status: 'Rejected', rejectReason: c.reason })
    tx.emit('TariffRejected', draft.id, `${draft.id} rejected: ${c.reason}`, { roles: ['financeMaker'], title: `${draft.id} rejected: ${c.reason}`, to: '/finance/tariffs' })
  },
  reportSales: (tx, c) => {
    const t = tx.get(tx.s.tenants, c.tenantId, 'Tenant')
    if (t.settlement) fail('conflict', `${t.settlement.id} already uses these sales. Correct them next month.`)
    if (!Number.isInteger(c.amount) || c.amount < 0) fail('invalid', 'Enter the sales as a whole rupiah amount')
    const before = t.reportedSales
    t.reportedSales = c.amount
    tx.emit('TenantSalesReported', t.id, `${t.name}: ${idr(before)} → ${idr(c.amount)} for July`)
  },
  saveLease: (tx, { lease }) => {
    const { s } = tx
    const t = tx.get(s.tenants, lease.tenantId, 'Tenant')
    if (!lease.unit.trim()) fail('invalid', 'Enter the unit')
    const taken = s.leases.find((l) => l.unit === lease.unit.trim() && l.tenantId !== t.id)
    if (taken) fail('conflict', `${lease.unit} is let to ${s.tenants.find((x) => x.id === taken.tenantId)?.name ?? taken.tenantId}`)
    if (!(Date.parse(lease.to) > Date.parse(lease.from))) fail('invalid', 'The lease must end after it starts')
    if ([lease.areaM2, lease.rent].some((n) => !Number.isInteger(n) || n <= 0)) fail('invalid', 'Area and rent are whole numbers above zero')
    s.leases = [...s.leases.filter((l) => l.tenantId !== t.id), { ...lease, unit: lease.unit.trim() }]
    tx.emit('LeaseSaved', t.id, `${t.name}: unit ${lease.unit}, ${lease.from} to ${lease.to}, ${idr(lease.rent)} per month`)
  },
  bookAdSpace: (tx, c) => {
    const { s } = tx
    const space = tx.get(s.adSpaces, c.spaceId, 'Advertising space')
    const t = tx.get(s.tenants, c.tenantId, 'Tenant')
    if (space.tenantId) fail('conflict', `${space.place} is booked until ${space.until}`)
    if (!(Date.parse(c.until) > Date.parse(s.clock))) fail('invalid', 'Pick an end date after today')
    Object.assign(space, { tenantId: t.id, until: c.until })
    tx.emit('AdSpaceBooked', t.id, `${space.place} booked by ${t.name} until ${c.until}, ${idr(space.monthly)} per month`)
  },
  releaseAdSpace: (tx, c) => {
    const space = tx.get(tx.s.adSpaces, c.spaceId, 'Advertising space')
    const by = space.tenantId ?? fail('conflict', `${space.place} is free already`)
    Object.assign(space, { tenantId: undefined, until: undefined })
    tx.emit('AdSpaceReleased', by, `${space.place} is free again`)
  },
  invoiceTenant: (tx, c) => {
    const { s } = tx
    const t = tx.get(s.tenants, c.tenantId, 'Tenant')
    for (const d of tenantDue(s, t)) newCharge(tx, { sourceType: 'concession', sourceId: d.sourceId, accountId: t.id, code: d.code, label: d.label, quantity: 1, unitPrice: d.amount, amount: d.amount })
    const open = s.charges.filter((x) => x.accountId === t.id && x.status === 'Eligible')
    if (open.length === 0) fail('conflict', `${t.name} has nothing to bill. Verify the concession or save a lease first.`)
    draftInvoice(tx, t.id, open, 'Draft from concession, rent and advertising')
  },
  fileTaxReport: (tx, c) => {
    const { s } = tx
    if (!isPeriod(c.period)) fail('invalid', 'Pick a period')
    if (c.period === 'today') fail('conflict', 'The day is still open. File a closed period.')
    const filed = s.filings.find((f) => f.period === c.period)
    if (filed) fail('conflict', `${PERIODS[c.period]} is filed as ${filed.id}`)
    const { vat, regional, state } = taxReport(s, c.period)
    const id = tx.id('TAX')
    s.filings.push({ id, period: c.period, at: s.clock, vat, regional, state })
    tx.emit('TaxReportFiled', id, `${id}: ${PERIODS[c.period]}, VAT ${idr(vat)}, restaurant tax ${idr(regional)}, state revenue ${idr(state)} (simulated filing)`)
  },
}

/** Open work of this module for one role. `work.ts` adds it to "Your work". */
export function commerceWork(s: DemoState, role: RoleId): WorkItem[] {
  if (role === 'financeChecker')
    return [
      ...s.corrections.filter((c) => c.status === 'Pending').map((c) => ({ id: c.id, title: `Decide ${c.id} on ${c.invoiceId}`, detail: `${c.kind === 'void' ? 'Void' : 'Credit'} ${idr(c.amount)}: ${c.reason}`, to: `/finance/invoices?tab=corrections&id=${c.id}`, urgent: true })),
      ...s.tenants.flatMap((t) => (t.settlement?.status === 'Calculated' ? [{ id: t.settlement.id, title: `Verify the concession of ${t.name}`, detail: `${t.sharePct}% of ${idr(t.reportedSales)}`, to: `/finance/tenants?id=${t.id}` }] : [])),
    ]
  if (role !== 'financeMaker') return []
  const sales = s.charges.filter((c) => c.sourceType === 'sale' && c.status === 'Eligible')
  return [
    ...openExceptions(s).map((p) => ({ id: p.id, title: `Match ${p.id}`, detail: `${idr(p.amount)} is more than ${p.invoiceId} had open`, to: `/finance/invoices?id=${p.invoiceId}`, urgent: true })),
    ...[...new Set(sales.map((c) => c.accountId))].map((account) => {
      const list = sales.filter((c) => c.accountId === account)
      return { id: `${account}-sales`, title: `Bill ${list.length} sale${list.length > 1 ? 's' : ''} on ${account}`, detail: `${idr(sum(list, (c) => c.amount))} charged to the account`, to: `/finance/billing?tab=sales&account=${account}` }
    }),
  ]
}
