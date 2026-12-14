import { ROLES } from './catalogue'
import type { Account, Asset, DemoState, Flight, Guest, ParkingReservation, RoleId, Staff, Tenant, Trip, Vehicle, WorkOrder } from './model'
import { at, isBefore, overlaps, wita } from './time'

/**
 * The records people list, add, change and delete by hand. Each type says which columns and fields it has, who owns it,
 * and when a record is locked. Statuses that belong to a workflow (work orders, trips, parking) are shown, never edited.
 */
export interface Option {
  value: string
  label: string
}
/** What a form holds: one string per field, as typed or picked. */
export type Form = Record<string, string>

export interface Field {
  key: string
  label: string
  kind: 'text' | 'number' | 'money' | 'time' | 'date' | 'select'
  options?: (s: DemoState) => readonly Option[]
  min?: number
  max?: number
  hint?: string
  /** Value a new record starts with. */
  initial?: string
}
export interface Column<T> {
  label: string
  of: (r: T, s: DemoState) => string | number
  kind?: 'money' | 'percent' | 'status'
}
export interface Metric {
  label: string
  value: number
  kind?: 'money' | 'percent'
  basis: string
  /** Status the tile filters the table by. */
  status?: string
}
export interface RecordType<T extends { id: string }> {
  one: string
  many: string
  module: string
  about: string
  /** The only role that may save or delete. */
  owner: RoleId
  list: (s: DemoState) => T[]
  columns: readonly Column<T>[]
  /** Drives the filter chips. */
  status: (r: T, s: DemoState) => string
  /** Drives the second filter and the breakdown. */
  group: { label: string; of: (r: T, s: DemoState) => string }
  summary: (rows: readonly T[], s: DemoState) => readonly Metric[]
  fields: readonly Field[]
  form: (r: T) => Form
  /** Rules that span fields or records. Returns a message per field. */
  check?: (f: Form, s: DemoState, id?: string) => Form
  prefix: (f: Form) => string
  build: (f: Form, s: DemoState, id: string, prev?: T) => T
  /** Why the record cannot be changed, if it cannot. */
  locked?: (r: T, s: DemoState) => string | undefined
  /** Why the record cannot be deleted, if it cannot. */
  inUse: (r: T, s: DemoState) => string | undefined
  /** Keeps other records in step after a save (`prev` set on a change) or a delete (`next` unset). */
  sync?: (s: DemoState, prev?: T, next?: T) => void
}

const pick = (...values: string[]): ((s: DemoState) => readonly Option[]) => {
  const options = values.map((value) => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) }))
  return () => options
}
const refs = (list: readonly { id: string; name: string }[]): readonly Option[] => list.map((x) => ({ value: x.id, label: `${x.name} (${x.id})` }))
const accounts = (s: DemoState) => refs(s.accounts)
const nameIn = (list: readonly { id: string; name: string }[], id?: string) => list.find((x) => x.id === id)?.name ?? '—'
const count = <T>(rows: readonly T[], test: (r: T) => boolean) => rows.filter(test).length
const sum = <T>(rows: readonly T[], of: (r: T) => number) => rows.reduce((t, r) => t + of(r), 0)
const users = (what: string, ids: readonly string[]) => (ids.length ? `Used by ${ids.slice(0, 2).join(' and ')}${ids.length > 2 ? ` and ${ids.length - 2} more` : ''}. Change ${what} first.` : undefined)
/** Records the guided flow looks up by id. */
const STORY = new Set(['AST-GPU-001', 'AST-GPU-002', 'AST-TUG-001', 'AST-BELT-001', 'AST-HVAC-001', 'AST-GEN-001', 'AST-AFL-001', 'AST-COR-001', 'AST-PV-001', 'AST-BESS-001', 'VH-001', 'TEN-001'])
const story = (id: string) => (STORY.has(id) ? 'The guided flow uses this record, so it stays.' : undefined)

export const LOCATIONS: Record<string, string> = { 'LOC-GSE': 'GSE yard', 'LOC-UTILITY': 'Utility plant', 'LOC-APR-DEMO': 'Apron and coastal edge' }
const SKILLS: Record<string, string[]> = {
  'Ground operator': ['ground'],
  Concierge: ['concierge'],
  Driver: ['driver'],
  Engineer: ['engineer'],
  Supervisor: ['ground', 'supervisor'],
  'Duty manager': ['aocc'],
  'Finance maker': ['finance'],
  'Finance checker': ['finance'],
}
const expired = (x: Staff, s: DemoState) => Date.parse(x.certificationValidUntil) < Date.parse(s.clock)
const CONCEPT = 'Helicopter (partner)'

