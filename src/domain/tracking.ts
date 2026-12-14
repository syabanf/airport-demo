import { ownGuest, REQUEST_TYPES, requestOpen, TOUCHPOINTS, type ServiceRequest } from './care'
import { rideInfo, valetFor } from './landside'
import type { DemoState, Journey, Trip } from './model'
import { ROUTES, type Point } from './routes'
import type { Step } from './scenario'
import { roomOf, ROOMS, walk, type RoomId } from './terminal'
import { addMin, diffMin, isBefore, wita } from './time'
import type { Handlers, Permissions } from './tx'

/** Live positions a guest can follow. Every position comes from the clock and the recorded steps, no GPS is read. */
export interface Tracked {
  id: string
  kind: 'flight' | 'car' | 'valet' | 'officer'
  label: string
  headline: string
  detail: string
  /** Minutes until it reaches the guest, or the destination during a ride. Null while it waits. */
  minutes: number | null
  map: 'road' | 'terminal'
  route: Point[]
  /** Share of the route behind it. */
  share: number
  /** Clock time from which it moves. */
  movesAt: string
}

const LANDING: Point = { x: 0.55, y: 0.32 }
/** Jets come in over the Bali Strait, in line with the example runway. */
const INBOUND: Point = { x: -30, y: -8.1 }
const FINAL = 15
const KM_PER_MINUTE = 11
const APPROACH = 12
const ON_FOOT = 5
const BRING = 6

const share = (from: string, minutes: number, now: string) => Math.min(1, Math.max(0, diffMin(now, from) / minutes))
export const roadTo = (destination: string): Point[] => ROUTES[(Object.keys(ROUTES) as (keyof typeof ROUTES)[]).find((id) => destination.toLowerCase().includes(id)) ?? 'negara']

function trackFlight(s: DemoState, journey: Journey): Tracked | undefined {
  const flight = s.flights.find((f) => f.id === journey.flightId)
  if (!flight || flight.direction !== 'arrival') return undefined
  const left = diffMin(flight.estimatedAt, s.clock)
  return {
    id: flight.id,
    kind: 'flight',
    label: 'Flight',
    headline: left > 0 ? `${flight.displayNo} lands at ${wita(flight.estimatedAt)}` : `${flight.displayNo} has landed`,
    detail: left > 0 ? `About ${left * KM_PER_MINUTE} km away` : `On ${flight.stand}`,
    minutes: left > 0 ? left : 0,
    map: 'road',
    route: [INBOUND, LANDING],
    share: 1 - Math.min(1, Math.max(0, left / FINAL)),
    movesAt: addMin(flight.estimatedAt, -FINAL),
  }
}

function trackCar(s: DemoState, trip: Trip): Tracked {
  const ride = rideInfo(s, trip)
  const away = ride.minutesAway
  const movesAt = addMin(trip.pickupAt, -APPROACH)
  const base = { id: trip.id, kind: 'car' as const, label: 'Car', map: 'road' as const, movesAt, minutes: away, detail: `${ride.vehicle}, ${ride.plate}` }
  const toCurb = ROUTES.negara.toReversed()
  switch (trip.status) {
    case 'Dispatched':
      return { ...base, headline: `Your driver is ${away} min away`, route: toCurb, share: 1 - (away ?? APPROACH) / APPROACH }
    case 'Arrived':
      return { ...base, headline: 'Your car is at the curb', route: toCurb, share: 1 }
    case 'InProgress':
      return { ...base, headline: `${away} min to ${trip.destination}`, route: roadTo(trip.destination), share: share(trip.pickupAt, diffMin(trip.dropoffAt, trip.pickupAt), s.clock) }
    case 'Completed':
    case 'Verified':
      return { ...base, headline: `You arrived at ${trip.destination}`, route: roadTo(trip.destination), share: 1 }
    default:
      return { ...base, headline: `Your driver leaves Negara at ${wita(movesAt)}`, route: toCurb, share: 0 }
  }
}

function trackOfficer(s: DemoState, r: ServiceRequest): Tracked {
  const since = r.steps.at(-1)?.at ?? r.raisedAt
  const moving = r.status === 'OnTheWay'
  const part = moving ? share(since, ON_FOOT, s.clock) : 0
  const { name, team } = REQUEST_TYPES[r.kind]
  return {
    id: r.id,
    kind: 'officer',
    label: name,
    headline: moving ? `${r.officer} is on the way` : r.officer ? `${r.officer} gets ready` : 'We are finding an officer',
    detail: `${name} at ${r.place}`,
    minutes: moving ? Math.max(1, ON_FOOT - diffMin(s.clock, since)) : null,
    map: 'terminal',
    route: walk(team === 'staff' ? 'arrival' : 'help', roomOf(r.place)),
    share: part,
    movesAt: since,
  }
}

const valetBay = (s: DemoState, journey: Journey) => {
  const lines = s.lines.filter((l) => s.orders.some((o) => o.id === l.orderId && o.journeyId === journey.id))
  const bay = s.parkingReservations.find((p) => lines.some((l) => l.id === p.lineId))
  const ticket = bay && valetFor(s, bay.id)
  return bay && ticket && { bay, ticket, since: ticket.log.at(-1)?.at ?? s.clock }
}

