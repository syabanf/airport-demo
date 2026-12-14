import { describe, expect, it } from 'vitest'
import type { CommandBody } from '@/application/store'
import { run } from './commands'
import { loungeAvailable, occupiedIn, passText, seatMap, ticketTotals } from './lounge'
import type { Actor, DemoState } from './model'
import { PAY_METHODS } from './payments'
import { seed } from './seed'
import { at, wita } from './time'

let n = 0
const exec = (s: DemoState, actor: Actor, body: CommandBody) => run(s, actor, { requestId: `t-${++n}`, ...body } as Parameters<typeof run>[2])
function ok(s: DemoState, actor: Actor, body: CommandBody) {
  const r = exec(s, actor, body)
  if (!r.ok) throw new Error(r.error.message)
  return r.state
}
function no(s: DemoState, actor: Actor, body: CommandBody) {
  const r = exec(s, actor, body)
  if (r.ok) throw new Error(`${body.type} should be refused`)
  expect(r.state).toBe(s)
  return r.error.message
}
const book = (s: DemoState, over: Partial<Extract<CommandBody, { type: 'bookLounge' }>> = {}) =>
  ok(s, 'guest', { type: 'bookLounge', loungeId: 'LNG-A', packageId: 'ACCESS', startAt: s.clock, quantity: 2, guestName: 'Guest A', guestId: 'PAX-001', accountId: 'ACC-001', source: 'app', ...over })
const latest = (s: DemoState) => s.reservations.at(-1)!
const scan = (s: DemoState, code: string) => ok(s, 'concierge', { type: 'scanPass', code, via: 'scanner' })

describe('lounge capacity', () => {
  it('counts the busiest moment inside the window', () => {
    const s = seed()
    const [a, b] = s.lounges
    expect(occupiedIn(s, a!)).toBe(4)
    expect(occupiedIn(s, b!)).toBe(3)
    expect(loungeAvailable(s, 'LNG-A')).toBe(8)
    // 901 and 902 leave by 11:20, 904 leaves at 10:15: at no moment do all of them overlap 905.
    expect(loungeAvailable(s, 'LNG-A', at('12:00'), at('13:00'))).toBe(9)
  })

  it('refuses a full window and names the other lounge', () => {
    const s = ok(seed(), 'system', { type: 'setLoungeOccupancy', loungeId: 'LNG-A', occupied: 12 })
    expect(no(s, 'guest', { type: 'bookLounge', loungeId: 'LNG-A', packageId: 'ACCESS', startAt: s.clock, quantity: 2, guestName: 'Guest A', guestId: 'PAX-001', source: 'app' })).toContain('Lounge B has room')
    expect(seatMap(s, s.lounges[0]!).filter((x) => x.state === 'blocked')).toHaveLength(8)
  })

  it('cannot close seats people sit on', () => {
    expect(no(seed(), 'system', { type: 'setLoungeOccupancy', loungeId: 'LNG-A', occupied: 2 })).toContain('4 guests are seated')
  })
})

describe('lounge booking and pass', () => {
  it('books, pays by QRIS, opens the door once and frees the seats at check-out', () => {
    let s = book(seed())
    const { id, code } = latest(s)
    expect(latest(s).amount).toBe(1_500_000)
    s = scan(s, passText(latest(s)))
    expect(s.scans.at(-1)).toMatchObject({ accepted: false })
    expect(s.scans.at(-1)?.reason).toContain('not paid')
    s = ok(s, 'guest', { type: 'pay', target: id, method: 'qris' })
    expect(s.receipts.at(-1)).toMatchObject({ target: id, amount: 1_500_000, method: 'qris' })
    expect(no(s, 'guest', { type: 'pay', target: id, method: 'qris' })).toContain('already paid')
    s = scan(s, code.toLowerCase())
    expect(latest(s)).toMatchObject({ status: 'CheckedIn', seats: ['A-05', 'A-06'] })
    s = scan(s, code)
    expect(s.scans.at(-1)?.reason).toContain('already used')
    s = ok(s, 'concierge', { type: 'loungeCheckOut', reservationId: id })
    expect(occupiedIn(s, s.lounges[0]!)).toBe(4)
  })

  it('refuses unknown, early and cancelled passes with a reason', () => {
    let s = scan(seed(), 'LNG-XXXX')
    expect(s.scans.at(-1)?.reason).toBe('No booking has this code')
    s = scan(s, s.reservations.find((r) => r.id === 'RES-905')!.code)
    expect(s.scans.at(-1)?.reason).toContain('Too early')
    s = scan(s, s.reservations.find((r) => r.id === 'RES-910')!.code)
    expect(s.scans.at(-1)?.reason).toContain('cancelled')
  })

  it('gives every booking its own code', () => {
    const codes = seed().reservations.map((r) => r.code)
    expect(new Set(codes).size).toBe(codes.length)
  })

  it('moves a booking inside capacity and keeps its length', () => {
    let s = book(seed(), { startAt: at('14:00') })
    s = ok(s, 'guest', { type: 'rescheduleLounge', reservationId: latest(s).id, startAt: at('15:00'), loungeId: 'LNG-B' })
    expect([latest(s).loungeId, wita(latest(s).startAt), wita(latest(s).endAt)]).toEqual(['LNG-B', '15:00', '18:00'])
  })

  it('keeps guests to their own booking', () => {
    expect(no(seed(), 'guest', { type: 'cancelLounge', reservationId: 'RES-905', reason: 'x' })).toContain('own booking')
  })

  it('falls back to typed codes when every scanner is offline', () => {
    let s = seed()
    for (const d of s.devices.filter((x) => x.kind === 'Lounge QR scanner')) s = ok(s, 'system', { type: 'setDeviceStatus', deviceId: d.id, status: 'offline' })
    const { code } = s.reservations.find((r) => r.id === 'RES-904')!
    expect(no(s, 'concierge', { type: 'scanPass', code, via: 'scanner' })).toContain('offline')
    ok(s, 'concierge', { type: 'scanPass', code, via: 'typed' })
  })
})

