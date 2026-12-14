import { describe, expect, it } from 'vitest'
import { careWork, fboChecklist, requestDue, type FboItem } from './care'
import { run, type Command } from './commands'
import { deskProposal, desksOpen, forecast, peakOf } from './crowd'
import { nps, reviewsWaiting, sourceOf, topicsOf } from './feedback'
import type { Actor, DemoState } from './model'
import { orderTotal } from './orders'
import { seed } from './seed'
import { at, wita } from './time'

let n = 0
type Body = Command extends infer C ? (C extends { requestId: string } ? Omit<C, 'requestId'> : never) : never
const ok = (s: DemoState, actor: Actor, body: Body, requestId = `care-${++n}`) => {
  const r = run(s, actor, { requestId, ...body } as Command)
  if (!r.ok) throw new Error(`${body.type}: ${r.error.message}`)
  return r.state
}
const no = (s: DemoState, actor: Actor, body: Body) => {
  const r = run(s, actor, { requestId: `care-${++n}`, ...body } as Command)
  expect(r.ok).toBe(false)
  expect(r.state).toBe(s)
  return r.ok ? '' : r.error.message
}

const order = (codes: readonly ('SVC-GH' | 'SVC-LNG' | 'SVC-CAT' | 'SVC-TRP' | 'SVC-VLT')[], journeyId = 'JRN-001', from = seed()) => {
  const s = ok(from, 'concierge', { type: 'quoteOrder', journeyId, codes: [...codes] })
  const quoted = s.orders.find((o) => o.journeyId === journeyId)!
  return ok(s, 'concierge', { type: 'confirmOrder', orderId: quoted.id, quoteVersion: quoted.quoteVersion })
}
const story = () => order(['SVC-GH', 'SVC-LNG', 'SVC-CAT', 'SVC-TRP', 'SVC-VLT'])
const total = (s: DemoState, orderId = 'ORD-001') => orderTotal(s.lines.filter((l) => l.orderId === orderId))

describe('service requests', () => {
  const ask = { type: 'requestService', kind: 'buggy', guestId: 'PAX-008', place: 'Lounge A', qty: 1, detail: '' } as const

  it('goes from New to Done with one officer, then the guest rates it', () => {
    let s = ok(seed(), 'guest', { ...ask, guestId: 'PAX-001' })
    const { id } = s.serviceRequests.at(-1)!
    for (const status of ['Accepted', 'OnTheWay', 'Done']) {
      s = ok(s, 'staff', { type: 'advanceRequest', serviceRequestId: id })
      expect(s.serviceRequests.at(-1)?.status).toBe(status)
    }
    expect(s.serviceRequests.at(-1)?.officer).toBe('Ground operator A')
    expect(s.serviceRequests.at(-1)?.steps).toHaveLength(4)
    expect(no(s, 'staff', { type: 'advanceRequest', serviceRequestId: id })).toContain('Done')
    s = ok(s, 'guest', { type: 'rateRequest', serviceRequestId: id, rating: 5 })
    expect(s.serviceRequests.at(-1)?.rating).toBe(5)
  })

  it('refuses a second open request, a past time, an empty description and a missing guest', () => {
    const s = ok(seed(), 'concierge', ask)
    expect(no(s, 'concierge', ask)).toContain('already asks for this')
    expect(no(s, 'concierge', { ...ask, kind: 'porter', wantedAt: at('08:30') })).toContain('08:30 has passed')
    expect(no(s, 'concierge', { ...ask, kind: 'lost' })).toBe('Tell us a little more')
    expect(no(s, 'concierge', { ...ask, kind: 'porter', qty: 0 })).toContain('1 or more')
    expect(no(s, 'concierge', { ...ask, guestId: undefined })).toBe('Pick a guest or a flight')
    expect(no(s, 'guest', ask)).toBe('Guests act for themselves only')
  })

  it('cancels with a reason, once', () => {
    expect(no(seed(), 'concierge', { type: 'cancelRequest', serviceRequestId: 'SRV-901', reason: ' ' })).toBe('Give a reason')
    const s = ok(seed(), 'concierge', { type: 'cancelRequest', serviceRequestId: 'SRV-901', reason: 'Guest walks' })
    expect(s.serviceRequests[0]?.steps.at(-1)?.text).toBe('Cancelled: Guest walks')
    expect(no(s, 'concierge', { type: 'cancelRequest', serviceRequestId: 'SRV-901', reason: 'Again' })).toContain('Cancelled')
  })

  it('promises a time from the wanted time', () => {
    expect(wita(requestDue(seed().serviceRequests[0]!))).toBe('17:40')
  })
})