const flights: RecordType<Flight> = {
  one: 'flight', many: 'Flights', module: 'M1', owner: 'duty',
  about: 'The flight schedule for the day. New estimates come from the airport database (AODB), so a person edits the plan and not the ETA.',
  list: (s) => s.flights,
  columns: [
    { label: 'Number', of: (f) => f.displayNo },
    { label: 'Direction', of: (f) => (f.direction === 'arrival' ? 'Arrival' : 'Departure') },
    { label: 'Aircraft', of: (f) => f.category },
    { label: 'Planned', of: (f) => wita(f.scheduledAt) },
    { label: 'Estimate', of: (f) => wita(f.estimatedAt) },
    { label: 'Operator', of: (f, s) => nameIn(s.accounts, f.accountId) },
    { label: 'Stand', of: (f) => f.stand ?? '—' },
    { label: 'Status', of: (f) => f.status, kind: 'status' },
  ],
  status: (f) => f.status,
  group: { label: 'Operator', of: (f, s) => nameIn(s.accounts, f.accountId) },
  summary: (rows) => [
    { label: 'Flights today', value: rows.length, basis: 'All flights in the schedule' },
    { label: 'Still to come', value: count(rows, (f) => f.status === 'scheduled'), status: 'scheduled', basis: 'Status scheduled' },
    { label: 'Delayed', value: count(rows, (f) => f.status === 'delayed'), status: 'delayed', basis: 'The AODB sent a later estimate' },
    { label: 'Arrivals', value: count(rows, (f) => f.direction === 'arrival'), basis: 'Direction arrival; the rest are departures' },
  ],
  fields: [
    { key: 'displayNo', label: 'Flight number', kind: 'text' },
    { key: 'direction', label: 'Direction', kind: 'select', options: pick('arrival', 'departure'), initial: 'arrival' },
    { key: 'category', label: 'Aircraft', kind: 'select', options: pick('Private charter · light jet', 'Private charter · midsize jet', 'Private charter · heavy jet', 'Business jet', 'Charter · regional jet', 'Turboprop charter', 'Helicopter transfer', 'Medical charter'), initial: 'Business jet' },
    { key: 'scheduledAt', label: 'Planned time (WITA)', kind: 'time' },
    { key: 'accountId', label: 'Operator', kind: 'select', options: accounts },
    { key: 'stand', label: 'Stand', kind: 'select', options: pick('Stand 1', 'Stand 2', 'Stand 3', 'Stand 4', 'Remote 1', 'Remote 2', 'Remote 3', 'Helipad'), initial: 'Remote 1' },
  ],
  form: (f) => ({ displayNo: f.displayNo, direction: f.direction, category: f.category, scheduledAt: wita(f.scheduledAt), accountId: f.accountId ?? '', stand: f.stand ?? '' }),
  check: (f, s, id): Form => (s.flights.some((x) => x.id !== id && x.displayNo.toLowerCase() === f.displayNo?.trim().toLowerCase()) ? { displayNo: 'Another flight already has this number' } : {}),
  prefix: () => 'FLT',
  build: (f, s, id, prev) => {
    const scheduledAt = at(f.scheduledAt!)
    const moved = prev && !prev.previousEstimate && prev.scheduledAt !== scheduledAt
    return {
      id, status: 'scheduled', sourceVersion: 1, ...prev,
      displayNo: f.displayNo!, direction: f.direction as Flight['direction'], category: f.category!, accountId: f.accountId, stand: f.stand,
      scheduledAt, estimatedAt: prev && !moved ? prev.estimatedAt : scheduledAt, updatedAt: s.clock,
    }
  },
  locked: (f) => (f.status === 'landed' || f.status === 'departed' ? `This flight has ${f.status}. Past flights stay as they were.` : undefined),
  inUse: (f, s) => users('those records', [...s.journeys.filter((j) => j.flightId === f.id), ...s.charges.filter((c) => c.sourceId === f.id)].map((x) => x.id)),
}

const accountType: RecordType<Account> = {
  one: 'customer', many: 'Customers', module: 'M8', owner: 'financeMaker',
  about: 'Charter companies, operators and corporate accounts that receive invoices.',
  list: (s) => s.accounts,
  columns: [
    { label: 'Name', of: (a) => a.name },
    { label: 'Type', of: (a) => a.type, kind: 'status' },
    { label: 'Flights', of: (a, s) => count(s.flights, (f) => f.accountId === a.id) },
    { label: 'Guests', of: (a, s) => count(s.guests, (g) => g.accountId === a.id) },
    { label: 'Charges', of: (a, s) => sum(s.charges.filter((c) => c.accountId === a.id), (c) => c.amount), kind: 'money' },
    { label: 'Invoices', of: (a, s) => count(s.invoices, (i) => i.accountId === a.id) },
  ],
  status: (a) => a.type,
  group: { label: 'Type', of: (a) => a.type },
  summary: (rows, s) => [
    { label: 'Customers', value: rows.length, basis: 'All accounts' },
    { label: 'Charter companies', value: count(rows, (a) => a.type === 'charter'), status: 'charter', basis: 'Type charter' },
    { label: 'Flying today', value: count(rows, (a) => s.flights.some((f) => f.accountId === a.id)), basis: 'Accounts with a flight in the schedule' },
    { label: 'Charges so far', value: sum(s.charges, (c) => c.amount), kind: 'money', basis: 'Verified services and flight movements' },
  ],
  fields: [
    { key: 'name', label: 'Company name', kind: 'text' },
    { key: 'type', label: 'Type', kind: 'select', options: pick('charter', 'operator', 'corporate'), initial: 'charter' },
  ],
  form: (a) => ({ name: a.name, type: a.type }),
  prefix: () => 'ACC',
  build: (f, _s, id) => ({ id, name: f.name!, type: f.type as Account['type'] }),
  inUse: (a, s) => users('those records', [...s.flights, ...s.guests, ...s.journeys, ...s.orders, ...s.charges, ...s.invoices].filter((x) => x.accountId === a.id).map((x) => x.id)),
}