function trackValet(s: DemoState, journey: Journey): Tracked | undefined {
  const own = valetBay(s, journey)
  if (!own) return undefined
  const { bay, ticket, since } = own
  const headline = { KeysReceived: 'The valet parks your car', Parked: `Your car is parked in ${bay.slotId}`, Requested: 'The valet walks to your car', Bringing: 'Your car is coming to the curb', Returned: 'You have your car back' }[ticket.step]
  const bringing = ticket.step === 'Bringing'
  return {
    id: bay.id,
    kind: 'valet',
    label: 'Valet',
    headline,
    detail: bay.plate,
    minutes: bringing ? Math.max(1, BRING - diffMin(s.clock, since)) : null,
    map: 'terminal',
    route: [ROOMS.park.door, { x: 40, y: 111 }],
    share: bringing ? share(since, BRING, s.clock) : ticket.step === 'Returned' ? 1 : 0,
    movesAt: since,
  }
}

const journeyOf = (s: DemoState, guestId: string) => s.journeys.find((j) => j.guestIds.includes(guestId))
const tripOf = (s: DemoState, journey: Journey) => s.trips.find((t) => t.journeyId === journey.id && t.status !== 'Cancelled')

export function trackedFor(s: DemoState, guestId: string): Tracked[] {
  const journey = journeyOf(s, guestId)
  if (!journey) return []
  const trip = tripOf(s, journey)
  return [
    trackFlight(s, journey),
    trip && trackCar(s, trip),
    trackValet(s, journey),
    ...s.serviceRequests.filter((r) => r.guestId === guestId && requestOpen(r)).map((r) => trackOfficer(s, r)),
  ].filter((x) => !!x)
}

/** Where the guest is, from the last door, checkpoint or ride on record. */
export function guestPlace(s: DemoState, guestId: string): { text: string; room?: RoomId } {
  const journey = journeyOf(s, guestId)
  const trip = journey && tripOf(s, journey)
  if (trip?.status === 'InProgress') return { text: `In the car to ${trip.destination}` }
  if (trip?.status === 'Completed' || trip?.status === 'Verified') return { text: `Arrived at ${trip.destination}` }
  const visit = s.reservations.find((r) => r.guestId === guestId && r.status === 'CheckedIn')
  const lounge = visit && s.lounges.find((l) => l.id === visit.loungeId)
  if (lounge) return { text: `${lounge.name}, seat ${visit.seats.join(' and ')}`, room: roomOf(lounge.name) }
  const pass = s.touchpoints.findLast((t) => t.guestId === guestId)
  if (pass) return { text: `${TOUCHPOINTS[pass.point]}, ${wita(pass.at)}`, room: { curb: 'curb', checkin: 'arrival', security: 'arrival', boarding: 'stand' }[pass.point] as RoomId }
  const flight = journey && s.flights.find((f) => f.id === journey.flightId)
  if (!flight) return { text: 'No position yet' }
  if (flight.direction === 'arrival' && isBefore(s.clock, flight.estimatedAt)) return { text: `On board ${flight.displayNo}` }
  return flight.direction === 'arrival' ? { text: 'Arrival hall', room: 'arrival' } : { text: 'Not at the airport yet' }
}

/**
 * What the driver, the valet and the officers do for this guest at this minute. The "Play" button of the tracking
 * screen runs it each demo minute, so one person can show a whole ride without switching roles.
 */
export function crewSteps(s: DemoState, guestId: string): Step[] {
  const journey = journeyOf(s, guestId)
  const trip = journey && tripOf(s, journey)
  const steps: Step[] = []
  const due = (iso: string) => !isBefore(s.clock, iso)
  if (trip && !trip.proposedPickupAt) {
    const arrived = trip.status === 'Dispatched' && rideInfo(s, trip).minutesAway === 1
    const move = { Confirmed: due(addMin(trip.pickupAt, -APPROACH)), Scheduled: due(addMin(trip.pickupAt, -APPROACH)), Dispatched: arrived, Arrived: due(trip.pickupAt), InProgress: due(trip.dropoffAt) }[trip.status as string]
    if (move) steps.push(['dispatcher', trip.status === 'Confirmed' ? { type: 'confirmTrip', tripId: trip.id } : { type: 'advanceTrip', tripId: trip.id }])
  }
  const own = journey && valetBay(s, journey)
  if (own) {
    const wait = { Requested: 1, Bringing: BRING }[own.ticket.step as string]
    if (wait && due(addMin(own.since, wait))) steps.push(['concierge', { type: 'valetStep', reservationId: own.bay.id }])
  }
  for (const r of s.serviceRequests) {
    if (r.guestId !== guestId || !requestOpen(r)) continue
    const wait = r.status === 'OnTheWay' ? ON_FOOT : 1
    if (due(addMin(r.steps.at(-1)?.at ?? r.raisedAt, wait))) steps.push([REQUEST_TYPES[r.kind].team, { type: 'advanceRequest', serviceRequestId: r.id }])
  }
  return steps
}

export type TrackingCommand = { type: 'sharePosition'; guestId: string; on: boolean }
export const trackingPermissions: Permissions<TrackingCommand> = { sharePosition: ['guest'] }
export const trackingHandlers: Handlers<TrackingCommand> = {
  sharePosition: (tx, c) => {
    ownGuest(tx, c.guestId)
    const guest = tx.get(tx.s.guests, c.guestId, 'Guest')
    guest.sharesPosition = c.on
    tx.emit('PositionSharingChanged', guest.id, `${guest.name} ${c.on ? 'shares their position with the concierge' : 'stopped sharing their position'}`)
  },
}
