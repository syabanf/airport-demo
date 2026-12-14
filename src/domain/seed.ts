import { CHECKLIST } from './catalogue'
import type { Asset, DemoState, ParkingSlot, Staff, Telemetry } from './model'
import { at } from './time'

export const SCHEMA = 1
export const SEED_VERSION = 'bea-demo-v1'

const staff = (id: string, name: string, role: string, skills: string[], shift: [string, string], cert = '2028-01-31', vendorId?: string): Staff => ({
  id,
  name,
  role,
  skills,
  certificationValidUntil: cert,
  shiftStart: at(shift[0]),
  shiftEnd: at(shift[1]),
  vendorId,
})

const asset = (a: Omit<Asset, 'lastTelemetryAt' | 'availability' | 'health'> & Partial<Pick<Asset, 'availability' | 'health'>>): Asset => ({
  availability: 'Available',
  health: 'Normal',
  lastTelemetryAt: at('09:00'),
  ...a,
})

/** GPU-001 demo trend (blueprint §4.3). The 09:15 trigger point arrives only through Demo Studio. */
const GPU_SERIES: ReadonlyArray<[string, number, number]> = [
  ['08:00', 55, 1.2],
  ['08:15', 57, 1.3],
  ['08:30', 59, 1.5],
  ['08:45', 62, 1.8],
  ['09:00', 65, 2.2],
]
export const GPU_TRIGGER = { time: '09:15', temperature: 72, vibration: 3.1 } as const

function parking(): ParkingSlot[] {
  return Array.from({ length: 30 }, (_, i) => {
    const n = i + 1
    const zone = n <= 10 ? 'P1' : n <= 20 ? 'P2' : 'P3'
    const id = `${zone}-${String(n).padStart(2, '0')}`
    if (n <= 18) return { id, zone, status: 'occupied', plate: `DEMO-${String(100 + n)}` }
    if (n <= 20) return { id, zone, status: 'reserved', reservationId: `PRK-90${n - 19}` }
    return { id, zone, status: 'available' }
  })
}