const guests: RecordType<Guest> = {
  one: 'guest', many: 'Guests', module: 'M3', owner: 'concierge',
  about: 'VIP and CIP guests with their preferences. Only the guest can switch face check-in on or off.',
  list: (s) => s.guests,
  columns: [
    { label: 'Name', of: (g) => g.name },
    { label: 'Tier', of: (g) => g.tier, kind: 'status' },
    { label: 'Account', of: (g, s) => nameIn(s.accounts, g.accountId) },
    { label: 'Language', of: (g) => (g.language === 'ID' ? 'Indonesian' : 'English') },
    { label: 'Preference', of: (g) => g.preference },
    { label: 'Journey', of: (g, s) => s.journeys.find((j) => j.guestIds.includes(g.id))?.id ?? 'None' },
    { label: 'Face check-in', of: (g) => (g.biometricConsent ? 'Allowed' : 'Not allowed') },
  ],
  status: (g) => g.tier,
  group: { label: 'Account', of: (g, s) => nameIn(s.accounts, g.accountId) },
  summary: (rows, s) => [
    { label: 'Guests', value: rows.length, basis: 'All guest profiles' },
    { label: 'VIP', value: count(rows, (g) => g.tier === 'VIP'), status: 'VIP', basis: 'Tier VIP' },
    { label: 'Face check-in allowed', value: rows.length ? count(rows, (g) => g.biometricConsent) / rows.length : 0, kind: 'percent', basis: 'Guests who gave consent / all guests' },
    { label: 'Without a journey', value: count(rows, (g) => !s.journeys.some((j) => j.guestIds.includes(g.id))), basis: 'Profiles not linked to a journey today' },
  ],
  fields: [
    { key: 'name', label: 'Name or alias', kind: 'text', hint: 'Use an alias. This demo holds no real names.' },
    { key: 'tier', label: 'Tier', kind: 'select', options: pick('VIP', 'CIP'), initial: 'VIP' },
    { key: 'accountId', label: 'Account', kind: 'select', options: accounts },
    { key: 'language', label: 'Language', kind: 'select', options: () => [{ value: 'ID', label: 'Indonesian' }, { value: 'EN', label: 'English' }], initial: 'ID' },
    { key: 'preference', label: 'Preference', kind: 'text', initial: 'No preference recorded' },
  ],
  form: (g) => ({ name: g.name, tier: g.tier, accountId: g.accountId, language: g.language, preference: g.preference }),
  prefix: () => 'PAX',
  build: (f, _s, id, prev) => ({ id, biometricConsent: false, ...prev, name: f.name!, tier: f.tier as Guest['tier'], accountId: f.accountId!, language: f.language as Guest['language'], preference: f.preference! }),
  inUse: (g, s) => users('those records', [...s.journeys.filter((j) => j.guestIds.includes(g.id)), ...s.feedback.filter((x) => x.guestId === g.id)].map((x) => x.id)),
}

