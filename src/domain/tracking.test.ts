import { describe, expect, it } from 'vitest'
import { run, type Command } from './commands'
import type { DemoState } from './model'
import { along, lengthOf, ROUTES } from './routes'
import { play, type Step } from './scenario'
import { seed } from './seed'
import { at, addMin, isBefore, wita } from './time'
import { crewSteps, guestPlace, trackedFor } from './tracking'

const GUEST = 'PAX-001'
let n = 0
const go = (s: DemoState, ...steps: Step[]) => play(s, steps, `track-${++n}`)
const booked = () =>
  go(seed(), ['guest', { type: 'quoteOrder', journeyId: 'JRN-001', codes: ['SVC-LNG', 'SVC-TRP'] }], ['guest', { type: 'confirmOrder', orderId: 'ORD-001', quoteVersion: 1 }])
const find = (s: DemoState, kind: string) => trackedFor(s, GUEST).find((t) => t.kind === kind)
/** The tracking screen's "Play" button: crew steps, then one minute. */
function playUntil(s: DemoState, hhmm: string) {
  let now = s
  while (isBefore(now.clock, at(hhmm))) now = go(now, ...crewSteps(now, GUEST), ['system', { type: 'setClock', to: addMin(now.clock, 1) }])
  return now
}

describe('routes', () => {
  it('splits a route by length', () => {
    const { at: middle, done, ahead } = along(ROUTES.medewi, 0.5)
    expect(lengthOf(done)).toBeCloseTo(lengthOf(ROUTES.medewi) / 2)
    expect(done.at(-1)).toEqual(middle)
    expect(ahead[0]).toEqual(middle)
    expect(along(ROUTES.negara, 7).at).toEqual(ROUTES.negara.at(-1))
  })
  it('keeps real road lengths', () => {
    expect(Math.round(lengthOf(ROUTES.negara))).toBe(12)
    expect(Math.round(lengthOf(ROUTES.medewi))).toBe(29)
  })
})

describe('guest tracking', () => {
  it('follows the car from Negara to the curb and on to the hotel', () => {
    const start = booked()
    expect(find(start, 'car')).toMatchObject({ share: 0, minutes: null, headline: 'Your driver leaves Negara at 10:08' })
    const coming = playUntil(start, '10:14')
    expect(coming.trips.find((t) => t.journeyId === 'JRN-001')?.status).toBe('Dispatched')
    expect(find(coming, 'car')!.share).toBeGreaterThan(0.3)
    const riding = playUntil(coming, '10:35')
    expect(guestPlace(riding, GUEST).text).toBe('In the car to Partner hotel, Medewi (demo)')
    expect(find(riding, 'car')!.share).toBeCloseTo(0.5)
    const there = playUntil(riding, '10:55')
    expect(find(there, 'car')).toMatchObject({ share: 1, headline: 'You arrived at Partner hotel, Medewi (demo)' })
    const car = find(there, 'car')!
    expect(along(car.route, car.share).at).toEqual(ROUTES.medewi.at(-1))
  })

  it('brings an officer to the guest and then stops tracking them', () => {
    let s = go(seed(), ['guest', { type: 'requestService', kind: 'wheelchair', guestId: GUEST, place: 'Aircraft stand', qty: 1, detail: '' }])
    expect(find(s, 'officer')).toMatchObject({ headline: 'We are finding an officer', map: 'terminal' })
    s = playUntil(s, '09:04')
    expect(find(s, 'officer')).toMatchObject({ headline: 'Ground operator A is on the way' })
    s = playUntil(s, '09:10')
    expect(find(s, 'officer')).toBeUndefined()
    expect(s.serviceRequests.at(-1)?.status).toBe('Done')
  })

  it('shows the flight until it lands', () => {
    expect(find(seed(), 'flight')).toMatchObject({ minutes: 60, share: 0 })
    const landed = go(seed(), ['system', { type: 'setClock', to: at('10:00') }])
    expect(find(landed, 'flight')).toMatchObject({ minutes: 0, share: 1, headline: 'DEMO-101 has landed' })
    expect(guestPlace(landed, GUEST)).toEqual({ text: 'Arrival hall', room: 'arrival' })
  })

  it('lets guests share only their own position', () => {
    const s = go(seed(), ['guest', { type: 'sharePosition', guestId: GUEST, on: true }])
    expect(s.guests.find((g) => g.id === GUEST)?.sharesPosition).toBe(true)
    expect(run(s, 'guest', { type: 'sharePosition', guestId: 'PAX-002', on: true, requestId: 'x' } as Command).ok).toBe(false)
    expect(wita(s.clock)).toBe('09:00')
  })
})
