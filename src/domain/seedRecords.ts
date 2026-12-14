import type { Account, Asset, Charge, DemoState, Feedback, Flight, Guest, Journey, ParkingReservation, Staff, Tenant, Trip, Vehicle, WorkOrder } from './model'
import { addMin, at } from './time'

/**
 * The rest of the fictional day around the DEMO-101 story: enough records to list, filter and edit.
 * The story never touches them. Ids that a command also numbers (TRP, WO, FB, CHG, PRK) start at 901 so they cannot collide.
 */

export const staffMember = (id: string, name: string, role: string, skills: string[], shift: [string, string], cert = '2028-01-31', vendorId?: string): Staff => ({
  id,
  name,
  role,
  skills,
  certificationValidUntil: cert,
  shiftStart: at(shift[0]),
  shiftEnd: at(shift[1]),
  vendorId,
})

export const newAsset = (a: Omit<Asset, 'lastTelemetryAt' | 'availability' | 'health'> & Partial<Pick<Asset, 'availability' | 'health'>>): Asset => ({
  availability: 'Available',
  health: 'Normal',
  lastTelemetryAt: at('09:00'),
  ...a,
})

const flight = (id: string, displayNo: string, direction: Flight['direction'], category: string, time: string, accountId: string, stand: string, status: Flight['status'] = 'scheduled'): Flight => ({
  id, displayNo, direction, category, scheduledAt: at(time), estimatedAt: at(time), status, sourceVersion: 1, updatedAt: at('09:00'), accountId, stand,
})

const FLIGHTS: readonly Flight[] = [
  flight('FLT-005', 'DEMO-105', 'arrival', 'Private charter · light jet', '06:45', 'ACC-003', 'Remote 1', 'landed'),
  flight('FLT-006', 'DEMO-206', 'departure', 'Turboprop charter', '07:30', 'ACC-004', 'Remote 2', 'departed'),
  flight('FLT-007', 'DEMO-107', 'arrival', 'Helicopter transfer', '08:10', 'ACC-005', 'Helipad', 'landed'),
  flight('FLT-008', 'DEMO-208', 'departure', 'Private charter · light jet', '08:40', 'ACC-003', 'Remote 1', 'departed'),
  flight('FLT-009', 'DEMO-109', 'arrival', 'Business jet', '11:15', 'ACC-006', 'Remote 2'),
  flight('FLT-010', 'DEMO-210', 'departure', 'Helicopter transfer', '11:45', 'ACC-005', 'Helipad'),
  flight('FLT-011', 'DEMO-111', 'arrival', 'Private charter · heavy jet', '14:20', 'ACC-007', 'Remote 3'),
  flight('FLT-012', 'DEMO-212', 'departure', 'Business jet', '15:10', 'ACC-006', 'Remote 2'),
  flight('FLT-013', 'DEMO-113', 'arrival', 'Medical charter', '17:30', 'ACC-008', 'Remote 1'),
  flight('FLT-014', 'DEMO-214', 'departure', 'Private charter · heavy jet', '19:00', 'ACC-007', 'Remote 3'),
]

const ACCOUNTS: readonly Account[] = [
  { id: 'ACC-003', name: 'Demo Island Charter', type: 'charter' },
  { id: 'ACC-004', name: 'Demo Archipelago Air', type: 'operator' },
  { id: 'ACC-005', name: 'Demo Heli Services', type: 'operator' },
  { id: 'ACC-006', name: 'Demo Resource Holdings', type: 'corporate' },
  { id: 'ACC-007', name: 'Demo Global Executive Jets', type: 'charter' },
  { id: 'ACC-008', name: 'Demo Medical Transfer', type: 'operator' },
  { id: 'ACC-009', name: 'Demo Resort Group', type: 'corporate' },
  { id: 'ACC-010', name: 'Demo Events Company', type: 'corporate' },
]

