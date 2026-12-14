import { weatherNow } from './airside'
import type { DemoState, ParkingReservation, RoleId, Trip, Vehicle } from './model'
import { cameraDown, EV_BAYS, findStay, stayAt, stayFee, waitingAtExit, type GateSide } from './parking'
import type { Payable } from './payments'
import { addMin, at, isBefore, wita } from './time'
import { destination, driveMinutes, fareFor, isHelicopter, onwardOptions, PAD_HOURS, padConflict, SERVICES, tripClash, type TripService } from './transport'
import { fail, raiseAlert, type Handlers, type Permissions, type Tx } from './tx'
import type { WorkItem } from './work'
import { deviceDown } from './devices'
import { idr } from '@/lib/format'

export { rideInfo, type RideInfo } from './transport'

/** M7 landside: parking gates and fees, waitlist, valet, trips, onward travel. The reading rules sit in `parking.ts` and `transport.ts`. */
export type ValetStep = 'KeysReceived' | 'Parked' | 'Requested' | 'Bringing' | 'Returned'
export interface ValetTicket {
  id: string
  reservationId: string
  step: ValetStep
  log: { at: string; text: string }[]
}
export interface GateRead {
  id: string
  at: string
  side: GateSide
  plate: string
  via: 'camera' | 'typed'
  result: 'Opened' | 'Waiting for payment' | 'Refused'
  reason: string
  reservationId?: string
}
export interface WaitingCar {
  id: string
  name: string
  plate: string
  since: string
  status: 'Waiting' | 'Placed' | 'Left'
  reservationId?: string
}
/** One onward option a guest keeps. The times stay as they were when it was added. */
export interface Leg {
  id: string
  journeyId: string
  optionId: string
  title: string
  departAt: string
  arriveAt: string
  fare: number
  addedAt: string
}
export interface LandsideState {
  valets: ValetTicket[]
  gateLog: GateRead[]
  waitlist: WaitingCar[]
  legs: Leg[]
  /** Minutes added to the road and the ferry today. */
  travel: { roadDelay: number; ferryDelay: number }
}
export interface TripInput {
  service: TripService
  destinationId: string
  label: string
  pickupAt: string
  passengers: number
  journeyId?: string
  /** Left out: the first free one. */
  vehicleId?: string
  driverId?: string
}
export type LandsideCommand =
  | { type: 'gateRead'; side: GateSide; plate: string; via: GateRead['via'] }
  | { type: 'toggleCharging'; slotId: string }
  | { type: 'joinWaitlist'; name: string; plate: string }
  | { type: 'leaveWaitlist'; waitingId: string }
  | { type: 'placeWaiting'; waitingId: string }
  | { type: 'fillParking' }
  | { type: 'valetStep'; reservationId: string }
  | { type: 'requestValetCar'; reservationId: string }
  | ({ type: 'bookTrip' } & TripInput)
  | { type: 'changeTrip'; tripId: string; vehicleId: string; driverId: string }
  | { type: 'cancelTrip'; tripId: string; reason: string }
  | { type: 'checkHelicopter'; tripId: string }
  | { type: 'proposePickup'; tripId: string; pickupAt: string; reason: string }
  | { type: 'addLeg'; journeyId: string; optionId: string }
  | { type: 'removeLeg'; legId: string }
  | { type: 'setTravelDelay'; route: 'road' | 'ferry'; minutes: number }

export const landsidePermissions: Permissions<LandsideCommand> = {
  gateRead: ['dispatcher', 'concierge'],
  toggleCharging: ['dispatcher', 'concierge'],
  joinWaitlist: ['dispatcher', 'concierge'],
  leaveWaitlist: ['dispatcher', 'concierge'],
  placeWaiting: ['dispatcher', 'concierge'],
  fillParking: ['system'],
  valetStep: ['dispatcher', 'concierge', 'staff'],
  requestValetCar: ['concierge', 'guest'],
  bookTrip: ['dispatcher', 'concierge'],
  changeTrip: ['dispatcher'],
  cancelTrip: ['dispatcher'],
  checkHelicopter: ['dispatcher'],
  proposePickup: ['dispatcher'],
  addLeg: ['dispatcher', 'concierge', 'guest'],
  removeLeg: ['dispatcher', 'concierge', 'guest'],
  setTravelDelay: ['system'],
}

