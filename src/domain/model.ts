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
}

export interface Account {
  id: string
  name: string
  type: 'charter' | 'operator' | 'corporate'
}
export interface Guest {
  id: string
  name: string
  accountId: string
  language: 'ID' | 'EN'
  preference: string
  tier: 'VIP' | 'CIP'
  biometricConsent: boolean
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
  lineId: string
  name: string
  startAt: string
  endAt: string
  status: TaskStatus
  requiredSkill: string
  assetType?: 'GPU'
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
  assetId: string
  type: 'Corrective' | 'Preventive' | 'Condition-based'
  title: string
  status: WorkOrderStatus
  ownerId: string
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
  kind: 'Executive Van' | 'Executive Sedan' | 'Shuttle' | 'Helicopter (partner)'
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
}
export interface Lounge {
  id: string
  name: string
  locationId: string
  capacity: number
  occupied: number
}
export interface Reservation {
  id: string
  lineId: string
  loungeId: string
  quantity: number
  startAt: string
  endAt: string
  status: 'Reserved' | 'CheckedIn' | 'Completed' | 'Released'
}

export type AlertStatus = 'New' | 'Acknowledged' | 'Assigned' | 'Resolved'
export interface Alert {
  id: string
  sourceEventId: string
  title: string
  detail: string
  severity: 'info' | 'warning' | 'critical'
  origin: 'rule' | 'AI-assisted rule' | 'feed'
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
  done: boolean
  verified: boolean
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
  sourceType: 'serviceLine' | 'flightMovement'
  sourceId: string
  accountId: string
  code: string
  label: string
  quantity: number
  unitPrice: number
  tariffVersionId: string
  amount: number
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
  makerRole: RoleId
  checkerRole?: RoleId
  createdAt: string
  issuedAt?: string
  rejectReason?: string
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
}
export interface TariffVersion {
  id: string
  validFrom: string
  status: 'Active' | 'Draft' | 'Superseded'
  prices: Record<ServiceCode, number>
  note: string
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

export interface Feedback {
  id: string
  guestId: string
  rating: number
  text: string
  sentiment: 'positive' | 'neutral' | 'negative'
  at: string
  followUp?: 'open' | 'done'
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

export interface DemoState {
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
