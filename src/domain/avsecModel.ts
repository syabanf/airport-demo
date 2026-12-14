import type { DemoState, Staff } from './model'
import { PLANS } from './seedAvsec'
import { isBefore } from './time'

/** Records of M4 security and safety, and the rules that screens and commands share. */
interface LogLine {
  at: string
  text: string
}

export type DetectionKind = 'Intrusion' | 'Unattended bag' | 'Crowd density' | 'Restricted area' | 'Loitering'
export interface Detection {
  id: string
  kind: DetectionKind
  deviceId: string
  at: string
  severity: 'low' | 'medium' | 'high'
  confidence: number
  evidence: string
  /** Where the model drew its box, on a 100 × 60 frame. */
  box: { x: number; y: number; w: number; h: number }
  status: 'New' | 'Confirmed' | 'Responding' | 'Closed' | 'Dismissed'
  task?: { officerId: string; action: string; dueAt: string }
  finding?: string
  alertId?: string
  log: LogLine[]
}

export type PerimeterCause = 'Person' | 'Animal' | 'Wave' | 'Wind'
export interface PerimeterZone {
  id: string
  name: string
  beach: boolean
  /** Segment on the 100 × 60 plan: x1, y1, x2, y2. */
  line: [number, number, number, number]
  deviceId: string
  armed: boolean
  disarmReason?: string
}
export interface PerimeterAlarm {
  id: string
  zoneId: string
  at: string
  cause: PerimeterCause
  confidence: number
  reading: string
  status: 'New' | 'Dispatched' | 'Arrived' | 'Closed'
  officerId?: string
  dispatchedAt?: string
  arrivedAt?: string
  closedAt?: string
  /** What the officer found, which can differ from the model's class. */
  confirmedCause?: PerimeterCause
  finding?: string
  alertId?: string
}
export interface PatrolEntry extends LogLine {
  id: string
  zoneId: string
  officerId: string
  alarmId?: string
}

export type Area = 'Apron' | 'Baggage hall' | 'Control room' | 'Data room' | 'Utility plant'
export interface AccessDoor {
  id: string
  name: string
  area: Area
  deviceId: string
  locked: boolean
  unlockReason?: string
}
export interface SecurityPass {
  id: string
  staffId: string
  areas: Area[]
  /** Last valid day, YYYY-MM-DD. */
  validUntil: string
  /** Why the pass is on hold. */
  suspended?: string
  issuedAt: string
  log: LogLine[]
}
export interface AccessRead {
  id: string
  at: string
  staffId: string
  doorId: string
  via: 'reader' | 'manual'
  faceScore?: number
  status: 'Granted' | 'Pending' | 'GrantedOnce' | 'Refused'
  reason: string
  /** The officer's reason for an exception. */
  decision?: string
}

export interface ScreeningLane {
  id: string
  name: string
  deviceId: string
  open: boolean
  queue: number
  minutesPerBag: number
  /** Totals since 06:00. */
  screened: number
  checks: number
  falseAlarms: number
}
export interface BagItem {
  shape: 'laptop' | 'clothes' | 'phone' | 'bottle' | 'keys' | 'scissors' | 'book' | 'shoes' | 'battery'
  x: number
  y: number
  w: number
  h: number
  flag?: { category: string; confidence: number }
}
export const SEIZED_ACTIONS = ['Kept by security', 'Given back to the owner', 'Handed to the police'] as const
export interface SeizedItem {
  item: string
  category: string
  action: (typeof SEIZED_ACTIONS)[number]
}
export interface ScreenedBag {
  id: string
  laneId: string
  at: string
  traveller: string
  items: BagItem[]
  status: 'Waiting' | 'ManualCheck' | 'Cleared' | 'Released' | 'Seized'
  decidedAt?: string
  note: string
  seized?: SeizedItem
}

export interface EmergencyPlan {
  id: 'fire' | 'aircraft' | 'tsunami' | 'bomb'
  name: string
  location: string
  about: string
  steps: readonly { label: string; owner: string; minutes: number }[]
  /** Who hears about it, and how. */
  notices: readonly (readonly [to: string, channel: string])[]
  /** Assembly points and the people expected there. */
  points: readonly (readonly [pointId: string, expected: number])[]
}
export interface AssemblyPoint {
  id: string
  name: string
  x: number
  y: number
}
export interface Emergency {
  id: string
  planId: EmergencyPlan['id']
  mode: 'Drill' | 'Real'
  status: 'Active' | 'StoodDown'
  location: string
  startedAt: string
  endedAt?: string
  reason?: string
  steps: { label: string; owner: string; dueAt: string; doneAt?: string }[]
  notices: { at: string; to: string; channel: string; text: string }[]
  headcount: { pointId: string; expected: number; counted?: number }[]
  alertId?: string
}
interface RescueUnit {
  id: string
  name: string
  kind: 'Fire vehicle' | 'Ambulance' | 'Boat'
  crew: number
  status: 'Ready' | 'Dispatched' | 'OnScene'
}

