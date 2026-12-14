import type { WorkItem } from './work'
import type { DemoState, RoleId } from './model'
import { addMin, at, diffMin, wita } from './time'
import { fail, raiseAlert, type Handlers, type Permissions, type Tx } from './tx'

export type ModuleId = 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'M6' | 'M7' | 'M8'
export const MODULE_NAMES: Record<ModuleId, string> = {
  M1: 'Control room', M2: 'Flight ops & airside', M3: 'Passenger & lounge', M4: 'Security & safety', M5: 'Ground operations', M6: 'Asset & energy', M7: 'Mobility', M8: 'Commercial & finance',
}
export const MODULE_IDS = Object.keys(MODULE_NAMES) as ModuleId[]
export type DeviceStatus = 'online' | 'degraded' | 'offline' | 'maintenance'
export type Protocol = 'MQTT' | 'BACnet' | 'Modbus' | 'ONVIF' | 'OPC-UA' | 'HTTPS'
export interface DeviceMetric {
  label: string
  value: number
  unit: string
  /** Outside this range the device counts as degraded. */
  min?: number
  max?: number
}
export interface Device {
  id: string
  name: string
  kind: string
  module: ModuleId
  location: string
  /** The asset it measures or belongs to. */
  assetId?: string
  protocol: Protocol
  firmware: string
  status: DeviceStatus
  lastSeenAt: string
  uptimePct: number
  battery?: number
  /** Radio or network signal, 0 to 100. */
  signal: number
  muted: boolean
  metrics: DeviceMetric[]
  log: { at: string; text: string }[]
  /** Every status change, oldest first. The uptime strip reads it. */
  history: { at: string; status: DeviceStatus }[]
}
export interface DevicesState {
  devices: Device[]
}

/** What each kind of device does, and what people do by hand while it is down. */
export const FALLBACK: Record<string, string> = {
  'IoT gateway': 'Sensors keep the last hour. Read critical meters on site until it returns.',
  'AOCC video wall': 'Open the same pages on the desk screens of the control room.',
  'Integration server': 'Enter flight times and postings by hand from the partner systems.',
  'AWOS station': 'Use the weather report from the tower and the portable wind meter.',
  'FOD radar': 'Inspect the runway by vehicle every hour and before each landing.',
  'Apron camera': 'Post a marshaller at the stands the camera covers.',
  'Bird radar': 'Put a wildlife spotter at the coastal edge.',
  'Runway sensor': 'Measure water and surface condition during the runway inspection.',
  'Lounge QR scanner': 'Type the pass code or pick the guest from the list.',
  'POS terminal': 'Take the order on another terminal or in the guest app.',
  'Receipt printer': 'Send the receipt to the guest app or show its QR code.',
  'Check-in kiosk': 'Check guests in at the desk.',
  'Biometric gate': 'An officer checks the passport and boarding document by hand.',
  'CCTV camera': 'Send a patrol and use the nearest working camera.',
  'Thermal camera': 'Patrol the coastal fence every 30 minutes.',
  'Fence sensor': 'Patrol that fence section until the sensor answers.',
  'Access reader': 'An officer opens the door after checking the pass.',
  'X-ray unit': 'Move bags to the other lane or search them by hand.',
  'Fire alarm panel': 'Start a fire watch and report alarms by radio.',
  'GSE tracker': 'Ask the operator for the position by radio.',
  'Staff handheld': 'Use another handheld or report the job by radio.',
  'Apron access point': 'Handhelds keep finished work and send it when the link returns.',
  'BMS controller': 'Run the plant from its local panel.',
  'Vibration sensor': 'Take a reading with the portable meter every shift.',
  'Generator controller': 'Start and check the generator from its local panel.',
  'PV inverter': 'The site takes the missing power from the grid.',
  'Battery controller': 'Keep the battery idle and run on the grid.',
  'Corrosion probe': 'Inspect the structure and measure thickness by hand.',
  'Energy meter': 'Read the meter display once an hour.',
  'ANPR camera': 'Check the plate by hand at the gate.',
  'Parking barrier': 'Open the barrier by hand and note each car.',
  'Pay station': 'Pay at the other station, at the desk or in the app.',
  'Bay sensor': 'Count free bays on a walk every hour.',
  'EV charger': 'Send the driver to the other charger or charge later.',
  'EDC terminal': 'Take QRIS or cash.',
  'Payment gateway': 'Take cash, or charge the bill to the account.',
  'ERP connector': 'Postings wait in the queue. Send them again when it returns.',
}

