import { describe, expect, it } from 'vitest'
import { run, type Command } from './commands'
import { billingCompleteness, contribution, parkingCounts, taskReadiness } from './kpi'
import type { Actor, DemoState } from './model'
import { escalation } from './rules'
import { DELAY_STORY } from './delayStory.fixture'
import { nextStop, play, POINTS, previousStop, stateAt } from './scenario'
import { seed } from './seed'
import { at, wita } from './time'

let n = 0
type Body = Command extends infer C ? (C extends { requestId: string } ? Omit<C, 'requestId'> : never) : never
const ok = (s: DemoState, actor: Actor, body: Body, requestId = `t${++n}`) => {
  const r = run(s, actor, { requestId, ...body } as Command)
  if (!r.ok) throw new Error(`${body.type}: ${r.error.message}`)
  return r.state
}
const no = (s: DemoState, actor: Actor, body: Body) => {
  const r = run(s, actor, { requestId: `t${++n}`, ...body } as Command)
  expect(r.ok).toBe(false)
  expect(r.state).toBe(s)
  return r.ok ? '' : r.error.message
}

/** Runs the delay story up to and including part `last`. Parts that already ran are skipped by their request ids. */
const through = (last: number, from = seed()) => DELAY_STORY.slice(0, last).reduce((s, steps, i) => play(s, steps, `story-${i}`), from)
const ALL = ['SVC-GH', 'SVC-LNG', 'SVC-CAT', 'SVC-TRP', 'SVC-VLT'] as const
const booked = () => {
  let s = ok(seed(), 'concierge', { type: 'quoteOrder', journeyId: 'JRN-001', codes: [...ALL] })
  s = ok(s, 'concierge', { type: 'confirmOrder', orderId: 'ORD-001', quoteVersion: 1 })
  return s
}

describe('time', () => {
  it('stores UTC and shows WITA', () => {
    expect(at('09:00')).toBe('2027-07-15T01:00:00Z')
    expect(wita(at('10:30'))).toBe('10:30')
  })
})

