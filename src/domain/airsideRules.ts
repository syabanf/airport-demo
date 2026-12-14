import type { DemoState, Flight } from './model'
import { count } from './recordKit'
import { addMin, at, diffMin, isBefore, overlaps, wita } from './time'

/** Facts and pure reads of M2: aircraft, stands, slots, turnaround and weather. `airside.ts` owns the state and the commands. */

/** One line about a condition, for other modules that show it without owning it. */
export interface Condition {
  label: string
  detail: string
  tone: 'success' | 'warning' | 'danger'
}

// ---------------------------------------------------------------- aircraft

export const AIRCRAFT_SIZES = ['Helicopter', 'Light', 'Turboprop', 'Midsize', 'Heavy'] as const
export type AircraftSize = (typeof AIRCRAFT_SIZES)[number]
export interface FlightInfo {
  aircraft: string
  registration: string
  size: AircraftSize
  mtowTon: number
  pax: number
  /** Origin of an arrival, destination of a departure. */
  place: string
}
interface SizeFacts {
  aircraft: string
  category: string
  mtowTon: number
  seats: number
  /** Demo crosswind limit in knots. */
  windLimit: number
  /** Shortest turnaround in minutes. */
  minTurn: number
}
export const SIZES: Record<AircraftSize, SizeFacts> = {
  Helicopter: { aircraft: 'Demo Rotor 4', category: 'Helicopter transfer', mtowTon: 3, seats: 4, windLimit: 25, minTurn: 25 },
  Light: { aircraft: 'Demo Jet L', category: 'Private charter · light jet', mtowTon: 8, seats: 6, windLimit: 20, minTurn: 35 },
  Turboprop: { aircraft: 'Demo Prop 19', category: 'Turboprop charter', mtowTon: 7, seats: 9, windLimit: 20, minTurn: 35 },
  Midsize: { aircraft: 'Demo Jet M', category: 'Business jet', mtowTon: 17, seats: 8, windLimit: 25, minTurn: 45 },
  Heavy: { aircraft: 'Demo Jet H', category: 'Private charter · heavy jet', mtowTon: 42, seats: 14, windLimit: 33, minTurn: 75 },
}
const PLACES = ['Jakarta', 'Surabaya', 'Singapore', 'Labuan Bajo', 'Perth', 'Kuala Lumpur', 'Lombok'] as const
/** Departures of the seeded day that leave with the aircraft of an earlier arrival. */
const SAME_AIRCRAFT: Record<string, string> = { 'FLT-008': 'FLT-005', 'FLT-010': 'FLT-007', 'FLT-012': 'FLT-009', 'FLT-014': 'FLT-011' }
/** Flights whose journey names its guests. */
const GUESTS_BOOKED: Record<string, number> = { 'FLT-001': 2, 'FLT-009': 3 }

const numberOf = (flightId: string) => Number(flightId.slice(4)) || 1
/** Aircraft facts for a flight, derived from its category and number. Billing and stand planning read the same ones. */
export function flightInfo(flight: Flight): FlightInfo {
  const c = flight.category.toLowerCase()
  const size: AircraftSize = c.includes('helicopter') ? 'Helicopter' : c.includes('turboprop') ? 'Turboprop' : c.includes('heavy') || c.includes('regional') ? 'Heavy' : c.includes('light') || c.includes('medical') ? 'Light' : 'Midsize'
  const { aircraft, mtowTon, seats } = SIZES[size]
  return {
    aircraft, mtowTon, size,
    pax: flight.pax ?? GUESTS_BOOKED[flight.id] ?? 1 + (numberOf(flight.id) % seats),
    registration: flight.registration ?? `PK-D${String(numberOf(SAME_AIRCRAFT[flight.id] ?? flight.id)).padStart(2, '0')}`,
    place: flight.place ?? PLACES[numberOf(flight.id) % PLACES.length] ?? 'Jakarta',
  }
}

export const OPENS = at('06:00')
export const CLOSES = at('22:00')
export const isDone = (f: Flight) => f.status === 'landed' || f.status === 'departed'
/** Landing time, or the time a departure left its stand. The estimate turns into it once the flight moved. */
export const actualOf = (f: Flight) => (isDone(f) ? f.estimatedAt : undefined)
/** The last plan before the flight moved. */
const planOf = (f: Flight) => (isDone(f) ? (f.previousEstimate ?? f.scheduledAt) : f.estimatedAt)
export const isLate = (f: Flight) => diffMin(f.estimatedAt, f.scheduledAt) > 15

