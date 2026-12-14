import { describe, expect, it } from 'vitest'
import { run, type Command } from './commands'
import { rideInfo, valetFor } from './landside'
import type { Actor, DemoState } from './model'
import { findStay, PARKING_BASE, parkingForecast, stayFee, timeFee } from './parking'
import { payable } from './payments'
import { seed } from './seed'
import { addMin, at, isBefore, wita } from './time'
import { onwardOptions, padSlots, travelAlerts } from './transport'
import { workFor } from './work'

type Body = Command extends infer C ? (C extends { requestId: string } ? Omit<C, 'requestId'> : never) : never
let n = 0
const send = (s: DemoState, actor: Actor, body: Body) => run(s, actor, { requestId: `l${++n}`, ...body } as Command)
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
const clock = (s: DemoState, time: string) => ok(s, 'system', { type: 'setClock', to: at(time) })
const gate = (s: DemoState, side: 'entry' | 'exit', plate: string, via: 'camera' | 'typed' = 'camera') => ok(s, 'dispatcher', { type: 'gateRead', side, plate, via })
const camera = (s: DemoState, side: 'entry' | 'exit') => s.devices.find((d) => d.name === `ANPR camera ${side}`)!.id
const withValet = () => {
  const s = ok(seed(), 'concierge', { type: 'quoteOrder', journeyId: 'JRN-001', codes: ['SVC-TRP', 'SVC-VLT'] })
  return ok(s, 'concierge', { type: 'confirmOrder', orderId: 'ORD-001', quoteVersion: 1 })
}

describe('parking fee', () => {
  it('charges the first hour, the next hours, the peak and the day maximum', () => {
    expect(timeFee(PARKING_BASE, at('08:00'), at('08:20'))).toMatchObject({ hours: 1, amount: 15_000 })
    expect(timeFee(PARKING_BASE, at('08:00'), at('10:05'))).toMatchObject({ hours: 3, amount: 35_000 })
    expect(timeFee(PARKING_BASE, at('10:00'), at('11:30')).amount).toBe(30_000)
    expect(timeFee(PARKING_BASE, at('10:00'), at('23:30')).amount).toBe(120_000)
    expect(timeFee(PARKING_BASE, at('10:00'), at('11:30')).formula).toContain('× 1.2')
  })
})