const staff: RecordType<Staff> = {
  one: 'staff member', many: 'Staff', module: 'M5', owner: 'supervisor',
  about: 'Everyone on shift, with role, certificate and working hours. The planner reads this list.',
  list: (s) => s.staff,
  columns: [
    { label: 'Name', of: (x) => x.name },
    { label: 'Role', of: (x) => x.role },
    { label: 'Shift', of: (x) => `${wita(x.shiftStart)}–${wita(x.shiftEnd)}` },
    { label: 'Employer', of: (x) => employer(x.vendorId) },
    { label: 'Certificate until', of: (x) => x.certificationValidUntil },
    { label: 'Status', of: (x, s) => staff.status(x, s), kind: 'status' },
  ],
  status: (x, s) => (expired(x, s) ? 'Certificate expired' : isBefore(x.shiftStart, s.clock) || x.shiftStart === s.clock ? (isBefore(s.clock, x.shiftEnd) ? 'On shift' : 'Shift ended') : 'Later today'),
  group: { label: 'Role', of: (x) => x.role },
  summary: (rows, s) => [
    { label: 'Staff', value: rows.length, basis: 'Everyone on the roster today' },
    { label: 'On shift now', value: count(rows, (x) => staff.status(x, s) === 'On shift'), status: 'On shift', basis: 'Shift covers the demo clock and the certificate is valid' },
    { label: 'Certificate expired', value: count(rows, (x) => expired(x, s)), status: 'Certificate expired', basis: 'These people cannot take a task' },
    { label: 'From partners', value: rows.length ? count(rows, (x) => !!x.vendorId) / rows.length : 0, kind: 'percent', basis: 'Employed by a partner company / all staff' },
  ],
  fields: [
    { key: 'name', label: 'Name or position', kind: 'text' },
    { key: 'role', label: 'Role', kind: 'select', options: pick(...Object.keys(SKILLS)), initial: 'Ground operator', hint: 'The role sets which tasks this person can take.' },
    { key: 'shiftStart', label: 'Shift starts (WITA)', kind: 'time', initial: '14:00' },
    { key: 'shiftEnd', label: 'Shift ends (WITA)', kind: 'time', initial: '22:00' },
    { key: 'certificationValidUntil', label: 'Certificate until', kind: 'date', initial: '2028-07-15' },
    { key: 'vendorId', label: 'Employer', kind: 'select', options: () => [{ value: 'own', label: employer() }, { value: 'VEN-001', label: employer('VEN-001') }, { value: 'VEN-002', label: employer('VEN-002') }], initial: 'own' },
  ],
  form: (x) => ({ name: x.name, role: x.role, shiftStart: wita(x.shiftStart), shiftEnd: wita(x.shiftEnd), certificationValidUntil: x.certificationValidUntil, vendorId: x.vendorId ?? 'own' }),
  check: (f): Form => (f.shiftEnd! <= f.shiftStart! ? { shiftEnd: 'The shift must end after it starts' } : {}),
  prefix: () => 'ST',
  build: (f, _s, id) => ({ id, name: f.name!, role: f.role!, skills: [...(SKILLS[f.role!] ?? [])], shiftStart: at(f.shiftStart!), shiftEnd: at(f.shiftEnd!), certificationValidUntil: f.certificationValidUntil!, vendorId: f.vendorId === 'own' ? undefined : f.vendorId }),
  inUse: (x, s) => {
    const role = Object.values(ROLES).find((r) => r.person.startsWith(`${x.id} `))
    if (role) return `This person plays the ${role.name} role in the demo, so the record stays.`
    return users('those records', [...s.assignments.filter((a) => a.staffId === x.id), ...s.trips.filter((t) => t.driverId === x.id), ...s.workOrders.filter((w) => w.ownerId === x.id), ...s.journeys.filter((j) => j.conciergeId === x.id)].map((r) => r.id))
  },
}
function employer(vendorId?: string) {
  return vendorId === 'VEN-001' ? 'Ground partner' : vendorId === 'VEN-002' ? 'Mobility partner' : 'Airport'
}

const assets: RecordType<Asset> = {
  one: 'asset', many: 'Assets', module: 'M6', owner: 'engineer',
  about: 'Every machine, system and structure. Availability follows the maintenance hold and release steps.',
  list: (s) => s.assets,
  columns: [
    { label: 'Name', of: (a) => a.name },
    { label: 'Type', of: (a) => a.type },
    { label: 'Location', of: (a) => LOCATIONS[a.locationId] ?? a.locationId },
    { label: 'Criticality', of: (a) => a.criticality, kind: 'status' },
    { label: 'Health', of: (a) => a.healthScore },
    { label: 'Open work', of: (a, s) => count(s.workOrders, (w) => w.assetId === a.id && w.status !== 'Closed') },
    { label: 'Availability', of: (a) => a.availability, kind: 'status' },
  ],
  status: (a) => a.availability,
  group: { label: 'Category', of: (a) => a.category },
  summary: (rows) => [
    { label: 'Assets', value: rows.length, basis: 'All registered assets' },
    { label: 'Available', value: count(rows, (a) => a.availability === 'Available'), status: 'Available', basis: 'Ready for use now' },
    { label: 'On hold', value: count(rows, (a) => a.availability === 'MaintenanceHold'), status: 'MaintenanceHold', basis: 'An engineer approved a maintenance hold' },
    { label: 'Average health', value: rows.length ? Math.round(sum(rows, (a) => a.healthScore) / rows.length) : 0, basis: 'Mean health score out of 100 (illustrative)' },
  ],
  fields: [
    { key: 'name', label: 'Name', kind: 'text' },
    { key: 'type', label: 'Type', kind: 'text', hint: 'For example: Tug, Pump, HVAC' },
    { key: 'category', label: 'Category', kind: 'select', options: pick('GSE', 'Facility', 'Energy', 'Structure'), initial: 'Facility' },
    { key: 'system', label: 'System', kind: 'text', initial: 'Building services' },
    { key: 'locationId', label: 'Location', kind: 'select', options: () => Object.entries(LOCATIONS).map(([value, label]) => ({ value, label })), initial: 'LOC-UTILITY' },
    { key: 'criticality', label: 'Criticality', kind: 'select', options: pick('High', 'Medium', 'Low'), initial: 'Medium' },
    { key: 'healthScore', label: 'Health score', kind: 'number', min: 0, max: 100, initial: '100' },
    { key: 'oem', label: 'Maker', kind: 'text', initial: 'Demo OEM' },
    { key: 'commissioned', label: 'In service since', kind: 'date', initial: '2027-07-15' },
  ],
  form: (a) => ({ name: a.name, type: a.type, category: a.category, system: a.system, locationId: a.locationId, criticality: a.criticality, healthScore: String(a.healthScore), oem: a.oem, commissioned: a.commissioned }),
  prefix: (f) => `AST-${f.type!.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'NEW'}`,
  build: (f, s, id, prev) => ({
    id, availability: 'Available', health: 'Normal', lastTelemetryAt: s.clock, pos: { x: 50, y: 40 }, utilisation: 0, ...prev,
    name: f.name!, type: f.type!, category: f.category as Asset['category'], system: f.system!, locationId: f.locationId!, criticality: f.criticality as Asset['criticality'], healthScore: Number(f.healthScore), oem: f.oem!, commissioned: f.commissioned!,
  }),
  locked: (a) => (a.readOnly ? 'Airfield systems are read-only here. AirNav and the maker own this record.' : undefined),
  inUse: (a, s) => story(a.id) ?? users('those records', [...s.assignments.filter((x) => x.assetId === a.id), ...s.workOrders.filter((w) => w.assetId === a.id)].map((x) => x.id)),
}