/** The services of this flight's guests follow the airport database, so a new estimate must come through that feed. */
export const followsFeed = (s: DemoState, f: Flight) => f.id === 'FLT-001' || s.orders.some((o) => s.journeys.find((j) => j.id === o.journeyId)?.flightId === f.id)

// ---------------------------------------------------------------- stands

export interface Stand {
  id: string
  maxSize: AircraftSize
  /** Walk or drive from the stand to the lounge door. */
  loungeM: number
  camera: boolean
}
export const STANDS: readonly Stand[] = [
  { id: 'Stand 1', maxSize: 'Heavy', loungeM: 60, camera: true },
  { id: 'Stand 2', maxSize: 'Midsize', loungeM: 90, camera: true },
  { id: 'Stand 3', maxSize: 'Midsize', loungeM: 130, camera: true },
  { id: 'Stand 4', maxSize: 'Midsize', loungeM: 170, camera: true },
  { id: 'Remote 1', maxSize: 'Turboprop', loungeM: 420, camera: false },
  { id: 'Remote 2', maxSize: 'Midsize', loungeM: 480, camera: false },
  { id: 'Remote 3', maxSize: 'Heavy', loungeM: 560, camera: false },
  { id: 'Helipad', maxSize: 'Helicopter', loungeM: 300, camera: false },
]
export const standOf = (id?: string) => STANDS.find((x) => x.id === id)
const sizeGap = (stand: Stand, size: AircraftSize) => AIRCRAFT_SIZES.indexOf(stand.maxSize) - AIRCRAFT_SIZES.indexOf(size)
/** Helicopters use the helipad only, and nothing else lands there. */
const standFits = (stand: Stand, size: AircraftSize) => (stand.maxSize === 'Helicopter') === (size === 'Helicopter') && sizeGap(stand, size) >= 0

export interface StandProposal {
  id: string
  flightId: string
  stand: string
  from?: string
  reason: string
  confidence: number
  status: 'Pending' | 'Approved' | 'Overridden' | 'Rejected'
  createdAt: string
  decidedAt?: string
  note?: string
}
/** One aircraft on one stand: an arrival with its departure, or one of them alone. */
export interface Stay {
  arrival?: Flight
  departure?: Flight
  lead: Flight
  stand?: string
  /** The stand is a proposal that waits for the officer. */
  tentative: boolean
  from: string
  to: string
  registration: string
  size: AircraftSize
}

const earlier = (a: string, b: string) => (isBefore(a, b) ? a : b)
const later = (a: string, b: string) => (isBefore(a, b) ? b : a)

function stayOf(s: DemoState, arrival?: Flight, departure?: Flight): Stay {
  const lead = (arrival ?? departure) as Flight
  const proposed = s.standProposals.find((p) => p.flightId === lead.id && p.status === 'Pending')?.stand
  // Without a partner flight the aircraft was here at opening, or stays until closing, unless the slot says how long.
  const from = arrival ? arrival.estimatedAt : lead.groundMin ? addMin(lead.estimatedAt, -lead.groundMin) : earlier(OPENS, addMin(lead.estimatedAt, -30))
  const to = departure ? departure.estimatedAt : later(addMin(from, 30), lead.groundMin ? earlier(addMin(from, lead.groundMin), CLOSES) : CLOSES)
  const { registration, size } = flightInfo(lead)
  return { arrival, departure, lead, stand: lead.stand ?? proposed, tentative: !lead.stand && !!proposed, from, to, registration, size }
}

