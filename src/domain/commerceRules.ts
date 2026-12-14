import { flightInfo } from './airside'
import type { Charge, DemoState, Flight, Invoice, Payment, Tenant } from './model'
import { PAY_METHODS, type Receipt } from './payments'
import { sum } from './recordKit'
import { PAST } from './seedCommerce'
import { addMin, diffMin, isBefore, witaDate } from './time'
import { idr } from '@/lib/format'

/** Finance rules that only read the state: movement charges, invoice sums, aging, journal and reports. All rates are demo rates. */

export const customerName = (s: DemoState, id: string) => s.accounts.find((a) => a.id === id)?.name ?? s.tenants.find((t) => t.id === id)?.name ?? id

// ---------------------------------------------------------------- movement charges

export const AERO = { landingPerTon: 240_000, landingMin: 950_000, parkingPerHour: 450_000, perPassenger: 150_000, fuelPerLitre: 60, litresPerTon: 250 } as const
export const AERO_CODES = { 'AERO-LDG': 'Landing', 'AERO-PRK': 'Aircraft parking', 'AERO-PSC': 'Passenger service', 'AERO-FUEL': 'Fuel throughput' } as const
export type AeroCode = keyof typeof AERO_CODES
export interface MovementCharge {
  code: AeroCode
  quantity: number
  unitPrice: number
  amount: number
  formula: string
}

/** Hours on the stand: from landing to the next departure of the same customer on that stand, or to now. */
function standHours(s: DemoState, f: Flight) {
  const next = s.flights
    .filter((x) => x.direction === 'departure' && x.accountId === f.accountId && x.stand === f.stand && isBefore(f.estimatedAt, x.estimatedAt))
    .toSorted((a, b) => Date.parse(a.estimatedAt) - Date.parse(b.estimatedAt))[0]
  const until = next?.estimatedAt ?? s.clock
  return { hours: Math.max(1, Math.ceil(diffMin(until, f.estimatedAt) / 60)), until: next ? `until ${next.displayNo} leaves` : 'until now' }
}

/** Every charge one movement owes: landing and parking for an arrival, passengers and fuel for a departure. */
export function movementCharges(s: DemoState, f: Flight): MovementCharge[] {
  const { mtowTon, pax } = flightInfo(f)
  if (f.direction === 'arrival') {
    const byWeight = mtowTon * AERO.landingPerTon
    const landing: MovementCharge =
      byWeight < AERO.landingMin
        ? { code: 'AERO-LDG', quantity: 1, unitPrice: AERO.landingMin, amount: AERO.landingMin, formula: `${mtowTon} t × ${idr(AERO.landingPerTon)} = ${idr(byWeight)}, raised to the minimum ${idr(AERO.landingMin)}` }
        : { code: 'AERO-LDG', quantity: mtowTon, unitPrice: AERO.landingPerTon, amount: byWeight, formula: `${mtowTon} t maximum take-off weight × ${idr(AERO.landingPerTon)}` }
    const { hours, until } = standHours(s, f)
    return [landing, { code: 'AERO-PRK', quantity: hours, unitPrice: AERO.parkingPerHour, amount: hours * AERO.parkingPerHour, formula: `${hours} h on ${f.stand ?? 'the stand'} ${until} × ${idr(AERO.parkingPerHour)}` }]
  }
  const litres = mtowTon * AERO.litresPerTon
  return [
    { code: 'AERO-PSC', quantity: pax, unitPrice: AERO.perPassenger, amount: pax * AERO.perPassenger, formula: `${pax} passenger${pax === 1 ? '' : 's'} × ${idr(AERO.perPassenger)}` },
    { code: 'AERO-FUEL', quantity: litres, unitPrice: AERO.fuelPerLitre, amount: litres * AERO.fuelPerLitre, formula: `${litres.toLocaleString('en-US')} litres (${mtowTon} t × ${AERO.litresPerTon}) × ${idr(AERO.fuelPerLitre)}` },
  ]
}
/** Only a flight that landed or departed can be billed. */
export const flown = (f: Flight) => f.status === 'landed' || f.status === 'departed'
const chargeOf = (s: DemoState, f: Flight, code: AeroCode) => s.charges.find((c) => c.sourceId === f.id && c.code === code)
export const missingCharges = (s: DemoState, f: Flight) => (flown(f) && f.accountId ? movementCharges(s, f).filter((m) => !chargeOf(s, f, m.code)) : [])
/** Flights that landed or left without every charge on the books. */
export const leakage = (s: DemoState) =>
  s.flights.flatMap((flight) => {
    const missing = missingCharges(s, flight)
    return missing.length ? [{ flight, missing, amount: sum(missing, (m) => m.amount) }] : []
  })