export const seedLandside = (): LandsideState => ({
  valets: [],
  gateLog: [
    { id: 'GTE-901', at: at('08:12'), side: 'entry', plate: 'DEMO-112', via: 'camera', result: 'Opened', reason: 'Booking found, bay P2-12', reservationId: 'PRK-908' },
    { id: 'GTE-902', at: at('08:31'), side: 'exit', plate: 'DEMO-325', via: 'camera', result: 'Opened', reason: 'Fee paid at the pay station', reservationId: 'PRK-911' },
    { id: 'GTE-903', at: at('08:47'), side: 'exit', plate: 'DEMO-322', via: 'typed', result: 'Opened', reason: 'Plate typed by the desk, fee paid', reservationId: 'PRK-910' },
  ],
  waitlist: [],
  legs: [],
  travel: { roadDelay: 0, ferryDelay: 0 },
})

/** Number plate guests look for at the curb. */
export const vehiclePlate = (v: Pick<Vehicle, 'id'>) => `DK ${7000 + (Number(v.id.replace(/\D/g, '')) || 0)} BEA`

// ---------------------------------------------------------------- ownership

const GUEST = { id: 'PAX-001', journeyId: 'JRN-001', accountId: 'ACC-001' } as const
const journeyOfLine = (s: DemoState, lineId?: string) => s.orders.find((o) => o.id === s.lines.find((l) => l.id === lineId)?.orderId)?.journeyId
/** Bays the guest persona may use and pay for. */
const ownBay = (s: DemoState, r: ParkingReservation) => r.guestId === GUEST.id || (!!r.lineId && journeyOfLine(s, r.lineId) === GUEST.journeyId)
const tellGuest = (s: DemoState, r: ParkingReservation, text: string) =>
  s.journeys.find((j) => j.id === (r.guestId === GUEST.id ? GUEST.journeyId : journeyOfLine(s, r.lineId)))?.notifications.push({ at: s.clock, text })

// ---------------------------------------------------------------- bays

/** Writes a stay to the list the first time something happens to a car that parked without a booking. */
function recordStay(tx: Tx, id: string): ParkingReservation {
  const { s } = tx
  const stay = findStay(s, id) ?? fail('not-found', `Parking stay ${id} does not exist`)
  if (s.parkingReservations.includes(stay)) return stay
  s.parkingReservations.push(stay)
  tx.get(s.parking, stay.slotId, 'Bay').reservationId = stay.id
  return stay
}

const platesIn = (s: DemoState) => s.parking.flatMap((p) => stayAt(s, p)?.plate ?? [])

/** Holds a free bay for a plate: the picked one, or the first. */
export function reserveBay(tx: Tx, c: { plate: string; slotId?: string }): ParkingReservation {
  const { s } = tx
  const plate = c.plate.trim().toUpperCase()
  if (!plate) fail('invalid', 'Enter a plate')
  if (platesIn(s).includes(plate)) fail('conflict', `${plate} already has a bay`)
  const slot = c.slotId ? tx.get(s.parking, c.slotId, 'Bay') : (s.parking.find((p) => p.status === 'available') ?? fail('capacity', 'Parking is full. Add the car to the waitlist.'))
  if (slot.status !== 'available') fail('conflict', `${slot.id} is ${slot.status}. Pick a free bay.`)
  const r: ParkingReservation = { id: tx.id('PRK'), slotId: slot.id, plate, status: 'Reserved', guestId: tx.actor === 'guest' ? GUEST.id : undefined }
  s.parkingReservations.push(r)
  Object.assign(slot, { status: 'reserved', reservationId: r.id })
  tx.emit('ParkingReserved', r.id, `${slot.id} reserved for ${plate}`)
  return r
}

function park(tx: Tx, r: ParkingReservation, anpr: 'matched' | 'manual') {
  Object.assign(tx.get(tx.s.parking, r.slotId, 'Bay'), { status: 'occupied', plate: r.plate })
  Object.assign(r, { status: 'Occupied', anpr, enteredAt: tx.s.clock })
  tx.emit('ParkingCheckedIn', r.id, `${r.plate} checked in to ${r.slotId} (${anpr === 'matched' ? 'ANPR match, simulated' : 'manual verification'})`)
  if (r.lineId) valetTicket(tx, r, 'Parked')
}

export function checkInCar(tx: Tx, c: { reservationId: string; anprPlate: string; manual?: boolean }) {
  const r = tx.get(tx.s.parkingReservations, c.reservationId, 'Parking reservation')
  if (r.status !== 'Reserved') fail('conflict', `${r.id} is ${r.status}`)
  if (!c.manual && cameraDown(tx.s, 'entry')) fail('conflict', 'The entry camera is offline. Compare the plate by hand and confirm it.')
  const match = c.anprPlate.trim().toUpperCase() === r.plate
  if (!match && !c.manual) fail('conflict', `ANPR read ${c.anprPlate}, reservation is ${r.plate}. Verify the plate by hand to continue.`)
  park(tx, r, match && !c.manual ? 'matched' : 'manual')
}

