import { flightInfo, weatherNow } from './airside'
import { vehiclePlate } from './landside'
import type { DemoState, Journey, Trip, Vehicle } from './model'
import { TRAFFIC } from './samples'
import { addMin, at, diffMin, isBefore, overlaps, wita } from './time'
import { idr } from '@/lib/format'

/** Road, ferry and helicopter rules that only read the state: fares, conflicts, live ETA and onward options. */
export type TripService = 'limousine' | 'shuttle' | 'taxi' | 'helicopter'
export const SERVICES: Record<TripService, { name: string; kinds: readonly Vehicle['kind'][]; base: number; perMinute: number; perPassenger: number }> = {
  limousine: { name: 'Limousine', kinds: ['Executive Sedan', 'Executive Van'], base: 150_000, perMinute: 12_000, perPassenger: 0 },
  shuttle: { name: 'Hotel shuttle', kinds: ['Shuttle'], base: 0, perMinute: 0, perPassenger: 75_000 },
  taxi: { name: 'Taxi', kinds: ['Taxi'], base: 25_000, perMinute: 5_000, perPassenger: 0 },
  helicopter: { name: 'Helicopter', kinds: ['Helicopter (partner)'], base: 9_000_000, perMinute: 350_000, perPassenger: 0 },
}
export const SERVICE_IDS = Object.keys(SERVICES) as TripService[]
export const serviceOf = (kind?: Vehicle['kind']) => SERVICE_IDS.find((id) => kind && SERVICES[id].kinds.includes(kind)) ?? 'limousine'
export const isHelicopter = (s: DemoState, t: Pick<Trip, 'vehicleId'>) => s.vehicles.find((v) => v.id === t.vehicleId)?.kind === 'Helicopter (partner)'

export interface Destination {
  id: string
  name: string
  /** Road minutes in free traffic. */
  minutes: number
  /** Flight minutes, where the partner may land. */
  flight?: number
}
export const DESTINATIONS: readonly Destination[] = [
  { id: 'negara', name: 'Partner hotel, Negara', minutes: 20 },
  { id: 'medewi', name: 'Villa, Medewi (demo)', minutes: 40, flight: 10 },
  { id: 'gilimanuk', name: 'Gilimanuk ferry port', minutes: 50 },
  { id: 'ngurah-rai', name: 'Ngurah Rai airport', minutes: 170, flight: 25 },
]
export const destination = (id: string) => DESTINATIONS.find((d) => d.id === id) as Destination

const trafficAt = (when: string) => {
  const hour = Number(wita(when).slice(0, 2))
  const last = TRAFFIC.hours.length - 1
  return TRAFFIC.minutes[Math.min(last, Math.max(0, hour - Number(TRAFFIC.hours[0])))] ?? TRAFFIC.free
}
/** Negara town to the curb, with today's delay on top of the forecast. */
export const accessMinutes = (s: DemoState, when: string) => trafficAt(when) + s.travel.roadDelay
/** Free-flow minutes plus what the access road adds at that hour. */
export const driveMinutes = (s: DemoState, d: Destination, when: string) => d.minutes + accessMinutes(s, when) - TRAFFIC.free

export function fareFor(service: TripService, minutes: number, passengers: number) {
  const f = SERVICES[service]
  const amount = f.base + f.perMinute * minutes + f.perPassenger * passengers
  const formula = f.perPassenger ? `${passengers} × ${idr(f.perPassenger)} per seat` : `${idr(f.base)} + ${minutes} min × ${idr(f.perMinute)}`
  return { amount, formula }
}

const OVER: readonly Trip['status'][] = ['Cancelled', 'Completed', 'Verified']
type Slot = Pick<Trip, 'vehicleId' | 'driverId' | 'pickupAt' | 'dropoffAt'>
/** Why a car or driver cannot take a trip. One message per side, none when both are free. */
export function tripClash(s: DemoState, slot: Slot, except?: string): { vehicleId?: string; driverId?: string } {
  const busy = (key: 'vehicleId' | 'driverId') => s.trips.find((t) => t.id !== except && t[key] === slot[key] && !OVER.includes(t.status) && overlaps(t.pickupAt, t.dropoffAt, slot.pickupAt, slot.dropoffAt))
  const on = (t?: Trip) => t && `Already on ${t.id}, ${wita(t.pickupAt)}–${wita(t.dropoffAt)}`
  const driver = s.staff.find((x) => x.id === slot.driverId)
  const driverProblem = driver && (Date.parse(driver.certificationValidUntil) < Date.parse(slot.pickupAt)
    ? `Certificate expired on ${driver.certificationValidUntil}`
    : isBefore(slot.pickupAt, driver.shiftStart) || isBefore(driver.shiftEnd, slot.dropoffAt)
      ? `Works ${wita(driver.shiftStart)}–${wita(driver.shiftEnd)} only`
      : undefined)
  return { vehicleId: on(busy('vehicleId')), driverId: driverProblem ?? on(busy('driverId')) }
}

