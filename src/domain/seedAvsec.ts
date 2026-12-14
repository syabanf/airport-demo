import type { AccessDoor, AccessRead, Area, AssemblyPoint, AvsecState, BagItem, Detection, DetectionKind, Emergency, EmergencyPlan, Hazard, HazardCategory, PerimeterAlarm, PerimeterCause, PerimeterZone, Risk, SecurityPass } from './avsecModel'
import { addMin, at } from './time'

const DAY = 1440

// ---------------------------------------------------------------- what the cameras and sensors can report

interface DetectionTemplate {
  severity: Detection['severity']
  confidence: number
  /** Location of the camera that usually sees it. */
  place: string
  evidence: string
  /** The response task a confirmed detection creates. */
  action: string
  minutes: number
  box: Detection['box']
}
export const DETECTION_KINDS: Record<DetectionKind, DetectionTemplate> = {
  Intrusion: { severity: 'high', confidence: 91, place: 'Coastal fence', evidence: 'A warm shape crossed the fence line and stayed inside for 12 seconds', action: 'Go to the spot, stop the person and check the fence', minutes: 5, box: { x: 58, y: 26, w: 12, h: 24 } },
  'Unattended bag': { severity: 'high', confidence: 87, place: 'Baggage hall', evidence: 'A bag stood still for 4 minutes with nobody within 5 metres', action: 'Clear 25 metres around the bag and find its owner', minutes: 5, box: { x: 34, y: 46, w: 11, h: 12 } },
  'Crowd density': { severity: 'low', confidence: 82, place: 'Terminal entrance', evidence: '2.1 people per square metre for 3 minutes, limit 2.0', action: 'Open the second door and guide the queue', minutes: 10, box: { x: 20, y: 24, w: 46, h: 28 } },
  'Restricted area': { severity: 'medium', confidence: 88, place: 'Baggage hall', evidence: 'A person stands behind the staff-only line at the belt', action: 'Escort the person out and check the door', minutes: 8, box: { x: 74, y: 20, w: 12, h: 26 } },
  Loitering: { severity: 'low', confidence: 74, place: 'Car park gate', evidence: 'The same shape stayed at the gate for 11 minutes', action: 'Speak to the person and offer help', minutes: 15, box: { x: 40, y: 24, w: 11, h: 25 } },
}

export const PERIMETER_CAUSES: Record<PerimeterCause, { confidence: number; reading: string; beach: boolean }> = {
  Person: { confidence: 89, reading: 'Two short impacts and a warm upright shape on the thermal camera', beach: true },
  Animal: { confidence: 81, reading: 'Low warm shape, about 40 cm high, moves along the fence', beach: false },
  Wave: { confidence: 93, reading: 'Even vibration every 7 seconds at high tide, no warm shape', beach: true },
  Wind: { confidence: 78, reading: 'Steady vibration over the whole zone, gusts of 19 kt', beach: false },
}

const zone = (id: string, name: string, beach: boolean, line: PerimeterZone['line']): PerimeterZone => ({ id, name, beach, line, deviceId: beach ? 'DEV-025' : 'DEV-024', armed: true })
const ZONES: readonly PerimeterZone[] = [
  zone('N1', 'North gate', false, [8, 7, 50, 7]),
  zone('N2', 'North fence', false, [50, 7, 92, 7]),
  zone('E1', 'East fence', false, [92, 7, 92, 25]),
  zone('E2', 'Car park side', false, [92, 25, 92, 43]),
  zone('W1', 'West fence', false, [8, 7, 8, 25]),
  zone('W2', 'Utility plant side', false, [8, 25, 8, 43]),
  zone('B1', 'Beach west', true, [8, 43, 29, 43]),
  zone('B2', 'Beach steps', true, [29, 43, 50, 43]),
  zone('B3', 'Seawall', true, [50, 43, 71, 43]),
  zone('B4', 'Beach east', true, [71, 43, 92, 43]),
]

// ---------------------------------------------------------------- access