describe('demo acceptance (blueprint §16)', () => {
  it('DEMO-01 booking creates one order, five tasks, reservations and Rp14,250,000', () => {
    const s = booked()
    expect(s.orders).toHaveLength(1)
    expect(s.lines.reduce((t, l) => t + l.qty * l.unitPrice, 0)).toBe(14_250_000)
    expect(s.tasks).toHaveLength(5)
    expect(s.reservations.filter((r) => r.lineId)).toHaveLength(1)
    expect(s.trips.filter((t) => t.journeyId === 'JRN-001')).toHaveLength(1)
    expect(s.parkingReservations.filter((p) => p.lineId)).toHaveLength(1)
  })

  it('DEMO-02 replaying the confirmation creates nothing twice', () => {
    const s = booked()
    const again = ok(s, 'concierge', { type: 'confirmOrder', orderId: 'ORD-001', quoteVersion: 1 })
    expect(again.tasks).toHaveLength(5)
    expect(again.reservations.filter((r) => r.lineId)).toHaveLength(1)
    const sameId = run(s, 'concierge', { requestId: s.processedRequests.at(-1) ?? '', type: 'confirmOrder', orderId: 'ORD-001', quoteVersion: 1 })
    expect(sameId.state).toBe(s)
  })

  it('DEMO-03/04 ETA change proposes, owners approve, pickup becomes 10:50', () => {
    let s = through(4)
    expect(s.flights[0]?.estimatedAt).toBe(at('10:30'))
    expect(wita(s.tasks.find((t) => t.id === 'TSK-001')?.startAt ?? '')).toBe('09:45')
    expect(s.journeys[0]?.notifications.at(-1)?.text).toContain('10:30')
    s = through(5, s)
    expect(wita(s.tasks.find((t) => t.id === 'TSK-001')?.startAt ?? '')).toBe('10:15')
    expect(wita(s.trips.find((t) => t.id === 'TRP-001')?.pickupAt ?? '')).toBe('10:50')
    expect(s.incidents.find((i) => i.id === 'INC-ETA-001')?.status).toBe('Closed')
  })

  it('DEMO-03 a replayed AODB version is ignored', () => {
    const s = through(4)
    const again = ok(s, 'system', { type: 'updateFlightMock', flightId: 'FLT-001', newEta: at('11:00'), sourceVersion: 2 })
    expect(again.flights[0]?.estimatedAt).toBe(at('10:30'))
  })

  it('DEMO-05/06 condition warning leaves availability alone until the engineer holds', () => {
    let s = through(5)
    s = ok(s, 'system', { type: 'raiseConditionMock', assetId: 'AST-GPU-001' })
    const gpu = () => s.assets.find((a) => a.id === 'AST-GPU-001')
    expect(gpu()?.health).toBe('Warning')
    expect(gpu()?.availability).toBe('Assigned')
    s = ok(s, 'engineer', { type: 'approveHold', assetId: 'AST-GPU-001', reason: 'Above demo threshold' })
    expect(gpu()?.availability).toBe('MaintenanceHold')
    expect(s.tasks.find((t) => t.id === 'TSK-001')?.status).toBe('Blocked')
    expect(s.incidents.some((i) => i.id === 'INC-ASSET-001')).toBe(true)
  })

  it('DEMO-07 backup restores readiness and keeps the old assignment', () => {
    let s = through(6)
    expect(taskReadiness(s).num).toBeLessThan(taskReadiness(s).den)
    no(s, 'supervisor', { type: 'assignBackup', taskId: 'TSK-001', assetId: 'AST-GPU-001' })
    s = ok(s, 'supervisor', { type: 'assignBackup', taskId: 'TSK-001', assetId: 'AST-GPU-002' })
    expect(s.tasks.find((t) => t.id === 'TSK-001')?.status).toBe('Scheduled')
    expect(s.assignments.find((a) => a.assetId === 'AST-GPU-001')?.state).toBe('Replaced')
    expect(s.assets.find((a) => a.id === 'AST-GPU-001')?.availability).toBe('MaintenanceHold')
    expect(taskReadiness(s)).toEqual({ num: 5, den: 5 })
  })

  it('DEMO-08 guest and staff cannot release assets or approve invoices', () => {
    const s = through(6)
    no(s, 'guest', { type: 'releaseAsset', assetId: 'AST-GPU-001' })
    no(s, 'staff', { type: 'issueInvoice', invoiceId: 'INV-001' })
    no(s, 'guest', { type: 'quoteOrder', journeyId: 'JRN-002', codes: ['SVC-LNG'] })
  })

  it('DEMO-09 incomplete checklist is refused; returned work goes back to in progress', () => {
    let s = through(7 - 1)
    s = ok(s, 'supervisor', { type: 'assignBackup', taskId: 'TSK-001', assetId: 'AST-GPU-002' })
    expect(no(s, 'staff', { type: 'startTask', taskId: 'TSK-001' })).toContain('10:15')
    s = ok(s, 'system', { type: 'setClock', to: at('10:15') })
    s = ok(s, 'staff', { type: 'startTask', taskId: 'TSK-001' })
    s = ok(s, 'staff', { type: 'toggleChecklist', taskId: 'TSK-001', index: 0 })
    expect(no(s, 'staff', { type: 'submitTask', taskId: 'TSK-001' })).toContain('checklist')
    s = ok(s, 'staff', { type: 'toggleChecklist', taskId: 'TSK-001', index: 1 })
    s = ok(s, 'staff', { type: 'toggleChecklist', taskId: 'TSK-001', index: 2 })
    s = ok(s, 'staff', { type: 'submitTask', taskId: 'TSK-001' })
    s = ok(s, 'supervisor', { type: 'returnTask', taskId: 'TSK-001', reason: 'Photo missing' })
    expect(s.tasks.find((t) => t.id === 'TSK-001')?.status).toBe('InProgress')
    expect(s.lines.find((l) => l.serviceCode === 'SVC-GH')?.status).toBe('InProgress')
  })

  it('DEMO-10/12 full run: five verified lines, five charges, Rp14,250,000; unverified lines are refused', () => {
    const before = through(6)
    no(ok(before, 'system', { type: 'setClock', to: at('11:25') }), 'financeMaker', { type: 'generateDraft', accountId: 'ACC-001', lineIds: before.lines.map((l) => l.id) })
    const s = through(7)
    expect(s.lines.every((l) => l.status === 'Verified')).toBe(true)
    const charges = s.charges.filter((c) => c.sourceType === 'serviceLine')
    expect(charges).toHaveLength(5)
    expect(charges.reduce((t, c) => t + c.amount, 0)).toBe(14_250_000)
    const again = ok(s, 'dispatcher', { type: 'verifyTrip', tripId: 'TRP-001' })
    expect(again.charges.filter((c) => c.sourceType === 'serviceLine')).toHaveLength(5)
  })

  it('DEMO-11 parking counts follow reserve, check-in and release', () => {
    expect(parkingCounts(seed())).toMatchObject({ occupied: 18, reserved: 2, available: 10 })
    let s = booked()
    expect(parkingCounts(s)).toMatchObject({ occupied: 18, reserved: 3, available: 9 })
    const id = s.parkingReservations.find((p) => p.lineId)?.id ?? ''
    s = ok(s, 'dispatcher', { type: 'parkingCheckIn', reservationId: id, anprPlate: 'DEMO-001' })
    expect(parkingCounts(s)).toMatchObject({ occupied: 19, reserved: 2, available: 9 })
    s = ok(s, 'dispatcher', { type: 'parkingRelease', reservationId: id })
    expect(parkingCounts(s)).toMatchObject({ occupied: 18, reserved: 2, available: 10 })
  })

  it('DEMO-13/14/15/16 one invoice, maker-checker, payment, ERP retry, contribution', () => {
    let s = through(7)
    s = ok(s, 'system', { type: 'setClock', to: at('11:25') })
    const lines = s.lines.map((l) => l.id)
    s = ok(s, 'financeMaker', { type: 'generateDraft', accountId: 'ACC-001', lineIds: lines })
    s = ok(s, 'financeMaker', { type: 'generateDraft', accountId: 'ACC-001', lineIds: lines })
    expect(s.invoices).toHaveLength(1)
    s = ok(s, 'financeMaker', { type: 'requestApproval', invoiceId: 'INV-001' })
    no(s, 'financeMaker', { type: 'issueInvoice', invoiceId: 'INV-001' })
    s = ok(s, 'financeChecker', { type: 'issueInvoice', invoiceId: 'INV-001' })
    expect(s.invoices[0]?.status).toBe('Issued')
    expect(billingCompleteness(s)).toEqual({ num: 5, den: 5 })
    no(s, 'financeMaker', { type: 'postErp', invoiceId: 'INV-001' })
    s = ok(s, 'financeMaker', { type: 'recordPayment', invoiceId: 'INV-001', reference: 'R1', amount: 14_250_000 })
    s = ok(s, 'financeMaker', { type: 'recordPayment', invoiceId: 'INV-001', reference: 'R1', amount: 14_250_000 })
    expect(s.payments).toHaveLength(1)
    expect(s.invoices[0]?.status).toBe('Paid')
    s = ok(s, 'system', { type: 'setFeed', feed: 'erp', status: 'offline' })
    s = ok(s, 'financeMaker', { type: 'postErp', invoiceId: 'INV-001' })
    expect(s.invoices[0]?.erpStatus).toBe('Error')
    s = ok(s, 'system', { type: 'setFeed', feed: 'erp', status: 'simulated' })
    s = ok(s, 'financeMaker', { type: 'postErp', invoiceId: 'INV-001' })
    s = ok(s, 'financeMaker', { type: 'postErp', invoiceId: 'INV-001' })
    expect(s.events.filter((e) => e.type === 'ERPPostingCompleted')).toHaveLength(1)
    const c = contribution(s)
    expect(c).toMatchObject({ revenue: 14_250_000, cost: 7_800_000, contribution: 6_450_000 })
    expect(c.margin?.toFixed(3)).toBe('0.453')
  })

  it('DEMO-15 partial payment is not paid; overpayment goes to reconciliation', () => {
    let s = through(8 - 1)
    s = ok(s, 'system', { type: 'setClock', to: at('11:25') })
    s = ok(s, 'financeMaker', { type: 'generateDraft', accountId: 'ACC-001', lineIds: s.lines.map((l) => l.id) })
    s = ok(s, 'financeMaker', { type: 'requestApproval', invoiceId: 'INV-001' })
    s = ok(s, 'financeChecker', { type: 'issueInvoice', invoiceId: 'INV-001' })
    s = ok(s, 'financeMaker', { type: 'recordPayment', invoiceId: 'INV-001', reference: 'P1', amount: 10_000_000 })
    expect(s.invoices[0]?.status).toBe('PartiallyPaid')
    s = ok(s, 'financeMaker', { type: 'recordPayment', invoiceId: 'INV-001', reference: 'P2', amount: 9_000_000 })
    expect(s.payments.at(-1)?.status).toBe('Exception')
    expect(s.invoices[0]?.status).toBe('PartiallyPaid')
  })

  it('DEMO-17 a new tariff leaves the confirmed order alone', () => {
    let s = booked()
    s = ok(s, 'financeMaker', { type: 'proposeTariff', code: 'SVC-LNG', price: 900_000 })
    s = ok(s, 'financeChecker', { type: 'approveTariff', tariffId: 'TRF-V2' })
    expect(s.lines.find((l) => l.serviceCode === 'SVC-LNG')).toMatchObject({ unitPrice: 750_000, tariffVersionId: 'TRF-V1' })
  })

  it('DEMO-18 closing the work order alone does not release the asset', () => {
    let s = through(6)
    no(s, 'engineer', { type: 'releaseAsset', assetId: 'AST-GPU-001' })
    s = ok(s, 'engineer', { type: 'workOrderStep', workOrderId: 'WO-001' })
    s = ok(s, 'engineer', { type: 'workOrderStep', workOrderId: 'WO-001' })
    no(s, 'engineer', { type: 'workOrderStep', workOrderId: 'WO-001' })
    s = ok(s, 'engineer', { type: 'workOrderStep', workOrderId: 'WO-001', inspectionResult: 'pass' })
    s = ok(s, 'engineer', { type: 'workOrderStep', workOrderId: 'WO-001' })
    expect(s.assets.find((a) => a.id === 'AST-GPU-001')?.availability).toBe('MaintenanceHold')
    s = ok(s, 'engineer', { type: 'releaseAsset', assetId: 'AST-GPU-001' })
    expect(s.assets.find((a) => a.id === 'AST-GPU-001')?.availability).toBe('Available')
  })

  it('DEMO-19 offline submit queues once and syncs once', () => {
    let s = through(6)
    s = ok(s, 'supervisor', { type: 'assignBackup', taskId: 'TSK-001', assetId: 'AST-GPU-002' })
    s = ok(s, 'system', { type: 'setClock', to: at('10:15') })
    s = ok(s, 'staff', { type: 'startTask', taskId: 'TSK-001' })
    for (const index of [0, 1, 2]) s = ok(s, 'staff', { type: 'toggleChecklist', taskId: 'TSK-001', index })
    s = ok(s, 'system', { type: 'setFeed', feed: 'staffNetwork', status: 'offline' })
    s = ok(s, 'staff', { type: 'submitTask', taskId: 'TSK-001' })
    s = ok(s, 'staff', { type: 'submitTask', taskId: 'TSK-001' })
    expect(s.offlineQueue).toHaveLength(1)
    expect(s.tasks.find((t) => t.id === 'TSK-001')?.status).toBe('InProgress')
    s = ok(s, 'system', { type: 'setFeed', feed: 'staffNetwork', status: 'live' })
    s = ok(s, 'staff', { type: 'syncOffline' })
    s = ok(s, 'staff', { type: 'syncOffline' })
    expect(s.events.filter((e) => e.type === 'TaskSubmitted' && e.entityId === 'TSK-001')).toHaveLength(1)
  })

  it('DEMO-20 reset returns the exact 09:00 baseline', () => {
    expect(seed()).toEqual(seed())
    expect(seed().orders).toHaveLength(0)
    expect(seed().invoices).toHaveLength(0)
  })

  it('DEMO-23 empty denominators are reported, not 100%', () => {
    expect(billingCompleteness(seed())).toEqual({ num: 0, den: 0 })
    expect(contribution(seed()).margin).toBeNull()
  })
})

