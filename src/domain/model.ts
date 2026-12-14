import type { Priority } from './cmms'
import type { ModuleState } from './modules'

/** The canonical demo state. Every screen reads it; only `run()` in commands.ts writes it. */

export type RoleId =
  | 'executive'
  | 'duty'
  | 'concierge'
  | 'supervisor'
  | 'staff'
  | 'engineer'
  | 'dispatcher'
  | 'financeMaker'
  | 'financeChecker'
  | 'airside'
  | 'avsec'
  | 'guest'
/** Demo Studio and mock feeds act as `system`. */
export type Actor = RoleId | 'system'

export type FeedId = 'aodb' | 'avsec' | 'weather' | 'erp' | 'payment' | 'traffic' | 'ferry' | 'telemetry' | 'staffNetwork'
export type FeedStatus = 'live' | 'simulated' | 'stale' | 'offline'
export interface Feed {
  id: FeedId
  name: string
  status: FeedStatus
  updatedAt: string
}

export interface Flight {
  id: string
  displayNo: string
  direction: 'arrival' | 'departure'
  category: string
  scheduledAt: string
  estimatedAt: string
  previousEstimate?: string
  status: 'scheduled' | 'delayed' | 'landed' | 'departed'
  sourceVersion: number
  updatedAt: string
  accountId?: string
  stand?: string
  /** Filled for flights that come from an approved slot request; others derive these facts. */
  registration?: string
  pax?: number
  place?: string
  /** Minutes the aircraft needs its stand. */
  groundMin?: number
}

export interface Account {
  id: string
  name: string
  type: 'charter' | 'operator' | 'corporate'
}
export type Language = 'ID' | 'EN' | 'ZH' | 'JA'
export interface Guest {
  id: string
  name: string
  accountId: string
  language: Language
  preference: string
  tier: 'VIP' | 'CIP'
  biometricConsent: boolean
  /** The concierge sees where the guest is only while this is on. */
  sharesPosition?: boolean
  consentUpdatedAt?: string
}
export interface Journey {
  id: string
  accountId: string
  flightId: string
  guestIds: string[]
  conciergeId: string
  status: 'registered' | 'planned' | 'in-service' | 'completed'
  clearance: string
  notifications: { at: string; text: string }[]
}

export type ServiceCode = 'SVC-GH' | 'SVC-LNG' | 'SVC-CAT' | 'SVC-TRP' | 'SVC-VLT'
export type LineStatus =
  | 'Requested'
  | 'Quoted'
  | 'Confirmed'
  | 'Scheduled'
  | 'InProgress'
  | 'Completed'
  | 'Verified'
  | 'Billed'
  | 'Rejected'
  | 'Cancelled'
  | 'Failed'
  | 'Disputed'
export interface ServiceOrder {
  id: string
  journeyId: string
  accountId: string
  quoteVersion: number
  createdAt: string
  confirmedAt?: string
  quoteValidUntil: string
}
export interface ServiceLine {
  id: string
  orderId: string
  serviceCode: ServiceCode
  qty: number
  unitPrice: number
  tariffVersionId: string
  status: LineStatus
  ownerRole: RoleId
  verifiedAt?: string
  verifiedBy?: Actor
}

export type TaskStatus = 'Unassigned' | 'Scheduled' | 'Blocked' | 'InProgress' | 'Submitted' | 'Verified' | 'Cancelled'
export interface Task {
  id: string
  /** Empty for a task the supervisor added by hand. */
  lineId: string
  /** Set on a task added by hand. Order tasks find their flight through the order. */
  flightId?: string
  name: string
  startAt: string
  endAt: string
  status: TaskStatus
  requiredSkill: string
  assetType?: string
  checklist: { label: string; done: boolean }[]
  actualStart?: string
  actualEnd?: string
  blockedReason?: string
  returnReason?: string
  /** M7 owns trip execution; this task mirrors the trip. */
  mirrorsTripId?: string
  notes?: string
}
export interface Assignment {
  id: string
  taskId: string
  staffId?: string
  assetId?: string
  approvedBy?: Actor
  state: 'Proposed' | 'Approved' | 'AtRisk' | 'Replaced'
  effectiveFrom: string
  replacedBy?: string
}
export interface Staff {
  id: string
  name: string
  role: string
  skills: string[]
  certificationValidUntil: string
  shiftStart: string
  shiftEnd: string
  vendorId?: string
}