const workOrders: RecordType<WorkOrder> = {
  one: 'work order', many: 'Work orders', module: 'M6', owner: 'engineer',
  about: 'Repairs, planned service and condition checks. A new one starts as a draft and moves on with the workflow buttons.',
  list: (s) => s.workOrders,
  columns: [
    { label: 'Job', of: (w) => w.title },
    { label: 'Asset', of: (w, s) => nameIn(s.assets, w.assetId) },
    { label: 'Type', of: (w) => w.type },
    { label: 'Engineer', of: (w, s) => nameIn(s.staff, w.ownerId) },
    { label: 'Due', of: (w) => wita(w.dueAt) },
    { label: 'Status', of: (w) => w.status, kind: 'status' },
  ],
  status: (w) => w.status,
  group: { label: 'Type', of: (w) => w.type },
  summary: (rows, s) => [
    { label: 'Work orders', value: rows.length, basis: 'All work orders' },
    { label: 'In progress', value: count(rows, (w) => w.status === 'InProgress'), status: 'InProgress', basis: 'An engineer is working on it' },
    { label: 'Due in 3 hours', value: count(rows, (w) => w.status !== 'Closed' && Date.parse(w.dueAt) - Date.parse(s.clock) <= 3 * 3_600_000), basis: 'Open and due within 3 hours of the demo clock, or late' },
    { label: 'Closed', value: count(rows, (w) => w.status === 'Closed'), status: 'Closed', basis: 'Closed after a passed inspection' },
  ],
  fields: [
    { key: 'title', label: 'Job', kind: 'text' },
    { key: 'assetId', label: 'Asset', kind: 'select', options: (s) => refs(s.assets.filter((a) => !a.readOnly)) },
    { key: 'type', label: 'Type', kind: 'select', options: pick('Corrective', 'Preventive', 'Condition-based'), initial: 'Preventive' },
    { key: 'ownerId', label: 'Engineer', kind: 'select', options: (s) => refs(s.staff.filter((x) => x.role === 'Engineer')) },
    { key: 'dueAt', label: 'Due (WITA)', kind: 'time', initial: '17:00' },
  ],
  form: (w) => ({ title: w.title, assetId: w.assetId, type: w.type, ownerId: w.ownerId, dueAt: wita(w.dueAt) }),
  prefix: () => 'WO',
  build: (f, s, id, prev) => ({
    id, status: 'Draft', createdAt: s.clock, ...prev,
    title: f.title!, assetId: f.assetId!, type: f.type as WorkOrder['type'], ownerId: f.ownerId!, dueAt: at(f.dueAt!),
    history: [...(prev?.history ?? []), { at: s.clock, text: prev ? 'Details changed' : 'Created' }],
  }),
  locked: (w) => (w.status === 'Closed' ? 'This work order is closed. Closed work stays as evidence.' : undefined),
  inUse: (w) => (w.status === 'Draft' ? undefined : 'Only a draft can be deleted. Approved work stays on record.'),
}

const waiting = (t: Trip) => t.status === 'Confirmed' || t.status === 'Scheduled'

