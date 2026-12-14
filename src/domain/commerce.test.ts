import { describe, expect, it } from 'vitest'
import { run, type Command } from './commands'
import { fastTrackPrice } from './commerce'
import { earned, invoiceJournal, journal, leakage, openExceptions, outstanding, receivables, spendPerPassenger, taxReport, taxOn, tenantDue } from './commerceRules'
import { DELAY_STORY } from './delayStory.fixture'
import type { Actor, DemoState } from './model'
import { parkingTariff } from './parking'
import { payable } from './payments'
import { play } from './scenario'
import { seed } from './seed'
import { at } from './time'
import { workFor } from './work'

type Body = Command extends infer C ? (C extends { requestId: string } ? Omit<C, 'requestId'> : never) : never
let n = 0
const send = (s: DemoState, actor: Actor, body: Body) => run(s, actor, { requestId: `m${++n}`, ...body } as Command)
const ok = (s: DemoState, actor: Actor, body: Body) => {
  const r = send(s, actor, body)
  if (!r.ok) throw new Error(`${body.type}: ${r.error.message}`)
  return r.state
}
const no = (s: DemoState, actor: Actor, body: Body) => {
  const r = send(s, actor, body)
  expect(r.ok).toBe(false)
  return r.ok ? '' : r.error.message
}
/** The delay story up to the issued invoice INV-001, not paid yet. */
const issued = () => {
  const s = DELAY_STORY.slice(0, 7).reduce((x, steps, i) => play(x, steps, `c-${i}`), seed())
  return play(s, DELAY_STORY[7]!.slice(0, 4), 'c-bill')
}
const INV = (s: DemoState) => s.invoices[0]!

describe('movement charges', () => {
  it('finds flights without charges and bills them once, with the sum written out', () => {
    const lost = leakage(seed())
    expect(lost.map((x) => x.flight.id)).toContain('FLT-008')
    const s = ok(seed(), 'financeMaker', { type: 'generateMovementCharges' })
    expect(leakage(s)).toEqual([])
    const made = s.charges.filter((c) => c.formula)
    expect(made.reduce((t, c) => t + c.amount, 0)).toBe(lost.reduce((t, x) => t + x.amount, 0))
    expect(made.every((c) => c.quantity * c.unitPrice === c.amount)).toBe(true)
    expect(ok(s, 'financeMaker', { type: 'generateMovementCharges' }).charges).toHaveLength(s.charges.length)
    expect(no(s, 'financeMaker', { type: 'generateMovementCharges', flightId: 'FLT-001' })).toContain('landed or left')
  })

  it('a sale on account and fast track become billable charges', () => {
    let s = ok(seed(), 'financeMaker', { type: 'sellFastTrack', accountId: 'ACC-003', passengers: 2 })
    s = ok(s, 'concierge', { type: 'pay', target: 'TAB-RES-901', method: 'account' })
    const sales = s.charges.filter((c) => c.sourceType === 'sale' && c.accountId === 'ACC-003')
    expect(sales).toHaveLength(2)
    expect(workFor(s, 'financeMaker').some((w) => w.id === 'ACC-003-sales')).toBe(true)
    s = ok(s, 'financeMaker', { type: 'generateDraft', accountId: 'ACC-003', chargeIds: sales.map((c) => c.id) })
    expect(s.invoices[0]).toMatchObject({ tax: 0, subtotal: sales.reduce((t, c) => t + c.amount, 0) })
  })
})