describe('lounge POS', () => {
  const order = (s: DemoState, reservationId = 'RES-901') => ok(s, 'concierge', { type: 'posOrder', loungeId: 'LNG-A', seat: 'A-01', reservationId, items: [{ menuId: 'MNU-001', qty: 2 }, { menuId: 'MNU-007', qty: 1 }] })

  it('adds 5% service, then 10% tax on both', () => {
    expect(ticketTotals([{ qty: 2, price: 95_000 }, { qty: 1, price: 45_000 }])).toEqual({ subtotal: 235_000, service: 11_750, tax: 24_675, total: 271_425 })
    expect(order(seed()).tickets.at(-1)?.total).toBe(271_425)
  })

  it('refuses sold-out items and guests who have not arrived', () => {
    expect(no(seed(), 'concierge', { type: 'posOrder', loungeId: 'LNG-A', seat: 'A-01', items: [{ menuId: 'MNU-006', qty: 1 }] })).toContain('sold out')
    expect(no(seed(), 'concierge', { type: 'posOrder', loungeId: 'LNG-A', seat: 'A-01', reservationId: 'RES-905', items: [{ menuId: 'MNU-001', qty: 1 }] })).toContain('not checked in')
  })

  it('settles every open order of a booking on one bill before check-out', () => {
    let s = order(seed())
    expect(no(s, 'concierge', { type: 'loungeCheckOut', reservationId: 'RES-901' })).toContain('Settle')
    const open = s.tickets.filter((t) => t.reservationId === 'RES-901' && !t.receiptId)
    s = ok(s, 'concierge', { type: 'pay', target: 'TAB-RES-901', method: 'card' })
    expect(s.receipts.at(-1)?.amount).toBe(open.reduce((sum, t) => sum + t.total, 0))
    ok(s, 'concierge', { type: 'loungeCheckOut', reservationId: 'RES-901' })
  })

  it('charges an account once and leaves it for finance', () => {
    let s = order(seed())
    const { id, total } = s.tickets.at(-1)!
    s = ok(s, 'concierge', { type: 'pay', target: id, method: 'account' })
    expect(s.charges.filter((c) => c.sourceId === id)).toMatchObject([{ accountId: 'ACC-003', amount: total, status: 'Eligible', sourceType: 'sale' }])
  })

  it('takes only cash or an account while the gateway is offline', () => {
    let s = ok(order(seed()), 'system', { type: 'setFeed', feed: 'payment', status: 'offline' })
    const target = s.tickets.at(-1)!.id
    expect(no(s, 'concierge', { type: 'pay', target, method: 'qris' })).toContain('gateway is offline')
    s = ok(s, 'concierge', { type: 'pay', target, method: 'cash' })
    expect(PAY_METHODS[s.receipts.at(-1)!.method]).toBe('Cash')
  })

  it('moves a ticket through the kitchen and voids only unpaid ones', () => {
    let s = order(seed())
    const { id } = s.tickets.at(-1)!
    for (const status of ['Preparing', 'Ready', 'Served']) {
      s = ok(s, 'concierge', { type: 'posAdvance', ticketId: id })
      expect(s.tickets.at(-1)?.status).toBe(status)
    }
    expect(no(s, 'concierge', { type: 'posVoid', ticketId: 'POS-903', reason: 'wrong' })).toContain('paid')
  })
})