export type Availability = 'Available' | 'Assigned' | 'MaintenanceHold' | 'UnderMaintenance' | 'OutOfService'
export type Health = 'Normal' | 'Warning' | 'Critical' | 'Unknown'
export interface Asset {
  id: string
  name: string
  type: string
  category: 'GSE' | 'Facility' | 'Energy' | 'Structure'
  system: string
  locationId: string
  criticality: 'High' | 'Medium' | 'Low'
  availability: Availability
  health: Health
  healthScore: number
  lastTelemetryAt: string
  holdReason?: string
  oem: string
  commissioned: string
  readOnly?: boolean
  /** Position on the generic apron/zone plan, in a 100 × 60 grid. */
  pos: { x: number; y: number }
  utilisation: number
  battery?: number
}
export interface Telemetry {
  assetId: string
  at: string
  temperature: number
  vibration: number
}
export type WorkOrderStatus = 'Draft' | 'Approved' | 'Assigned' | 'InProgress' | 'PendingVerification' | 'Closed'
export interface WorkOrder {
  id: string
  /** Missing when the work is on a device that belongs to no asset. */
  assetId?: string
  /** Set when the work is on a device and not on the whole asset. */
  deviceId?: string
  type: 'Corrective' | 'Preventive' | 'Condition-based'
  title: string
  note?: string
  status: WorkOrderStatus
  priority?: Priority
  /** The named technician. Empty until somebody is assigned. */
  ownerId: string
  /** Where the order came from: a fault report, a preventive plan or a coastal inspection point. */
  mrId?: string
  planId?: string
  pointId?: string
  /** Orders a person opens carry one, and it must be finished before verification. */
  checklist?: { label: string; done: boolean }[]
  parts?: { partId: string; qty: number; price: number }[]
  labourMin?: number
  downtimeMin?: number
  failureCode?: string
  rootCause?: string
  evidence?: { label: string; at: string }[]
  dueAt: string
  createdAt: string
  inspectionResult?: 'pass' | 'fail'
  verifiedBy?: Actor
  closedAt?: string
  history: { at: string; text: string }[]
}

export interface Vehicle {
  id: string
  name: string
  kind: 'Executive Van' | 'Executive Sedan' | 'Shuttle' | 'Taxi' | 'Helicopter (partner)'
  seats: number
  status: 'available' | 'assigned' | 'in-service'
  partnerId?: string
}
export type TripStatus = 'Requested' | 'Confirmed' | 'Scheduled' | 'Dispatched' | 'Arrived' | 'InProgress' | 'Completed' | 'Verified' | 'Cancelled'
export interface Trip {
  id: string
  lineId?: string
  journeyId?: string
  label: string
  vehicleId: string
  driverId: string
  pickupAt: string
  dropoffAt: string
  proposedPickupAt?: string
  status: TripStatus
  destination: string
  version: number
  /** Set on trips booked at the transport desk. Other trips follow the partner contract or a service order. */
  fare?: number
  passengers?: number
  receiptId?: string
  /** Helicopter trips need a weather check before they are confirmed. */
  weather?: { at: string; label: string; detail: string; go: boolean }
}
export interface ParkingSlot {
  id: string
  zone: 'P1' | 'P2' | 'P3'
  status: 'available' | 'occupied' | 'reserved'
  reservationId?: string
  plate?: string
}
export interface ParkingReservation {
  id: string
  lineId?: string
  slotId: string
  plate: string
  status: 'Reserved' | 'Occupied' | 'Released'
  anpr?: 'matched' | 'manual'
  /** A guest who booked the bay in the app. Valet bays point to their order line instead. */
  guestId?: string
  walkIn?: boolean
  enteredAt?: string
  /** When the exit camera read the plate. The car waits at the barrier until the fee is settled. */
  exitAt?: string
  leftAt?: string
  paid?: number
  paidAt?: string
  receiptId?: string
  charging?: { from: string; to?: string }
}
export interface Lounge {
  id: string
  name: string
  locationId: string
  capacity: number
  /** Seats taken out of use, set from Demo Studio to show a full lounge. */
  blocked: number
}
export type LoungePackageId = 'ACCESS' | 'SUITE' | 'REFRESH'
/** A lounge booking. Its pass code opens the door once, inside its window. */
export interface Reservation {
  id: string
  code: string
  /** Set when a service order made the booking: the order line carries the bill. */
  lineId?: string
  loungeId: string
  packageId: LoungePackageId
  guestName: string
  guestId?: string
  accountId?: string
  quantity: number
  startAt: string
  endAt: string
  status: 'Reserved' | 'CheckedIn' | 'Completed' | 'Cancelled' | 'NoShow'
  source: 'order' | 'app' | 'desk' | 'walk-in'
  /** Filled at check-in. */
  seats: string[]
  checkedInAt?: string
  checkedOutAt?: string
  amount: number
  payment: 'Order' | 'Unpaid' | 'Paid' | 'Account'
  note: string
}