describe('invoice payments', () => {
  it('the guest pays the issued invoice and finance posts it', () => {
    let s = issued()
    expect(payable(s, 'INV-001')?.total).toBe(14_250_000)
    s = ok(s, 'guest', { type: 'pay', target: 'INV-001', method: 'qris' })
    expect(INV(s)).toMatchObject({ status: 'Paid', tax: 0 })
    expect(s.payments).toEqual([expect.objectContaining({ amount: 14_250_000, status: 'Matched', receiptId: s.receipts.at(-1)?.id })])
    expect(ok(s, 'financeMaker', { type: 'postErp', invoiceId: 'INV-001' }).invoices[0]?.erpStatus).toBe('Posted')
    expect(no(s, 'guest', { type: 'pay', target: 'INV-001', method: 'qris' })).toContain('already paid')
  })

  it('the guest cannot pay a bill of another account', () => {
    let s = ok(seed(), 'financeMaker', { type: 'generateDraft', accountId: 'ACC-002', chargeIds: ['CHG-A01'] })
    expect(payable(s, 'INV-001')).toBeUndefined()
    s = ok(s, 'financeMaker', { type: 'requestApproval', invoiceId: 'INV-001' })
    s = ok(s, 'financeChecker', { type: 'issueInvoice', invoiceId: 'INV-001' })
    expect(no(s, 'guest', { type: 'pay', target: 'INV-001', method: 'qris' })).toContain('own bills')
    expect(no(s, 'guest', { type: 'pay', target: 'PRK-903', method: 'qris' })).toContain('own bills')
  })

  it('a transfer that is too high waits for a match or a refund', () => {
    let s = ok(issued(), 'financeMaker', { type: 'recordPayment', invoiceId: 'INV-001', reference: 'BT-1', amount: 15_000_000 })
    expect(openExceptions(s)).toHaveLength(1)
    expect(workFor(s, 'financeMaker')[0]?.id).toBe('PAY-001')
    expect(no(s, 'financeMaker', { type: 'refundPayment', paymentId: 'PAY-001', reason: ' ' })).toContain('reason')
    const back = ok(s, 'financeMaker', { type: 'refundPayment', paymentId: 'PAY-001', reason: 'Paid twice' })
    expect(openExceptions(back)).toHaveLength(0)
    expect(INV(back).status).toBe('Issued')
    s = ok(s, 'financeMaker', { type: 'matchPayment', paymentId: 'PAY-001', invoiceId: 'INV-001' })
    expect(INV(s).status).toBe('Paid')
    expect(s.payments[0]).toMatchObject({ amount: 14_250_000, status: 'Matched' })
  })

  it('a credit note lowers what is open once the checker approves it', () => {
    let s = issued()
    expect(no(s, 'financeMaker', { type: 'requestCorrection', invoiceId: 'INV-001', kind: 'credit', amount: 20_000_000, reason: 'Late car' })).toContain('Rp14,250,000')
    s = ok(s, 'financeMaker', { type: 'requestCorrection', invoiceId: 'INV-001', kind: 'credit', amount: 250_000, reason: 'Late car' })
    expect(outstanding(s, INV(s))).toBe(14_250_000)
    expect(no(s, 'financeMaker', { type: 'decideCorrection', correctionId: 'CN-001', approve: true, reason: '' })).toContain('Finance checker')
    expect(workFor(s, 'financeChecker')[0]?.id).toBe('CN-001')
    s = ok(s, 'financeChecker', { type: 'decideCorrection', correctionId: 'CN-001', approve: true, reason: '' })
    expect(payable(s, 'INV-001')?.total).toBe(14_000_000)
    s = ok(s, 'financeMaker', { type: 'pay', target: 'INV-001', method: 'card' })
    expect(INV(s).status).toBe('Paid')
    expect(no(s, 'financeChecker', { type: 'decideCorrection', correctionId: 'CN-001', approve: true, reason: '' })).toContain('already approved')
  })

  it('a void gives the charges back to billing, and paid invoices refuse it', () => {
    let s = ok(issued(), 'financeMaker', { type: 'requestCorrection', invoiceId: 'INV-001', kind: 'void', amount: 0, reason: 'Wrong customer' })
    s = ok(s, 'financeChecker', { type: 'decideCorrection', correctionId: 'VD-001', approve: true, reason: '' })
    expect(INV(s).status).toBe('Voided')
    expect(s.lines.every((l) => l.status === 'Verified')).toBe(true)
    s = ok(s, 'financeMaker', { type: 'generateDraft', accountId: 'ACC-001', lineIds: s.lines.map((l) => l.id) })
    expect(s.invoices.at(-1)).toMatchObject({ id: 'INV-002', subtotal: 14_250_000 })
    const paid = ok(issued(), 'financeMaker', { type: 'recordPayment', invoiceId: 'INV-001', reference: 'BT-2', amount: 1_000_000 })
    expect(no(paid, 'financeMaker', { type: 'requestCorrection', invoiceId: 'INV-001', kind: 'void', amount: 0, reason: 'Wrong' })).toContain('credit note')
  })

  it('ages old bills, reminds once a day and takes their payment', () => {
    let s = seed()
    expect(receivables(s).map((r) => r.bucket)).toEqual(['Over 60 days', '31 to 60 days', '1 to 30 days', 'Not due'])
    s = ok(s, 'financeMaker', { type: 'sendReminder', targetId: 'OPN-904' })
    expect(no(s, 'financeMaker', { type: 'sendReminder', targetId: 'OPN-904' })).toContain('already went out')
    s = ok(s, 'financeMaker', { type: 'pay', target: 'OPN-904', method: 'card' })
    expect(receivables(s)).toHaveLength(3)
    expect(no(s, 'financeMaker', { type: 'sendReminder', targetId: 'OPN-904' })).toMatch(/nothing to collect/)
  })
})