// ---------------------------------------------------------------- invoices

export const TERMS_DAYS = 14
export const VAT_RATE = 0.11
/** Only tenant rent, concession and advertising carry VAT in the demo. */
export const taxOn = (charges: readonly Charge[]) => Math.round(sum(charges.filter((c) => c.sourceType === 'concession'), (c) => c.amount) * VAT_RATE)
export const invoiceTotal = (i: Pick<Invoice, 'subtotal' | 'tax'>) => i.subtotal + i.tax
export const paidOn = (s: DemoState, invoiceId: string) => sum(s.payments.filter((p) => p.invoiceId === invoiceId && p.status !== 'Exception'), (p) => p.amount)
export const creditedOn = (s: DemoState, invoiceId: string) => sum(s.corrections.filter((c) => c.invoiceId === invoiceId && c.kind === 'credit' && c.status === 'Approved'), (c) => c.amount)
export const outstanding = (s: DemoState, i: Invoice) => (i.status === 'Voided' ? 0 : Math.max(0, invoiceTotal(i) - creditedOn(s, i.id) - paidOn(s, i.id)))
export const dueDate = (issuedAt: string) => addMin(issuedAt, TERMS_DAYS * 1440)
export const chargesOf = (s: DemoState, i: Invoice) => i.chargeIds.flatMap((id) => s.charges.find((c) => c.id === id) ?? [])
/** Payments over the open amount that nobody has matched or paid back yet. */
export const openExceptions = (s: DemoState): Payment[] => s.payments.filter((p) => p.status === 'Exception' && !p.resolution)

export const AGE_BUCKETS = ['Not due', '1 to 30 days', '31 to 60 days', 'Over 60 days'] as const
export interface Receivable {
  id: string
  accountId: string
  label: string
  dueAt: string
  open: number
  daysLate: number
  bucket: (typeof AGE_BUCKETS)[number]
  remindedAt?: string
}
/** Unpaid invoices of today and items carried over from earlier months, by how late they are. */
export function receivables(s: DemoState): Receivable[] {
  const row = (id: string, accountId: string, label: string, issuedAt: string, open: number, remindedAt?: string): Receivable => {
    const dueAt = dueDate(issuedAt)
    const daysLate = Math.max(0, Math.floor(diffMin(s.clock, dueAt) / 1440))
    return { id, accountId, label, dueAt, open, daysLate, remindedAt, bucket: AGE_BUCKETS[daysLate === 0 ? 0 : daysLate <= 30 ? 1 : daysLate <= 60 ? 2 : 3] }
  }
  return [
    ...s.invoices.flatMap((i) => (i.issuedAt && outstanding(s, i) > 0 ? [row(i.id, i.accountId, `${i.chargeIds.length} lines`, i.issuedAt, outstanding(s, i), i.remindedAt)] : [])),
    ...s.openItems.filter((o) => !o.receiptId).map((o) => row(o.id, o.accountId, o.label, o.issuedAt, o.amount, o.remindedAt)),
  ].toSorted((a, b) => b.daysLate - a.daysLate)
}

// ---------------------------------------------------------------- takings and revenue