const DOORS: readonly AccessDoor[] = [
  { id: 'DOOR-1', name: 'Airside door 1', area: 'Apron', deviceId: 'DEV-026', locked: true },
  { id: 'DOOR-2', name: 'Airside door 2', area: 'Apron', deviceId: 'DEV-026', locked: true },
  { id: 'DOOR-3', name: 'Baggage hall door', area: 'Baggage hall', deviceId: 'DEV-026', locked: true },
  { id: 'DOOR-4', name: 'Data room', area: 'Data room', deviceId: 'DEV-027', locked: true },
  { id: 'DOOR-5', name: 'Control room', area: 'Control room', deviceId: 'DEV-027', locked: true },
  { id: 'DOOR-6', name: 'Utility plant gate', area: 'Utility plant', deviceId: 'DEV-027', locked: true },
]
const ALL: Area[] = ['Apron', 'Baggage hall', 'Control room', 'Data room', 'Utility plant']
const pass = (n: number, staffId: string, areas: Area[], validUntil: string, suspended?: string): SecurityPass => ({ id: `PAS-${900 + n}`, staffId, areas, validUntil, suspended, issuedAt: addMin(at('08:00'), -120 * DAY), log: [{ at: addMin(at('08:00'), -120 * DAY), text: 'Issued after a background check' }, ...(suspended ? [{ at: at('06:30'), text: `Suspended: ${suspended}` }] : [])] })
/** Concierge A, Driver C and Ground operator F have no pass yet, so the desk can issue one. */
const PASSES: readonly SecurityPass[] = [
  pass(1, 'ST-001', ['Baggage hall'], '2028-01-31'),
  pass(2, 'ST-002', ['Apron', 'Baggage hall'], '2028-01-31'),
  pass(3, 'ST-003', ['Apron', 'Baggage hall'], '2027-08-05'),
  pass(4, 'ST-004', ['Apron'], '2028-01-31'),
  pass(5, 'ST-005', ['Apron', 'Utility plant', 'Data room'], '2028-01-31'),
  pass(6, 'ST-006', ['Apron', 'Baggage hall'], '2028-01-31'),
  pass(7, 'ST-007', ALL, '2028-01-31'),
  pass(8, 'ST-010', ['Apron'], '2027-06-30'),
  pass(9, 'ST-012', ['Baggage hall'], '2027-09-30'),
  pass(10, 'ST-013', ['Apron', 'Baggage hall'], '2028-03-31'),
  pass(11, 'ST-014', ['Apron', 'Baggage hall'], '2028-03-31', 'Pass reported lost'),
  pass(12, 'ST-016', ['Apron'], '2028-01-31'),
  pass(13, 'ST-018', ['Apron'], '2027-05-31'),
  pass(14, 'ST-019', ['Utility plant', 'Data room'], '2027-07-30'),
  pass(15, 'ST-020', ['Apron', 'Utility plant'], '2028-01-31'),
  pass(16, 'ST-021', ['Apron', 'Baggage hall'], '2028-01-31'),
  pass(17, 'ST-022', ALL, '2028-01-31'),
  pass(18, 'ST-023', ['Apron', 'Control room'], '2028-01-31'),
  pass(19, 'ST-024', ALL, '2028-01-31'),
  pass(20, 'ST-025', ALL, '2028-01-31'),
  pass(21, 'ST-026', ALL, '2028-01-31'),
  pass(22, 'ST-027', ['Apron', 'Control room'], '2028-01-31'),
  pass(23, 'ST-028', ['Apron', 'Utility plant'], '2028-01-31'),
]
const read = (n: number, time: string, staffId: string, doorId: string, faceScore: number, more: Partial<AccessRead> = {}): AccessRead => ({ id: `RD-${900 + n}`, at: at(time), staffId, doorId, via: 'reader', faceScore, status: 'Granted', reason: 'Pass and face match', ...more })
const READS: readonly AccessRead[] = [
  read(1, '05:54', 'ST-025', 'DOOR-5', 97),
  read(2, '05:58', 'ST-002', 'DOOR-1', 96),
  read(3, '06:01', 'ST-003', 'DOOR-1', 94),
  read(4, '06:12', 'ST-010', 'DOOR-1', 95, { status: 'Refused', reason: 'PAS-908 is expired', decision: 'Sent to the supervisor to renew the certificate' }),
  read(5, '07:02', 'ST-005', 'DOOR-6', 98),
  read(6, '07:41', 'ST-001', 'DOOR-3', 93),
  read(7, '08:05', 'ST-019', 'DOOR-4', 96),
  read(8, '08:22', 'ST-006', 'DOOR-2', 62, { status: 'GrantedOnce', reason: 'Face match 62%, below 80%', decision: 'Wet face shield. Checked the photo by hand.' }),
  read(9, '08:37', 'ST-027', 'DOOR-1', 97),
  read(10, '08:51', 'ST-004', 'DOOR-3', 95, { status: 'Pending', reason: 'Baggage hall is not on PAS-904' }),
]