export const isWorking = (d: Device) => d.status === 'online' || d.status === 'degraded'
export const outOfLimits = (x: DeviceMetric) => (x.min !== undefined && x.value < x.min) || (x.max !== undefined && x.value > x.max)
/** One half-hour of the uptime strip: the worst status in it. */
export interface UptimeCell {
  from: string
  status: DeviceStatus
}
const WORST: readonly DeviceStatus[] = ['offline', 'maintenance', 'degraded', 'online']
/** The last 24 hours in half-hour cells, oldest first. */
export function uptimeStrip(d: Device, clock: string): UptimeCell[] {
  return Array.from({ length: 48 }, (_, i) => {
    const from = addMin(clock, (i - 48) * 30)
    const to = addMin(from, 30)
    const before = d.history.filter((h) => diffMin(h.at, from) <= 0).at(-1)?.status ?? 'online'
    const seen = [before, ...d.history.filter((h) => diffMin(h.at, from) > 0 && diffMin(h.at, to) <= 0).map((h) => h.status)]
    return { from, status: WORST.find((s) => seen.includes(s)) ?? 'online' }
  })
}

/** A kind is down when no device of it answers. Screens then offer their fallback. */
export function deviceDown(s: DemoState, kind: string): boolean {
  const all = s.devices.filter((d) => d.kind === kind)
  return all.length > 0 && all.every((d) => d.status === 'offline' || d.status === 'maintenance')
}
/** A device that answers sends a message every minute. */
export const lastSeen = (d: Device, clock: string) => (isWorking(d) ? clock : d.lastSeenAt)
/** Minutes since the last message. A silent device stops at the moment it dropped. */
export const silentFor = (d: Device, clock: string) => Math.max(0, diffMin(clock, lastSeen(d, clock)))

export type DevicesCommand =
  | { type: 'pingDevice'; deviceId: string }
  | { type: 'restartDevice'; deviceId: string }
  | { type: 'setDeviceMaintenance'; deviceId: string; on: boolean; reason: string }
  | { type: 'muteDevice'; deviceId: string }
  | { type: 'setDeviceStatus'; deviceId: string; status: DeviceStatus }

export const devicesPermissions: Permissions<DevicesCommand> = {
  pingDevice: ['engineer', 'duty'],
  restartDevice: ['engineer'],
  setDeviceMaintenance: ['engineer'],
  muteDevice: ['engineer', 'duty'],
  setDeviceStatus: ['system'],
}

function move(tx: Tx, d: Device, status: DeviceStatus, text: string) {
  d.status = status
  if (isWorking(d)) d.lastSeenAt = tx.s.clock
  d.log.push({ at: tx.s.clock, text })
  d.history.push({ at: tx.s.clock, status })
}
/** Closes the alerts of a device that answers again. An alert on an incident stays with the incident. */
function settleAlerts(tx: Tx, d: Device) {
  for (const a of tx.s.alerts) if (a.status !== 'Resolved' && !a.incidentId && a.impactRefs[0] === d.id) a.status = 'Resolved'
}
const round2 = (n: number) => Math.round(n * 100) / 100
const isCount = (x: DeviceMetric) => x.unit.startsWith('of ')
/** Puts every reading back inside its limits, the way a service visit would. */
function service(d: Device) {
  for (const x of d.metrics.filter(outOfLimits)) {
    if (x.min !== undefined && x.value < x.min) x.value = isCount(x) ? x.min : x.unit === '%' ? 100 : round2(x.min * 1.05)
    else x.value = round2((x.max ?? 0) * 0.6)
  }
}
/** Moves the first reading that has a limit past it, so a degraded device shows why. */
function wear(d: Device) {
  const x = d.metrics.find((y) => y.min || y.max)
  if (!x || d.metrics.some(outOfLimits)) return
  if (x.max) x.value = round2(x.max * 1.2)
  else if (x.min) x.value = isCount(x) ? x.min - 1 : round2(x.min * 0.7)
}