/** Gives the bay back, closes the valet ticket and offers the bay to the first car on the waitlist. */
function freeBay(tx: Tx, r: ParkingReservation) {
  const { s } = tx
  Object.assign(tx.get(s.parking, r.slotId, 'Bay'), { status: 'available', reservationId: undefined, plate: undefined })
  if (r.charging && !r.charging.to) r.charging.to = s.clock
  Object.assign(r, { status: 'Released', leftAt: s.clock })
  const ticket = valetFor(s, r.id)
  if (ticket && ticket.step !== 'Returned') note(tx, ticket, 'Returned')
  tx.emit('ParkingReleased', r.id, `${r.slotId} released`)
  const next = s.waitlist.find((w) => w.status === 'Waiting')
  if (next) place(tx, next)
}

export function releaseStay(tx: Tx, id: string) {
  const r = recordStay(tx, id)
  if (r.status === 'Released') return
  const { due } = stayFee(tx.s, r)
  if (due > 0) fail('conflict', `${r.plate} still owes ${idr(due)}. Read the plate at the exit gate and take the payment.`)
  freeBay(tx, r)
}

function place(tx: Tx, w: WaitingCar) {
  const r = reserveBay(tx, { plate: w.plate })
  Object.assign(w, { status: 'Placed', reservationId: r.id })
  tx.emit('WaitlistPlaced', r.id, `${w.name} (${w.plate}) gets ${r.slotId} from the waitlist`, { roles: ['dispatcher', 'concierge'], title: `${w.plate} has a bay: ${r.slotId}`, to: `/mobility/parking?bay=${r.slotId}` })
}

export function parkingPayable(s: DemoState, id: string): Payable | undefined {
  const r = findStay(s, id)
  if (!r) return undefined
  const fee = stayFee(s, r)
  const paid = r.paid ?? 0
  return {
    title: `Parking ${r.slotId}, ${r.plate}`,
    lines: [...fee.lines, ...(paid && fee.due ? [{ label: 'Paid earlier', qty: 1, amount: -paid }] : [])],
    tax: 0,
    total: fee.due,
    accountId: r.guestId ? s.guests.find((g) => g.id === r.guestId)?.accountId : undefined,
    guestMayPay: ownBay(s, r),
    settle: (tx, receipt) => {
      const stay = recordStay(tx, id)
      Object.assign(stay, { paid: (stay.paid ?? 0) + receipt.amount, paidAt: tx.s.clock, receiptId: receipt.id })
      if (stay.exitAt) openExit(tx, stay, 'Fee paid, barrier opened')
    },
  }
}

// ---------------------------------------------------------------- gates

function logRead(tx: Tx, read: Omit<GateRead, 'id' | 'at'>) {
  tx.s.gateLog.push({ id: tx.id('GTE'), at: tx.s.clock, ...read })
  tx.message = `${read.plate}: ${read.reason}`
}

function openExit(tx: Tx, r: ParkingReservation, reason: string) {
  freeBay(tx, r)
  logRead(tx, { side: 'exit', plate: r.plate, via: 'camera', result: 'Opened', reason, reservationId: r.id })
}

function enter(tx: Tx, plate: string, via: GateRead['via']) {
  const { s } = tx
  const parked = s.parking.find((p) => p.status === 'occupied' && stayAt(s, p)?.plate === plate)
  if (parked) fail('conflict', `${plate} is already parked in ${parked.id}`)
  const booked = s.parkingReservations.find((r) => r.plate === plate && r.status === 'Reserved')
  if (!booked && !s.parking.some((p) => p.status === 'available')) {
    logRead(tx, { side: 'entry', plate, via, result: 'Refused', reason: 'Parking is full. Offer the waitlist.' })
    return
  }
  const r = booked ?? Object.assign(reserveBay(tx, { plate }), { walkIn: true })
  park(tx, r, via === 'camera' ? 'matched' : 'manual')
  logRead(tx, { side: 'entry', plate, via, result: 'Opened', reason: `${booked ? 'Booking found' : 'Walk-in'}, bay ${r.slotId}`, reservationId: r.id })
}

function leave(tx: Tx, plate: string, via: GateRead['via']) {
  const { s } = tx
  const slot = s.parking.find((p) => p.status === 'occupied' && stayAt(s, p)?.plate === plate)
  const found = slot && stayAt(s, slot)
  if (!found) {
    logRead(tx, { side: 'exit', plate, via, result: 'Refused', reason: 'No parked car has this plate. Check it by hand.' })
    return
  }
  const r = recordStay(tx, found.id)
  const { due } = stayFee(s, r)
  if (due === 0) {
    openExit(tx, r, r.lineId ? 'Covered by the service order, barrier opened' : 'Fee already paid, barrier opened')
    return
  }
  r.exitAt ??= s.clock
  tx.emit('ParkingExitRead', r.id, `${plate} waits at the exit, ${idr(due)} to pay`)
  logRead(tx, { side: 'exit', plate, via, result: 'Waiting for payment', reason: `${idr(due)} to pay before the barrier opens`, reservationId: r.id })
}