const vehicles: RecordType<Vehicle> = {
  one: 'vehicle', many: 'Vehicles', module: 'M7', owner: 'dispatcher',
  about: 'Cars, vans and shuttles that bring guests and crew in and out.',
  list: (s) => s.vehicles,
  columns: [
    { label: 'Name', of: (v) => v.name },
    { label: 'Type', of: (v) => v.kind },
    { label: 'Seats', of: (v) => v.seats },
    { label: 'Trips today', of: (v, s) => count(s.trips, (t) => t.vehicleId === v.id && t.status !== 'Cancelled') },
    { label: 'Next pickup', of: (v, s) => s.trips.filter((t) => t.vehicleId === v.id && waiting(t)).map((t) => wita(t.pickupAt)).sort()[0] ?? '—' },
    { label: 'Status', of: (v) => v.status, kind: 'status' },
  ],
  status: (v) => v.status,
  group: { label: 'Type', of: (v) => v.kind },
  summary: (rows) => [
    { label: 'Vehicles', value: rows.length, basis: 'Road vehicles and the helicopter concept' },
    { label: 'Available', value: count(rows, (v) => v.status === 'available'), status: 'available', basis: 'Status available' },
    { label: 'Assigned', value: count(rows, (v) => v.status === 'assigned'), status: 'assigned', basis: 'Booked for a trip today' },
    { label: 'Road seats', value: sum(rows.filter((v) => v.kind !== CONCEPT), (v) => v.seats), basis: 'Seats in all road vehicles' },
  ],
  fields: [
    { key: 'name', label: 'Name', kind: 'text' },
    { key: 'kind', label: 'Type', kind: 'select', options: pick('Executive Van', 'Executive Sedan', 'Shuttle'), initial: 'Executive Van' },
    { key: 'seats', label: 'Seats', kind: 'number', min: 1, max: 40, initial: '6' },
    { key: 'status', label: 'Status', kind: 'select', options: pick('available', 'assigned', 'in-service'), initial: 'available' },
  ],
  form: (v) => ({ name: v.name, kind: v.kind, seats: String(v.seats), status: v.status }),
  prefix: () => 'VH',
  build: (f, _s, id, prev) => ({ id, partnerId: 'VEN-002', ...prev, name: f.name!, kind: f.kind as Vehicle['kind'], seats: Number(f.seats), status: f.status as Vehicle['status'] }),
  locked: (v) => (v.kind === CONCEPT ? 'The helicopter is a concept. It takes no bookings in this demo.' : undefined),
  inUse: (v, s) => story(v.id) ?? users('those trips', s.trips.filter((t) => t.vehicleId === v.id).map((t) => t.id)),
}

const tripLocked = (t: Trip) => (t.journeyId ? `This trip belongs to ${t.journeyId}. Change it on the transport dispatch page.` : waiting(t) ? undefined : 'This trip has started. Its record stays as it was.')
const trips: RecordType<Trip> = {
  one: 'trip', many: 'Trips', module: 'M7', owner: 'dispatcher',
  about: 'Pickups for guests and crew. Trips that belong to a guest journey follow the flight and change on the dispatch page.',
  list: (s) => s.trips,
  columns: [
    { label: 'Trip', of: (t) => t.label },
    { label: 'Pickup', of: (t) => wita(t.pickupAt) },
    { label: 'Drop-off', of: (t) => wita(t.dropoffAt) },
    { label: 'Destination', of: (t) => t.destination },
    { label: 'Vehicle', of: (t, s) => nameIn(s.vehicles, t.vehicleId) },
    { label: 'Driver', of: (t, s) => nameIn(s.staff, t.driverId) },
    { label: 'Status', of: (t) => t.status, kind: 'status' },
  ],
  status: (t) => t.status,
  group: { label: 'Vehicle', of: (t, s) => nameIn(s.vehicles, t.vehicleId) },
  summary: (rows, s) => [
    { label: 'Trips today', value: rows.length, basis: 'All trips' },
    { label: 'Scheduled', value: count(rows, (t) => t.status === 'Scheduled'), status: 'Scheduled', basis: 'Vehicle and driver confirmed' },
    { label: 'Verified', value: count(rows, (t) => t.status === 'Verified'), status: 'Verified', basis: 'Driven and checked by the dispatcher' },
    { label: 'Pickup in 2 hours', value: count(rows, (t) => waiting(t) && Date.parse(t.pickupAt) - Date.parse(s.clock) <= 2 * 3_600_000), basis: 'Waiting trips with a pickup within 2 hours of the demo clock' },
  ],
  fields: [
    { key: 'label', label: 'Trip name', kind: 'text' },
    { key: 'pickupAt', label: 'Pickup (WITA)', kind: 'time', initial: '13:00' },
    { key: 'dropoffAt', label: 'Drop-off (WITA)', kind: 'time', initial: '13:30' },
    { key: 'destination', label: 'Destination', kind: 'text' },
    { key: 'vehicleId', label: 'Vehicle', kind: 'select', options: (s) => refs(s.vehicles.filter((v) => v.kind !== CONCEPT)) },
    { key: 'driverId', label: 'Driver', kind: 'select', options: (s) => refs(s.staff.filter((x) => x.role === 'Driver')) },
  ],
  form: (t) => ({ label: t.label, pickupAt: wita(t.pickupAt), dropoffAt: wita(t.dropoffAt), destination: t.destination, vehicleId: t.vehicleId, driverId: t.driverId }),
  check: (f, s, id) => {
    const errors: Form = {}
    if (f.dropoffAt! <= f.pickupAt!) return { dropoffAt: 'The drop-off must be after the pickup' }
    const [from, to] = [at(f.pickupAt!), at(f.dropoffAt!)]
    const clash = (key: 'vehicleId' | 'driverId') => s.trips.find((t) => t.id !== id && t[key] === f[key] && !['Cancelled', 'Completed', 'Verified'].includes(t.status) && overlaps(t.pickupAt, t.dropoffAt, from, to))
    const car = clash('vehicleId')
    if (car) errors.vehicleId = `Already on ${car.id}, ${wita(car.pickupAt)}–${wita(car.dropoffAt)}`
    const driver = s.staff.find((x) => x.id === f.driverId)
    const busy = clash('driverId')
    if (driver && expired(driver, s)) errors.driverId = `Certificate expired on ${driver.certificationValidUntil}`
    else if (driver && (isBefore(from, driver.shiftStart) || isBefore(driver.shiftEnd, to))) errors.driverId = `Works ${wita(driver.shiftStart)}–${wita(driver.shiftEnd)} only`
    else if (busy) errors.driverId = `Already on ${busy.id}, ${wita(busy.pickupAt)}–${wita(busy.dropoffAt)}`
    return errors
  },
  prefix: () => 'TRP',
  build: (f, _s, id, prev) => ({ id, status: 'Confirmed', ...prev, version: (prev?.version ?? 0) + 1, label: f.label!, destination: f.destination!, vehicleId: f.vehicleId!, driverId: f.driverId!, pickupAt: at(f.pickupAt!), dropoffAt: at(f.dropoffAt!) }),
  locked: tripLocked,
  inUse: tripLocked,
}