export type AlertStatus = 'New' | 'Acknowledged' | 'Assigned' | 'Resolved'
export interface Alert {
  id: string
  sourceEventId: string
  title: string
  detail: string
  severity: 'info' | 'warning' | 'critical'
  origin: 'rule' | 'AI-assisted rule' | 'feed' | 'simulation'
  status: AlertStatus
  raisedAt: string
  acknowledgedAt?: string
  impactRefs: string[]
  incidentId?: string
}
export type IncidentStatus = 'Open' | 'Assessing' | 'ActionAssigned' | 'Monitoring' | 'Resolved' | 'Closed'
export interface ResponseAction {
  id: string
  label: string
  owner: RoleId
  /** The proposal or record whose approval completes this action. */
  linkedId?: string
  /** The person who does it. */
  staffId?: string
  /** What the owner said when the work was finished. The duty manager still verifies it. */
  report?: { at: string; text: string }
  done: boolean
  verified: boolean
}
/** Written after the incident is resolved: why it happened, what to change and who changes it. */
export interface IncidentReview {
  at: string
  by: Actor
  cause: string
  lessons: string
  followUps: { text: string; staffId: string }[]
}
export interface Incident {
  id: string
  title: string
  severity: 'warning' | 'critical'
  status: IncidentStatus
  ownerRole: RoleId
  playbookId: string
  openedAt: string
  alertIds: string[]
  impactRefs: string[]
  actions: ResponseAction[]
  chronology: { at: string; actor: Actor; text: string }[]
  closeReason?: string
  coordinationApproved?: boolean
  /** Filled when a person reported it without an alert. */
  detail?: string
  location?: string
  reportedBy?: Actor
  escalatedAt?: string
  review?: IncidentReview
}

export interface Proposal {
  id: string
  kind: 'assignment' | 'task-reschedule' | 'trip-reschedule' | 'backup-asset'
  status: 'Pending' | 'Approved' | 'Rejected'
  createdAt: string
  /** For reschedules: task or trip id → new start. For assignments: task id → staff/asset. */
  items: { targetId: string; staffId?: string; assetId?: string; newStart?: string; newEnd?: string; conflict?: string }[]
  reason: string
  flightId?: string
}