// ---------------------------------------------------------------- screening

/** Bags the demo lanes show in turn. A `flag` is what the AI marks for the officer. */
export const BAG_CONTENTS: readonly BagItem[][] = [
  [{ shape: 'laptop', x: 18, y: 18, w: 34, h: 22 }, { shape: 'clothes', x: 56, y: 22, w: 28, h: 24 }, { shape: 'phone', x: 24, y: 44, w: 8, h: 12 }],
  [{ shape: 'bottle', x: 62, y: 16, w: 10, h: 30, flag: { category: 'Liquid over 100 ml', confidence: 88 } }, { shape: 'clothes', x: 18, y: 20, w: 34, h: 28 }, { shape: 'keys', x: 44, y: 46, w: 10, h: 8 }],
  [{ shape: 'scissors', x: 52, y: 22, w: 22, h: 14, flag: { category: 'Sharp object', confidence: 93 } }, { shape: 'book', x: 18, y: 20, w: 22, h: 28 }, { shape: 'phone', x: 80, y: 40, w: 8, h: 12 }],
  [{ shape: 'shoes', x: 18, y: 36, w: 28, h: 16 }, { shape: 'clothes', x: 50, y: 18, w: 34, h: 24 }, { shape: 'phone', x: 22, y: 18, w: 8, h: 12 }],
  [{ shape: 'battery', x: 22, y: 20, w: 18, h: 12, flag: { category: 'Power bank', confidence: 84 } }, { shape: 'laptop', x: 48, y: 24, w: 34, h: 22 }, { shape: 'keys', x: 24, y: 44, w: 10, h: 8 }],
  [{ shape: 'keys', x: 60, y: 24, w: 18, h: 14, flag: { category: 'Dense object', confidence: 57 } }, { shape: 'clothes', x: 18, y: 22, w: 34, h: 26 }, { shape: 'book', x: 60, y: 42, w: 22, h: 12 }],
]

// ---------------------------------------------------------------- emergency plans

const s = (label: string, owner: string, minutes: number) => ({ label, owner, minutes })
export const PLANS: readonly EmergencyPlan[] = [
  {
    id: 'fire', name: 'Building fire', location: 'Terminal, ground floor', about: 'Smoke or fire in the terminal, the lounge or the utility plant.',
    steps: [s('Confirm the alarm on the fire panel', 'Security officer', 2), s('Send the fire vehicles', 'Fire and rescue lead', 3), s('Clear the building and hold the exits open', 'Security officer', 5), s('Stop the air handling and the lifts', 'Maintenance engineer', 5), s('Call the regional fire service', 'Duty manager', 6), s('Count people at the assembly points', 'Security supervisor', 12), s('Hand the building back in writing', 'Fire and rescue lead', 45)],
    notices: [['All staff', 'App and radio'], ['Fire and rescue', 'Radio'], ['Lounge guests', 'Public address'], ['Regional fire service', 'Phone']],
    points: [['AP-1', 48], ['AP-2', 26], ['AP-3', 14]],
  },
  {
    id: 'aircraft', name: 'Aircraft accident', location: 'Runway, north half', about: 'An accident on the runway, the apron or close to the fence.',
    steps: [s('Close the runway and hold all movements', 'Airside controller', 1), s('Send fire vehicles and ambulances', 'Fire and rescue lead', 2), s('Set up the casualty point at stand 4', 'Medical team', 8), s('Warn the regional hospital', 'Duty manager', 8), s('Open the family room in Lounge B', 'Concierge lead', 15), s('Count crew, guests and staff', 'Security supervisor', 20), s('Guard the site for the investigators', 'Security officer', 30)],
    notices: [['All staff', 'App and radio'], ['Fire and rescue', 'Radio'], ['Regional hospital', 'Phone'], ['Accident investigators', 'Phone']],
    points: [['AP-2', 18], ['AP-3', 22]],
  },
  {
    id: 'tsunami', name: 'Earthquake and tsunami', location: 'Whole airport', about: 'A strong quake or a tsunami warning. The airport stands on the coast, so people move to high ground.',
    steps: [s('Read the official warning and the wave arrival time', 'Duty manager', 2), s('Clear the beach side and the apron', 'Security officer', 5), s('Move everyone to the high-ground point', 'Security supervisor', 15), s('Move vehicles away from the coast', 'Mobility lead', 15), s('Shut down fuel and power at the plant', 'Maintenance engineer', 10), s('Count people on high ground', 'Security supervisor', 20), s('Check the buildings before anyone returns', 'Maintenance engineer', 90)],
    notices: [['All staff', 'App and radio'], ['All guests', 'Public address'], ['Regional disaster agency', 'Phone'], ['Beach patrol', 'Siren']],
    points: [['AP-4', 96]],
  },
  {
    id: 'bomb', name: 'Bomb threat', location: 'Terminal, public hall', about: 'A threat by phone, by message or from a suspicious item.',
    steps: [s('Write down the exact words and the time', 'Person who took the call', 2), s('Clear the area, no radio within 50 metres', 'Security officer', 5), s('Call the police bomb unit', 'Duty manager', 5), s('Hold baggage and close both screening lanes', 'Security supervisor', 6), s('Count people at the assembly points', 'Security supervisor', 12), s('Search area by area with the police', 'Security officer', 40), s('Get the police release in writing', 'Duty manager', 60)],
    notices: [['Security team', 'Phone'], ['Police bomb unit', 'Phone'], ['All staff', 'App']],
    points: [['AP-1', 48], ['AP-3', 40]],
  },
]
export const ASSEMBLY_POINTS: readonly AssemblyPoint[] = [
  { id: 'AP-1', name: 'Car park P1', x: 69, y: 15 },
  { id: 'AP-2', name: 'GSE yard', x: 24, y: 34 },
  { id: 'AP-3', name: 'North gate', x: 46, y: 10 },
  { id: 'AP-4', name: 'High ground, Negara road', x: 88, y: 5 },
]

