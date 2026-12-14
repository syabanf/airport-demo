import type { Actor, RoleId, ServiceCode } from './model'

/** Illustrative service catalogue (blueprint §4.2). Prices are demo values, taxes and regulated charges not modelled. */
export interface CatalogueItem {
  code: ServiceCode
  name: string
  short: string
  defaultQty: number
  cost: number
  ownerRole: RoleId
  /** The supervisor role that verifies the line. */
  verifierRole: RoleId
  guestFacing: boolean
}

export const CATALOGUE: readonly CatalogueItem[] = [
  { code: 'SVC-GH', name: 'Ground handling package', short: 'Ground handling', defaultQty: 1, cost: 4_500_000, ownerRole: 'supervisor', verifierRole: 'supervisor', guestFacing: false },
  { code: 'SVC-LNG', name: 'Premium lounge access', short: 'Lounge', defaultQty: 2, cost: 600_000, ownerRole: 'concierge', verifierRole: 'concierge', guestFacing: true },
  { code: 'SVC-CAT', name: 'Catering package', short: 'Catering', defaultQty: 1, cost: 1_200_000, ownerRole: 'supervisor', verifierRole: 'supervisor', guestFacing: false },
  { code: 'SVC-TRP', name: 'Executive vehicle transfer', short: 'Transfer', defaultQty: 1, cost: 1_400_000, ownerRole: 'dispatcher', verifierRole: 'dispatcher', guestFacing: true },
  { code: 'SVC-VLT', name: 'Valet service', short: 'Valet', defaultQty: 1, cost: 100_000, ownerRole: 'concierge', verifierRole: 'concierge', guestFacing: true },
]
export const ALL_CODES = CATALOGUE.map((c) => c.code)
/** The most one order can hold. Lounge access follows the largest group a booking takes; a journey has one car and one valet bay. */
export const MAX_QTY: Record<ServiceCode, number> = { 'SVC-GH': 1, 'SVC-LNG': 6, 'SVC-CAT': 6, 'SVC-TRP': 1, 'SVC-VLT': 1 }
export const item = (code: ServiceCode) => CATALOGUE.find((c) => c.code === code) as CatalogueItem

/** Business-level task timings relative to ETA (blueprint §8.3). Not safety procedures. */
export interface TaskTemplate {
  id: string
  code: ServiceCode
  name: string
  staffId: string
  startOffset: number
  endOffset: number
  skill: string
  assetType?: 'GPU'
}
export const TASK_TEMPLATES: readonly TaskTemplate[] = [
  { id: 'TSK-001', code: 'SVC-GH', name: 'Ground handling', staffId: 'ST-002', startOffset: -15, endOffset: 15, skill: 'ground', assetType: 'GPU' },
  { id: 'TSK-002', code: 'SVC-LNG', name: 'Lounge reception', staffId: 'ST-001', startOffset: 0, endOffset: 30, skill: 'concierge' },
  { id: 'TSK-003', code: 'SVC-CAT', name: 'Catering delivery', staffId: 'ST-003', startOffset: -10, endOffset: 10, skill: 'ground' },
  { id: 'TSK-004', code: 'SVC-TRP', name: 'Executive pickup', staffId: 'ST-004', startOffset: 20, endOffset: 50, skill: 'driver' },
  { id: 'TSK-005', code: 'SVC-VLT', name: 'Valet handover', staffId: 'ST-001', startOffset: 30, endOffset: 40, skill: 'concierge' },
]

export const CHECKLIST = ['Assignment acknowledged', 'Required resources confirmed', 'Service completion recorded'] as const

/** Digital SOP playbooks for the incident page. */
export const PLAYBOOKS: Record<string, { name: string; actions: { label: string; owner: RoleId }[] }> = {
  'PB-ETA': {
    name: 'Arrival time change',
    actions: [
      { label: 'Approve shifted ground task plan', owner: 'supervisor' },
      { label: 'Approve revised pickup time', owner: 'dispatcher' },
      { label: 'Confirm guest itinerary notification', owner: 'concierge' },
    ],
  },
  'PB-ASSET': {
    name: 'Equipment unavailable',
    actions: [
      { label: 'Approve maintenance hold', owner: 'engineer' },
      { label: 'Assign backup equipment', owner: 'supervisor' },
      { label: 'Confirm readiness restored', owner: 'duty' },
    ],
  },
  'PB-WX': {
    name: 'Bad weather',
    actions: [
      { label: 'Confirm the weather report and the runway surface', owner: 'airside' },
      { label: 'Stop work on the apron and tie down loose equipment', owner: 'supervisor' },
      { label: 'Keep guests inside and tell them the new plan', owner: 'concierge' },
      { label: 'Agree new times with the flight operators', owner: 'duty' },
    ],
  },
  'PB-RWY': {
    name: 'Runway closure',
    actions: [
      { label: 'Close the runway and publish the notice', owner: 'airside' },
      { label: 'Agree holding and diversions with air traffic control', owner: 'airside' },
      { label: 'Keep crews and equipment off the strip', owner: 'supervisor' },
      { label: 'Tell guests and drivers the expected reopening time', owner: 'concierge' },
      { label: 'Inspect the runway and confirm it can reopen', owner: 'airside' },
    ],
  },
  'PB-SEC': {
    name: 'Security event',
    actions: [
      { label: 'Send an officer and confirm what happened', owner: 'avsec' },
      { label: 'Hold access to the affected area', owner: 'avsec' },
      { label: 'Keep guests and staff away from the area', owner: 'concierge' },
      { label: 'Confirm the area is safe and lift the hold', owner: 'avsec' },
    ],
  },
  'PB-DEV': {
    name: 'Device failure',
    actions: [
      { label: 'Switch the team to the manual fallback', owner: 'duty' },
      { label: 'Ping and restart the device', owner: 'engineer' },
      { label: 'Repair it or open a work order', owner: 'engineer' },
      { label: 'Confirm the device is online and stop the fallback', owner: 'duty' },
    ],
  },
}