/** The baseline world at 09:00 WITA, 15 July 2027. Every name, id, price and reading is fictional. */
export function seed(): DemoState {
  const telemetry: Telemetry[] = GPU_SERIES.map(([t, temperature, vibration]) => ({ assetId: 'AST-GPU-001', at: at(t), temperature, vibration }))
  return {
    schema: SCHEMA,
    seedVersion: SEED_VERSION,
    clock: at('09:00'),
    feeds: [
      { id: 'aodb', name: 'AODB (M2 mock)', status: 'simulated', updatedAt: at('09:00') },
      { id: 'avsec', name: 'AVSEC status (M4 mock)', status: 'simulated', updatedAt: at('08:55') },
      { id: 'weather', name: 'Weather', status: 'simulated', updatedAt: at('08:50') },
      { id: 'telemetry', name: 'Equipment telemetry', status: 'simulated', updatedAt: at('09:00') },
      { id: 'erp', name: 'ERP', status: 'simulated', updatedAt: at('08:00') },
      { id: 'payment', name: 'Payment gateway', status: 'simulated', updatedAt: at('08:00') },
      { id: 'traffic', name: 'Traffic', status: 'simulated', updatedAt: at('08:58') },
      { id: 'ferry', name: 'Ferry Gilimanuk–Ketapang', status: 'simulated', updatedAt: at('08:30') },
      { id: 'staffNetwork', name: 'Staff mobile network', status: 'live', updatedAt: at('09:00') },
    ],
    flights: [
      { id: 'FLT-001', displayNo: 'DEMO-101', direction: 'arrival', category: 'Private charter · midsize jet', scheduledAt: at('10:00'), estimatedAt: at('10:00'), status: 'scheduled', sourceVersion: 1, updatedAt: at('09:00'), accountId: 'ACC-001', stand: 'Stand 2' },
      { id: 'FLT-002', displayNo: 'DEMO-202', direction: 'departure', category: 'Business jet', scheduledAt: at('12:00'), estimatedAt: at('12:00'), status: 'scheduled', sourceVersion: 1, updatedAt: at('09:00'), accountId: 'ACC-002', stand: 'Stand 4' },
      { id: 'FLT-003', displayNo: 'DEMO-303', direction: 'arrival', category: 'Charter · regional jet', scheduledAt: at('13:30'), estimatedAt: at('13:30'), status: 'scheduled', sourceVersion: 1, updatedAt: at('09:00'), accountId: 'ACC-002', stand: 'Stand 1' },
      { id: 'FLT-004', displayNo: 'DEMO-404', direction: 'departure', category: 'Business jet', scheduledAt: at('16:00'), estimatedAt: at('16:00'), status: 'scheduled', sourceVersion: 1, updatedAt: at('09:00'), accountId: 'ACC-002', stand: 'Stand 3' },
    ],
    accounts: [
      { id: 'ACC-001', name: 'Nusantara Executive Charter', type: 'charter' },
      { id: 'ACC-002', name: 'Demo Aviation Operator', type: 'operator' },
    ],
    guests: [
      { id: 'PAX-001', name: 'Guest A', accountId: 'ACC-001', language: 'ID', preference: 'Quiet lounge corner, still water', tier: 'VIP', biometricConsent: true, consentUpdatedAt: at('08:00') },
      { id: 'PAX-002', name: 'Guest B', accountId: 'ACC-001', language: 'EN', preference: 'Vegetarian catering', tier: 'VIP', biometricConsent: false },
      { id: 'PAX-003', name: 'Guest C', accountId: 'ACC-002', language: 'EN', preference: 'No preference recorded', tier: 'CIP', biometricConsent: false },
    ],
    journeys: [
      { id: 'JRN-001', accountId: 'ACC-001', flightId: 'FLT-001', guestIds: ['PAX-001', 'PAX-002'], conciergeId: 'ST-001', status: 'registered', clearance: 'Authorized processing pending (simulated)', notifications: [] },
      { id: 'JRN-002', accountId: 'ACC-002', flightId: 'FLT-003', guestIds: ['PAX-003'], conciergeId: 'ST-001', status: 'registered', clearance: 'Authorized processing pending (simulated)', notifications: [] },
    ],
    orders: [],
    lines: [],
    tasks: [],
    assignments: [],
    staff: [
      staff('ST-001', 'Concierge lead', 'Concierge', ['concierge'], ['07:00', '15:00']),
      staff('ST-002', 'Ground operator A', 'Ground operator', ['ground'], ['06:00', '14:00'], '2028-01-31', 'VEN-001'),
      staff('ST-003', 'Ground operator B', 'Ground operator', ['ground'], ['06:00', '14:00'], '2028-01-31', 'VEN-001'),
      staff('ST-004', 'Driver', 'Driver', ['driver'], ['07:00', '15:00'], '2028-01-31', 'VEN-002'),
      staff('ST-005', 'Maintenance engineer', 'Engineer', ['engineer'], ['07:00', '15:00']),
      staff('ST-006', 'Ground supervisor', 'Supervisor', ['ground', 'supervisor'], ['06:00', '14:00']),
      staff('ST-007', 'Duty manager', 'Duty manager', ['aocc'], ['06:00', '18:00']),
      staff('ST-008', 'Finance officer', 'Finance maker', ['finance'], ['08:00', '17:00']),
      staff('ST-009', 'Finance approver', 'Finance checker', ['finance'], ['08:00', '17:00']),
      staff('ST-010', 'Ground operator C', 'Ground operator', ['ground'], ['06:00', '14:00'], '2027-06-30', 'VEN-001'),
    ],
    assets: [
      asset({ id: 'AST-GPU-001', name: 'Ground Power Unit 1', type: 'GPU', category: 'GSE', system: 'Ground support equipment', locationId: 'LOC-GSE', criticality: 'High', healthScore: 78, oem: 'Demo OEM', commissioned: '2027-03-01', pos: { x: 30, y: 38 }, utilisation: 0.62, battery: 84 }),
      asset({ id: 'AST-GPU-002', name: 'Ground Power Unit 2 (backup)', type: 'GPU', category: 'GSE', system: 'Ground support equipment', locationId: 'LOC-GSE', criticality: 'High', healthScore: 91, oem: 'Demo OEM', commissioned: '2027-03-01', pos: { x: 14, y: 46 }, utilisation: 0.31, battery: 96 }),
      asset({ id: 'AST-TUG-001', name: 'Tug tractor', type: 'Tug', category: 'GSE', system: 'Ground support equipment', locationId: 'LOC-GSE', criticality: 'Medium', healthScore: 88, oem: 'Demo OEM', commissioned: '2027-03-01', pos: { x: 22, y: 50 }, utilisation: 0.48, battery: 71 }),
      asset({ id: 'AST-BELT-001', name: 'Belt loader', type: 'Belt loader', category: 'GSE', system: 'Ground support equipment', locationId: 'LOC-GSE', criticality: 'Medium', healthScore: 86, oem: 'Demo OEM', commissioned: '2027-03-01', pos: { x: 40, y: 48 }, utilisation: 0.4, battery: 77 }),
      asset({ id: 'AST-HVAC-001', name: 'Terminal HVAC chiller', type: 'HVAC', category: 'Facility', system: 'Building services', locationId: 'LOC-UTILITY', criticality: 'High', healthScore: 84, oem: 'Demo OEM', commissioned: '2027-02-10', pos: { x: 70, y: 12 }, utilisation: 0.66 }),
      asset({ id: 'AST-GEN-001', name: 'Standby generator', type: 'Generator', category: 'Facility', system: 'Electrical', locationId: 'LOC-UTILITY', criticality: 'High', healthScore: 93, oem: 'Demo OEM', commissioned: '2027-02-10', pos: { x: 84, y: 12 }, utilisation: 0.05 }),
      asset({ id: 'AST-AFL-001', name: 'Airfield lighting circuit (read-only)', type: 'AFL', category: 'Facility', system: 'Airfield lighting', locationId: 'LOC-APR-DEMO', criticality: 'High', healthScore: 95, oem: 'Demo OEM', commissioned: '2027-02-01', pos: { x: 50, y: 4 }, utilisation: 0.5, readOnly: true }),
      asset({ id: 'AST-COR-001', name: 'Coastal structure sensor set', type: 'Corrosion', category: 'Structure', system: 'Structures', locationId: 'LOC-APR-DEMO', criticality: 'Medium', healthScore: 81, oem: 'Demo OEM', commissioned: '2027-02-01', pos: { x: 92, y: 40 }, utilisation: 1 }),
      asset({ id: 'AST-PV-001', name: 'Rooftop PV array', type: 'Solar PV', category: 'Energy', system: 'Renewable energy', locationId: 'LOC-UTILITY', criticality: 'Medium', healthScore: 96, oem: 'Demo OEM', commissioned: '2027-02-01', pos: { x: 62, y: 20 }, utilisation: 0.58 }),
      asset({ id: 'AST-BESS-001', name: 'Battery storage', type: 'BESS', category: 'Energy', system: 'Renewable energy', locationId: 'LOC-UTILITY', criticality: 'Medium', healthScore: 94, oem: 'Demo OEM', commissioned: '2027-02-01', pos: { x: 76, y: 22 }, utilisation: 0.44, battery: 68 }),
    ],
    telemetry,
    workOrders: [
      { id: 'WO-000', assetId: 'AST-HVAC-001', type: 'Preventive', title: 'Quarterly filter replacement', status: 'Closed', ownerId: 'ST-005', dueAt: at('08:00'), createdAt: at('07:00'), inspectionResult: 'pass', verifiedBy: 'engineer', closedAt: at('08:30'), history: [{ at: at('08:30'), text: 'Closed after inspection' }] },
    ],
    vehicles: [
      { id: 'VH-001', name: 'Executive Van', kind: 'Executive Van', seats: 6, status: 'available', partnerId: 'VEN-002' },
      { id: 'VH-002', name: 'Executive Sedan', kind: 'Executive Sedan', seats: 3, status: 'available', partnerId: 'VEN-002' },
      { id: 'VH-003', name: 'Shuttle', kind: 'Shuttle', seats: 12, status: 'assigned', partnerId: 'VEN-002' },
      { id: 'VH-H01', name: 'Helicopter transfer partner (concept)', kind: 'Helicopter (partner)', seats: 4, status: 'available' },
    ],
    trips: [
      { id: 'TRP-900', label: 'Hotel shuttle run', vehicleId: 'VH-003', driverId: 'ST-004', pickupAt: at('09:30'), dropoffAt: at('10:00'), status: 'Scheduled', destination: 'Partner hotel, Negara', version: 1 },
    ],
    parking: parking(),
    parkingReservations: [
      { id: 'PRK-901', slotId: 'P2-19', plate: 'DEMO-219', status: 'Reserved' },
      { id: 'PRK-902', slotId: 'P2-20', plate: 'DEMO-220', status: 'Reserved' },
    ],
    lounges: [
      { id: 'LNG-A', name: 'Lounge A', locationId: 'LOC-LOUNGE-A', capacity: 12, occupied: 4 },
      { id: 'LNG-B', name: 'Lounge B', locationId: 'LOC-LOUNGE-B', capacity: 8, occupied: 3 },
    ],
    reservations: [],
    alerts: [
      { id: 'ALR-000', sourceEventId: 'EVT-SEED', title: 'Weather advisory: light crosswind', detail: 'Informational only. No operational impact expected (simulated feed).', severity: 'info', origin: 'feed', status: 'Acknowledged', raisedAt: at('08:40'), acknowledgedAt: at('08:42'), impactRefs: [] },
    ],
    incidents: [],
    proposals: [],
    charges: [
      { id: 'CHG-A01', sourceType: 'flightMovement', sourceId: 'FLT-002', accountId: 'ACC-002', code: 'AERO-LDG', label: 'Landing (sample category)', quantity: 1, unitPrice: 3_200_000, tariffVersionId: 'TRF-V1', amount: 3_200_000, cost: 0, status: 'Eligible' },
      { id: 'CHG-A02', sourceType: 'flightMovement', sourceId: 'FLT-002', accountId: 'ACC-002', code: 'AERO-PRK', label: 'Aircraft parking (sample category)', quantity: 3, unitPrice: 450_000, tariffVersionId: 'TRF-V1', amount: 1_350_000, cost: 0, status: 'Eligible' },
    ],
    invoices: [],
    payments: [],
    tariffs: [
      { id: 'TRF-V1', validFrom: at('00:00'), status: 'Active', prices: { 'SVC-GH': 8_000_000, 'SVC-LNG': 750_000, 'SVC-CAT': 2_000_000, 'SVC-TRP': 2_500_000, 'SVC-VLT': 250_000 }, note: 'Illustrative demo tariff' },
    ],
    tenants: [
      { id: 'TEN-001', name: 'Demo Lounge Retail', category: 'Retail · F&B', sharePct: 10, reportedSales: 10_000_000 },
      { id: 'TEN-002', name: 'Demo Duty Lounge Café', category: 'F&B', sharePct: 12, reportedSales: 6_400_000 },
    ],
    recommendations: [
      { id: 'REC-E01', domain: 'M6', targetId: 'AST-HVAC-001', title: 'Pre-cool Lounge A 20 min later', why: 'Arrival load starts at 10:00; occupancy sample stays below 40% until then.', evidence: ['Occupancy sample 08:00–09:00', 'Weather feed 29 °C'], limitations: 'Simulated BMS data. Engineer must approve before any change.', impact: 'Projected 1,000 → 880 kWh/day (12% simulated saving)', state: 'Pending' },
      { id: 'REC-P01', domain: 'M8', targetId: 'SVC-LNG', title: 'Raise lounge access price 10% on peak days', why: 'Lounge A forecast above 85% on charter peak days.', evidence: ['Synthetic forecast', 'TRF-V1 price Rp750,000'], limitations: 'Applies to new quotations only. Regulated charges never change.', impact: 'Projected +Rp1.2M per peak day (simulation)', state: 'Pending' },
    ],
    feedback: [
      { id: 'FB-001', guestId: 'PAX-003', rating: 5, text: 'Smooth arrival, lounge was quiet.', sentiment: 'positive', at: at('07:40') },
      { id: 'FB-002', guestId: 'PAX-003', rating: 3, text: 'Catering came a little late.', sentiment: 'neutral', at: at('08:10') },
    ],
    events: [],
    notifications: [],
    processedRequests: [],
    offlineQueue: [],
    counters: {},
  }
}

/** Empty checklist for a new task. */
export const freshChecklist = () => CHECKLIST.map((label) => ({ label, done: false }))