describe('exception library (blueprint §13.4)', () => {
  it('lounge full refuses overbooking and names the alternative', () => {
    let s = ok(seed(), 'system', { type: 'setLoungeOccupancy', loungeId: 'LNG-A', occupied: 11 })
    s = ok(s, 'concierge', { type: 'quoteOrder', journeyId: 'JRN-001', codes: [...ALL] })
    expect(no(s, 'concierge', { type: 'confirmOrder', orderId: 'ORD-001', quoteVersion: 1 })).toContain('Lounge B')
    s = ok(s, 'concierge', { type: 'confirmOrder', orderId: 'ORD-001', quoteVersion: 1, loungeId: 'LNG-B' })
    expect(s.reservations.find((r) => r.id === 'RES-001')?.loungeId).toBe('LNG-B')
  })

  it('workforce conflict and expired certification are refused with a reason', () => {
    let s = booked()
    s = ok(s, 'supervisor', { type: 'generatePlan' })
    s = ok(s, 'supervisor', { type: 'approveProposal', proposalId: 'PRP-001' })
    expect(no(s, 'supervisor', { type: 'assignTask', taskId: 'TSK-003', staffId: 'ST-010' })).toContain('certification expired')
    expect(no(s, 'supervisor', { type: 'assignTask', taskId: 'TSK-003', staffId: 'ST-002' })).toContain('already on TSK-001')
  })

  it('unacknowledged alerts escalate after 10 and 20 minutes', () => {
    const s = through(4 - 1)
    const raised = ok(s, 'system', { type: 'updateFlightMock', flightId: 'FLT-001', newEta: at('10:30'), sourceVersion: 2 })
    const alert = raised.alerts.at(-1)
    if (!alert) throw new Error('no alert')
    expect(escalation(alert, at('09:05'))).toBe(0)
    expect(escalation(alert, at('09:12'))).toBe(1)
    expect(escalation(alert, at('09:25'))).toBe(2)
  })

  it('guest consent withdrawal keeps the manual path', () => {
    const s = ok(seed(), 'guest', { type: 'setConsent', guestId: 'PAX-001', biometric: false })
    expect(s.guests[0]?.biometricConsent).toBe(false)
    no(s, 'guest', { type: 'setConsent', guestId: 'PAX-003', biometric: true })
  })

  it('negative feedback opens a recovery follow-up', () => {
    const s = ok(seed(), 'guest', { type: 'submitFeedback', guestId: 'PAX-001', rating: 2, text: 'Pickup was late' })
    expect(s.feedback.at(-1)).toMatchObject({ sentiment: 'negative', followUp: 'open' })
  })

  it('the delay story ends paid, posted and closed', () => {
    const s = through(8)
    expect(s.invoices).toHaveLength(1)
    expect(s.invoices[0]).toMatchObject({ subtotal: 14_250_000, status: 'Paid', erpStatus: 'Posted' })
    expect(s.incidents.find((i) => i.id === 'INC-ASSET-001')?.status).toBe('Closed')
    expect(s.workOrders.find((w) => w.id === 'WO-001')?.status).toBe('Approved')
  })
})