describe('parking gates', () => {
  it('lets a booking and a walk-in enter', () => {
    let s = gate(seed(), 'entry', 'demo-219')
    expect(s.parkingReservations.find((r) => r.id === 'PRK-901')).toMatchObject({ status: 'Occupied', anpr: 'matched', enteredAt: at('09:00') })
    s = gate(s, 'entry', 'DEMO-555', 'typed')
    expect(s.parkingReservations.at(-1)).toMatchObject({ plate: 'DEMO-555', status: 'Occupied', anpr: 'manual', walkIn: true })
    expect(no(s, 'dispatcher', { type: 'gateRead', side: 'entry', plate: 'DEMO-555', via: 'camera' })).toContain('already parked')
  })

  it('opens the exit only after payment, and once', () => {
    let s = clock(gate(seed(), 'entry', 'DEMO-555'), '10:30')
    const id = s.parkingReservations.at(-1)!.id
    expect(no(s, 'dispatcher', { type: 'parkingRelease', reservationId: id })).toContain('owes Rp25,000')
    s = gate(s, 'exit', 'DEMO-555')
    expect(s.gateLog.at(-1)?.result).toBe('Waiting for payment')
    expect(s.parkingReservations.at(-1)?.status).toBe('Occupied')
    expect(workFor(s, 'dispatcher').some((w) => w.id === `${id}-exit`)).toBe(true)
    s = clock(s, '11:40')
    expect(payable(s, id)?.total).toBe(25_000)
    s = ok(s, 'dispatcher', { type: 'pay', target: id, method: 'cash' })
    expect(s.parkingReservations.at(-1)?.status).toBe('Released')
    expect(s.gateLog.at(-1)?.result).toBe('Opened')
    expect(no(s, 'dispatcher', { type: 'pay', target: id, method: 'cash' })).toContain('already paid')
  })

  it('keeps a paid car free for 20 minutes, then charges the extra time', () => {
    let s = clock(gate(seed(), 'entry', 'DEMO-555'), '09:50')
    const id = s.parkingReservations.at(-1)!.id
    s = ok(s, 'dispatcher', { type: 'pay', target: id, method: 'qris' })
    expect(stayFee(clock(s, '10:05'), findStay(s, id)!).due).toBe(0)
    const late = clock(s, '10:30')
    expect(payable(late, id)?.total).toBe(10_000)
    expect(gate(clock(s, '10:05'), 'exit', 'DEMO-555').parkingReservations.at(-1)?.status).toBe('Released')
  })

  it('bills a car that parked without a booking and refuses an unknown plate', () => {
    let s = gate(seed(), 'exit', 'DEMO-105')
    expect(payable(s, 'PRK-P1-05')?.total).toBeGreaterThan(0)
    s = ok(s, 'dispatcher', { type: 'pay', target: 'PRK-P1-05', method: 'card' })
    expect(s.parking.find((p) => p.id === 'P1-05')?.status).toBe('available')
    expect(gate(s, 'exit', 'DEMO-999').gateLog.at(-1)?.result).toBe('Refused')
  })

  it('falls back to a typed plate when the camera is down', () => {
    const s = ok(seed(), 'system', { type: 'setDeviceStatus', deviceId: camera(seed(), 'entry'), status: 'offline' })
    expect(no(s, 'dispatcher', { type: 'gateRead', side: 'entry', plate: 'DEMO-219', via: 'camera' })).toContain('offline')
    expect(no(s, 'dispatcher', { type: 'parkingCheckIn', reservationId: 'PRK-901', anprPlate: 'DEMO-219' })).toContain('by hand')
    expect(ok(s, 'dispatcher', { type: 'parkingCheckIn', reservationId: 'PRK-901', anprPlate: 'DEMO-219', manual: true }).parkingReservations.find((r) => r.id === 'PRK-901')?.anpr).toBe('manual')
    expect(gate(s, 'entry', 'DEMO-219', 'typed').gateLog.at(-1)?.result).toBe('Opened')
  })

  it('gives a freed bay to the first car on the waitlist', () => {
    expect(no(seed(), 'dispatcher', { type: 'joinWaitlist', name: 'Guest H', plate: 'DEMO-700' })).toContain('10 bays are free')
    let s = ok(seed(), 'system', { type: 'fillParking' })
    expect(gate(s, 'entry', 'DEMO-700').gateLog.at(-1)?.reason).toContain('waitlist')
    s = ok(s, 'dispatcher', { type: 'joinWaitlist', name: 'Guest H', plate: 'DEMO-700' })
    expect(no(s, 'dispatcher', { type: 'joinWaitlist', name: 'Guest H', plate: 'DEMO-700' })).toContain('already waits')
    expect(no(s, 'dispatcher', { type: 'placeWaiting', waitingId: 'WTL-001' })).toContain('keeps its place')
    s = gate(s, 'exit', 'DEMO-106')
    s = ok(s, 'dispatcher', { type: 'pay', target: 'PRK-P1-06', method: 'cash' })
    expect(s.waitlist[0]).toMatchObject({ status: 'Placed' })
    expect(s.parking.find((p) => p.id === 'P1-06')).toMatchObject({ status: 'reserved', reservationId: s.waitlist[0]?.reservationId })
  })

  it('adds charging to the parking bill', () => {
    expect(no(seed(), 'dispatcher', { type: 'toggleCharging', slotId: 'P1-01' })).toContain('no charger')
    let s = ok(seed(), 'dispatcher', { type: 'toggleCharging', slotId: 'P1-09' })
    s = ok(clock(s, '10:00'), 'dispatcher', { type: 'toggleCharging', slotId: 'P1-09' })
    expect(stayFee(s, findStay(s, 'PRK-P1-09')!)).toMatchObject({ kwh: 22 })
    expect(payable(s, 'PRK-P1-09')?.lines[1]?.amount).toBe(55_000)
  })

  it('forecasts between 0 and the 30 bays', () => {
    const f = parkingForecast(seed())
    expect(f[0]?.cars).toBe(18)
    expect(f.every((x) => x.cars >= 0 && x.cars <= 30)).toBe(true)
  })
})