export type HazardCategory = 'Runway and apron' | 'Wildlife' | 'Terminal' | 'Vehicles' | 'Fire and fuel'
/** Both from 1 to 5. The product is the risk score. */
export interface Risk {
  likelihood: number
  severity: number
}
export interface HazardAction {
  id: string
  label: string
  ownerId: string
  dueAt: string
  doneAt?: string
}
export interface Hazard {
  id: string
  title: string
  detail: string
  category: HazardCategory
  location: string
  reportedAt: string
  reporter: string
  risk: Risk
  status: 'New' | 'ActionAssigned' | 'Closed'
  ownerId?: string
  actions: HazardAction[]
  residual?: Risk
  evidence?: string
  closedAt?: string
}

export interface AvsecState {
  cameraDetections: Detection[]
  perimeterZones: PerimeterZone[]
  perimeterAlarms: PerimeterAlarm[]
  patrolLog: PatrolEntry[]
  accessDoors: AccessDoor[]
  securityPasses: SecurityPass[]
  accessReads: AccessRead[]
  screeningLanes: ScreeningLane[]
  screenedBags: ScreenedBag[]
  emergencies: Emergency[]
  rescueUnits: RescueUnit[]
  hazards: Hazard[]
}

// ---------------------------------------------------------------- rules

export const AREAS: readonly Area[] = ['Apron', 'Baggage hall', 'Control room', 'Data room', 'Utility plant']
/** Below this score the reader hands the decision to an officer. */
export const FACE_MIN = 80
/** A residual risk at or above this score cannot be closed. */
export const RISK_LIMIT = 15

export const day = (iso: string) => iso.slice(0, 10)
export const planOf = (id: string) => PLANS.find((p) => p.id === id) ?? PLANS[0]!
export const riskScore = (r: Risk) => r.likelihood * r.severity
export const riskLevel = (r: Risk): 'Low' | 'Medium' | 'High' => (riskScore(r) >= RISK_LIMIT ? 'High' : riskScore(r) >= 6 ? 'Medium' : 'Low')
export const isOpenDetection = (d: Detection) => d.status !== 'Closed' && d.status !== 'Dismissed'
export const activeEmergency = (s: DemoState) => s.emergencies.find((e) => e.status === 'Active')
export const flagged = (b: ScreenedBag) => b.items.find((i) => i.flag)
export const laneWait = (l: ScreeningLane) => Math.ceil(l.queue * l.minutesPerBag)
export const isOverdue = (a: HazardAction, clock: string) => !a.doneAt && isBefore(a.dueAt, clock)
export const deviceSilent = (s: DemoState, deviceId: string) => {
  const status = s.devices.find((d) => d.id === deviceId)?.status
  return status === 'offline' || status === 'maintenance'
}
/** People with one of these skills whose shift covers the clock. */
export const onDuty = (s: DemoState, ...skills: string[]) => s.staff.filter((x) => x.skills.some((k) => skills.includes(k)) && !isBefore(s.clock, x.shiftStart) && isBefore(s.clock, x.shiftEnd))
export const openJobs = (s: DemoState, officerId: string) =>
  s.cameraDetections.filter((d) => isOpenDetection(d) && d.task?.officerId === officerId).length + s.perimeterAlarms.filter((a) => a.status !== 'Closed' && a.officerId === officerId).length
export const passStatus = (p: SecurityPass, clock: string): 'Active' | 'Suspended' | 'Expired' => (p.suspended ? 'Suspended' : p.validUntil < day(clock) ? 'Expired' : 'Active')
/** Last day of a pass issued or renewed now. It never outlives the staff certificate. */
export function passEnd(clock: string, months: number, staff: Staff) {
  const d = new Date(clock)
  d.setUTCMonth(d.getUTCMonth() + months)
  const end = day(d.toISOString())
  return end < staff.certificationValidUntil ? end : staff.certificationValidUntil
}

/** Why the reader does not open the door, if it does not. */
export function accessProblem(s: DemoState, staff: Staff, door: AccessDoor, faceScore: number | undefined, faceMatches: boolean) {
  const pass = s.securityPasses.find((p) => p.staffId === staff.id)
  if (!pass) return `${staff.name} has no pass`
  const status = passStatus(pass, s.clock)
  if (status !== 'Active') return `${pass.id} is ${status.toLowerCase()}`
  if (!pass.areas.includes(door.area)) return `${door.area} is not on ${pass.id}`
  if (faceScore !== undefined && faceScore < FACE_MIN) return `Face match ${faceScore}%, below ${FACE_MIN}%`
  return faceMatches ? undefined : 'The photo on the pass does not match the person'
}