export const ROLES: Record<RoleId, { name: string; person: string; home: string; mobile?: boolean }> = {
  executive: { name: 'Executive', person: 'Airport GM', home: '/overview' },
  duty: { name: 'Duty manager', person: 'ST-007 Duty manager', home: '/operations' },
  concierge: { name: 'Concierge', person: 'ST-001 Concierge lead', home: '/passengers' },
  supervisor: { name: 'Ground supervisor', person: 'ST-006 Supervisor', home: '/ground' },
  staff: { name: 'Ground staff', person: 'ST-002 Ground operator', home: '/staff', mobile: true },
  engineer: { name: 'Engineer', person: 'ST-005 Engineer', home: '/assets' },
  dispatcher: { name: 'Mobility dispatcher', person: 'Mobility lead', home: '/mobility' },
  financeMaker: { name: 'Finance maker', person: 'ST-008 Finance officer', home: '/finance/billing' },
  financeChecker: { name: 'Finance checker', person: 'ST-009 Finance approver', home: '/finance/invoices' },
  airside: { name: 'Airside controller', person: 'ST-023 Airside controller', home: '/airside' },
  avsec: { name: 'Security supervisor', person: 'ST-024 Security supervisor', home: '/security' },
  guest: { name: 'VIP guest', person: 'Guest A', home: '/guest', mobile: true },
}
export const ROLE_IDS = Object.keys(ROLES) as RoleId[]

/** Which roles may run each command. The domain rejects anything else, so hiding a button is never the only guard. */
export const PERMISSIONS: Record<string, readonly Actor[]> = {
  quoteOrder: ['concierge', 'guest'],
  confirmOrder: ['concierge', 'guest'],
  cancelLine: ['concierge'],
  generatePlan: ['supervisor'],
  /** Supervisors approve task plans and backups; dispatchers approve trip changes. The command checks the kind. */
  approveProposal: ['supervisor', 'dispatcher'],
  rejectProposal: ['supervisor', 'dispatcher'],
  assignBackup: ['supervisor'],
  verifyTask: ['supervisor', 'concierge'],
  returnTask: ['supervisor', 'concierge'],
  startTask: ['staff', 'concierge'],
  toggleChecklist: ['staff', 'concierge'],
  submitTask: ['staff', 'concierge'],
  syncOffline: ['staff', 'concierge', 'system'],
  confirmTrip: ['dispatcher'],
  advanceTrip: ['dispatcher'],
  verifyTrip: ['dispatcher'],
  reserveParking: ['dispatcher', 'concierge', 'guest'],
  parkingCheckIn: ['dispatcher', 'concierge'],
  parkingRelease: ['dispatcher', 'concierge'],
  acknowledgeAlert: ['duty'],
  createIncident: ['duty'],
  approveCoordination: ['duty'],
  verifyAction: ['duty'],
  closeIncident: ['duty'],
  approveHold: ['engineer'],
  rejectRecommendation: ['engineer', 'duty', 'financeChecker', 'financeMaker', 'supervisor'],
  workOrderStep: ['engineer'],
  releaseAsset: ['engineer'],
  generateDraft: ['financeMaker'],
  requestApproval: ['financeMaker'],
  issueInvoice: ['financeChecker'],
  rejectInvoice: ['financeChecker'],
  recordPayment: ['financeMaker', 'system'],
  postErp: ['financeMaker', 'system'],
  proposeTariff: ['financeMaker'],
  approveTariff: ['financeChecker'],
  calculateConcession: ['financeMaker'],
  verifyConcession: ['financeChecker'],
  acceptRecommendation: ['engineer', 'financeMaker', 'financeChecker', 'supervisor', 'dispatcher', 'duty'],
  setConsent: ['guest'],
  submitFeedback: ['guest', 'concierge'],
  followUpFeedback: ['concierge'],
  readNotification: ['executive', 'duty', 'concierge', 'supervisor', 'staff', 'engineer', 'dispatcher', 'financeMaker', 'financeChecker', 'airside', 'avsec', 'guest'],
  // Every record type has one owner role; the command checks it.
  saveRecord: ROLE_IDS,
  deleteRecord: ROLE_IDS,
  // Demo Studio and mock feeds.
  updateFlightMock: ['system'],
  raiseConditionMock: ['system'],
  setClock: ['system'],
  setFeed: ['system'],
  setLoungeOccupancy: ['system'],
}