const held = (r: ParkingReservation) => (r.lineId ? 'This is a valet booking from a guest order. Change it on the order.' : undefined)
const parking: RecordType<ParkingReservation> = {
  one: 'parking booking', many: 'Parking bookings', module: 'M7', owner: 'dispatcher',
  about: 'Who has which bay. Saving a booking reserves the bay, and deleting it gives the bay back.',
  list: (s) => s.parkingReservations,
  columns: [
    { label: 'Plate', of: (r) => r.plate },
    { label: 'Bay', of: (r) => r.slotId },
    { label: 'Zone', of: (r) => r.slotId.slice(0, 2) },
    { label: 'Booked by', of: (r) => (r.lineId ? 'Guest order (valet)' : 'Parking desk') },
    { label: 'Plate check', of: (r) => (r.anpr === 'matched' ? 'Camera match' : r.anpr === 'manual' ? 'By hand' : 'Not yet') },
    { label: 'Status', of: (r) => r.status, kind: 'status' },
  ],
  status: (r) => r.status,
  group: { label: 'Zone', of: (r) => r.slotId.slice(0, 2) },
  summary: (rows, s) => [
    { label: 'Bookings', value: rows.length, basis: 'All bookings today, released ones too' },
    { label: 'Waiting for the car', value: count(rows, (r) => r.status === 'Reserved'), status: 'Reserved', basis: 'Bay held, car not here yet' },
    { label: 'Parked with a booking', value: count(rows, (r) => r.status === 'Occupied'), status: 'Occupied', basis: 'Car checked in on a booking' },
    { label: 'Free bays', value: count(s.parking, (p) => p.status === 'available'), basis: 'Of the 30 bays, neither booked nor taken' },
  ],
  fields: [
    { key: 'plate', label: 'Plate', kind: 'text', hint: 'Use a demo plate such as DEMO-777.' },
    { key: 'slotId', label: 'Bay', kind: 'select', options: (s) => s.parking.filter((p) => p.status === 'available').map((p) => ({ value: p.id, label: p.id })) },
  ],
  form: (r) => ({ plate: r.plate, slotId: r.slotId }),
  prefix: () => 'PRK',
  build: (f, _s, id, prev) => ({ id, status: 'Reserved', ...prev, plate: f.plate!.toUpperCase(), slotId: f.slotId! }),
  locked: (r) => held(r) ?? (r.status === 'Reserved' ? undefined : 'The car has already checked in. Use the parking page to release the bay.'),
  inUse: (r) => held(r) ?? (r.status === 'Occupied' ? 'The car is still in the bay. Release it on the parking page first.' : undefined),
  sync: (s, prev, next) => {
    const was = s.parking.find((p) => p.reservationId === prev?.id)
    if (prev && was) Object.assign(was, { status: 'available', reservationId: undefined, plate: undefined })
    const now = s.parking.find((p) => p.id === next?.slotId)
    if (next && now) Object.assign(now, { status: 'reserved', reservationId: next.id })
  },
}