describe('guided flow', () => {
  it('walks every SRS point with one button, then starts over', () => {
    const seen: string[] = []
    let flow = nextStop(undefined)
    while (flow) {
      const point = POINTS[flow.at]
      if (point && !seen.includes(point.fr)) seen.push(point.fr)
      expect(previousStop(flow) ?? null).not.toEqual(flow)
      flow = nextStop(flow)
    }
    expect(seen).toEqual([...new Set(POINTS.map((p) => p.fr))])
    expect(seen).toHaveLength(43)
    expect(new Set(POINTS.map((p) => p.title)).size).toBe(POINTS.length)
  })

  it('every stop replays from the baseline without a refusal', () => {
    for (let i = 0; i <= POINTS.length; i++) for (const done of [false, true]) expect(stateAt({ at: i, done }).flow).toEqual({ at: i, done })
  }, 30_000)

  it('ends with the results the buttons promise', () => {
    const s = stateAt({ at: POINTS.length, done: false })
    expect(s.invoices).toHaveLength(1)
    expect(s.invoices[0]).toMatchObject({ subtotal: 14_250_000, status: 'Paid', erpStatus: 'Posted' })
    expect(s.incidents.map((i) => i.status)).toEqual(['Closed', 'Closed'])
    expect(s.alerts.filter((a) => a.status === 'New')).toEqual([])
    expect(s.lines.every((l) => l.status === 'Billed')).toBe(true)
    expect(wita(s.trips.find((t) => t.id === 'TRP-001')?.pickupAt ?? '')).toBe('10:50')
    expect(s.reservations[0]).toMatchObject({ loungeId: 'LNG-A', quantity: 2 })
    expect(s.assets.find((a) => a.id === 'AST-GPU-001')?.availability).toBe('MaintenanceHold')
    expect(s.tenants[0]?.settlement).toMatchObject({ amount: 1_000_000, status: 'Verified' })
    expect(s.tariffs.find((t) => t.status === 'Active')?.prices['SVC-LNG']).toBe(825_000)
    expect(s.feedback.find((f) => f.id === 'FB-003')).toMatchObject({ sentiment: 'negative', followUp: 'done' })
    expect(new Set(s.feedback.map((f) => f.id)).size).toBe(s.feedback.length)
  })
})