// ---------------------------------------------------------------- valet

const VALET: readonly ValetStep[] = ['KeysReceived', 'Parked', 'Requested', 'Bringing', 'Returned']
const VALET_TEXT: Record<ValetStep, string> = {
  KeysReceived: 'Keys received at the curb',
  Parked: 'Car parked',
  Requested: 'Guest asked for the car',
  Bringing: 'Driver is bringing the car to the curb',
  Returned: 'Keys handed back, car left',
}
export const VALET_STEPS = VALET.map((step) => ({ step, text: VALET_TEXT[step] }))
export const valetFor = (s: DemoState, reservationId: string) => s.valets.find((v) => v.reservationId === reservationId)

function note(tx: Tx, ticket: ValetTicket, step: ValetStep) {
  ticket.step = step
  ticket.log.push({ at: tx.s.clock, text: VALET_TEXT[step] })
}
/** Opens the ticket when needed and moves it up to `step`. */
function valetTicket(tx: Tx, r: ParkingReservation, step: 'KeysReceived' | 'Parked') {
  let ticket = valetFor(tx.s, r.id)
  if (!ticket) {
    ticket = { id: tx.id('VLT'), reservationId: r.id, step: 'KeysReceived', log: [] }
    tx.s.valets.push(ticket)
    note(tx, ticket, 'KeysReceived')
  }
  if (step === 'Parked' && ticket.step === 'KeysReceived') note(tx, ticket, 'Parked')
}

// ---------------------------------------------------------------- trips

/** Why a confirmed trip cannot be scheduled yet, besides a busy car. */
export const tripBlocker = (s: DemoState, t: Trip) => (isHelicopter(s, t) && !t.weather?.go ? `Check the weather for ${t.id} first` : undefined)
const editable = (t: Trip) => t.status === 'Confirmed' || t.status === 'Scheduled'

/** Partner taxis join the vehicle list the first time one is booked. */
function nextTaxi(tx: Tx, slot: { pickupAt: string; dropoffAt: string }): { vehicleId: string; driverId: string } {
  const { s } = tx
  const driverOf = (id: string) => `Taxi driver ${Number(id.slice(3)) - 200}`
  const free = s.vehicles.find((v) => v.kind === 'Taxi' && !tripClash(s, { ...slot, vehicleId: v.id, driverId: driverOf(v.id) }).vehicleId)
  if (free) return { vehicleId: free.id, driverId: driverOf(free.id) }
  const n = 201 + s.vehicles.filter((v) => v.kind === 'Taxi').length
  s.vehicles.push({ id: `VH-${n}`, name: `Partner taxi ${n - 200}`, kind: 'Taxi', seats: 4, status: 'available' })
  return { vehicleId: `VH-${n}`, driverId: driverOf(`VH-${n}`) }
}

/** The picked car and driver, or the first free ones. Refuses with the reason. */
function crewFor(tx: Tx, c: TripInput, slot: { pickupAt: string; dropoffAt: string }) {
  const { s } = tx
  if (c.service === 'taxi') return nextTaxi(tx, slot)
  const fits = s.vehicles.filter((v) => SERVICES[c.service].kinds.includes(v.kind) && v.seats >= c.passengers)
  if (fits.length === 0) fail('capacity', `No ${SERVICES[c.service].name.toLowerCase()} has ${c.passengers} seats`)
  const clash = (vehicleId: string, driverId: string) => tripClash(s, { ...slot, vehicleId, driverId })
  const vehicleId = c.vehicleId ?? fits.find((v) => !clash(v.id, '').vehicleId)?.id ?? fail('conflict', `Every ${SERVICES[c.service].name.toLowerCase()} is booked from ${wita(slot.pickupAt)} to ${wita(slot.dropoffAt)}`)
  if (!fits.some((v) => v.id === vehicleId)) fail('invalid', `${vehicleId} does not fit ${c.passengers} passengers as ${SERVICES[c.service].name.toLowerCase()}`)
  const driverId = c.service === 'helicopter' ? 'Partner pilot' : (c.driverId ?? s.staff.find((x) => x.role === 'Driver' && !clash('', x.id).driverId)?.id ?? fail('conflict', 'No driver is free in this window'))
  const problem = clash(vehicleId, driverId)
  if (problem.vehicleId || problem.driverId) fail('conflict', `${problem.vehicleId ? vehicleId : driverId}: ${problem.vehicleId ?? problem.driverId}`)
  return { vehicleId, driverId }
}