const due = (t: Tenant) => Math.round((t.reportedSales * t.sharePct) / 100)
const tenants: RecordType<Tenant> = {
  one: 'tenant', many: 'Tenants', module: 'M8', owner: 'financeMaker',
  about: 'Shops and services in the terminal, what they sold and the share they owe the airport.',
  list: (s) => s.tenants,
  columns: [
    { label: 'Name', of: (t) => t.name },
    { label: 'Category', of: (t) => t.category },
    { label: 'Reported sales', of: (t) => t.reportedSales, kind: 'money' },
    { label: 'Share', of: (t) => t.sharePct / 100, kind: 'percent' },
    { label: 'Due to the airport', of: due, kind: 'money' },
    { label: 'Settlement', of: (t) => t.settlement?.status ?? 'Open', kind: 'status' },
  ],
  status: (t) => t.settlement?.status ?? 'Open',
  group: { label: 'Category', of: (t) => t.category },
  summary: (rows) => [
    { label: 'Tenants', value: rows.length, basis: 'Active concession contracts (fictional)' },
    { label: 'Reported sales', value: sum(rows, (t) => t.reportedSales), kind: 'money', basis: 'Sales the tenants reported for the period (synthetic)' },
    { label: 'Due to the airport', value: sum(rows, due), kind: 'money', basis: 'Reported sales × contract share' },
    { label: 'Not settled yet', value: count(rows, (t) => !t.settlement), status: 'Open', basis: 'No concession calculated yet' },
  ],
  fields: [
    { key: 'name', label: 'Shop name', kind: 'text' },
    { key: 'category', label: 'Category', kind: 'select', options: pick('Retail · F&B', 'Retail · Souvenir', 'Retail · Fashion', 'F&B', 'Wellness', 'Services'), initial: 'F&B' },
    { key: 'sharePct', label: 'Share of sales (%)', kind: 'number', min: 1, max: 50, initial: '10' },
    { key: 'reportedSales', label: 'Reported sales', kind: 'money', min: 0, max: 10_000_000_000, initial: '0' },
  ],
  form: (t) => ({ name: t.name, category: t.category, sharePct: String(t.sharePct), reportedSales: String(t.reportedSales) }),
  prefix: () => 'TEN',
  build: (f, _s, id) => ({ id, name: f.name!, category: f.category!, sharePct: Number(f.sharePct), reportedSales: Number(f.reportedSales) }),
  locked: (t) => (t.settlement ? `${t.settlement.id} already uses these numbers.` : undefined),
  inUse: (t) => story(t.id) ?? (t.settlement ? `${t.settlement.id} already uses these numbers.` : undefined),
}

const TYPES = { flights, guests, staff, assets, workOrders, vehicles, trips, parking, customers: accountType, tenants }
export type RecordTypeId = keyof typeof TYPES
export type AnyRecord = { id: string }
/** Each type only ever receives records from its own `list`, so the shared view can drop the exact record shape. */
export const RECORD_TYPES = TYPES as unknown as Record<RecordTypeId, RecordType<AnyRecord>>
export const RECORD_TYPE_IDS = Object.keys(TYPES) as RecordTypeId[]
export const isRecordType = (id: string | undefined): id is RecordTypeId => !!id && Object.hasOwn(TYPES, id)

export function emptyForm(type: RecordTypeId, s: DemoState): Form {
  return Object.fromEntries(RECORD_TYPES[type].fields.map((f) => [f.key, f.initial ?? (f.kind === 'select' ? (f.options?.(s)[0]?.value ?? '') : '')]))
}

/** The options of a select, with the saved value kept even when it is no longer on offer. */
export function optionsFor(field: Field, s: DemoState, saved?: string): readonly Option[] {
  const options = field.options?.(s) ?? []
  return saved && !options.some((o) => o.value === saved) ? [{ value: saved, label: saved }, ...options] : options
}

function fieldError(field: Field, value: string, s: DemoState, saved?: string): string | undefined {
  if (!value) return `Fill in ${field.label.toLowerCase()}`
  switch (field.kind) {
    case 'text':
      return value.length > 80 ? 'Keep it under 80 characters' : undefined
    case 'number':
    case 'money': {
      const n = Number(value)
      const { min = 0, max = Number.MAX_SAFE_INTEGER } = field
      return Number.isInteger(n) && n >= min && n <= max ? undefined : `Enter a whole number from ${min} to ${max.toLocaleString('en-US')}`
    }
    case 'time':
      return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? undefined : 'Enter a time such as 14:30'
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? undefined : 'Enter a date'
    case 'select':
      return optionsFor(field, s, saved).some((o) => o.value === value) ? undefined : 'Pick one from the list'
  }
}

/** Every problem in the form, one message per field. The screen and the command use the same check. */
export function validate(type: RecordTypeId, form: Form, s: DemoState, id?: string): Form {
  const def = RECORD_TYPES[type]
  const prev = def.list(s).find((r) => r.id === id)
  const saved = prev && def.form(prev)
  const errors: Form = {}
  for (const field of def.fields) {
    const error = fieldError(field, (form[field.key] ?? '').trim(), s, saved?.[field.key])
    if (error) errors[field.key] = error
  }
  return Object.keys(errors).length ? errors : (def.check?.(form, s, id) ?? {})
}

/** Next free number after everything on the list and everything ever added, so a deleted id never comes back. */
export function nextRecordId(prefix: string, rows: readonly AnyRecord[], counters: Record<string, number>): string {
  const used = rows.map((r) => Number(r.id.startsWith(`${prefix}-`) ? r.id.slice(prefix.length + 1) : 0)).filter((n) => Number.isInteger(n))
  const key = `new-${prefix}`
  counters[key] = Math.max(counters[key] ?? 0, ...used) + 1
  return `${prefix}-${String(counters[key]).padStart(3, '0')}`
}