const prefix = (r: Receipt) => r.target.slice(0, r.target.indexOf('-'))
const LOUNGE = ['POS', 'TAB', 'RES']
/** Money taken today, grouped by how it came in. Bank transfers have no receipt, so they come from the payments. */
export function takings(s: DemoState) {
  const rows = Object.entries(PAY_METHODS).map(([method, label]) => {
    const list = s.receipts.filter((r) => r.method === method)
    return { id: method, label, count: list.length, amount: sum(list, (r) => r.amount), open: list.filter((r) => !s.settlements.some((x) => x.receiptIds.includes(r.id))).length }
  })
  const transfers = s.payments.filter((p) => !p.receiptId && p.status !== 'Exception')
  return [...rows, { id: 'transfer', label: 'Bank transfer', count: transfers.length, amount: sum(transfers, (p) => p.amount), open: 0 }]
}

export type CategoryId = 'aircraft' | 'passenger' | 'fuel' | 'services' | 'lounge' | 'parking' | 'transport' | 'tenants' | 'advertising'
export const CATEGORIES: Record<CategoryId, { label: string; tax: string; rate: number; stateShare: number; to: string }> = {
  aircraft: { label: 'Landing and aircraft parking', tax: 'VAT exempt', rate: 0, stateShare: 0.05, to: '/finance/billing?tab=movements' },
  passenger: { label: 'Passenger service', tax: 'VAT exempt', rate: 0, stateShare: 0.1, to: '/finance/billing?tab=movements' },
  fuel: { label: 'Fuel throughput', tax: 'VAT exempt', rate: 0, stateShare: 0.05, to: '/finance/billing?tab=movements' },
  services: { label: 'Premium services and fast track', tax: 'VAT exempt', rate: 0, stateShare: 0.025, to: '/finance/billing' },
  lounge: { label: 'Lounge sales', tax: 'Restaurant tax', rate: 0.1, stateShare: 0.025, to: '/passengers/lounge/pos?tab=tickets' },
  parking: { label: 'Car parking', tax: 'VAT exempt', rate: 0, stateShare: 0.025, to: '/mobility/parking' },
  transport: { label: 'Transport fares', tax: 'VAT exempt', rate: 0, stateShare: 0.025, to: '/mobility' },
  tenants: { label: 'Tenant concession and rent', tax: 'VAT', rate: VAT_RATE, stateShare: 0.025, to: '/finance/tenants' },
  advertising: { label: 'Advertising spaces', tax: 'VAT', rate: VAT_RATE, stateShare: 0.025, to: '/finance/tenants?tab=advertising' },
}
export const CATEGORY_IDS = Object.keys(CATEGORIES) as CategoryId[]

/** Revenue earned today per category, tax left out: charges on the books plus sales at the desks. */
export function earned(s: DemoState): Record<CategoryId, number> {
  const charged = (...codes: string[]) => sum(s.charges.filter((c) => codes.includes(c.code)), (c) => c.amount)
  const sold = (...kinds: string[]) => sum(s.receipts.filter((r) => kinds.includes(prefix(r))), (r) => r.amount - r.tax)
  return {
    aircraft: charged('AERO-LDG', 'AERO-PRK'),
    passenger: charged('AERO-PSC'),
    fuel: charged('AERO-FUEL'),
    services: sum(s.charges.filter((c) => c.sourceType === 'serviceLine'), (c) => c.amount) + charged('FAST'),
    lounge: sold(...LOUNGE),
    parking: sold('PRK'),
    transport: sold('TRP'),
    tenants: sum(s.tenants, (t) => (t.settlement?.status === 'Verified' ? t.settlement.amount : 0)) + charged('RENT'),
    advertising: charged('ADV'),
  }
}

/** What guests spend beyond the flight, per passenger who landed or left today. */
export function spendPerPassenger(s: DemoState) {
  const e = earned(s)
  const spend = e.services + e.lounge + e.parking + e.transport
  const pax = sum(s.flights.filter(flown), (f) => flightInfo(f).pax)
  return { spend, pax, value: pax ? Math.round(spend / pax) : null }
}