const guest = (n: number, letter: string, accountId: string, language: Guest['language'], tier: Guest['tier'], preference: string, biometricConsent = false): Guest => ({
  id: `PAX-${String(n).padStart(3, '0')}`,
  name: `Guest ${letter}`,
  accountId,
  language,
  tier,
  preference,
  biometricConsent,
  consentUpdatedAt: biometricConsent ? at('08:00') : undefined,
})
const GUESTS: readonly Guest[] = [
  guest(4, 'D', 'ACC-002', 'EN', 'CIP', 'Aisle seat in the shuttle'),
  guest(5, 'E', 'ACC-003', 'ID', 'VIP', 'Halal catering', true),
  guest(6, 'F', 'ACC-003', 'ID', 'VIP', 'Child seat in the car'),
  guest(7, 'G', 'ACC-005', 'EN', 'CIP', 'No preference recorded'),
  guest(8, 'H', 'ACC-006', 'EN', 'VIP', 'Meeting room on arrival', true),
  guest(9, 'I', 'ACC-006', 'ID', 'CIP', 'Coffee, no sugar'),
  guest(10, 'J', 'ACC-006', 'EN', 'CIP', 'No preference recorded'),
  guest(11, 'K', 'ACC-007', 'EN', 'VIP', 'Gluten-free catering', true),
  guest(12, 'L', 'ACC-007', 'EN', 'VIP', 'Extra luggage space'),
  guest(13, 'M', 'ACC-007', 'ID', 'CIP', 'Quiet lounge corner'),
  guest(14, 'N', 'ACC-008', 'ID', 'CIP', 'Wheelchair at the aircraft'),
  guest(15, 'O', 'ACC-009', 'EN', 'VIP', 'Golf bags in the car', true),
  guest(16, 'P', 'ACC-010', 'ID', 'CIP', 'Late check-in at the hotel'),
]

const journey = (n: number, accountId: string, flightId: string, guestIds: string[], status: Journey['status']): Journey => ({
  id: `JRN-${String(n).padStart(3, '0')}`, accountId, flightId, guestIds, conciergeId: 'ST-001', status, clearance: 'Authorized processing pending (simulated)', notifications: [],
})
const JOURNEYS: readonly Journey[] = [
  journey(3, 'ACC-003', 'FLT-005', ['PAX-005', 'PAX-006'], 'completed'),
  journey(4, 'ACC-005', 'FLT-007', ['PAX-007'], 'completed'),
  journey(5, 'ACC-006', 'FLT-009', ['PAX-008', 'PAX-009', 'PAX-010'], 'registered'),
  journey(6, 'ACC-007', 'FLT-011', ['PAX-011', 'PAX-012', 'PAX-013'], 'registered'),
  journey(7, 'ACC-008', 'FLT-013', ['PAX-014'], 'registered'),
]

const STAFF: readonly Staff[] = [
  staffMember('ST-011', 'Concierge A', 'Concierge', ['concierge'], ['14:00', '22:00']),
  staffMember('ST-012', 'Concierge B', 'Concierge', ['concierge'], ['14:00', '22:00'], '2027-09-30'),
  staffMember('ST-013', 'Ground operator D', 'Ground operator', ['ground'], ['14:00', '22:00'], '2028-03-31', 'VEN-001'),
  staffMember('ST-014', 'Ground operator E', 'Ground operator', ['ground'], ['14:00', '22:00'], '2028-03-31', 'VEN-001'),
  staffMember('ST-015', 'Ground operator F', 'Ground operator', ['ground'], ['14:00', '22:00'], '2027-07-31', 'VEN-001'),
  staffMember('ST-016', 'Driver B', 'Driver', ['driver'], ['06:00', '14:00'], '2028-01-31', 'VEN-002'),
  staffMember('ST-017', 'Driver C', 'Driver', ['driver'], ['14:00', '22:00'], '2028-01-31', 'VEN-002'),
  staffMember('ST-018', 'Driver D', 'Driver', ['driver'], ['14:00', '22:00'], '2027-05-31', 'VEN-002'),
  staffMember('ST-019', 'Electrical engineer', 'Engineer', ['engineer'], ['06:00', '14:00']),
  staffMember('ST-020', 'Mechanical engineer', 'Engineer', ['engineer'], ['14:00', '22:00']),
  staffMember('ST-021', 'Evening supervisor', 'Supervisor', ['ground', 'supervisor'], ['14:00', '22:00']),
  staffMember('ST-022', 'Night duty manager', 'Duty manager', ['aocc'], ['18:00', '23:00']),
  staffMember('ST-023', 'Airside controller', 'Airside controller', ['airside'], ['06:00', '14:00']),
  staffMember('ST-024', 'Security supervisor', 'Security supervisor', ['avsec'], ['06:00', '14:00']),
  staffMember('ST-025', 'Security officer A', 'Security officer', ['avsec'], ['06:00', '14:00']),
  staffMember('ST-026', 'Security officer B', 'Security officer', ['avsec'], ['14:00', '22:00']),
  staffMember('ST-027', 'Airside operations officer', 'Airside officer', ['airside'], ['06:00', '14:00']),
  staffMember('ST-028', 'Fire and rescue lead', 'Fire and rescue', ['rescue'], ['06:00', '18:00']),
]