describe('journal and reports', () => {
  it('every journal entry balances', () => {
    let s = ok(issued(), 'financeMaker', { type: 'recordPayment', invoiceId: 'INV-001', reference: 'BT-3', amount: 15_000_000 })
    s = ok(s, 'financeMaker', { type: 'matchPayment', paymentId: 'PAY-001', invoiceId: 'INV-001' })
    s = ok(s, 'financeMaker', { type: 'invoiceTenant', tenantId: 'TEN-004' })
    s = ok(s, 'financeMaker', { type: 'requestApproval', invoiceId: 'INV-002' })
    s = ok(s, 'financeChecker', { type: 'issueInvoice', invoiceId: 'INV-002' })
    s = ok(s, 'financeMaker', { type: 'requestCorrection', invoiceId: 'INV-002', kind: 'credit', amount: 500_000, reason: 'Lights out' })
    s = ok(s, 'financeChecker', { type: 'decideCorrection', correctionId: 'CN-001', approve: true, reason: '' })
    const all = journal(s)
    expect(all.length).toBeGreaterThan(4)
    for (const e of all) expect({ id: e.id, debit: e.lines.reduce((t, l) => t + l.debit, 0) }).toEqual({ id: e.id, debit: e.lines.reduce((t, l) => t + l.credit, 0) })
    expect(invoiceJournal(s, s.invoices[1]!)[0]?.lines.some((l) => l.name === 'VAT payable')).toBe(true)
  })

  it('counts desk sales in the revenue and files a closed period once', () => {
    const s = seed()
    expect(earned(s).lounge).toBeGreaterThan(0)
    const paid = ok(s, 'dispatcher', { type: 'pay', target: 'PRK-903', method: 'cash' })
    expect(earned(paid).parking).toBe(paid.receipts.at(-1)?.amount)
    expect(spendPerPassenger(paid).pax).toBeGreaterThan(0)
    const report = taxReport(s, 'jun')
    expect(report.vat).toBe(Math.round(181_200_000 * 0.11) + Math.round(39_500_000 * 0.11))
    expect(no(s, 'financeMaker', { type: 'fileTaxReport', period: 'today' })).toContain('still open')
    const filed = ok(s, 'financeMaker', { type: 'fileTaxReport', period: 'jun' })
    expect(no(filed, 'financeMaker', { type: 'fileTaxReport', period: 'jun' })).toContain('TAX-001')
  })

  it('settles the takings once', () => {
    const s = ok(seed(), 'financeMaker', { type: 'settleTakings' })
    expect(s.settlements[0]?.receiptIds).toHaveLength(seed().receipts.length)
    expect(no(s, 'financeMaker', { type: 'settleTakings' })).toContain('settled already')
  })
})