export type ChargeStatus = 'Eligible' | 'Reserved' | 'Billed'
export interface Charge {
  id: string
  /** `sale` covers lounge, POS and parking bills charged to an account. */
  sourceType: 'serviceLine' | 'flightMovement' | 'sale' | 'concession'
  sourceId: string
  accountId: string
  code: string
  label: string
  quantity: number
  unitPrice: number
  tariffVersionId: string
  amount: number
  /** How the amount was worked out, for charges a rule created. */
  formula?: string
  cost: number
  status: ChargeStatus
  invoiceId?: string
}
export type InvoiceStatus = 'Draft' | 'PendingApproval' | 'Issued' | 'PartiallyPaid' | 'Paid' | 'Voided'
export interface Invoice {
  id: string
  accountId: string
  status: InvoiceStatus
  chargeIds: string[]
  subtotal: number
  /** VAT on the taxable lines. 0 on service invoices, which are exempt in the demo. */
  tax: number
  makerRole: RoleId
  checkerRole?: RoleId
  createdAt: string
  issuedAt?: string
  rejectReason?: string
  remindedAt?: string
  erpStatus: 'NotReady' | 'Pending' | 'Posted' | 'Error'
  erpAttempts: number
  history: { at: string; actor: Actor; text: string }[]
}
export interface Payment {
  id: string
  invoiceId: string
  reference: string
  amount: number
  recordedAt: string
  status: 'Matched' | 'Partial' | 'Exception'
  /** Set when the payment came through the payment dialog. Bank transfers have none. */
  receiptId?: string
  /** How finance settled an exception. */
  resolution?: string
}
export interface TariffVersion {
  id: string
  validFrom: string
  status: 'Active' | 'Draft' | 'Superseded' | 'Rejected'
  prices: Record<ServiceCode, number>
  /** Absent on versions that did not change them. `parkingTariff()` and `fastTrackPrice()` fall back to the base rate. */
  parking?: ParkingTariff
  fastTrack?: number
  note: string
  rejectReason?: string
}
export interface ParkingTariff {
  firstHour: number
  nextHour: number
  dayMax: number
  /** Entry between these WITA times pays the multiplier. */
  peakFrom: string
  peakTo: string
  peakMultiplier: number
}
export interface Tenant {
  id: string
  name: string
  category: string
  sharePct: number
  reportedSales: number
  settlement?: { id: string; amount: number; status: 'Calculated' | 'Verified' }
}

export interface Recommendation {
  id: string
  domain: 'M1' | 'M3' | 'M5' | 'M6' | 'M7' | 'M8'
  targetId: string
  title: string
  why: string
  evidence: string[]
  limitations: string
  impact: string
  state: 'Pending' | 'Accepted' | 'Rejected'
  reviewer?: Actor
  reason?: string
}

export type FeedbackSource = 'survey' | 'app' | 'review'
export interface Feedback {
  id: string
  guestId: string
  rating: number
  text: string
  sentiment: 'positive' | 'neutral' | 'negative'
  at: string
  followUp?: 'open' | 'done'
  source?: FeedbackSource
  reply?: { at: string; text: string }
}

export interface DomainEvent {
  id: string
  type: string
  actor: Actor
  entityId: string
  correlationId?: string
  occurredAt: string
  summary: string
  simulation: true
}

export interface Notification {
  id: string
  eventId: string
  roles: RoleId[]
  title: string
  to: string
  at: string
  read: boolean
}

/** Where the guided flow stands: the point on screen, and whether its action already ran. */
export interface Flow {
  at: number
  done: boolean
}

export interface DemoState extends ModuleState {
  schema: number
  seedVersion: string
  clock: string
  feeds: Feed[]
  flights: Flight[]
  accounts: Account[]
  guests: Guest[]
  journeys: Journey[]
  orders: ServiceOrder[]
  lines: ServiceLine[]
  tasks: Task[]
  assignments: Assignment[]
  staff: Staff[]
  assets: Asset[]
  telemetry: Telemetry[]
  workOrders: WorkOrder[]
  vehicles: Vehicle[]
  trips: Trip[]
  parking: ParkingSlot[]
  parkingReservations: ParkingReservation[]
  lounges: Lounge[]
  reservations: Reservation[]
  alerts: Alert[]
  incidents: Incident[]
  proposals: Proposal[]
  charges: Charge[]
  invoices: Invoice[]
  payments: Payment[]
  tariffs: TariffVersion[]
  tenants: Tenant[]
  recommendations: Recommendation[]
  feedback: Feedback[]
  events: DomainEvent[]
  notifications: Notification[]
  processedRequests: string[]
  /** Staff completions waiting for the network to come back. */
  offlineQueue: { requestId: string; taskId: string }[]
  counters: Record<string, number>
  /** Absent until the guided flow starts. */
  flow?: Flow
}