export const PERIODS = { today: '15 July 2027, so far', jul: '1 to 14 July 2027', jun: 'June 2027' } as const
export type PeriodId = keyof typeof PERIODS
export const isPeriod = (id?: string): id is PeriodId => !!id && Object.hasOwn(PERIODS, id)
/** Revenue, tax and the state's share (non-tax state revenue) per category for one period. */
export function taxReport(s: DemoState, period: PeriodId) {
  const base = period === 'today' ? earned(s) : PAST[period]
  const rows = CATEGORY_IDS.map((id) => {
    const c = CATEGORIES[id]
    return { id, label: c.label, base: base[id], taxName: c.tax, rate: c.rate, tax: Math.round(base[id] * c.rate), stateShare: c.stateShare, state: Math.round(base[id] * c.stateShare) }
  })
  return { rows, base: sum(rows, (r) => r.base), vat: sum(rows.filter((r) => r.taxName === 'VAT'), (r) => r.tax), regional: sum(rows.filter((r) => r.taxName === 'Restaurant tax'), (r) => r.tax), state: sum(rows, (r) => r.state) }
}

// ---------------------------------------------------------------- ERP journal

const ACCOUNTS = {
  '1000': 'Cash', '1100': 'Bank', '1110': 'QRIS clearing', '1120': 'Card clearing', '1200': 'Trade receivables', '1210': 'Guest account receivables',
  '2100': 'VAT payable', '2200': 'Restaurant tax payable', '2300': 'Unmatched receipts',
  '4100': 'Aeronautical revenue', '4200': 'Premium service revenue', '4300': 'Tenant revenue', '4400': 'Lounge revenue', '4500': 'Parking revenue', '4600': 'Transport revenue',
} as const
type AccountNo = keyof typeof ACCOUNTS
export interface JournalLine {
  account: AccountNo
  name: string
  debit: number
  credit: number
}
export interface JournalEntry {
  id: string
  at: string
  text: string
  source: string
  status: 'Posted' | 'Pending' | 'Error'
  lines: JournalLine[]
}
/** Positive amounts are debits, negative amounts are credits. Lines on one account and side are added up. */
function lines(...parts: [AccountNo, number][]): JournalLine[] {
  const total = new Map<AccountNo, number>()
  for (const [account, amount] of parts) total.set(account, (total.get(account) ?? 0) + amount)
  return [...total].filter(([, v]) => v !== 0).map(([account, v]) => ({ account, name: ACCOUNTS[account], debit: Math.max(0, v), credit: Math.max(0, -v) }))
}
/** Sales on account were booked as revenue on the day, so the invoice moves the guest account and adds no revenue. */
const creditAccount = (c: Charge): AccountNo => (c.sourceType === 'flightMovement' ? '4100' : c.sourceType === 'concession' ? '4300' : c.sourceType === 'sale' && c.code !== 'FAST' ? '1210' : '4200')
const METHOD_ACCOUNT: Record<Receipt['method'], AccountNo> = { qris: '1110', card: '1120', cash: '1000', account: '1210' }
const SALE_ACCOUNT: Record<string, AccountNo> = { PRK: '4500', TRP: '4600' }