describe('tariffs', () => {
  it('an accepted price proposal becomes a draft that the checker decides', () => {
    expect(no(seed(), 'financeChecker', { type: 'acceptRecommendation', recommendationId: 'REC-P01' })).toContain('finance maker')
    let s = ok(seed(), 'financeMaker', { type: 'acceptRecommendation', recommendationId: 'REC-P01' })
    expect(s.tariffs.at(-1)).toMatchObject({ id: 'TRF-V2', status: 'Draft', prices: { 'SVC-LNG': 825_000 } })
    expect(no(s, 'financeChecker', { type: 'rejectTariff', tariffId: 'TRF-V2', reason: '' })).toContain('reason')
    s = ok(s, 'financeChecker', { type: 'rejectTariff', tariffId: 'TRF-V2', reason: 'After the holiday' })
    expect(s.tariffs.at(-1)).toMatchObject({ status: 'Rejected', rejectReason: 'After the holiday' })
    expect(ok(s, 'financeMaker', { type: 'proposeTariff', code: 'SVC-LNG', price: 800_000 }).tariffs.at(-1)?.id).toBe('TRF-V3')
  })

  it('parking and fast track prices apply after approval and survive the next version', () => {
    const parking = { ...parkingTariff(seed()), firstHour: 20_000, peakFrom: '09:00' }
    expect(no(seed(), 'financeMaker', { type: 'proposeRates', parking: { ...parking, peakTo: '08:00' } })).toContain('peak')
    expect(no(seed(), 'financeMaker', { type: 'proposeRates' })).toContain('Change a price')
    let s = ok(seed(), 'financeMaker', { type: 'proposeRates', parking, fastTrack: 350_000 })
    expect(parkingTariff(s).firstHour).toBe(15_000)
    s = ok(s, 'financeChecker', { type: 'approveTariff', tariffId: 'TRF-V2' })
    s = ok(s, 'financeMaker', { type: 'proposeTariff', code: 'SVC-LNG', price: 900_000 })
    s = ok(s, 'financeChecker', { type: 'approveTariff', tariffId: 'TRF-V3' })
    expect(parkingTariff(s).firstHour).toBe(20_000)
    expect(fastTrackPrice(s.tariffs.at(-1))).toBe(350_000)
  })
})

describe('tenants', () => {
  it('bills concession, rent and advertising on one draft with VAT', () => {
    let s = ok(seed(), 'financeMaker', { type: 'reportSales', tenantId: 'TEN-004', amount: 8_000_000 })
    s = ok(s, 'financeMaker', { type: 'calculateConcession', tenantId: 'TEN-004' })
    expect(no(s, 'financeMaker', { type: 'reportSales', tenantId: 'TEN-004', amount: 9_000_000 })).toContain('already uses')
    s = ok(s, 'financeChecker', { type: 'verifyConcession', tenantId: 'TEN-004' })
    const tenant = s.tenants.find((t) => t.id === 'TEN-004')!
    expect(tenantDue(s, tenant).map((d) => d.code)).toEqual(['CONC', 'RENT', 'ADV'])
    s = ok(s, 'financeMaker', { type: 'invoiceTenant', tenantId: 'TEN-004' })
    expect(INV(s)).toMatchObject({ accountId: 'TEN-004', subtotal: 1_440_000 + 21_000_000 + 9_000_000, tax: taxOn(s.charges.filter((c) => c.accountId === 'TEN-004')) })
    expect(INV(s).tax).toBeGreaterThan(0)
    expect(no(s, 'financeMaker', { type: 'invoiceTenant', tenantId: 'TEN-004' })).toContain('nothing to bill')
  })

  it('keeps leases and advertising spaces in order', () => {
    const lease = seed().leases[2]!
    expect(no(seed(), 'financeMaker', { type: 'saveLease', lease: { ...lease, unit: 'T-01' } })).toContain('is let to')
    expect(no(seed(), 'financeMaker', { type: 'saveLease', lease: { ...lease, to: '2026-01-01' } })).toContain('end after')
    expect(ok(seed(), 'financeMaker', { type: 'saveLease', lease: { ...lease, to: '2028-07-31' } }).leases.find((l) => l.tenantId === 'TEN-003')?.to).toBe('2028-07-31')
    expect(no(seed(), 'financeMaker', { type: 'bookAdSpace', spaceId: 'ADV-01', tenantId: 'TEN-001', until: '2027-12-31' })).toContain('booked until')
    const s = ok(seed(), 'financeMaker', { type: 'bookAdSpace', spaceId: 'ADV-02', tenantId: 'TEN-001', until: '2027-12-31' })
    expect(ok(s, 'financeMaker', { type: 'releaseAdSpace', spaceId: 'ADV-02' }).adSpaces[1]?.tenantId).toBeUndefined()
  })
})

it('the seed adds no open work for finance', () => {
  expect(workFor(seed(), 'financeMaker')).toEqual([])
  expect(workFor(seed(), 'financeChecker')).toEqual([])
  expect(at('09:00')).toBe(seed().clock)
})