/** Every stay of the day. An arrival and the next departure of the same aircraft on the same stand are one stay. */
export function stays(s: DemoState): Stay[] {
  const byTime = s.flights.toSorted((a, b) => Date.parse(a.estimatedAt) - Date.parse(b.estimatedAt))
  const paired = new Set<string>()
  const out = byTime.filter((f) => f.direction === 'arrival').map((a) => {
    const d = byTime.find((x) => x.direction === 'departure' && !paired.has(x.id) && x.stand === a.stand && isBefore(a.estimatedAt, x.estimatedAt) && flightInfo(x).registration === flightInfo(a).registration)
    if (d) paired.add(d.id)
    return stayOf(s, a, d)
  })
  return [...out, ...byTime.filter((f) => f.direction === 'departure' && !paired.has(f.id)).map((d) => stayOf(s, undefined, d))].sort((a, b) => Date.parse(a.from) - Date.parse(b.from))
}
/** The aircraft that stand on a stand at the demo clock. A proposed stand does not count. */
export const onStandNow = (all: readonly Stay[], clock: string) => all.filter((x) => x.lead.stand && !isBefore(clock, x.from) && isBefore(clock, x.to))
export const stayWith = (s: DemoState, flightId: string) => stays(s).find((x) => x.arrival?.id === flightId || x.departure?.id === flightId)

const clash = (a: Stay, b: Stay) => a.lead.id !== b.lead.id && overlaps(a.from, a.to, b.from, b.to)
/** Why an aircraft cannot take a stand for its stay, or undefined when it can. */
export function standProblem(stay: Stay, standId: string, all: readonly Stay[]): string | undefined {
  const stand = standOf(standId)
  if (!stand) return `${standId} does not exist`
  if (!standFits(stand, stay.size)) return stand.maxSize === 'Helicopter' || stay.size === 'Helicopter' ? 'Helicopters use the helipad, aeroplanes use the stands' : `${stand.id} takes aircraft up to ${stand.maxSize}, this one is ${stay.size}`
  const other = all.find((x) => x.stand === standId && !x.tentative && x.registration !== stay.registration && clash(x, stay))
  return other && `${other.lead.displayNo} holds ${standId} from ${wita(other.from)} to ${wita(other.to)}`
}
/** What is wrong with the stand a stay has now. */
export const stayConflict = (stay: Stay, all: readonly Stay[]) => (stay.stand ? standProblem(stay, stay.stand, all) : undefined)

/** The stand the aircraft is on already, else the nearest free one that fits. A larger stand costs 50 m per size, so the large ones stay free. */
export function suggestStand(stay: Stay, all: readonly Stay[]): Pick<StandProposal, 'stand' | 'reason' | 'confidence'> | undefined {
  const free = STANDS.filter((x) => !standProblem(stay, x.id, all) && !all.some((o) => o.tentative && o.stand === x.id && clash(o, stay)))
  const parkedOn = all.find((o) => o.registration === stay.registration && !o.tentative && clash(o, stay))?.stand
  const cost = (x: Stand) => (x.id === parkedOn ? 0 : x.loungeM + 50 * sizeGap(x, stay.size))
  const best = free.toSorted((a, b) => cost(a) - cost(b))[0]
  if (!best) return undefined
  const now = standOf(stay.lead.stand)
  const saved = now ? now.loungeM - best.loungeM : 0
  return {
    stand: best.id,
    reason: `${best.id} is free from ${wita(stay.from)} to ${wita(stay.to)}, takes ${stay.size} aircraft and is ${best.loungeM} m from the lounge${saved > 0 ? `, ${saved} m closer than ${now?.id}` : ''}.`,
    confidence: free.length > 1 ? 0.91 : 0.78,
  }
}

// ---------------------------------------------------------------- slots

export type SlotStatus = 'Requested' | 'Approved' | 'Waitlisted' | 'Rejected'
export type SlotDecision = Exclude<SlotStatus, 'Requested'>
export interface SlotInput {
  accountId: string
  size: AircraftSize
  registration: string
  direction: Flight['direction']
  time: string
  /** Minutes the aircraft needs a stand. */
  groundMin: number
  pax: number
  place: string
  purpose: string
  permitNo: string
}
export interface SlotRequest extends SlotInput {
  id: string
  status: SlotStatus
  requestedAt: string
  decidedAt?: string
  reason?: string
  /** The decision differs from what the AI proposed. */
  overrode?: boolean
  flightId?: string
}
export const PURPOSES = ['Private charter', 'Business', 'Medical', 'Ferry flight', 'Government'] as const
export const RUNWAY_PER_10_MIN = 2

const windowStart = (iso: string) => addMin(OPENS, Math.floor(diffMin(iso, OPENS) / 10) * 10)
export const movementsNear = (s: DemoState, iso: string) => count(s.flights, (f) => windowStart(f.estimatedAt) === windowStart(iso))