const gse = (id: string, name: string, type: string, healthScore: number, x: number, y: number, utilisation: number, battery: number, more: Partial<Asset> = {}) =>
  newAsset({ id, name, type, category: 'GSE', system: 'Ground support equipment', locationId: 'LOC-GSE', criticality: 'Medium', healthScore, oem: 'Demo OEM', commissioned: '2027-03-01', pos: { x, y }, utilisation, battery, ...more })
const plant = (id: string, name: string, type: string, category: Asset['category'], system: string, locationId: string, healthScore: number, utilisation: number, more: Partial<Asset> = {}) =>
  newAsset({ id, name, type, category, system, locationId, criticality: 'Medium', healthScore, oem: 'Demo OEM', commissioned: '2027-02-10', pos: { x: 80, y: 30 }, utilisation, ...more })
const ASSETS: readonly Asset[] = [
  gse('AST-STAIR-001', 'Passenger stairs', 'Stairs', 90, 34, 53, 0.36, 82),
  gse('AST-CART-001', 'Baggage cart set', 'Cart', 92, 27, 43, 0.52, 88),
  gse('AST-WATER-001', 'Potable water truck', 'Service truck', 79, 9, 52, 0.28, 64, { availability: 'UnderMaintenance', criticality: 'Low' }),
  gse('AST-AMBU-001', 'Ambulift', 'Ambulift', 94, 54, 53, 0.12, 97, { criticality: 'High' }),
  plant('AST-HVAC-002', 'Lounge air handling unit', 'HVAC', 'Facility', 'Building services', 'LOC-UTILITY', 87, 0.61),
  plant('AST-PUMP-001', 'Fire water pump', 'Pump', 'Facility', 'Fire protection', 'LOC-UTILITY', 96, 0.02, { criticality: 'High' }),
  plant('AST-PUMP-002', 'Clean water pump', 'Pump', 'Facility', 'Water supply', 'LOC-UTILITY', 83, 0.47),
  plant('AST-TRF-001', 'Main transformer', 'Transformer', 'Facility', 'Electrical', 'LOC-UTILITY', 95, 0.54, { criticality: 'High' }),
  plant('AST-UPS-001', 'Control room UPS', 'UPS', 'Facility', 'Electrical', 'LOC-UTILITY', 91, 0.33, { criticality: 'High', battery: 100 }),
  plant('AST-GATE-001', 'Car park gate and ANPR camera', 'Gate', 'Facility', 'Access control', 'LOC-UTILITY', 89, 0.4, { criticality: 'Low' }),
  plant('AST-PV-002', 'Car park PV canopy', 'Solar PV', 'Energy', 'Renewable energy', 'LOC-UTILITY', 93, 0.55),
  plant('AST-EVC-001', 'EV charger pair', 'EV charger', 'Energy', 'Renewable energy', 'LOC-UTILITY', 88, 0.22, { criticality: 'Low' }),
  plant('AST-WALL-001', 'Seawall section A', 'Seawall', 'Structure', 'Structures', 'LOC-APR-DEMO', 80, 1, { criticality: 'High' }),
  plant('AST-ROOF-001', 'Terminal roof structure', 'Roof', 'Structure', 'Structures', 'LOC-APR-DEMO', 92, 1),
]