export const devicesHandlers: Handlers<DevicesCommand> = {
  pingDevice: (tx, c) => {
    const d = tx.get(tx.s.devices, c.deviceId, 'Device')
    const ms = 20 + (100 - d.signal)
    if (isWorking(d)) d.lastSeenAt = tx.s.clock
    d.log.push({ at: tx.s.clock, text: isWorking(d) ? `Ping answered in ${ms} ms` : 'Ping: no answer' })
    tx.message = isWorking(d) ? `${d.name} answered in ${ms} ms` : `${d.name} does not answer. Restart it or open a work order.`
  },
  restartDevice: (tx, c) => {
    const d = tx.get(tx.s.devices, c.deviceId, 'Device')
    if (d.status === 'maintenance') fail('conflict', `${d.id} is under maintenance. End the maintenance first.`)
    const worn = d.metrics.find(outOfLimits)
    move(tx, d, worn ? 'degraded' : 'online', worn ? `Restarted. ${worn.label} is still outside its limit` : 'Restarted from the console, back online')
    tx.emit('DeviceRestarted', d.id, worn ? `${d.name} restarted. ${worn.label} is still outside its limit, so start maintenance.` : `${d.name} restarted and online`)
    settleAlerts(tx, d)
  },
  setDeviceMaintenance: (tx, c) => {
    const d = tx.get(tx.s.devices, c.deviceId, 'Device')
    if (c.on === (d.status === 'maintenance')) fail('conflict', `${d.name} is ${c.on ? 'already' : 'not'} under maintenance`)
    if (c.on && !c.reason.trim()) fail('invalid', 'Give a reason for the maintenance')
    if (!c.on) service(d)
    move(tx, d, c.on ? 'maintenance' : 'online', c.on ? `Maintenance started: ${c.reason.trim()}` : 'Maintenance ended, device online')
    tx.emit('DeviceMaintenance', d.id, `${d.name}: maintenance ${c.on ? `started, ${c.reason.trim()}` : 'ended, readings back inside their limits'}`)
    if (!c.on) settleAlerts(tx, d)
  },
  muteDevice: (tx, c) => {
    const d = tx.get(tx.s.devices, c.deviceId, 'Device')
    d.muted = !d.muted
    d.log.push({ at: tx.s.clock, text: d.muted ? 'Alerts muted' : 'Alerts on again' })
    tx.message = `Alerts for ${d.name} are ${d.muted ? 'muted' : 'on'}`
  },
  setDeviceStatus: (tx, c) => {
    const d = tx.get(tx.s.devices, c.deviceId, 'Device')
    if (d.status === c.status) return
    if (c.status === 'degraded') wear(d)
    if (c.status === 'online') service(d)
    move(tx, d, c.status, `Status changed to ${c.status}`)
    const down = c.status === 'offline'
    const ev = tx.emit('DeviceStatusChanged', d.id, `${d.name} is ${c.status}`, down ? { roles: ['duty', 'engineer'], title: `${d.name} offline`, to: `/devices/${d.id}` } : undefined)
    if (down && !d.muted) raiseAlert(tx, { sourceEventId: ev.id, title: `${d.name} offline`, detail: `${d.kind} at ${d.location} stopped sending data to ${MODULE_NAMES[d.module]}. Fallback: ${FALLBACK[d.kind] ?? 'work by hand.'}`, severity: 'warning', origin: 'rule', impactRefs: d.assetId ? [d.id, d.assetId] : [d.id] })
    if (c.status === 'online') settleAlerts(tx, d)
  },
}

// ---------------------------------------------------------------- the day's devices