export function tripPayable(s: DemoState, id: string): Payable | undefined {
  const t = s.trips.find((x) => x.id === id)
  if (!t?.fare) return undefined
  const journey = s.journeys.find((j) => j.id === t.journeyId)
  return { title: `${t.label}, ${t.destination}`, lines: [{ label: `Fare for ${t.passengers} passenger${t.passengers === 1 ? '' : 's'}`, qty: 1, amount: t.fare }], tax: 0, total: t.receiptId || t.status === 'Cancelled' ? 0 : t.fare, accountId: journey?.accountId, guestMayPay: t.journeyId === GUEST.journeyId, settle: (_, receipt) => void (t.receiptId = receipt.id) }
}

// ---------------------------------------------------------------- commands

export const landsideHandlers: Handlers<LandsideCommand> = {
  gateRead: (tx, c) => {
    const plate = c.plate.trim().toUpperCase()
    if (!plate) fail('invalid', 'Enter a plate')
    if (c.via === 'camera' && cameraDown(tx.s, c.side)) fail('conflict', `The ${c.side} camera is offline. Type the plate by hand.`)
    if (c.side === 'entry') enter(tx, plate, c.via)
    else leave(tx, plate, c.via)
  },
  toggleCharging: (tx, c) => {
    const { s } = tx
    const slot = tx.get(s.parking, c.slotId, 'Bay')
    if (!EV_BAYS.includes(slot.id)) fail('invalid', `${slot.id} has no charger. Use ${EV_BAYS.join(', ')}.`)
    const found = stayAt(s, slot)
    if (!found || found.status !== 'Occupied') fail('conflict', `No car stands in ${slot.id}`)
    const r = recordStay(tx, found!.id)
    if (r.charging && !r.charging.to) {
      r.charging.to = s.clock
      tx.emit('ChargingStopped', r.id, `${r.plate} charged ${stayFee(s, r).kwh} kWh in ${slot.id}`)
      return
    }
    if (r.charging) fail('conflict', `${r.plate} already charged in this stay`)
    if (deviceDown(s, 'EV charger')) fail('conflict', 'The EV charger is offline. The engineer can restart it on the devices page.')
    r.charging = { from: s.clock }
    tx.emit('ChargingStarted', r.id, `${r.plate} charges in ${slot.id}`)
  },
  joinWaitlist: (tx, c) => {
    const { s } = tx
    const plate = c.plate.trim().toUpperCase()
    if (!plate || !c.name.trim()) fail('invalid', 'Enter a name and a plate')
    const free = s.parking.filter((p) => p.status === 'available').length
    if (free) fail('conflict', `${free} bays are free. Reserve one now.`)
    if (s.waitlist.some((w) => w.plate === plate && w.status === 'Waiting') || platesIn(s).includes(plate)) fail('conflict', `${plate} already waits or has a bay`)
    const id = tx.id('WTL')
    s.waitlist.push({ id, name: c.name.trim(), plate, since: s.clock, status: 'Waiting' })
    tx.emit('WaitlistJoined', id, `${plate} waits for a bay, number ${s.waitlist.filter((w) => w.status === 'Waiting').length} in line`)
  },
  leaveWaitlist: (tx, c) => {
    const w = tx.get(tx.s.waitlist, c.waitingId, 'Waitlist entry')
    if (w.status !== 'Waiting') fail('conflict', `${w.plate} is no longer waiting`)
    w.status = 'Left'
    tx.emit('WaitlistLeft', w.id, `${w.plate} left the waitlist`)
  },
  placeWaiting: (tx, c) => {
    const w = tx.get(tx.s.waitlist, c.waitingId, 'Waitlist entry')
    if (w.status !== 'Waiting') fail('conflict', `${w.plate} is no longer waiting`)
    if (!tx.s.parking.some((p) => p.status === 'available')) fail('capacity', `No bay is free yet. ${w.plate} keeps its place in line.`)
    place(tx, w)
  },
  fillParking: (tx) => {
    const free = tx.s.parking.filter((p) => p.status === 'available')
    if (free.length === 0) fail('conflict', 'Parking is already full')
    for (const slot of free) {
      const r: ParkingReservation = { id: tx.id('PRK'), slotId: slot.id, plate: `DEMO-${400 + Number(slot.id.slice(3))}`, status: 'Occupied', walkIn: true, anpr: 'matched', enteredAt: tx.s.clock }
      tx.s.parkingReservations.push(r)
      Object.assign(slot, { status: 'occupied', plate: r.plate, reservationId: r.id })
    }
    tx.emit('SandboxChanged', 'PARKING', `${free.length} cars arrived at once, parking is full (sandbox)`, { roles: ['dispatcher'], title: 'Parking is full', to: '/mobility/parking' })
  },
  valetStep: (tx, c) => {
    const { s } = tx
    const r = tx.get(s.parkingReservations, c.reservationId, 'Parking reservation')
    const ticket = valetFor(s, r.id)
    if (r.status === 'Released') fail('conflict', `${r.plate} has left`)
    if (!ticket) {
      valetTicket(tx, r, r.status === 'Occupied' ? 'Parked' : 'KeysReceived')
      tx.emit('ValetKeysReceived', r.id, `Keys of ${r.plate} received`)
      return
    }
    if (ticket.step === 'KeysReceived') {
      if (r.status === 'Reserved') park(tx, r, 'manual')
      valetTicket(tx, r, 'Parked')
      return
    }
    if (ticket.step === 'Parked') fail('conflict', `The guest has not asked for ${r.plate} yet. Request the car first.`)
    if (ticket.step === 'Requested') {
      note(tx, ticket, 'Bringing')
      tellGuest(s, r, `Your car ${r.plate} is on its way to the curb.`)
      tx.emit('ValetBringing', r.id, `${r.plate} is on its way to the curb`)
      return
    }
    const { due } = stayFee(s, r)
    if (due > 0) fail('conflict', `${r.plate} still owes ${idr(due)}. Take the payment before you hand over the keys.`)
    tellGuest(s, r, `Your car ${r.plate} is at the curb. Have a good trip.`)
    freeBay(tx, r)
  },
  requestValetCar: (tx, c) => {
    const { s } = tx
    const r = tx.get(s.parkingReservations, c.reservationId, 'Parking reservation')
    if (tx.actor === 'guest' && !ownBay(s, r)) fail('forbidden', 'Guests ask for their own car only')
    const ticket = valetFor(s, r.id) ?? fail('conflict', `The valet has not received the keys of ${r.plate} yet`)
    if (ticket.step !== 'Parked') fail('conflict', ticket.step === 'KeysReceived' ? `${r.plate} is not parked yet` : `${r.plate}: ${VALET_TEXT[ticket.step].toLowerCase()}`)
    note(tx, ticket, 'Requested')
    tx.emit('ValetCarRequested', r.id, `Guest asks for ${r.plate} from ${r.slotId}`, { roles: ['dispatcher', 'concierge', 'staff'], title: `Bring ${r.plate} to the curb`, to: `/mobility/parking?bay=${r.slotId}` })
    tx.message = `The valet team brings ${r.plate} to the curb`
  },
  bookTrip: (tx, c) => {
    const { s } = tx
    const to = destination(c.destinationId) ?? fail('not-found', 'Pick a destination')
    if (!c.label.trim()) fail('invalid', 'Name the trip, for example the guest alias')
    if (!Number.isInteger(c.passengers) || c.passengers < 1) fail('invalid', 'Enter at least one passenger')
    if (isBefore(c.pickupAt, s.clock)) fail('invalid', `${wita(c.pickupAt)} has passed. Pick a later time.`)
    const flies = c.service === 'helicopter'
    if (flies && !to.flight) fail('invalid', `The helicopter cannot land at ${to.name}. Pick Medewi or Ngurah Rai.`)
    if (flies && (wita(c.pickupAt) < PAD_HOURS.from || wita(c.pickupAt) > PAD_HOURS.to)) fail('invalid', `The helipad is open ${PAD_HOURS.from} to ${PAD_HOURS.to}`)
    const held = flies && padConflict(s, c.pickupAt)
    if (held) fail('conflict', `${held}. Pick a free pad time.`)
    const minutes = flies ? (to.flight ?? 0) : driveMinutes(s, to, c.pickupAt)
    const slot = { pickupAt: c.pickupAt, dropoffAt: addMin(c.pickupAt, minutes) }
    const crew = crewFor(tx, c, slot)
    const t: Trip = { id: tx.id('TRP'), label: c.label.trim(), journeyId: c.journeyId, ...crew, ...slot, destination: to.name, status: 'Confirmed', version: 1, passengers: c.passengers, fare: fareFor(c.service, minutes, c.passengers).amount }
    s.trips.push(t)
    tx.emit('TripBooked', t.id, `${SERVICES[c.service].name} ${t.label}, ${wita(t.pickupAt)} to ${to.name}, ${idr(t.fare ?? 0)}`, undefined, c.journeyId)
    tx.message = `${t.id} booked with ${t.vehicleId}${flies ? '. Check the weather, then confirm it.' : '. Confirm it to hold the car.'}`
  },
  changeTrip: (tx, c) => {
    const { s } = tx
    const t = tx.get(s.trips, c.tripId, 'Trip')
    if (!editable(t)) fail('conflict', `${t.id} is ${t.status}. Car and driver stay as they are.`)
    if (t.vehicleId === c.vehicleId && t.driverId === c.driverId) fail('invalid', 'Pick another car or driver first')
    const car = tx.get(s.vehicles, c.vehicleId, 'Vehicle')
    if (t.passengers && car.seats < t.passengers) fail('capacity', `${car.name} has ${car.seats} seats for ${t.passengers} passengers`)
    const clash = tripClash(s, { ...t, vehicleId: c.vehicleId, driverId: c.driverId }, t.id)
    if (clash.vehicleId) fail('conflict', `${car.name}: ${clash.vehicleId}`)
    if (clash.driverId) fail('conflict', `${c.driverId}: ${clash.driverId}`)
    Object.assign(t, { vehicleId: c.vehicleId, driverId: c.driverId })
    const task = s.tasks.find((x) => x.mirrorsTripId === t.id)
    const assignment = s.assignments.find((a) => a.taskId === task?.id && a.state === 'Approved')
    if (assignment) assignment.staffId = c.driverId
    tx.emit('TripCrewChanged', t.id, `${t.id} now runs with ${car.name} and ${c.driverId}`, undefined, t.journeyId)
  },
  cancelTrip: (tx, c) => {
    const t = tx.get(tx.s.trips, c.tripId, 'Trip')
    if (t.lineId) fail('conflict', `${t.id} belongs to a service order. The concierge cancels the transfer line there.`)
    if (!editable(t)) fail('conflict', `${t.id} is ${t.status} and cannot be cancelled`)
    if (t.receiptId) fail('conflict', `${t.id} is paid. Ask finance for the refund first.`)
    if (!c.reason.trim()) fail('invalid', 'Give a reason for the cancellation')
    t.status = 'Cancelled'
    tx.emit('TripCancelled', t.id, `${t.id} cancelled: ${c.reason}`, undefined, t.journeyId)
  },
  checkHelicopter: (tx, c) => {
    const { s } = tx
    const t = tx.get(s.trips, c.tripId, 'Trip')
    if (!isHelicopter(s, t)) fail('invalid', `${t.id} is a road trip. It needs no flight weather.`)
    if (t.status !== 'Confirmed') fail('conflict', `${t.id} is ${t.status}`)
    const w = weatherNow(s)
    t.weather = { at: s.clock, label: w.label, detail: w.detail, go: w.tone !== 'danger' }
    tx.emit('HelicopterWeatherChecked', t.id, `${t.id}: ${w.label}, ${w.detail}. ${t.weather.go ? 'The dispatcher may confirm the flight.' : 'The flight stays on the ground.'}`)
    tx.message = t.weather.go ? `${w.label}. ${t.id} may fly. The pilot keeps the last word.` : `${w.label}. ${t.id} stays on the ground. Check again later or offer a car.`
  },
  proposePickup: (tx, c) => {
    const { s } = tx
    const t = tx.get(s.trips, c.tripId, 'Trip')
    if (!editable(t)) fail('conflict', `${t.id} is ${t.status}. Its pickup cannot move.`)
    if (t.proposedPickupAt) fail('conflict', `${t.id} already has a pickup change waiting for approval`)
    if (c.pickupAt === t.pickupAt) fail('invalid', `${t.id} already starts at ${wita(t.pickupAt)}`)
    if (isBefore(c.pickupAt, s.clock)) fail('invalid', `${wita(c.pickupAt)} has passed`)
    const newEnd = addMin(c.pickupAt, Math.round((Date.parse(t.dropoffAt) - Date.parse(t.pickupAt)) / 60_000))
    const clash = tripClash(s, { ...t, pickupAt: c.pickupAt, dropoffAt: newEnd }, t.id)
    t.proposedPickupAt = c.pickupAt
    const id = tx.id('PRP')
    s.proposals.push({ id, kind: 'trip-reschedule', status: 'Pending', createdAt: s.clock, items: [{ targetId: t.id, newStart: c.pickupAt, newEnd, conflict: clash.vehicleId ?? clash.driverId }], reason: c.reason })
    tx.emit('PickupChangeProposed', t.id, `${id}: pickup of ${t.id} at ${wita(c.pickupAt)}. ${c.reason}`, { roles: ['dispatcher'], title: `${id}: new pickup for ${t.id}`, to: `/mobility?trip=${t.id}` }, t.journeyId)
    tx.message = `${id} waits for your approval on the trip`
  },
  addLeg: (tx, c) => {
    const { s } = tx
    const journey = tx.get(s.journeys, c.journeyId, 'Journey')
    if (tx.actor === 'guest' && journey.id !== GUEST.journeyId) fail('forbidden', 'Guests plan their own journey only')
    const o = onwardOptions(s, journey).find((x) => x.id === c.optionId) ?? fail('not-found', 'This option is no longer available. Pick another one.')
    if (s.legs.some((l) => l.journeyId === journey.id)) fail('conflict', `${journey.id} already has an onward trip. Remove it first.`)
    const leg: Leg = { id: tx.id('LEG'), journeyId: journey.id, optionId: o.id, title: o.title, departAt: o.steps[0]!.from, arriveAt: o.steps.at(-1)!.to, fare: o.fare, addedAt: s.clock }
    s.legs.push(leg)
    journey.notifications.push({ at: s.clock, text: `${o.title} is in your itinerary: leaves ${wita(leg.departAt)}, arrives ${wita(leg.arriveAt)} WITA.` })
    tx.emit('OnwardTripAdded', journey.id, `${o.title} added, ${wita(leg.departAt)} to ${wita(leg.arriveAt)}`, { roles: ['concierge', 'guest'], title: `${o.title} added to ${journey.id}`, to: '/guest/itinerary' }, journey.id)
  },
  removeLeg: (tx, c) => {
    const { s } = tx
    const leg = tx.get(s.legs, c.legId, 'Onward trip')
    if (tx.actor === 'guest' && leg.journeyId !== GUEST.journeyId) fail('forbidden', 'Guests plan their own journey only')
    s.legs.splice(s.legs.indexOf(leg), 1)
    s.journeys.find((j) => j.id === leg.journeyId)?.notifications.push({ at: s.clock, text: `${leg.title} is no longer in your itinerary.` })
    tx.emit('OnwardTripRemoved', leg.journeyId, `${leg.title} removed`, undefined, leg.journeyId)
  },
  setTravelDelay: (tx, c) => {
    const { s } = tx
    if (!Number.isInteger(c.minutes) || c.minutes < 0 || c.minutes > 240) fail('invalid', 'Enter a delay from 0 to 240 minutes')
    const road = c.route === 'road'
    s.travel[road ? 'roadDelay' : 'ferryDelay'] = c.minutes
    const name = road ? 'Access road' : 'Ferry Gilimanuk to Ketapang'
    const ev = tx.emit('TravelDelayChanged', 'TRAVEL', c.minutes ? `${name}: ${c.minutes} min delay` : `${name}: back to normal`, { roles: ['dispatcher', 'concierge'], title: c.minutes ? `${name} ${c.minutes} min late` : `${name} back to normal`, to: '/mobility/connections' })
    if (c.minutes) raiseAlert(tx, { sourceEventId: ev.id, title: `${name} ${c.minutes} min late`, detail: road ? 'Pickups from Negara take longer. Review the trips of the next hours.' : 'Guests who travel on to Java may miss their boat. Review the onward options.', severity: 'warning', origin: 'feed', impactRefs: [] })
  },
}