/** The flight a slot becomes. The checks test it before it exists. */
export const flightFromSlot = (s: DemoState, r: SlotRequest, id: string): Flight => ({
  id, displayNo: `DEMO-S${r.id.slice(4)}`, direction: r.direction, category: SIZES[r.size].category, scheduledAt: r.time, estimatedAt: r.time, status: 'scheduled', sourceVersion: 1, updatedAt: s.clock,
  accountId: r.accountId, registration: r.registration, pax: r.pax, place: r.place, groundMin: r.groundMin,
})

export interface SlotCheck {
  label: string
  state: 'pass' | 'warn' | 'fail'
  detail: string
}
function trafficChecks(s: DemoState, r: SlotRequest): SlotCheck[] {
  const used = movementsNear(s, r.time)
  const start = windowStart(r.time)
  const trial = { ...s, flights: [...s.flights, flightFromSlot(s, r, 'FLT-TRIAL')] }
  const stay = stayWith(trial, 'FLT-TRIAL')
  const stand = stay && suggestStand(stay, stays(trial))
  return [
    { label: 'Runway capacity', state: used < RUNWAY_PER_10_MIN ? 'pass' : 'fail', detail: `${used} of ${RUNWAY_PER_10_MIN} movements taken from ${wita(start)} to ${wita(addMin(start, 10))}` },
    { label: 'Stand', state: stand ? 'pass' : 'fail', detail: stand ? `${stand.stand} is free` : `No free stand takes a ${r.size} aircraft at ${wita(r.time)}` },
  ]
}
export function slotChecks(s: DemoState, r: SlotRequest): SlotCheck[] {
  const inHours = !isBefore(r.time, OPENS) && isBefore(r.time, CLOSES)
  const wind = windCheck(s, r.size, r.time)
  return [
    ...trafficChecks(s, r),
    { label: 'Operating hours', state: inHours ? 'pass' : 'fail', detail: inHours ? `${wita(r.time)} is between 06:00 and 22:00` : `${wita(r.time)} is outside 06:00 to 22:00` },
    { label: 'Landing permit', state: r.permitNo ? 'pass' : 'fail', detail: r.permitNo ? `Permit ${r.permitNo} on file` : 'No permit number on the request' },
    { label: 'Crosswind', state: wind.state === 'ok' ? 'pass' : wind.state === 'close' ? 'warn' : 'fail', detail: `${wind.cross} kt, gusts ${wind.gustCross} kt. Limit ${wind.limit} kt for ${r.size}` },
  ]
}
/** First time from the requested one, in steps of 10 minutes, with runway room and a stand. */
function nextSlotTime(s: DemoState, r: SlotRequest): string | undefined {
  for (let time = later(r.time, s.clock); isBefore(time, CLOSES); time = addMin(time, 10)) if (trafficChecks(s, { ...r, time }).every((c) => c.state === 'pass')) return time
  return undefined
}
interface SlotProposal {
  decision: SlotDecision
  confidence: number
  reason: string
  /** Another time that passes the runway and stand checks. */
  otherTime?: string
}
export function slotProposal(s: DemoState, r: SlotRequest): SlotProposal {
  const checks = slotChecks(s, r)
  const failed = checks.filter((c) => c.state === 'fail')
  const has = (label: string) => failed.some((c) => c.label === label)
  const because = failed.map((c) => c.detail).join('. ')
  if (has('Operating hours')) return { decision: 'Rejected', confidence: 0.97, reason: because }
  if (has('Runway capacity') || has('Stand')) {
    const otherTime = nextSlotTime(s, r)
    return { decision: 'Waitlisted', confidence: 0.88, reason: `${because}. ${otherTime ? `The next time with room is ${wita(otherTime)}` : 'No other time today has room'}`, otherTime }
  }
  if (failed.length) return { decision: 'Waitlisted', confidence: 0.84, reason: because }
  const warned = checks.some((c) => c.state === 'warn')
  return { decision: 'Approved', confidence: warned ? 0.79 : 0.94, reason: warned ? 'All checks pass, but gusts come close to the crosswind limit' : 'All five checks pass' }
}

// ---------------------------------------------------------------- turnaround