export function invoiceJournal(s: DemoState, i: Invoice): JournalEntry[] {
  if (!i.issuedAt) return []
  const status = i.erpStatus === 'Posted' || i.erpStatus === 'Error' ? i.erpStatus : 'Pending'
  const booked = lines(['1200', invoiceTotal(i)], ...chargesOf(s, i).map((c): [AccountNo, number] => [creditAccount(c), -c.amount]), ['2100', -i.tax])
  const payments = s.payments.filter((p) => p.invoiceId === i.id)
  return [
    { id: `JRN-${i.id}`, at: i.issuedAt, text: `${i.id} issued to ${customerName(s, i.accountId)}`, source: i.id, status, lines: booked },
    ...payments.map((p): JournalEntry => {
      const receipt = s.receipts.find((r) => r.id === p.receiptId)
      const cash = receipt ? METHOD_ACCOUNT[receipt.method] : '1100'
      const closed = p.status === 'Exception' && p.resolution
      return { id: `JRN-${p.id}`, at: p.recordedAt, text: `${p.id}, reference ${p.reference}${closed ? ', paid back' : ''}`, source: i.id, status, lines: closed ? lines() : lines([cash, p.amount], [p.status === 'Exception' ? '2300' : '1200', -p.amount]) }
    }).filter((e) => e.lines.length),
    ...s.corrections.filter((c) => c.invoiceId === i.id && c.status === 'Approved').map((c): JournalEntry => ({
      id: `JRN-${c.id}`, at: c.decidedAt ?? c.createdAt, text: `${c.id} ${c.kind === 'void' ? 'voids' : 'credits'} ${i.id}`, source: i.id, status,
      lines: c.kind === 'void' ? booked.map((l) => ({ ...l, debit: l.credit, credit: l.debit })) : lines([booked.find((l) => l.credit > 0 && l.account !== '2100')?.account ?? '4200', c.amount], ['1200', -c.amount]),
    })),
  ]
}
/** Every entry for the ERP: invoices with their payments and corrections, paid older bills, and one entry for the day's desk sales. */
export function journal(s: DemoState): JournalEntry[] {
  const sales = s.receipts.filter((r) => [...LOUNGE, 'PRK', 'TRP'].includes(prefix(r)))
  const settled = sales.length > 0 && sales.every((r) => s.settlements.some((x) => x.receiptIds.includes(r.id)))
  const day: JournalEntry = {
    id: 'JRN-SALES', at: sales.at(-1)?.at ?? s.clock, text: `Desk sales of ${witaDate(s.clock)}, ${sales.length} receipts`, source: '/finance/invoices?tab=receipts', status: settled ? 'Posted' : 'Pending',
    lines: lines(...sales.flatMap((r): [AccountNo, number][] => [[METHOD_ACCOUNT[r.method], r.amount], [SALE_ACCOUNT[prefix(r)] ?? '4400', -(r.amount - r.tax)], ['2200', -r.tax]])),
  }
  const older = s.openItems.flatMap((o): JournalEntry[] => {
    const receipt = s.receipts.find((r) => r.id === o.receiptId)
    return receipt ? [{ id: `JRN-${o.id}`, at: receipt.at, text: `${o.id} paid by ${customerName(s, o.accountId)}`, source: receipt.id, status: 'Pending', lines: lines([METHOD_ACCOUNT[receipt.method], receipt.amount], ['1200', -receipt.amount]) }] : []
  })
  return [...(sales.length ? [day] : []), ...older, ...s.invoices.flatMap((i) => invoiceJournal(s, i))]
}

// ---------------------------------------------------------------- tenants

export interface TenantDue {
  sourceId: string
  code: 'CONC' | 'RENT' | 'ADV'
  label: string
  amount: number
}
/** What one tenant owes for July and has no charge for yet: the verified concession, rent and advertising. */
export function tenantDue(s: DemoState, t: Tenant): TenantDue[] {
  const lease = s.leases.find((l) => l.tenantId === t.id)
  const all: TenantDue[] = [
    ...(t.settlement?.status === 'Verified' ? [{ sourceId: t.settlement.id, code: 'CONC' as const, label: `Concession ${t.sharePct}% of ${idr(t.reportedSales)}`, amount: t.settlement.amount }] : []),
    ...(lease ? [{ sourceId: t.id, code: 'RENT' as const, label: `Rent unit ${lease.unit}, July 2027`, amount: lease.rent }] : []),
    ...s.adSpaces.filter((a) => a.tenantId === t.id).map((a) => ({ sourceId: a.id, code: 'ADV' as const, label: `${a.place}, July 2027`, amount: a.monthly })),
  ]
  return all.filter((d) => !s.charges.some((c) => c.sourceId === d.sourceId && c.code === d.code && c.accountId === t.id))
}
export const daysUntil = (s: DemoState, date: string) => Math.ceil((Date.parse(date) - Date.parse(s.clock)) / 86_400_000)
export const EXPIRING_DAYS = 90