const fireDrill = PLANS[0]!
const drillStart = addMin(at('10:00'), -9 * DAY)
const DRILL: Emergency = {
  id: 'EMG-901', planId: 'fire', mode: 'Drill', status: 'StoodDown', location: 'Terminal, ground floor', startedAt: drillStart, endedAt: addMin(drillStart, 41), reason: 'Building empty in 6 minutes. Second exit sign needs a new lamp.',
  steps: fireDrill.steps.map((x, i) => ({ label: x.label, owner: x.owner, dueAt: addMin(drillStart, x.minutes), doneAt: addMin(drillStart, x.minutes - (i % 2)) })),
  notices: fireDrill.notices.map(([to, channel]) => ({ at: drillStart, to, channel, text: `DRILL. Building fire, terminal ground floor. ${channel === 'Phone' ? 'Open your response plan.' : 'Go to your assembly point.'}` })),
  headcount: fireDrill.points.map(([pointId, expected]) => ({ pointId, expected, counted: expected })),
}

// ---------------------------------------------------------------- safety reports

/** Reports per month before July, by category. July counts from the list. */
export const HAZARD_MONTHS = ['Feb', 'Mar', 'Apr', 'May', 'Jun'] as const
export const HAZARD_HISTORY: Record<HazardCategory, readonly number[]> = {
  'Runway and apron': [2, 3, 5, 4, 3],
  Wildlife: [1, 2, 2, 4, 5],
  Terminal: [3, 2, 2, 1, 2],
  Vehicles: [2, 4, 3, 3, 2],
  'Fire and fuel': [1, 1, 0, 2, 1],
}
type HazardSeed = [n: number, title: string, detail: string, category: HazardCategory, location: string, daysAgo: number, reporter: string, risk: Risk, more?: Partial<Hazard>]
const HAZARDS: readonly HazardSeed[] = [
  [901, 'Worn paint at the stand 3 stop line', 'Drivers cannot see the stop line when the apron is wet.', 'Runway and apron', 'Stand 3', 3, 'Ground staff', { likelihood: 3, severity: 3 }, { status: 'ActionAssigned', ownerId: 'ST-027', actions: [{ id: 'A1', label: 'Put cones at the stop line', ownerId: 'ST-006', dueAt: addMin(at('16:00'), -2 * DAY), doneAt: addMin(at('15:10'), -2 * DAY) }, { id: 'A2', label: 'Repaint the line at night', ownerId: 'ST-027', dueAt: addMin(at('04:00'), DAY) }] }],
  [902, 'Egrets on the grass near the threshold', 'About 15 birds land there after rain.', 'Wildlife', 'Runway, west threshold', 5, 'Airside controller', { likelihood: 4, severity: 4 }, { status: 'ActionAssigned', ownerId: 'ST-027', actions: [{ id: 'A1', label: 'Drain the wet patch', ownerId: 'ST-005', dueAt: at('17:00') }, { id: 'A2', label: 'Add a bird patrol before each arrival', ownerId: 'ST-027', dueAt: addMin(at('12:00'), -4 * DAY), doneAt: addMin(at('11:20'), -4 * DAY) }] }],
  [903, 'Loose floor tile at the terminal entrance', 'The tile moves under a wheelchair.', 'Terminal', 'Terminal entrance', 0, 'Anonymous', { likelihood: 2, severity: 2 }],
  [904, 'Tug drives too fast behind the stands', 'Seen twice this week between stands 1 and 2.', 'Vehicles', 'Apron service road', 8, 'Anonymous', { likelihood: 4, severity: 3 }, { status: 'Closed', ownerId: 'ST-006', residual: { likelihood: 2, severity: 3 }, evidence: 'Speed limiter set to 15 km/h. Log checked on three shifts.', closedAt: addMin(at('15:00'), -2 * DAY), actions: [{ id: 'A1', label: 'Set the speed limiter to 15 km/h', ownerId: 'ST-005', dueAt: addMin(at('12:00'), -6 * DAY), doneAt: addMin(at('11:00'), -6 * DAY) }] }],
  [905, 'Fuel smell at the generator room', 'Faint smell after the weekly test run.', 'Fire and fuel', 'Utility plant', 11, 'Engineer', { likelihood: 3, severity: 5 }, { status: 'Closed', ownerId: 'ST-005', residual: { likelihood: 1, severity: 5 }, evidence: 'Gasket replaced. Two test runs without a leak.', closedAt: addMin(at('10:00'), -7 * DAY), actions: [{ id: 'A1', label: 'Replace the fuel line gasket', ownerId: 'ST-005', dueAt: addMin(at('18:00'), -10 * DAY), doneAt: addMin(at('14:00'), -10 * DAY) }] }],
  [906, 'Kite string on the north fence', 'Children fly kites on the field beside the north fence.', 'Wildlife', 'North fence', 12, 'Security supervisor', { likelihood: 3, severity: 4 }, { status: 'Closed', ownerId: 'ST-024', residual: { likelihood: 1, severity: 4 }, evidence: 'Village head told the families. No kites for a week.', closedAt: addMin(at('09:00'), -4 * DAY), actions: [{ id: 'A1', label: 'Talk to the village head', ownerId: 'ST-024', dueAt: addMin(at('16:00'), -9 * DAY), doneAt: addMin(at('15:30'), -9 * DAY) }] }],
]