export type StepId = 'chocks' | 'stairs' | 'unloading' | 'cleaning' | 'fueling' | 'catering' | 'boarding' | 'pushback'
interface StepDef {
  id: StepId
  label: string
  /** Counted from on-block (`in`) or from off-block (`out`). */
  from: 'in' | 'out'
  offset: number
  minutes: number
}
export const STEPS: readonly StepDef[] = [
  { id: 'chocks', label: 'Chocks on', from: 'in', offset: 0, minutes: 1 },
  { id: 'stairs', label: 'Stairs in place', from: 'in', offset: 3, minutes: 2 },
  { id: 'unloading', label: 'Unloading', from: 'in', offset: 6, minutes: 12 },
  { id: 'cleaning', label: 'Cabin cleaning', from: 'in', offset: 20, minutes: 20 },
  { id: 'fueling', label: 'Fueling', from: 'out', offset: -60, minutes: 20 },
  { id: 'catering', label: 'Catering', from: 'out', offset: -45, minutes: 15 },
  { id: 'boarding', label: 'Boarding', from: 'out', offset: -20, minutes: 12 },
  { id: 'pushback', label: 'Pushback', from: 'out', offset: 0, minutes: 3 },
]
export const stepLabel = (id: StepId) => STEPS.find((x) => x.id === id)?.label ?? id
export const TAXI_IN = 6
export const TAXI_OUT = 8
export const LATE_AFTER = 5

export interface Detection {
  id: string
  flightId: string
  step: StepId
  at: string
  /** What the camera said, kept when an officer corrects the time. */
  seenAt?: string
  confidence: number
  source: 'camera' | 'officer'
  status: 'Detected' | 'Confirmed' | 'Corrected'
  note?: string
}
export interface TurnStep extends StepDef {
  flightId: string
  planned: string
  detection?: Detection
  /** Minutes behind plan: at the detection, or now when nothing was seen yet. */
  late: number
  state: 'done' | 'overdue' | 'planned'
}

/** The plan of one stay, with what was seen. An aircraft that stayed the night is cleaned and fueled three hours ahead. */
export function turnSteps(s: DemoState, stay: Stay): TurnStep[] {
  const { arrival, departure } = stay
  const overnight = !arrival
  const started = overnight || isDone(arrival)
  return STEPS.filter((d) => (d.from === 'in' ? arrival || d.id === 'cleaning' : departure) && !(stay.size === 'Helicopter' && (d.id === 'stairs' || d.id === 'catering')))
    .map((d): TurnStep => {
      const flight = (d.from === 'in' && arrival) || departure || stay.lead
      const ahead = overnight && d.id === 'fueling' ? -180 : overnight && d.id === 'cleaning' ? -150 : undefined
      const planned = ahead !== undefined ? later(addMin(OPENS, ahead + 190), addMin(planOf(flight), ahead)) : d.from === 'in' ? addMin(flight.estimatedAt, TAXI_IN + d.offset) : addMin(planOf(flight), d.offset)
      const detection = s.detections.find((x) => x.flightId === flight.id && x.step === d.id)
      const late = Math.max(0, diffMin(detection?.at ?? s.clock, planned))
      return { ...d, flightId: flight.id, planned, detection, late, state: detection ? 'done' : late > LATE_AFTER && started && departure?.status !== 'departed' ? 'overdue' : 'planned' }
    })
    .sort((a, b) => Date.parse(a.planned) - Date.parse(b.planned))
}
export const hasCamera = (stay: Stay) => !!standOf(stay.stand)?.camera