describe('valet', () => {
  it('walks the five steps and frees the bay', () => {
    let s = withValet()
    expect(valetFor(s, 'PRK-001')).toBeUndefined()
    expect(no(s, 'guest', { type: 'requestValetCar', reservationId: 'PRK-001' })).toContain('not received the keys')
    s = ok(s, 'staff', { type: 'valetStep', reservationId: 'PRK-001' })
    s = ok(s, 'staff', { type: 'valetStep', reservationId: 'PRK-001' })
    expect(valetFor(s, 'PRK-001')?.step).toBe('Parked')
    expect(s.parkingReservations.find((r) => r.id === 'PRK-001')?.status).toBe('Occupied')
    expect(no(s, 'staff', { type: 'valetStep', reservationId: 'PRK-001' })).toContain('not asked')
    expect(no(s, 'guest', { type: 'requestValetCar', reservationId: 'PRK-901' })).toContain('own car')
    s = ok(s, 'guest', { type: 'requestValetCar', reservationId: 'PRK-001' })
    expect(workFor(s, 'dispatcher')[0]?.title).toContain('DEMO-001')
    s = ok(s, 'dispatcher', { type: 'valetStep', reservationId: 'PRK-001' })
    s = ok(s, 'dispatcher', { type: 'valetStep', reservationId: 'PRK-001' })
    expect(valetFor(s, 'PRK-001')).toMatchObject({ step: 'Returned' })
    expect(valetFor(s, 'PRK-001')?.log).toHaveLength(5)
    expect(s.parkingReservations.find((r) => r.id === 'PRK-001')?.status).toBe('Released')
  })

  it('a camera check-in of a valet booking marks the car as parked, with nothing to pay', () => {
    const s = ok(withValet(), 'dispatcher', { type: 'parkingCheckIn', reservationId: 'PRK-001', anprPlate: 'DEMO-001' })
    expect(valetFor(s, 'PRK-001')?.step).toBe('Parked')
    expect(payable(clock(s, '15:00'), 'PRK-001')?.total).toBe(0)
  })
})

describe('trips', () => {
  const trip = { type: 'bookTrip', label: 'Guest H', destinationId: 'medewi', passengers: 2 } as const
  it('books each service with a fare and a free crew', () => {
    const s = ok(seed(), 'dispatcher', { ...trip, service: 'limousine', pickupAt: at('12:30') })
    expect(s.trips.at(-1)).toMatchObject({ status: 'Confirmed', vehicleId: 'VH-001', driverId: 'ST-004', destination: 'Villa, Medewi (demo)' })
    expect(s.trips.at(-1)?.fare).toBe(150_000 + 48 * 12_000)
    expect(payable(s, 'TRP-001')?.total).toBe(726_000)
    const taxi = ok(s, 'dispatcher', { ...trip, service: 'taxi', pickupAt: at('12:30') })
    expect(rideInfo(taxi, taxi.trips.at(-1)!)).toMatchObject({ vehicle: 'Partner taxi 1', plate: 'DK 7201 BEA', driver: 'Taxi driver 1', minutesAway: null })
    expect(ok(taxi, 'dispatcher', { ...trip, service: 'taxi', pickupAt: at('12:30') }).trips.at(-1)?.vehicleId).toBe('VH-202')
    expect(no(s, 'dispatcher', { ...trip, service: 'limousine', pickupAt: at('08:00') })).toContain('passed')
    expect(no(s, 'dispatcher', { ...trip, service: 'shuttle', passengers: 20, pickupAt: at('12:30') })).toContain('20 seats')
  })

  it('a helicopter needs a free pad and a weather check', () => {
    const fly = { ...trip, service: 'helicopter', passengers: 3 } as const
    expect(no(seed(), 'dispatcher', { ...fly, pickupAt: at('11:40') })).toContain('DEMO-210')
    expect(no(seed(), 'dispatcher', { ...fly, destinationId: 'negara', pickupAt: at('10:30') })).toContain('cannot land')
    let s = ok(seed(), 'dispatcher', { ...fly, pickupAt: at('10:30') })
    expect(no(s, 'dispatcher', { type: 'confirmTrip', tripId: 'TRP-001' })).toContain('Check the weather')
    expect(workFor(s, 'dispatcher').some((w) => w.id === 'TRP-001-weather')).toBe(true)
    s = ok(s, 'dispatcher', { type: 'checkHelicopter', tripId: 'TRP-001' })
    expect(ok(s, 'dispatcher', { type: 'confirmTrip', tripId: 'TRP-001' }).trips.at(-1)?.status).toBe('Scheduled')
    expect(padSlots(s).map(wita)).not.toContain('10:30')
  })

  it('changes the crew only when it is free, and cancels its own trips', () => {
    const s = ok(seed(), 'dispatcher', { ...trip, service: 'limousine', pickupAt: at('11:45') })
    expect(no(s, 'dispatcher', { type: 'changeTrip', tripId: 'TRP-001', vehicleId: 'VH-004', driverId: 'ST-004' })).toContain('TRP-905')
    expect(no(s, 'dispatcher', { type: 'changeTrip', tripId: 'TRP-001', vehicleId: 'VH-006', driverId: 'ST-018' })).toContain('expired')
    expect(no(s, 'dispatcher', { type: 'changeTrip', tripId: 'TRP-901', vehicleId: 'VH-006', driverId: 'ST-016' })).toContain('Verified')
    expect(ok(s, 'dispatcher', { type: 'changeTrip', tripId: 'TRP-001', vehicleId: 'VH-006', driverId: 'ST-004' }).trips.at(-1)?.vehicleId).toBe('VH-006')
    expect(ok(s, 'dispatcher', { type: 'cancelTrip', tripId: 'TRP-001', reason: 'Guest drives' }).trips.at(-1)?.status).toBe('Cancelled')
    expect(no(withValet(), 'dispatcher', { type: 'cancelTrip', tripId: 'TRP-001', reason: 'Guest drives' })).toContain('service order')
  })

  it('tells the guest how far the car is', () => {
    let s = ok(withValet(), 'dispatcher', { type: 'confirmTrip', tripId: 'TRP-001' })
    const ride = () => rideInfo(s, s.trips.find((t) => t.id === 'TRP-001')!)
    expect(ride().minutesAway).toBeNull()
    s = ok(clock(s, '10:05'), 'dispatcher', { type: 'advanceTrip', tripId: 'TRP-001' })
    expect(ride()).toMatchObject({ vehicle: 'Executive Van', plate: 'DK 7001 BEA', driver: 'Driver', minutesAway: 12 })
    s = clock(s, '10:12')
    expect(ride().minutesAway).toBe(5)
  })
})