// ---------------------------------------------------------------- the morning

const DETECTIONS: readonly Detection[] = [
  { id: 'DET-901', kind: 'Loitering', deviceId: 'DEV-022', at: at('06:48'), severity: 'low', confidence: 69, evidence: DETECTION_KINDS.Loitering.evidence, box: DETECTION_KINDS.Loitering.box, status: 'Closed', task: { officerId: 'ST-025', action: DETECTION_KINDS.Loitering.action, dueAt: at('07:04') }, finding: 'A driver waited for an early guest. Moved to the waiting bay.', log: [{ at: at('06:49'), text: 'Confirmed, Security officer A sent' }, { at: at('06:52'), text: 'Officer on the way' }, { at: at('06:58'), text: 'Closed: a driver waited for an early guest. Moved to the waiting bay.' }] },
  { id: 'DET-902', kind: 'Unattended bag', deviceId: 'DEV-021', at: at('07:36'), severity: 'high', confidence: 71, evidence: DETECTION_KINDS['Unattended bag'].evidence, box: DETECTION_KINDS['Unattended bag'].box, status: 'Dismissed', finding: 'Cleaning cart, seen on the live view', log: [{ at: at('07:37'), text: 'Dismissed: cleaning cart, seen on the live view' }] },
  { id: 'DET-903', kind: 'Crowd density', deviceId: 'DEV-020', at: at('08:54'), severity: 'low', confidence: 76, evidence: DETECTION_KINDS['Crowd density'].evidence, box: DETECTION_KINDS['Crowd density'].box, status: 'New', log: [] },
]
const ALARMS: readonly PerimeterAlarm[] = [
  { id: 'PIA-901', zoneId: 'B3', at: at('05:20'), cause: 'Wave', confidence: 94, reading: PERIMETER_CAUSES.Wave.reading, status: 'Closed', closedAt: at('05:24'), confirmedCause: 'Wave', finding: 'High tide against the seawall, seen on the thermal camera' },
  { id: 'PIA-902', zoneId: 'N2', at: at('07:12'), cause: 'Animal', confidence: 79, reading: PERIMETER_CAUSES.Animal.reading, status: 'Closed', officerId: 'ST-025', dispatchedAt: at('07:13'), arrivedAt: at('07:19'), closedAt: at('07:26'), confirmedCause: 'Animal', finding: 'A dog under the fence. Gap closed with wire.' },
]