type Spec = [kind: string, name: string, location: string, protocol: Protocol, metrics: DeviceMetric[], more?: Partial<Device>]
const m = (label: string, value: number, unit: string, min?: number, max?: number): DeviceMetric => ({ label, value, unit, min, max })
const SPECS: Record<ModuleId, readonly Spec[]> = {
  M1: [
    ['IoT gateway', 'IoT gateway terminal', 'Terminal comms room', 'MQTT', [m('Messages per minute', 1840, '', 500), m('Queue delay', 120, 'ms', 0, 500)]],
    ['IoT gateway', 'IoT gateway airside', 'Apron mast 1', 'MQTT', [m('Messages per minute', 960, '', 300), m('Queue delay', 210, 'ms', 0, 500)]],
    ['AOCC video wall', 'AOCC video wall', 'Control room', 'HTTPS', [m('Panels working', 12, 'of 12', 12), m('Temperature', 41, '°C', 0, 60)]],
    ['Integration server', 'Integration server', 'Data room', 'HTTPS', [m('CPU load', 38, '%', 0, 85), m('Feeds connected', 9, 'of 9', 9)]],
  ],
  M2: [
    ['AWOS station', 'AWOS station', 'Runway midpoint', 'Modbus', [m('Wind speed', 9, 'kt', 0, 25), m('Pressure', 1011, 'hPa', 990, 1030)]],
    ['FOD radar', 'FOD radar north', 'Runway north edge', 'OPC-UA', [m('Sweep time', 42, 's', 0, 60), m('Coverage', 98, '%', 90)]],
    ['FOD radar', 'FOD radar south', 'Runway south edge', 'OPC-UA', [m('Sweep time', 44, 's', 0, 60), m('Coverage', 97, '%', 90)]],
    ['Apron camera', 'Apron camera 1', 'Stands 1 and 2', 'ONVIF', [m('Frame rate', 25, 'fps', 20), m('Storage used', 61, '%', 0, 90)]],
    ['Apron camera', 'Apron camera 2', 'Stands 3 and 4', 'ONVIF', [m('Frame rate', 25, 'fps', 20), m('Storage used', 58, '%', 0, 90)]],
    ['Bird radar', 'Avian radar', 'Coastal edge', 'OPC-UA', [m('Tracks per hour', 34, '', 0), m('Range', 5, 'km', 3)]],
    ['Runway sensor', 'Runway surface sensor', 'Touchdown zone', 'MQTT', [m('Surface temperature', 36, '°C', 0, 60), m('Water depth', 0, 'mm', 0, 3)], { battery: 88 }],
  ],
  M3: [
    ['Lounge QR scanner', 'Lounge A QR scanner', 'Lounge A desk', 'HTTPS', [m('Scans today', 26, '', 0), m('Read time', 180, 'ms', 0, 600)]],
    ['Lounge QR scanner', 'Lounge B QR scanner', 'Lounge B desk', 'HTTPS', [m('Scans today', 11, '', 0), m('Read time', 190, 'ms', 0, 600)]],
    ['POS terminal', 'Lounge A POS', 'Lounge A bar', 'HTTPS', [m('Tickets today', 6, '', 0), m('Sync delay', 1, 's', 0, 10)]],
    ['POS terminal', 'Lounge B POS', 'Lounge B bar', 'HTTPS', [m('Tickets today', 3, '', 0), m('Sync delay', 1, 's', 0, 10)]],
    ['Receipt printer', 'Lounge A printer', 'Lounge A bar', 'HTTPS', [m('Paper left', 18, '%', 20), m('Prints today', 41, '', 0)], { status: 'degraded', history: [{ at: at('08:05'), status: 'degraded' }], log: [{ at: at('08:05'), text: 'Paper left is below its limit' }] }],
    ['Check-in kiosk', 'Check-in kiosk 1', 'Terminal entrance', 'HTTPS', [m('Sessions today', 19, '', 0), m('Paper left', 74, '%', 20)]],
    ['Biometric gate', 'One ID gate 1', 'Security entrance', 'HTTPS', [m('Match time', 900, 'ms', 0, 2000), m('Passes today', 23, '', 0)]],
    ['Biometric gate', 'One ID gate 2', 'Boarding door', 'HTTPS', [m('Match time', 940, 'ms', 0, 2000), m('Passes today', 12, '', 0)]],
  ],
  M4: [
    ['CCTV camera', 'CCTV terminal entrance', 'Terminal entrance', 'ONVIF', [m('Frame rate', 25, 'fps', 20), m('Storage used', 66, '%', 0, 90)]],
    ['CCTV camera', 'CCTV baggage hall', 'Baggage hall', 'ONVIF', [m('Frame rate', 25, 'fps', 20), m('Storage used', 63, '%', 0, 90)]],
    ['CCTV camera', 'CCTV car park', 'Car park gate', 'ONVIF', [m('Frame rate', 24, 'fps', 20), m('Storage used', 71, '%', 0, 90)]],
    ['Thermal camera', 'Thermal camera coast', 'Coastal fence', 'ONVIF', [m('Range', 480, 'm', 300), m('Core temperature', 44, '°C', 0, 70)]],
    ['Fence sensor', 'Fence sensor north', 'North perimeter', 'MQTT', [m('Vibration level', 4, '%', 0, 40), m('Zones armed', 6, 'of 6', 6)], { battery: 91 }],
    ['Fence sensor', 'Fence sensor beach', 'Beach perimeter', 'MQTT', [m('Vibration level', 11, '%', 0, 40), m('Zones armed', 4, 'of 4', 4)], { battery: 79 }],
    ['Access reader', 'Access reader airside door', 'Airside door 1', 'HTTPS', [m('Reads today', 148, '', 0), m('Refused today', 2, '', 0)]],
    ['Access reader', 'Access reader data room', 'Data room', 'HTTPS', [m('Reads today', 21, '', 0), m('Refused today', 0, '', 0)]],
    ['X-ray unit', 'X-ray lane 1', 'Security lane 1', 'OPC-UA', [m('Bags per hour', 48, '', 0), m('Belt speed', 0.2, 'm/s', 0.1)]],
    ['X-ray unit', 'X-ray lane 2', 'Security lane 2', 'OPC-UA', [m('Bags per hour', 31, '', 0), m('Belt speed', 0.2, 'm/s', 0.1)]],
    ['Fire alarm panel', 'Fire alarm panel', 'Fire control room', 'BACnet', [m('Loops healthy', 8, 'of 8', 8), m('Battery voltage', 27, 'V', 24)]],
  ],
  M5: [
    ['GSE tracker', 'Tracker GPU-001', 'GSE yard', 'MQTT', [m('Position error', 2, 'm', 0, 5), m('Update interval', 10, 's', 0, 30)], { assetId: 'AST-GPU-001', battery: 84 }],
    ['GSE tracker', 'Tracker GPU-002', 'GSE yard', 'MQTT', [m('Position error', 2, 'm', 0, 5), m('Update interval', 10, 's', 0, 30)], { assetId: 'AST-GPU-002', battery: 96 }],
    ['GSE tracker', 'Tracker tug', 'GSE yard', 'MQTT', [m('Position error', 3, 'm', 0, 5), m('Update interval', 10, 's', 0, 30)], { assetId: 'AST-TUG-001', battery: 71 }],
    ['GSE tracker', 'Tracker belt loader', 'GSE yard', 'MQTT', [m('Position error', 2, 'm', 0, 5), m('Update interval', 10, 's', 0, 30)], { assetId: 'AST-BELT-001', battery: 77 }],
    ['Staff handheld', 'Handheld ground A', 'Ground team', 'HTTPS', [m('Tasks synced', 14, '', 0), m('Sync delay', 2, 's', 0, 30)], { battery: 82 }],
    ['Staff handheld', 'Handheld ground B', 'Ground team', 'HTTPS', [m('Tasks synced', 11, '', 0), m('Sync delay', 3, 's', 0, 30)], { battery: 46 }],
    ['Apron access point', 'Apron access point', 'Apron mast 2', 'HTTPS', [m('Clients', 17, '', 0), m('Channel load', 34, '%', 0, 80)]],
  ],
  M6: [
    ['BMS controller', 'BMS controller terminal', 'Utility plant', 'BACnet', [m('Points healthy', 212, 'of 212', 212), m('Cycle time', 1, 's', 0, 5)], { assetId: 'AST-HVAC-001' }],
    ['Vibration sensor', 'Vibration sensor GPU-001', 'GSE yard', 'MQTT', [m('Vibration', 2.2, 'mm/s', 0, 3), m('Temperature', 65, '°C', 0, 70)], { assetId: 'AST-GPU-001', battery: 90 }],
    ['Vibration sensor', 'Vibration sensor chiller', 'Utility plant', 'MQTT', [m('Vibration', 1.4, 'mm/s', 0, 3), m('Temperature', 48, '°C', 0, 70)], { assetId: 'AST-HVAC-001', battery: 87 }],
    ['Generator controller', 'Generator controller', 'Utility plant', 'Modbus', [m('Fuel level', 82, '%', 30), m('Battery voltage', 26, 'V', 24)], { assetId: 'AST-GEN-001' }],
    ['PV inverter', 'PV inverter 1', 'Terminal roof', 'Modbus', [m('Output', 148, 'kW', 0), m('Temperature', 46, '°C', 0, 65)], { assetId: 'AST-PV-001' }],
    ['PV inverter', 'PV inverter 2', 'Terminal roof', 'Modbus', [m('Output', 96, 'kW', 120), m('Temperature', 58, '°C', 0, 65)], { assetId: 'AST-PV-001', status: 'degraded', history: [{ at: at('07:25'), status: 'degraded' }], log: [{ at: at('07:25'), text: 'Output is below its limit' }] }],
    ['Battery controller', 'Battery controller', 'Utility plant', 'Modbus', [m('State of charge', 68, '%', 20), m('Cell spread', 18, 'mV', 0, 50)], { assetId: 'AST-BESS-001' }],
    ['Corrosion probe', 'Corrosion probe coast', 'Coastal edge', 'MQTT', [m('Loss rate', 0.11, 'mm/y', 0, 0.2), m('Humidity', 81, '%', 0, 95)], { assetId: 'AST-COR-001', battery: 64 }],
    ['Energy meter', 'Main energy meter', 'Utility plant', 'Modbus', [m('Load', 412, 'kW', 0, 900), m('Power factor', 0.96, '', 0.9)]],
  ],
  M7: [
    ['ANPR camera', 'ANPR camera entry', 'Car park entry', 'ONVIF', [m('Reads today', 63, '', 0), m('Read accuracy', 97, '%', 92)]],
    ['ANPR camera', 'ANPR camera exit', 'Car park exit', 'ONVIF', [m('Reads today', 45, '', 0), m('Read accuracy', 96, '%', 92)]],
    ['Parking barrier', 'Barrier entry', 'Car park entry', 'Modbus', [m('Open time', 2, 's', 0, 4), m('Cycles today', 63, '', 0)]],
    ['Parking barrier', 'Barrier exit', 'Car park exit', 'Modbus', [m('Open time', 2, 's', 0, 4), m('Cycles today', 45, '', 0)]],
    ['Pay station', 'Pay station 1', 'Terminal exit', 'HTTPS', [m('Payments today', 22, '', 0), m('Paper left', 63, '%', 20)]],
    ['Pay station', 'Pay station 2', 'Car park P3', 'HTTPS', [m('Payments today', 4, '', 0), m('Paper left', 88, '%', 20)], { status: 'offline', lastSeenAt: at('08:20'), log: [{ at: at('08:20'), text: 'Connection lost' }], history: [{ at: at('08:20'), status: 'offline' }] }],
    ['Bay sensor', 'Bay sensor group P1 to P3', 'Car park', 'MQTT', [m('Bays reporting', 30, 'of 30', 30), m('Update interval', 15, 's', 0, 60)], { battery: 76 }],
    ['EV charger', 'EV charger 1', 'Car park P1', 'HTTPS', [m('Output', 22, 'kW', 0), m('Sessions today', 3, '', 0)]],
  ],
  M8: [
    ['EDC terminal', 'EDC lounge', 'Lounge A bar', 'HTTPS', [m('Approvals today', 9, '', 0), m('Response time', 2, 's', 0, 8)], { battery: 72 }],
    ['EDC terminal', 'EDC parking', 'Parking desk', 'HTTPS', [m('Approvals today', 7, '', 0), m('Response time', 2, 's', 0, 8)], { battery: 58 }],
    ['Payment gateway', 'Payment gateway connector', 'Data room', 'HTTPS', [m('Success rate', 99, '%', 95), m('Response time', 1, 's', 0, 5)]],
    ['ERP connector', 'ERP connector', 'Data room', 'HTTPS', [m('Queue', 0, 'postings', 0, 20), m('Last sync', 4, 'min', 0, 30)]],
  ],
}