describe('role refusals name the role that can act', () => {
  it('reports the permitted role for a command and for an owner check', () => {
    const s = booked()
    const plan = run(s, 'executive', { requestId: 'r-needs-1', type: 'generatePlan' })
    expect(plan.ok ? null : plan.error.needs).toBe('supervisor')
    const planned = ok(s, 'supervisor', { type: 'generatePlan' })
    const approve = run(planned, 'dispatcher', { requestId: 'r-needs-2', type: 'approveProposal', proposalId: 'PRP-001' })
    expect(approve.ok ? null : approve.error.needs).toBe('supervisor')
  })
})

describe('your work queue', () => {
  it('follows the story: concierge quotes, supervisor plans, duty acknowledges, checker approves', async () => {
    const { workFor } = await import('./work')
    expect(workFor(seed(), 'concierge').map((w) => w.id)).toContain('JRN-001-quote')
    expect(workFor(booked(), 'supervisor').map((w) => w.id)).toContain('plan')
    const delayed = through(4 - 1)
    const eta = ok(delayed, 'system', { type: 'updateFlightMock', flightId: 'FLT-001', newEta: at('10:30'), sourceVersion: 2 })
    expect(workFor(eta, 'duty')[0]?.urgent).toBe(true)
    expect(workFor(eta, 'dispatcher').some((w) => w.title.includes('10:50'))).toBe(true)
    let s = through(7)
    s = ok(s, 'system', { type: 'setClock', to: at('11:25') })
    s = ok(s, 'financeMaker', { type: 'generateDraft', accountId: 'ACC-001', lineIds: s.lines.map((l) => l.id) })
    s = ok(s, 'financeMaker', { type: 'requestApproval', invoiceId: 'INV-001' })
    expect(workFor(s, 'financeChecker').map((w) => w.id)).toEqual(['INV-001'])
    expect(workFor(through(8), 'financeMaker')).toEqual([])
  })
})