const PAD_GAP = 20
/** The helicopter movement that holds the pad around a time. One movement keeps it for 20 minutes on each side. */
export function padConflict(s: DemoState, when: string, except?: string): string | undefined {
  const near = (iso: string) => Math.abs(diffMin(iso, when)) < PAD_GAP
  const flight = s.flights.find((f) => f.stand === 'Helipad' && near(f.estimatedAt))
  const trip = s.trips.find((t) => t.id !== except && !OVER.includes(t.status) && isHelicopter(s, t) && near(t.pickupAt))
  const holder = flight ? `${flight.displayNo} at ${wita(flight.estimatedAt)}` : trip && `${trip.id} at ${wita(trip.pickupAt)}`
  return holder && `The helipad is held for ${holder}`
}
export const PAD_HOURS = { from: '07:00', to: '17:30' } as const
/** Free pad times for the rest of the day, every 15 minutes. */
export const padSlots = (s: DemoState) => {
  const out: string[] = []
  for (let t = at(PAD_HOURS.from); !isBefore(at(PAD_HOURS.to), t); t = addMin(t, 15)) if (isBefore(s.clock, t) && !padConflict(s, t)) out.push(t)
  return out
}

const APPROACH = 12
export interface RideInfo {
  vehicle: string
  plate: string
  driver: string
  /** Minutes to the curb while the car comes, minutes to the drop-off during the ride. Null when it is not moving for this guest. */
  minutesAway: number | null
}
/** What a guest sees about the car: which one, who drives and how far away it is. */
export function rideInfo(s: DemoState, trip: Trip): RideInfo {
  const vehicle = s.vehicles.find((v) => v.id === trip.vehicleId)
  const left = s.events.findLast((e) => e.entityId === trip.id && e.type === 'TripDispatched')?.occurredAt ?? s.clock
  const away = { Dispatched: Math.max(1, APPROACH - diffMin(s.clock, left)), Arrived: 0, InProgress: Math.max(0, diffMin(trip.dropoffAt, s.clock)) }[trip.status as string]
  return {
    vehicle: vehicle?.name ?? trip.vehicleId,
    plate: vehicle?.kind === 'Helicopter (partner)' ? 'PK-DH1' : vehiclePlate({ id: trip.vehicleId }),
    driver: s.staff.find((x) => x.id === trip.driverId)?.name ?? trip.driverId,
    minutesAway: away ?? null,
  }
}

// ---------------------------------------------------------------- onward travel

export interface Sailing {
  id: string
  departAt: string
  arriveAt: string
  delay: number
}
/** Demo timetable Gilimanuk to Ketapang: a boat every 45 minutes, one hour across. */
export const sailings = (s: DemoState): Sailing[] =>
  Array.from({ length: 16 }, (_, i) => {
    const planned = addMin(at('09:15'), i * 45)
    const delay = s.travel.ferryDelay
    return { id: `FRY-${String(i + 1).padStart(2, '0')}`, departAt: addMin(planned, delay), arriveAt: addMin(planned, delay + 60), delay }
  })

export type LegMode = 'car' | 'shuttle' | 'ferry' | 'flight' | 'helicopter'
export interface OnwardStep {
  mode: LegMode
  text: string
  from: string
  to: string
}
export interface OnwardOption {
  id: string
  mode: LegMode
  title: string
  steps: OnwardStep[]
  fare: number
  /** Chance to make every connection, from the waiting time and today's delays. A rule, no trained model. */
  confidence: number
  note: string
  /** The pickup that wastes the least time and still makes the connection. */
  pickupAt?: string
}
/** The next multiple of `every` minutes on the clock, at or after `when`. */
const nextEvery = (when: string, every: number) => addMin(when, (every - (diffMin(when, at('00:00')) % every)) % every)
const sure = (slack: number, delay: number) => Math.round(Math.min(96, Math.max(40, 80 + slack / 2 - delay)))