export const seedAvsec = (): AvsecState =>
  structuredClone({
    cameraDetections: [...DETECTIONS],
    perimeterZones: [...ZONES],
    perimeterAlarms: [...ALARMS],
    patrolLog: [
      { id: 'PTL-901', at: at('06:15'), zoneId: 'N1', officerId: 'ST-025', text: 'Routine round: gate closed, fence in order' },
      { id: 'PTL-902', at: at('07:26'), zoneId: 'N2', officerId: 'ST-025', alarmId: 'PIA-902', text: 'Closed as animal: a dog under the fence. Gap closed with wire.' },
      { id: 'PTL-903', at: at('08:20'), zoneId: 'B2', officerId: 'ST-024', text: 'Routine round: two fishermen outside the line, steps clear' },
    ],
    accessDoors: [...DOORS],
    securityPasses: [...PASSES],
    accessReads: [...READS],
    screeningLanes: [
      { id: 'LANE-1', name: 'Lane 1', deviceId: 'DEV-028', open: true, queue: 5, minutesPerBag: 1.25, screened: 144, checks: 12, falseAlarms: 3 },
      { id: 'LANE-2', name: 'Lane 2', deviceId: 'DEV-029', open: true, queue: 3, minutesPerBag: 1.9, screened: 93, checks: 8, falseAlarms: 2 },
    ],
    screenedBags: [
      { id: 'BAG-901', laneId: 'LANE-1', at: at('07:48'), traveller: 'Crew bag, DEMO-208', items: BAG_CONTENTS[2]!, status: 'Seized', decidedAt: at('07:49'), note: 'Owner agreed to leave the item', seized: { item: 'Scissors, 9 cm blade', category: 'Sharp object', action: 'Kept by security' } },
      { id: 'BAG-902', laneId: 'LANE-2', at: at('08:31'), traveller: 'Guest bag, DEMO-208', items: BAG_CONTENTS[5]!, status: 'Released', decidedAt: at('08:34'), note: 'A bunch of keys' },
      { id: 'BAG-903', laneId: 'LANE-1', at: at('08:58'), traveller: 'Guest bag, DEMO-210', items: BAG_CONTENTS[0]!, status: 'Waiting', note: '' },
      { id: 'BAG-904', laneId: 'LANE-2', at: at('08:59'), traveller: 'Guest bag, DEMO-210', items: BAG_CONTENTS[1]!, status: 'Waiting', note: '' },
    ],
    emergencies: [DRILL],
    rescueUnits: [
      { id: 'RU-1', name: 'Fire vehicle 1', kind: 'Fire vehicle', crew: 4, status: 'Ready' },
      { id: 'RU-2', name: 'Fire vehicle 2', kind: 'Fire vehicle', crew: 3, status: 'Ready' },
      { id: 'RU-3', name: 'Rescue boat', kind: 'Boat', crew: 2, status: 'Ready' },
      { id: 'RU-4', name: 'Ambulance 1', kind: 'Ambulance', crew: 2, status: 'Ready' },
      { id: 'RU-5', name: 'Ambulance 2', kind: 'Ambulance', crew: 2, status: 'Ready' },
    ],
    hazards: HAZARDS.map(([n, title, detail, category, location, daysAgo, reporter, risk, more]): Hazard => ({ id: `HZD-${n}`, title, detail, category, location, reportedAt: addMin(at(daysAgo ? '11:00' : '08:10'), -daysAgo * DAY), reporter, risk, status: 'New', actions: [], ...more })),
  })