const order = (n: number, assetId: string, type: WorkOrder['type'], title: string, status: WorkOrder['status'], ownerId: string, due: string, created: string): WorkOrder => ({
  id: `WO-${n}`,
  assetId,
  type,
  title,
  status,
  ownerId,
  dueAt: at(due),
  createdAt: at(created),
  ...(status === 'Closed' ? { inspectionResult: 'pass' as const, verifiedBy: 'engineer' as const, closedAt: at(due) } : {}),
  history: [{ at: at(created), text: 'Created' }],
})
const WORK_ORDERS: readonly WorkOrder[] = [
  order(901, 'AST-WATER-001', 'Corrective', 'Replace leaking hose reel', 'InProgress', 'ST-019', '13:00', '06:30'),
  order(902, 'AST-PUMP-002', 'Preventive', 'Monthly seal inspection', 'Assigned', 'ST-019', '12:00', '06:40'),
  order(903, 'AST-TRF-001', 'Preventive', 'Thermal scan of the main transformer', 'Approved', 'ST-019', '13:30', '07:00'),
  order(904, 'AST-WALL-001', 'Condition-based', 'Check rust on section A anchors', 'Approved', 'ST-005', '14:30', '07:15'),
  order(905, 'AST-GATE-001', 'Corrective', 'Clean the ANPR camera lens', 'Closed', 'ST-005', '08:15', '07:20'),
  order(906, 'AST-EVC-001', 'Corrective', 'Reset charger 2 after a fault', 'Closed', 'ST-019', '08:40', '07:30'),
  order(907, 'AST-HVAC-002', 'Preventive', 'Replace lounge air filters', 'Draft', 'ST-020', '17:00', '08:00'),
  order(908, 'AST-AMBU-001', 'Preventive', 'Weekly lift safety test', 'Draft', 'ST-020', '18:00', '08:10'),
  order(909, 'AST-UPS-001', 'Preventive', 'Battery discharge test', 'Assigned', 'ST-019', '11:30', '08:20'),
]

const VEHICLES: readonly Vehicle[] = [
  { id: 'VH-004', name: 'Executive Van 2', kind: 'Executive Van', seats: 6, status: 'assigned', partnerId: 'VEN-002' },
  { id: 'VH-005', name: 'Executive Sedan 2', kind: 'Executive Sedan', seats: 3, status: 'assigned', partnerId: 'VEN-002' },
  { id: 'VH-006', name: 'Executive Sedan 3', kind: 'Executive Sedan', seats: 3, status: 'available', partnerId: 'VEN-002' },
  { id: 'VH-007', name: 'Shuttle 2', kind: 'Shuttle', seats: 12, status: 'assigned', partnerId: 'VEN-002' },
  { id: 'VH-008', name: 'Crew shuttle', kind: 'Shuttle', seats: 10, status: 'available', partnerId: 'VEN-002' },
]

const trip = (n: number, label: string, vehicleId: string, driverId: string, pickup: string, minutes: number, status: Trip['status'], destination: string): Trip => ({
  id: `TRP-${n}`, label, vehicleId, driverId, pickupAt: at(pickup), dropoffAt: addMin(at(pickup), minutes), status, destination, version: 1,
})
const TRIPS: readonly Trip[] = [
  trip(901, 'Crew transfer', 'VH-008', 'ST-016', '06:50', 30, 'Verified', 'Crew hotel, Negara'),
  trip(902, 'Guest E hotel transfer', 'VH-004', 'ST-016', '07:40', 45, 'Verified', 'Partner hotel, Medewi (demo)'),
  trip(903, 'Guest G town transfer', 'VH-005', 'ST-016', '08:30', 25, 'Verified', 'Negara town'),
  trip(904, 'Ferry port run', 'VH-007', 'ST-016', '10:00', 60, 'Scheduled', 'Gilimanuk ferry port'),
  trip(905, 'Guest H meeting transfer', 'VH-004', 'ST-016', '11:40', 40, 'Scheduled', 'Regency office, Negara'),
  trip(906, 'Afternoon hotel shuttle', 'VH-003', 'ST-017', '14:30', 30, 'Scheduled', 'Partner hotel, Negara'),
  trip(907, 'Guest K villa transfer', 'VH-005', 'ST-017', '15:10', 55, 'Scheduled', 'Villa, Medewi (demo)'),
]