export interface Prediction {
  at: string
  low: string
  high: string
  confidence: number
  drivers: { label: string; minutes: number }[]
}
/** When the aircraft leaves its stand, or reaches it when there is no departure today. Simple sums, each one shown as a driver. */
export function predict(s: DemoState, stay: Stay): Prediction {
  const { arrival, departure, size } = stay
  const base = departure ? departure.estimatedAt : addMin(stay.lead.estimatedAt, TAXI_IN)
  const drivers: Prediction['drivers'] = []
  const add = (label: string, minutes: number) => void (minutes > 0 && drivers.push({ label, minutes }))
  if (arrival && departure) add(`Inbound ${arrival.displayNo} leaves less than ${SIZES[size].minTurn} min on the stand`, diffMin(addMin(arrival.estimatedAt, TAXI_IN + SIZES[size].minTurn), departure.estimatedAt))
  const slow = departure && turnSteps(s, stay).filter((x) => x.from === 'out' && x.late > LATE_AFTER && x.state !== 'planned').toSorted((a, b) => b.late - a.late)[0]
  if (slow) add(`${slow.label} ${slow.detection ? 'started' : 'is'} ${slow.late} min behind plan`, slow.late)
  const wind = windCheck(s, size, base).state
  add(wind === 'above' ? 'Crosswind above the aircraft limit' : 'Gusts close to the aircraft limit', wind === 'above' ? 30 : wind === 'close' ? 10 : 0)
  if (s.runway.status === 'hold' && diffMin(base, s.clock) < 120) add('Runway on hold', 15)
  const time = addMin(base, drivers.reduce((t, d) => t + d.minutes, 0))
  const spread = 3 + 2 * Math.min(6, Math.max(0, Math.round(diffMin(time, s.clock) / 60))) + 2 * drivers.length
  return { at: time, low: addMin(time, -spread), high: addMin(time, spread), confidence: Math.max(0.6, 0.96 - spread * 0.015), drivers }
}

interface Milestone {
  label: string
  target: string
  targetAt: string
  actual: string
  actualAt?: string
}
/** A-CDM milestones of one stay in their usual codes: target or estimate beside the actual time. */
export function milestones(s: DemoState, stay: Stay): Milestone[] {
  const { arrival, departure } = stay
  const steps = turnSteps(s, stay)
  const seen = (id: StepId) => steps.find((x) => x.id === id)?.detection?.at
  const out: Milestone[] = []
  if (arrival)
    out.push(
      { label: 'Landing', target: 'ELDT', targetAt: planOf(arrival), actual: 'ALDT', actualAt: actualOf(arrival) },
      { label: 'On stand', target: 'EIBT', targetAt: addMin(planOf(arrival), TAXI_IN), actual: 'AIBT', actualAt: seen('chocks') },
    )
  if (departure) {
    const boarding = seen('boarding')
    const left = actualOf(departure)
    const startUp = left ? planOf(departure) : predict(s, stay).at
    out.push(
      { label: 'Aircraft ready', target: 'TOBT', targetAt: planOf(departure), actual: 'ARDT', actualAt: boarding && addMin(boarding, 12) },
      { label: 'Off stand', target: 'TSAT', targetAt: startUp, actual: 'AOBT', actualAt: seen('pushback') ?? left },
      { label: 'Take-off', target: 'TTOT', targetAt: addMin(startUp, TAXI_OUT), actual: 'ATOT', actualAt: left && addMin(left, TAXI_OUT) },
    )
  }
  return out
}

// ---------------------------------------------------------------- runway, FOD and wildlife