describe('onward travel', () => {
  it('works out options with times in order and adds one to the itinerary', () => {
    let s = withValet()
    const options = onwardOptions(s, s.journeys[0]!)
    expect(options.map((o) => o.id)).toEqual(['car', 'shuttle', 'ferry', 'flight', 'helicopter'])
    for (const o of options) for (const [i, x] of o.steps.entries()) expect(isBefore(x.from, x.to) && (i === 0 || !isBefore(x.from, o.steps[i - 1]!.to))).toBe(true)
    s = ok(s, 'guest', { type: 'addLeg', journeyId: 'JRN-001', optionId: 'ferry' })
    expect(s.journeys[0]?.notifications.at(-1)?.text).toContain('Ferry to Java')
    expect(no(s, 'guest', { type: 'addLeg', journeyId: 'JRN-001', optionId: 'car' })).toContain('Remove it first')
    expect(no(s, 'guest', { type: 'addLeg', journeyId: 'JRN-003', optionId: 'car' })).toContain('own journey')
    expect(ok(s, 'guest', { type: 'removeLeg', legId: 'LEG-001' }).legs).toHaveLength(0)
  })

  it('a delay lowers the confidence, shows an alert and reaches the control room', () => {
    const s = ok(withValet(), 'system', { type: 'setTravelDelay', route: 'ferry', minutes: 40 })
    const ferry = (x: DemoState) => onwardOptions(x, x.journeys[0]!).find((o) => o.id === 'ferry')!
    expect(ferry(s).confidence).toBeLessThan(ferry(withValet()).confidence)
    expect(travelAlerts(s)[0]?.title).toContain('40 min late')
    expect(s.alerts.at(-1)?.title).toContain('Ferry')
  })

  it('a pickup proposal goes through the approval the trip already has', () => {
    let s = withValet()
    const pickupAt = addMin(at('10:20'), 15)
    s = ok(s, 'dispatcher', { type: 'proposePickup', tripId: 'TRP-001', pickupAt, reason: 'Ferry FRY-05' })
    expect(no(s, 'dispatcher', { type: 'proposePickup', tripId: 'TRP-001', pickupAt, reason: 'Again' })).toContain('waiting for approval')
    expect(ok(s, 'dispatcher', { type: 'approveProposal', proposalId: 'PRP-001' }).trips.find((t) => t.id === 'TRP-001')?.pickupAt).toBe(pickupAt)
    const rejected = ok(s, 'dispatcher', { type: 'rejectProposal', proposalId: 'PRP-001', reason: 'Guest wants to wait' })
    expect(rejected.trips.find((t) => t.id === 'TRP-001')).toMatchObject({ pickupAt: at('10:20'), proposedPickupAt: undefined })
  })
})
