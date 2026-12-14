import { flightInfo } from './airside'
import type { DemoState, ParkingReservation, ParkingSlot, ParkingTariff } from './model'
import type { BillLine } from './payments'
import { addMin, at, diffMin, isBefore, wita } from './time'
import { idr } from '@/lib/format'

/** Parking rules that only read the state: tariff, fee, who is parked where, and the forecast. */
export const PARKING_BASE: ParkingTariff = { firstHour: 15_000, nextHour: 10_000, dayMax: 120_000, peakFrom: '10:00', peakTo: '14:00', peakMultiplier: 1.2 }
export const parkingTariff = (s: DemoState): ParkingTariff => s.tariffs.find((t) => t.status === 'Active')?.parking ?? PARKING_BASE
/** Minutes a paid car has to reach the exit before more time is charged. */
const EXIT_GRACE = 20

export const EV_BAYS: readonly string[] = ['P1-09', 'P1-10', 'P3-29', 'P3-30']
export const EV = { kw: 22, perKwh: 2_500, maxKwh: 60 } as const

/** Fee for the time alone, with the sum written out. */
export function timeFee(t: ParkingTariff, from: string, until: string) {
  const hours = Math.max(1, Math.ceil(diffMin(until, from) / 60))
  const more = hours - 1
  const standard = t.firstHour + more * t.nextHour
  const peak = wita(from) >= t.peakFrom && wita(from) < t.peakTo
  const raised = peak ? Math.round(standard * t.peakMultiplier) : standard
  const amount = Math.min(t.dayMax, raised)
  const formula = [
    `${idr(t.firstHour)} first hour${more ? ` + ${more} × ${idr(t.nextHour)}` : ''} = ${idr(standard)}`,
    peak && `× ${t.peakMultiplier} for entry between ${t.peakFrom} and ${t.peakTo} = ${idr(raised)}`,
    raised > t.dayMax && `capped at the day maximum ${idr(t.dayMax)}`,
  ].filter(Boolean).join(', ')
  return { hours, amount, formula }
}

const bayNumber = (slotId: string) => Number(slotId.slice(3)) || 0
/** Cars that came before 09:00 have no gate record, so their bay number gives them a fixed entry time. */
export const entryOf = (r: ParkingReservation) => r.enteredAt ?? addMin(at('06:10'), (bayNumber(r.slotId) * 17) % 160)

/** The booking or stay on a bay. A car that parked without a booking gets a stay named after its bay. */
export function stayAt(s: DemoState, slot: ParkingSlot): ParkingReservation | undefined {
  const booked = s.parkingReservations.find((r) => r.slotId === slot.id && r.status !== 'Released')
  if (booked || slot.status !== 'occupied') return booked
  return { id: `PRK-${slot.id}`, slotId: slot.id, plate: slot.plate ?? '', status: 'Occupied', walkIn: true, anpr: 'matched' }
}
/** Finds a stay by its id, recorded or not. */
export function findStay(s: DemoState, id: string): ParkingReservation | undefined {
  const slot = s.parking.find((p) => `PRK-${p.id}` === id)
  return s.parkingReservations.find((r) => r.id === id) ?? (slot && stayAt(s, slot))
}
export const parkedCars = (s: DemoState) => s.parking.filter((p) => p.status === 'occupied').flatMap((p) => stayAt(s, p) ?? [])
/** Cars that stand at the exit barrier until someone pays. */
export const waitingAtExit = (s: DemoState) => s.parkingReservations.filter((r) => r.status === 'Occupied' && r.exitAt)

export interface StayFee {
  hours: number
  lines: BillLine[]
  amount: number
  /** What is still open after earlier payments. */
  due: number
  formula: string
  kwh: number
}
export function stayFee(s: DemoState, r: ParkingReservation): StayFee {
  const until = r.exitAt ?? r.leftAt ?? s.clock
  const time = timeFee(parkingTariff(s), entryOf(r), until)
  const minutes = r.charging ? diffMin(r.charging.to ?? until, r.charging.from) : 0
  const kwh = Math.min(EV.maxKwh, Math.round((minutes / 60) * EV.kw))
  const parking = r.lineId ? 0 : time.amount
  const lines: BillLine[] = [
    { label: r.lineId ? 'Parking, included in the valet service' : `Parking, ${time.hours} hour${time.hours > 1 ? 's' : ''} started`, qty: 1, amount: parking },
    ...(kwh ? [{ label: `EV charging, ${kwh} kWh at ${idr(EV.perKwh)}`, qty: 1, amount: kwh * EV.perKwh }] : []),
  ]
  const amount = parking + kwh * EV.perKwh
  const inGrace = !!r.paidAt && !isBefore(addMin(r.paidAt, EXIT_GRACE), until)
  return { hours: time.hours, lines, amount, kwh, due: r.status !== 'Occupied' || inGrace ? 0 : Math.max(0, amount - (r.paid ?? 0)), formula: r.lineId ? 'The valet line on the service order covers the parking time.' : time.formula }
}

export type GateSide = 'entry' | 'exit'
/** Each gate has its own camera. When it is down, staff type the plate. */
export const cameraOf = (s: DemoState, side: GateSide) => s.devices.find((d) => d.kind === 'ANPR camera' && d.location === `Car park ${side}`)
export const cameraDown = (s: DemoState, side: GateSide) => {
  const camera = cameraOf(s, side)
  return !!camera && camera.status !== 'online' && camera.status !== 'degraded'
}

const TYPICAL_STAY = 300
/** Expected cars per hour: cars leave five hours after entry, bookings arrive, and one car comes per three departing passengers. */
export function parkingForecast(s: DemoState, hours = 8) {
  const start = at(`${wita(s.clock).slice(0, 2)}:00`)
  const cars = parkedCars(s)
  const booked = s.parkingReservations.filter((r) => r.status === 'Reserved').length
  return Array.from({ length: hours + 1 }, (_, i) => {
    const time = i === 0 ? s.clock : addMin(start, i * 60)
    const staying = cars.filter((r) => i === 0 || isBefore(time, addMin(entryOf(r), TYPICAL_STAY))).length
    const departing = s.flights.filter((f) => f.direction === 'departure' && isBefore(s.clock, f.estimatedAt) && isBefore(addMin(f.estimatedAt, -60), time))
    const cameFor = departing.reduce((n, f) => n + Math.ceil(flightInfo(f).pax / 3), 0)
    return { time, cars: Math.min(s.parking.length, staying + (i === 0 ? 0 : booked + cameFor)) }
  })
}