describe('FBO checklist', () => {
  const progress = (s: DemoState, flightId: string) => Object.fromEntries(fboChecklist(s, flightId).map((x: FboItem) => [x.kind, x.progress]))

  it('reads requests, order lines and skipped services', () => {
    expect(progress(seed(), 'FLT-002')).toMatchObject({ catering: 'New', crew: 'Missing' })
    expect(progress(seed(), 'FLT-010')).toMatchObject({ hotel: 'Not needed', catering: 'Not needed' })
    expect(progress(story(), 'FLT-001')).toMatchObject({ baggage: 'On the order', catering: 'On the order', onward: 'On the order', crew: 'Missing' })
  })

  it('marks a service as not needed and back, unless something covers it', () => {
    const skip = { type: 'skipFbo', flightId: 'FLT-002', kind: 'crew' } as const
    let s = ok(seed(), 'concierge', skip)
    expect(progress(s, 'FLT-002').crew).toBe('Not needed')
    s = ok(s, 'concierge', skip)
    expect(progress(s, 'FLT-002').crew).toBe('Missing')
    expect(no(s, 'concierge', { ...skip, kind: 'catering' })).toContain('SRV-905 already covers')
    expect(no(s, 'concierge', { ...skip, kind: 'buggy' })).toContain('guest service')
  })
})

describe('conversations', () => {
  it('lets one concierge take a waiting chat, reply and hand it back', () => {
    let s = ok(seed(), 'concierge', { type: 'takeChat', conversationId: 'CHT-901' })
    expect(s.conversations[0]).toMatchObject({ mode: 'person', waitingSince: undefined })
    expect(no(s, 'concierge', { type: 'takeChat', conversationId: 'CHT-901' })).toContain('already has this conversation')
    expect(no(s, 'concierge', { type: 'messageGuest', guestId: 'PAX-008', text: ' ' })).toBe('Type a message')
    s = ok(s, 'concierge', { type: 'messageGuest', guestId: 'PAX-008', text: 'The room is yours.' })
    expect(s.conversations[0]?.messages.at(-1)).toMatchObject({ from: 'concierge', text: 'The room is yours.' })
    s = ok(s, 'concierge', { type: 'closeChat', conversationId: 'CHT-901' })
    expect(s.conversations[0]?.mode).toBe('ai')
  })

  it('joins in the language of the guest', () => {
    const s = ok(seed(), 'concierge', { type: 'takeChat', conversationId: 'CHT-902' })
    const { language } = s.guests.find((g) => g.id === 'PAX-005')!
    const opening = { ID: 'Saya concierge', EN: 'This is', ZH: '我是', JA: 'コンシェルジュ' }[language]
    expect(s.conversations[1]?.messages.at(-1)?.text.startsWith(opening)).toBe(true)
  })
})

describe('One ID touchpoints and preferences', () => {
  it('needs consent for a face match and passes each point once', () => {
    const guest = seed().guests.find((g) => !g.biometricConsent)!
    const pass = { type: 'passTouchpoint', guestId: guest.id, point: 'security' } as const
    expect(no(seed(), 'concierge', { ...pass, method: 'face' })).toContain('has not given biometric consent')
    const s = ok(seed(), 'concierge', { ...pass, method: 'document' })
    expect(no(s, 'concierge', { ...pass, method: 'document' })).toContain('already passed Security')
  })

  it('stores a preference and a language', () => {
    const s = ok(seed(), 'concierge', { type: 'setPreference', guestId: 'PAX-005', preference: 'Window seat', language: 'JA' })
    expect(s.guests.find((g) => g.id === 'PAX-005')).toMatchObject({ preference: 'Window seat', language: 'JA' })
  })
})

describe('new journeys', () => {
  const s0 = seed()
  const flight = s0.flights.find((f) => f.status !== 'landed' && f.status !== 'departed' && !s0.journeys.some((j) => j.flightId === f.id))!
  const [guest] = s0.guests
  const create = { type: 'createJourney', accountId: guest!.accountId, flightId: flight.id, guestIds: [guest!.id] } as const

  it('registers once per flight under an id nobody uses', () => {
    const s = ok(s0, 'concierge', { ...create, guestIds: [guest!.id, guest!.id] })
    const journey = s.journeys.at(-1)!
    expect(journey.guestIds).toEqual([guest!.id])
    expect(new Set(s.journeys.map((j) => j.id)).size).toBe(s.journeys.length)
    expect(no(s, 'concierge', { ...create, guestIds: [guest!.id] })).toContain(`already has journey ${journey.id}`)
  })

  it('refuses no guests, guests of another account and a landed flight', () => {
    const stranger = s0.guests.find((g) => g.accountId !== guest!.accountId)!
    const landed = s0.flights.find((f) => f.status === 'landed' || f.status === 'departed')!
    expect(no(s0, 'concierge', { ...create, guestIds: [] })).toBe('Pick at least one guest')
    expect(no(s0, 'concierge', { ...create, guestIds: [stranger.id] })).toContain('another account')
    expect(no(s0, 'concierge', { ...create, guestIds: [guest!.id], flightId: landed.id })).toContain('Pick a later flight')
  })
})