/** Open work of this module for one role. `work.ts` adds it to "Your work". */
export function landsideWork(s: DemoState, role: RoleId): WorkItem[] {
  const valet = s.valets.flatMap((v) => {
    const r = s.parkingReservations.find((x) => x.id === v.reservationId)
    if (!r || (v.step !== 'Requested' && v.step !== 'Bringing')) return []
    return [{ id: v.id, title: v.step === 'Requested' ? `Bring ${r.plate} to the curb` : `Hand over the keys of ${r.plate}`, detail: `Valet, bay ${r.slotId}`, to: `/mobility/parking?bay=${r.slotId}`, urgent: true }]
  })
  if (role === 'staff') return valet
  if (role !== 'dispatcher') return []
  return [
    ...valet,
    ...waitingAtExit(s).map((r) => ({ id: `${r.id}-exit`, title: `Take the parking fee of ${r.plate}`, detail: `${idr(stayFee(s, r).due)}, the car waits at the exit`, to: `/mobility/parking?bay=${r.slotId}`, urgent: true })),
    ...s.trips.filter((t) => t.status === 'Confirmed' && tripBlocker(s, t)).map((t) => ({ id: `${t.id}-weather`, title: `Check the weather for ${t.id}`, detail: `Helicopter at ${wita(t.pickupAt)}`, to: `/mobility?trip=${t.id}` })),
  ]
}