/** Example runway for the demo. The real layout is not decided here. */
export const RUNWAY = { name: 'Runway 10/28', heading: 105, lengthM: 2000, widthM: 30 } as const
export type FodStatus = 'New' | 'Dispatched' | 'Removed' | 'Verified' | 'Dismissed'
export type FodKind = 'bolt' | 'tyre' | 'plastic' | 'stone' | 'tool'
export const FOD_KINDS: Record<FodKind, string> = { bolt: 'Metal bolt', tyre: 'Tyre fragment', plastic: 'Plastic sheet', stone: 'Loose stone', tool: 'Hand tool' }
export interface Finding {
  id: string
  kind: FodKind
  sizeCm: number
  /** Metres from the runway 10 threshold. */
  distanceM: number
  /** Metres from the centre line. Positive is towards the sea. */
  offsetM: number
  confidence: number
  source: 'radar' | 'inspection'
  status: FodStatus
  foundAt: string
  officerId?: string
  note?: string
  history: { at: string; text: string }[]
}
export const isOpenFinding = (f: Finding) => f.status !== 'Verified' && f.status !== 'Dismissed'
export const placeOf = (f: Finding) => `${f.distanceM} m from threshold 10, ${f.offsetM === 0 ? 'on the centre line' : `${Math.abs(f.offsetM)} m ${f.offsetM > 0 ? 'sea' : 'apron'} side`}`
export interface Inspection {
  id: string
  at: string
  surface: 'Dry' | 'Wet' | 'Flooded'
  result: 'Clear' | 'Finding'
  note: string
  findingId?: string
}
export const ZONES = ['Threshold 10', 'Touchdown zone', 'Runway middle', 'Threshold 28', 'Coastal edge', 'Apron'] as const
export type Zone = (typeof ZONES)[number]
export const SPECIES = ['Egret', 'Seagull', 'Swallow', 'Kite', 'Pigeon', 'Dog'] as const
export type Species = (typeof SPECIES)[number]
export const METHODS = ['Vehicle and siren', 'Bird-scaring cartridge', 'Sound cannon', 'Catch and move'] as const
export interface Sighting {
  id: string
  at: string
  species: Species
  count: number
  zone: Zone
  source: 'radar' | 'officer'
  risk: 'Low' | 'Medium' | 'High'
  task?: { officerId: string; method: string; status: 'Assigned' | 'Done'; result?: string }
}
const ON_RUNWAY: readonly Zone[] = ['Threshold 10', 'Touchdown zone', 'Runway middle', 'Threshold 28']
export const riskOf = (n: number, zone: Zone, species: Species): Sighting['risk'] => {
  const near = ON_RUNWAY.includes(zone)
  if (near && (n >= 10 || species === 'Dog' || species === 'Kite')) return 'High'
  return near || n >= 15 ? 'Medium' : 'Low'
}
export const SEASONS = ['Dry season', 'Wet season'] as const
export type Season = (typeof SEASONS)[number]
/** Share of a day's bird activity per hour from 06:00, as an index to 100. Birds feed at dawn and dusk. */
const BIRDS_BY_HOUR = [72, 64, 48, 35, 26, 20, 18, 19, 24, 33, 46, 61, 55, 28, 14, 10] as const
/** Strike risk per hour: the seasonal pattern plus today's sightings near the runway. */
export const birdRisk = (s: DemoState, season: Season) =>
  BIRDS_BY_HOUR.map((base, i) => {
    const hour = String(i + 6).padStart(2, '0')
    const today = count(s.sightings, (x) => wita(x.at).startsWith(hour) && x.risk !== 'Low')
    return { hour, value: Math.min(100, Math.round(base * (season === 'Wet season' ? 1.3 : 1)) + (season === 'Dry season' ? today * 8 : 0)) }
  })

/** Staff who may be sent onto the airfield, field officers before controllers. */
export const airsideOfficers = (s: DemoState) => s.staff.filter((x) => x.skills.includes('airside')).toSorted((a, b) => b.role.localeCompare(a.role))

// ---------------------------------------------------------------- weather

export const WEATHER_LEVELS = ['normal', 'strong-wind', 'storm'] as const
export type WeatherLevel = (typeof WEATHER_LEVELS)[number]
export interface Wind {
  dir: number
  kt: number
  gust: number
}
export interface Period extends Wind {
  from: string
  visibilityKm: number
  /** Clouds and weather in report code. */
  sky: string
}
export interface WeatherState {
  level: WeatherLevel
  /** Counts the reports, so a decision belongs to the report it was made on. */
  issue: number
  observedAt: string
  tempC: number
  dewC: number
  pressure: number
  rainMm: number
  /** The first period is the observation, the others are the forecast. */
  periods: Period[]
  history: { at: string; kt: number; gust: number }[]
}
export const observation = (s: DemoState) => s.weather.periods[0] as Period
/** Wind across and along the runway, in whole knots. */
export function components(dir: number, kt: number) {
  const angle = ((dir - RUNWAY.heading) * Math.PI) / 180
  return { cross: Math.round(Math.abs(Math.sin(angle) * kt)), head: Math.round(Math.cos(angle) * kt) }
}
const periodAt = (s: DemoState, iso: string) => s.weather.periods.findLast((p) => !isBefore(iso, p.from)) ?? observation(s)

export interface WindCheck {
  cross: number
  gustCross: number
  limit: number
  state: 'ok' | 'close' | 'above'
}
const windAgainst = (p: Wind, limit: number): WindCheck => {
  const cross = components(p.dir, p.kt).cross
  const gustCross = components(p.dir, p.gust).cross
  return { cross, gustCross, limit, state: cross > limit ? 'above' : gustCross > limit ? 'close' : 'ok' }
}
/** The expected crosswind at a time against the limit of the aircraft size. Above: the steady wind is over it. Close: only the gusts are. */
export const windCheck = (s: DemoState, size: AircraftSize, iso: string) => windAgainst(periodAt(s, iso), SIZES[size].windLimit)