describe('quantities and amendments', () => {
  const amend = { type: 'amendOrder', orderId: 'ORD-001', code: 'SVC-LNG', qty: 4, reason: 'Two guests joined' } as const

  it('quotes the picked quantity and refuses more than the service takes', () => {
    const quote = { type: 'quoteOrder', journeyId: 'JRN-001', codes: ['SVC-LNG'] } as const
    const s = ok(seed(), 'concierge', { ...quote, codes: ['SVC-LNG'], qty: { 'SVC-LNG': 3 } })
    expect(s.lines[0]?.qty).toBe(3)
    expect(no(seed(), 'concierge', { ...quote, codes: ['SVC-LNG'], qty: { 'SVC-LNG': 7 } })).toContain('1 to 6 per order')
  })

  it('changes a quantity with its booking and its total', () => {
    const before = story()
    expect(total(before)).toBe(14_250_000)
    const line = before.lines.find((l) => l.serviceCode === 'SVC-LNG')!
    const s = ok(before, 'concierge', amend)
    expect(total(s)).toBe(14_250_000 + (4 - line.qty) * line.unitPrice)
    expect(s.reservations.find((r) => r.lineId === line.id)).toMatchObject({ quantity: 4, amount: 4 * line.unitPrice })
    expect(s.tasks).toHaveLength(before.tasks.length)
    expect(s.journeys[0]?.notifications.at(-1)?.text).toContain('to 4 on your order')
    expect(s.events.at(-1)).toMatchObject({ type: 'ServiceOrderAmended', entityId: 'ORD-001' })
  })

  it('adds a service with its bay and task, once per request', () => {
    const before = order(['SVC-GH', 'SVC-LNG'])
    const add = { ...amend, code: 'SVC-VLT', qty: 1 } as const
    const s = ok(before, 'concierge', add, 'amend-once')
    const line = s.lines.at(-1)!
    expect(line).toMatchObject({ serviceCode: 'SVC-VLT', status: 'Confirmed' })
    expect(s.parkingReservations.filter((p) => p.lineId === line.id)).toHaveLength(1)
    expect(s.tasks.filter((t) => t.lineId === line.id)).toHaveLength(1)
    expect(run(s, 'concierge', { requestId: 'amend-once', ...add }).state).toBe(s)
  })

  it('refuses what it cannot change', () => {
    const s = story()
    const current = s.lines.find((l) => l.serviceCode === 'SVC-LNG')!.qty
    expect(no(s, 'concierge', { ...amend, reason: ' ' })).toContain('Give a reason')
    expect(no(s, 'concierge', { ...amend, qty: 9 })).toContain('1 to 6 per order')
    expect(no(s, 'concierge', { ...amend, qty: current })).toContain(`already set to ${current}`)
    const quoted = ok(seed(), 'concierge', { type: 'quoteOrder', journeyId: 'JRN-001', codes: ['SVC-LNG'] })
    expect(no(quoted, 'concierge', amend)).toContain('still a quotation')
    const with_ = (status: 'InProgress') => ({ ...s, lines: s.lines.map((l) => (l.serviceCode === 'SVC-LNG' ? { ...l, status } : l)) })
    expect(no(with_('InProgress'), 'concierge', amend)).toContain('has started')
    expect(no({ ...s, clock: at('12:00') }, 'concierge', amend)).toContain('was due to start')
    expect(no({ ...s, reservations: s.reservations.map((r) => (r.lineId ? { ...r, status: 'CheckedIn' as const } : r)) }, 'concierge', amend)).toContain('is in use')
  })

  it('gives the tasks of a second order their own ids', () => {
    const first = story()
    const other = first.journeys.find((j) => j.id !== 'JRN-001' && j.status !== 'completed' && !first.orders.some((o) => o.journeyId === j.id))!
    const s = order(['SVC-GH', 'SVC-CAT'], other.id, first)
    expect(new Set(s.tasks.map((t) => t.id)).size).toBe(s.tasks.length)
    expect(s.tasks.length).toBeGreaterThan(first.tasks.length)
  })
})