export function seedDevices(): DevicesState {
  let n = 0
  const devices = MODULE_IDS.flatMap((module) =>
    SPECS[module].map(([kind, name, location, protocol, metrics, more]): Device => {
      n++
      // One device in seven lost its link for a while last night, so the uptime strips differ.
      const dropped = n % 7 === 0 ? [{ at: addMin(at('00:00'), n * 2), status: 'offline' as const }, { at: addMin(at('00:40'), n * 2), status: 'online' as const }] : []
      return {
        id: `DEV-${String(n).padStart(3, '0')}`, kind, name, module, location, protocol, metrics: structuredClone(metrics) as DeviceMetric[], firmware: `${1 + (n % 3)}.${n % 7}.${n % 5}`, status: 'online', lastSeenAt: at('09:00'),
        uptimePct: 99.9 - ((n * 7) % 13) / 10, signal: 96 - ((n * 11) % 23), muted: false, log: [...dropped.map((h) => ({ at: h.at, text: h.status === 'offline' ? 'Connection lost' : 'Connection back' })), { at: addMin(at('06:00'), n), text: 'Daily self-test passed' }], history: dropped, ...structuredClone(more),
      }
    }),
  )
  return { devices }
}

/** Offline devices that nobody has a work order for. Urgent when no other device of its kind can take over. */
export const devicesWork = (s: DemoState, role: RoleId): WorkItem[] =>
  role === 'engineer'
    ? s.devices
        .filter((d) => d.status === 'offline' && !s.workOrders.some((w) => w.deviceId === d.id && w.status !== 'Closed'))
        .map((d) => ({ id: d.id, title: `Bring ${d.name} back`, detail: `Offline since ${wita(d.lastSeenAt)}. ${FALLBACK[d.kind] ?? ''}`, to: `/devices/${d.id}`, urgent: deviceDown(s, d.kind) }))
    : []