const TENANTS: readonly Tenant[] = [
  { id: 'TEN-003', name: 'Demo Balinese Craft', category: 'Retail · Souvenir', sharePct: 15, reportedSales: 4_800_000 },
  { id: 'TEN-004', name: 'Demo Spa Lounge', category: 'Wellness', sharePct: 18, reportedSales: 7_250_000 },
  { id: 'TEN-005', name: 'Demo Car Rental Desk', category: 'Services', sharePct: 8, reportedSales: 12_600_000 },
  { id: 'TEN-006', name: 'Demo Money Changer', category: 'Services', sharePct: 5, reportedSales: 18_400_000 },
  { id: 'TEN-007', name: 'Demo Juice Bar', category: 'F&B', sharePct: 12, reportedSales: 3_150_000 },
  { id: 'TEN-008', name: 'Demo Fashion Corner', category: 'Retail · Fashion', sharePct: 14, reportedSales: 5_900_000 },
]

const feedback = (n: number, guestId: string, rating: number, text: string, sentiment: Feedback['sentiment'], time: string): Feedback => ({ id: `FB-${n}`, guestId, rating, text, sentiment, at: at(time) })
const FEEDBACK: readonly Feedback[] = [
  feedback(901, 'PAX-005', 5, 'The car was waiting when we came out.', 'positive', '07:55'),
  feedback(902, 'PAX-006', 4, 'Friendly staff, easy with a child.', 'positive', '07:58'),
  feedback(903, 'PAX-007', 5, 'Fast and quiet.', 'positive', '08:45'),
  feedback(904, 'PAX-007', 3, 'More signs from the helipad would help.', 'neutral', '08:48'),
]

const movement = (n: number, flightId: string, accountId: string, code: string, label: string, quantity: number, unitPrice: number): Charge => ({
  id: `CHG-${n}`, sourceType: 'flightMovement', sourceId: flightId, accountId, code, label, quantity, unitPrice, tariffVersionId: 'TRF-V1', amount: quantity * unitPrice, cost: 0, status: 'Eligible',
})
const CHARGES: readonly Charge[] = [
  movement(901, 'FLT-005', 'ACC-003', 'AERO-LDG', 'Landing (sample category)', 1, 1_900_000),
  movement(902, 'FLT-005', 'ACC-003', 'AERO-PRK', 'Aircraft parking (sample category)', 2, 450_000),
  movement(903, 'FLT-006', 'ACC-004', 'AERO-LDG', 'Landing (sample category)', 1, 2_400_000),
  movement(904, 'FLT-007', 'ACC-005', 'AERO-LDG', 'Landing (sample category)', 1, 950_000),
]

const booking = (n: number, slotId: string, plate: number, status: ParkingReservation['status'], anpr: ParkingReservation['anpr'] = 'matched'): ParkingReservation => ({ id: `PRK-${n}`, slotId, plate: `DEMO-${plate}`, status, anpr })
const PARKING: readonly ParkingReservation[] = [
  booking(903, 'P1-01', 101, 'Occupied'),
  booking(904, 'P1-02', 102, 'Occupied'),
  booking(905, 'P1-03', 103, 'Occupied', 'manual'),
  booking(906, 'P1-04', 104, 'Occupied'),
  booking(907, 'P2-11', 111, 'Occupied'),
  booking(908, 'P2-12', 112, 'Occupied'),
  booking(909, 'P3-21', 321, 'Released'),
  booking(910, 'P3-22', 322, 'Released', 'manual'),
  booking(911, 'P3-25', 325, 'Released'),
]

/** Adds the day's other records behind the story's own, so every lookup for the story still finds its record first. */
export function withDay(s: DemoState): DemoState {
  return {
    ...s,
    flights: [...s.flights, ...FLIGHTS],
    accounts: [...s.accounts, ...ACCOUNTS],
    guests: [...s.guests, ...GUESTS],
    journeys: [...s.journeys, ...JOURNEYS],
    staff: [...s.staff, ...STAFF],
    assets: [...s.assets, ...ASSETS],
    workOrders: [...s.workOrders, ...WORK_ORDERS],
    vehicles: [...s.vehicles, ...VEHICLES],
    trips: [...s.trips, ...TRIPS],
    parkingReservations: [...s.parkingReservations, ...PARKING],
    parking: s.parking.map((p) => ({ ...p, reservationId: p.reservationId ?? PARKING.find((r) => r.slotId === p.id && r.status === 'Occupied')?.id })),
    tenants: [...s.tenants, ...TENANTS],
    feedback: [...s.feedback, ...FEEDBACK],
    charges: [...s.charges, ...CHARGES],
  }
}