describe('crowd forecast and desks', () => {
  it('proposes a desk where the wait passes the target, with the effect', () => {
    for (const id of ['ciq', 'security', 'LNG-A'] as const) {
      const p = deskProposal(seed(), id)!
      expect(p.after).toBeLessThan(p.before)
    }
    expect(deskProposal(seed(), 'LNG-B')).toBeUndefined()
  })

  it('follows lounge bookings', () => {
    const s = seed()
    const slot = s.reservations.find((r) => r.loungeId === 'LNG-A' && r.status === 'Reserved')!
    const more = { ...s, reservations: s.reservations.map((r) => (r.id === slot.id ? { ...r, quantity: r.quantity + 4 } : r)) }
    const people = (x: DemoState) => forecast(x, 'LNG-A').reduce((t, f) => t + f.low, 0)
    expect(people(more)).toBeGreaterThan(people(s))
  })

  it('lets the area owner open and close, and keeps one desk', () => {
    expect(no(seed(), 'concierge', { type: 'openDesk', area: 'security' })).toContain('Another team')
    let s = ok(seed(), 'avsec', { type: 'openDesk', area: 'security' })
    expect(s.desks.security).toBe(2)
    expect(no(s, 'avsec', { type: 'openDesk', area: 'security' })).toContain('All 2 lanes')
    s = ok(s, 'avsec', { type: 'closeDesk', area: 'security' })
    expect(no(s, 'avsec', { type: 'closeDesk', area: 'security' })).toContain('at least one lane')
  })

  it('declines a peak with a reason and stops proposing it', () => {
    const decline = { type: 'declineDesk', area: 'ciq', reason: 'Two officers arrive at ten' } as const
    expect(no(seed(), 'duty', { ...decline, reason: '' })).toBe('Give a reason')
    const s = ok(seed(), 'duty', decline)
    expect(deskProposal(s, 'ciq')).toBeUndefined()
    expect(no(s, 'duty', decline)).toContain('No open proposal')
  })

  it('opens lounge desks in auto mode and keeps them when a person takes over', () => {
    let s = ok(seed(), 'concierge', { type: 'setAutoDesks', on: true })
    const open = desksOpen(s, 'LNG-A')
    expect(open).toBeGreaterThan(1)
    expect(peakOf(forecast(s, 'LNG-A')).wait).toBeLessThanOrEqual(15)
    expect(desksOpen(s, 'ciq')).toBe(2)
    expect(no(s, 'concierge', { type: 'closeDesk', area: 'LNG-A' })).toContain('Auto mode')
    s = ok(s, 'concierge', { type: 'setAutoDesks', on: false })
    expect(s.desks['LNG-A']).toBe(open)
  })
})

describe('feedback', () => {
  it('imports public reviews once and opens a follow-up for the bad one', () => {
    const waiting = reviewsWaiting(seed())
    const s = ok(seed(), 'system', { type: 'importReviews' })
    expect(s.feedback).toHaveLength(seed().feedback.length + waiting)
    expect(s.feedback.slice(-waiting).filter((f) => f.followUp === 'open')).toHaveLength(1)
    expect(s.feedback.at(-1) && sourceOf(s.feedback.at(-1)!)).toBe('review')
    expect(no(s, 'concierge', { type: 'importReviews' })).toContain('No new reviews')
  })

  it('replies once and opens a follow-up once', () => {
    const f = seed().feedback.find((x) => !x.followUp)!
    let s = ok(seed(), 'concierge', { type: 'replyFeedback', feedbackId: f.id, text: ' Thank you ' })
    expect(s.feedback.find((x) => x.id === f.id)?.reply?.text).toBe('Thank you')
    expect(no(s, 'concierge', { type: 'replyFeedback', feedbackId: f.id, text: 'Again' })).toContain('already has a reply')
    s = ok(s, 'concierge', { type: 'openFollowUp', feedbackId: f.id })
    expect(no(s, 'concierge', { type: 'openFollowUp', feedbackId: f.id })).toContain('already has an open follow-up')
  })

  it('scores NPS and finds topics', () => {
    const [f] = seed().feedback
    const list = [5, 5, 4, 2].map((rating) => ({ ...f!, rating: rating as typeof f extends { rating: infer R } ? R : never }))
    expect(nps(list)).toBe(25)
    expect(nps([])).toBeNull()
    expect(topicsOf({ ...f!, text: 'The driver was late' })).toEqual(['Transfer', 'Speed'])
  })
})

describe('your work', () => {
  it('lists waiting chats and new concierge requests for the concierge only', () => {
    const s = ok(seed(), 'concierge', { type: 'requestService', kind: 'porter', guestId: 'PAX-008', place: 'Curb side', qty: 1, detail: '' })
    expect(careWork(s, 'concierge').map((w) => w.id)).toEqual(['CHT-901', s.serviceRequests.at(-1)!.id])
    expect(careWork(s, 'staff')).toEqual([])
  })
})