export interface WeatherDecision {
  flightId: string
  issue: number
  decision: 'Raised' | 'Dismissed'
  reason: string
  at: string
  alertId?: string
}
export interface WeatherImpact extends WindCheck {
  flight: Flight
  size: AircraftSize
  /** Start of the first later period in which the gusts stay under the limit. */
  clearFrom?: string
  decision?: WeatherDecision
}
/** Every flight still to come against the wind forecast for its time. */
export const weatherImpacts = (s: DemoState): WeatherImpact[] =>
  s.flights
    .filter((f) => !isDone(f))
    .toSorted((a, b) => Date.parse(a.estimatedAt) - Date.parse(b.estimatedAt))
    .map((flight) => {
      const { size } = flightInfo(flight)
      const check = windCheck(s, size, flight.estimatedAt)
      return {
        flight, size, ...check,
        clearFrom: check.state === 'ok' ? undefined : s.weather.periods.find((p) => isBefore(flight.estimatedAt, p.from) && windAgainst(p, check.limit).state === 'ok')?.from,
        decision: s.weatherDecisions.find((d) => d.flightId === flight.id && d.issue === s.weather.issue),
      }
    })
export const needsDecision = (x: WeatherImpact) => x.state !== 'ok' && !x.decision

/** Wind, visibility and sky in report code: "14009G12KT 9999 FEW020". */
const reportCode = (p: Period) => `${String(p.dir).padStart(3, '0')}${String(p.kt).padStart(2, '0')}G${String(p.gust).padStart(2, '0')}KT ${p.visibilityKm >= 10 ? '9999' : String(p.visibilityKm * 1000).padStart(4, '0')} ${p.sky}`
/** "2027-07-15T01:00:00Z" → "150100", the UTC day and time of aviation reports. */
const zulu = (iso: string) => `${iso.slice(8, 10)}${iso.slice(11, 13)}${iso.slice(14, 16)}`
export const metar = (s: DemoState) => `METAR XBEA ${zulu(s.weather.observedAt)}Z ${reportCode(observation(s))} ${s.weather.tempC}/${s.weather.dewC} Q${s.weather.pressure}`
export function taf(s: DemoState): string[] {
  const [now, ...next] = s.weather.periods as [Period, ...Period[]]
  return [`TAF XBEA ${zulu(s.weather.observedAt)}Z ${zulu(s.weather.observedAt).slice(0, 4)}/${zulu(CLOSES).slice(0, 4)} ${reportCode(now)}`, ...next.map((p) => `FM${zulu(p.from)} ${reportCode(p)}`)]
}

// ---------------------------------------------------------------- what other modules show

export function weatherNow(s: DemoState): Condition {
  const o = observation(s)
  const detail = `${s.weather.tempC} °C, visibility ${o.visibilityKm} km`
  if (s.weather.level === 'normal') return { label: 'Light crosswind', detail, tone: 'success' }
  const wind = `crosswind ${components(o.dir, o.kt).cross} kt, gusts ${o.gust} kt`
  return s.weather.level === 'storm' ? { label: 'Thunderstorm', detail: `${detail}, ${wind}`, tone: 'danger' } : { label: 'Strong crosswind', detail: `${detail}, ${wind}`, tone: 'warning' }
}
export function airfieldStatus(s: DemoState): Condition {
  if (s.runway.status === 'hold') return { label: 'Runway on hold', detail: s.runway.reason, tone: 'danger' }
  const onRunway = count(s.findings, (f) => f.status === 'New' || f.status === 'Dispatched')
  const toVerify = count(s.findings, (f) => f.status === 'Removed')
  if (onRunway) return { label: 'Runway open', detail: `${onRunway} object${onRunway > 1 ? 's' : ''} to remove`, tone: 'warning' }
  return { label: 'Runway open', detail: toVerify ? `${toVerify} removal${toVerify > 1 ? 's' : ''} to verify` : 'No open findings', tone: 'success' }
}