/** Ways to travel on after landing, worked out from the flight, the traffic and the ferry. */
export function onwardOptions(s: DemoState, journey: Journey): OnwardOption[] {
  const flight = s.flights.find((f) => f.id === journey.flightId)
  if (!flight) return []
  const trip = s.trips.find((t) => t.journeyId === journey.id && t.status !== 'Cancelled')
  const ready = trip?.pickupAt ?? addMin(flight.estimatedAt, 20)
  const pax = Math.max(1, journey.guestIds.length || flightInfo(flight).pax)
  const { roadDelay, ferryDelay } = s.travel
  const drive = (id: string) => ({ to: destination(id), minutes: driveMinutes(s, destination(id), ready) })
  const [villa, hotel, port, hub] = [drive('medewi'), drive('negara'), drive('gilimanuk'), drive('ngurah-rai')]
  const car = (text: string, minutes: number): OnwardStep => ({ mode: 'car', text, from: ready, to: addMin(ready, minutes) })

  const bus = nextEvery(addMin(ready, 5), 30)
  const atPort = addMin(ready, port.minutes)
  const boat = sailings(s).find((f) => !isBefore(f.departAt, addMin(atPort, 15)))
  const atHub = addMin(ready, hub.minutes)
  const plane = nextEvery(addMin(atHub, 90), 60)
  const pad = padSlots(s).find((t) => !isBefore(t, ready))
  const weather = weatherNow(s)
  const heliPlane = pad && nextEvery(addMin(pad, 25 + 75), 60)
  const onFlight = (from: string): OnwardStep => ({ mode: 'flight', text: 'Scheduled flight to Jakarta (demo)', from, to: addMin(from, 110) })

  const options: (OnwardOption | undefined)[] = [
    { id: 'car', mode: 'car', title: `Car to ${villa.to.name}`, steps: [car(`Limousine to ${villa.to.name}`, villa.minutes)], fare: fareFor('limousine', villa.minutes, pax).amount, confidence: sure(30, roadDelay), note: 'Door to door, no connection to miss.', pickupAt: addMin(flight.estimatedAt, 20) },
    { id: 'shuttle', mode: 'shuttle', title: `Shuttle to ${hotel.to.name}`, steps: [{ mode: 'shuttle', text: `Hotel shuttle to ${hotel.to.name}`, from: bus, to: addMin(bus, hotel.minutes) }], fare: fareFor('shuttle', hotel.minutes, pax).amount, confidence: sure(diffMin(bus, ready), roadDelay), note: 'Leaves on the hour and half hour.' },
    boat && { id: 'ferry', mode: 'ferry', title: 'Ferry to Java', steps: [car(`Limousine to ${port.to.name}`, port.minutes), { mode: 'ferry', text: `${boat.id} to Ketapang`, from: boat.departAt, to: boat.arriveAt }], fare: fareFor('limousine', port.minutes, pax).amount + pax * 12_000, confidence: sure(diffMin(boat.departAt, atPort) - 25, roadDelay + ferryDelay), note: `${diffMin(boat.departAt, atPort)} min at the port before ${boat.id}.${ferryDelay ? ` Boats run ${ferryDelay} min late.` : ''}`, pickupAt: addMin(boat.departAt, -port.minutes - 15) },
    { id: 'flight', mode: 'flight', title: 'Car and flight to Jakarta', steps: [car(`Limousine to ${hub.to.name}`, hub.minutes), onFlight(plane)], fare: fareFor('limousine', hub.minutes, pax).amount + pax * 1_250_000, confidence: sure(diffMin(plane, atHub) - 100, roadDelay), note: `${diffMin(plane, atHub)} min at the airport before departure.`, pickupAt: addMin(plane, -hub.minutes - 90) },
    pad && heliPlane && weather.tone !== 'danger' ? { id: 'helicopter', mode: 'helicopter', title: 'Helicopter and flight to Jakarta', steps: [{ mode: 'helicopter', text: `Helicopter to ${hub.to.name}`, from: pad, to: addMin(pad, 25) }, onFlight(heliPlane)], fare: fareFor('helicopter', 25, pax).amount + pax * 1_250_000, confidence: sure(diffMin(heliPlane, pad) - 100, weather.tone === 'warning' ? 25 : 0), note: `Pad free at ${wita(pad)}. Weather now: ${weather.label.toLowerCase()}.` } : undefined,
  ]
  return options.filter((o) => !!o)
}

export interface TravelAlert {
  id: string
  title: string
  detail: string
  tone: 'info' | 'warning'
}
/** What slows guests down today: road, ferry, feeds that stopped and the busiest hour ahead. */
export function travelAlerts(s: DemoState): TravelAlert[] {
  const { roadDelay, ferryDelay } = s.travel
  const ahead = TRAFFIC.hours.map((hour, i) => ({ hour, minutes: TRAFFIC.minutes[i] ?? 0 })).filter((x) => !isBefore(at(`${x.hour}:59`), s.clock))
  const peak = ahead.toSorted((a, b) => b.minutes - a.minutes)[0]
  const silent = s.feeds.filter((f) => (f.id === 'traffic' || f.id === 'ferry') && (f.status === 'offline' || f.status === 'stale'))
  return [
    ...(roadDelay ? [{ id: 'road', title: `Access road ${roadDelay} min slower`, detail: `Negara to the curb takes ${accessMinutes(s, s.clock)} min now. New pickups and options include it.`, tone: 'warning' as const }] : []),
    ...(ferryDelay ? [{ id: 'ferry', title: `Ferries run ${ferryDelay} min late`, detail: `Next boat leaves at ${wita(sailings(s).find((f) => isBefore(s.clock, f.departAt))?.departAt ?? s.clock)}.`, tone: 'warning' as const }] : []),
    ...silent.map((f) => ({ id: f.id, title: `${f.name} feed is ${f.status}`, detail: `Last data ${wita(f.updatedAt)}. Call the partner before you promise a time.`, tone: 'warning' as const })),
    ...(peak ? [{ id: 'peak', title: `Busiest road hour ahead: ${peak.hour}:00`, detail: `Forecast ${peak.minutes} min from Negara to the curb, ${peak.minutes - TRAFFIC.free} min above free flow.`, tone: 'info' as const }] : []),
  ]
}
