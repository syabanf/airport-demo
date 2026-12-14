import { ALL_CODES } from './catalogue'
import { run, type Command } from './commands'
import { passCode } from './lounge'
import type { Actor, DemoState, Flow, RoleId } from './model'
import { seed } from './seed'
import { PLANS } from './seedAvsec'
import { at } from './time'

type Body = Command extends infer C ? (C extends { requestId: string } ? Omit<C, 'requestId'> : never) : never
export type Step = readonly [Actor, Body]

/** Where a stop sends the viewer: the page, and the title of the part on it that the panel marks. */
export interface Target {
  screen: string
  look: string
}
/** One SRS requirement as one stop of the guided flow: plain words, the page that shows it, and what its button does. */
export interface Point extends Target {
  fr: string
  title: string
  text: string
  /** Narration under the text: what the viewer sees on the page and why it matters. */
  story: string
  role: RoleId
  /** Points that change the demo carry a button, its commands and the result to show. `then` moves the viewer to the outcome. */
  action?: { button: string; result: string; then?: Target; steps: readonly Step[] }
}
export interface Chapter {
  id: string
  name: string
  points: readonly Point[]
}

const clock = (hhmm: string): Step => ['system', { type: 'setClock', to: at(hhmm) }]
const start = (role: Actor, taskId: string): Step[] => [
  [role, { type: 'startTask', taskId }],
  ...[0, 1, 2].map((index): Step => [role, { type: 'toggleChecklist', taskId, index }]),
]
const finish = (role: Actor, verifier: Actor, taskId: string): Step[] => [
  [role, { type: 'submitTask', taskId }],
  [verifier, { type: 'verifyTask', taskId }],
]
/** The duty manager checks all three playbook actions and closes the incident. */
export const closeIncident = (incidentId: string): Step[] => [
  ...[1, 2, 3].map((n): Step => ['duty', { type: 'verifyAction', incidentId, actionId: `ACT-${n}` }]),
  ['duty', { type: 'closeIncident', incidentId, reason: 'All response actions verified' }],
]

/** A transfer from the depot to the drop-off, then the dispatcher's check. */
const drive = (tripId: string): Step[] => [
  ...[1, 2, 3, 4].map((): Step => ['dispatcher', { type: 'advanceTrip', tripId }]),
  ['dispatcher', { type: 'verifyTrip', tripId }],
]
const serve = (serviceRequestId: string, steps: number): Step[] => Array.from({ length: steps }, (): Step => ['concierge', { type: 'advanceRequest', serviceRequestId }])
const landed = (flightId: string, hhmm: string): Step => ['airside', { type: 'setFlightActual', flightId, time: at(hhmm) }]

/** 10:15 to 11:20: DEMO-101 lands at 10:30 and the team delivers all five services. The other guests of the morning are served too. */
export const ARRIVAL: readonly Step[] = [
  clock('10:15'),
  ...drive('TRP-900'),
  ...serve('SRV-902', 2),
  ...start('staff', 'TSK-001'),
  clock('10:20'),
  ...start('staff', 'TSK-003'),
  ['dispatcher', { type: 'advanceTrip', tripId: 'TRP-001' }],
  clock('10:30'),
  landed('FLT-001', '10:30'),
  ...start('concierge', 'TSK-002'),
  ['concierge', { type: 'scanPass', code: passCode('RES-001'), via: 'scanner' }],
  clock('10:40'),
  ...finish('staff', 'supervisor', 'TSK-003'),
  clock('10:45'),
  ...drive('TRP-904'),
  ...finish('staff', 'supervisor', 'TSK-001'),
  ['dispatcher', { type: 'advanceTrip', tripId: 'TRP-001' }],
  clock('10:50'),
  ['dispatcher', { type: 'advanceTrip', tripId: 'TRP-001' }],
  clock('11:00'),
  ...finish('concierge', 'concierge', 'TSK-002'),
  ['concierge', { type: 'loungeCheckOut', reservationId: 'RES-001' }],
  ['concierge', { type: 'parkingCheckIn', reservationId: 'PRK-001', anprPlate: 'DEMO-001' }],
  ...start('concierge', 'TSK-005'),
  clock('11:10'),
  ...finish('concierge', 'concierge', 'TSK-005'),
  clock('11:20'),
  landed('FLT-009', '11:17'),
  ...serve('SRV-904', 2),
  ...serve('SRV-905', 3),
  ['dispatcher', { type: 'advanceTrip', tripId: 'TRP-001' }],
  ['dispatcher', { type: 'verifyTrip', tripId: 'TRP-001' }],
]

const FIRE = PLANS.find((p) => p.id === 'fire')!

/** The guided flow: the SRS modules in order, at least one point per requirement. */
export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'M1',
    name: 'Control room',
    points: [
      {
        fr: 'FR-M1-01',
        title: 'See the whole airport',
        text: 'Flights, guests, machines, security and weather. All on one screen.',
        story: 'The duty manager starts the day here. Fourteen flights are on the list, and each row shows its time and whether the team is ready. The cards below show guests, machines, security and weather.',
        role: 'duty',
        screen: '/operations',
        look: 'Flight monitoring',
      },
      {
        fr: 'FR-M1-02',
        title: 'The airport in 3D',
        text: 'Every plane and machine here is a live record. Drag to look around.',
        story: 'The model copies the runway, terminal, machines and car park. A machine with a problem changes colour here. Press the black corner button to fill your screen.',
        role: 'duty',
        screen: '/operations/twin',
        look: 'Airport twin',
      },
      {
        fr: 'FR-M1-03',
        title: 'Get a warning early',
        text: 'A private jet, DEMO-101, is going to be late. See how the team finds out.',
        story: 'The flight feed sends new landing times. When one changes, the system lists the work it touches and raises a warning. If nobody answers in 10 minutes, the warning moves up to the next person.',
        role: 'duty',
        screen: '/operations/incidents',
        look: 'Alerts',
        action: {
          button: 'Make the jet late',
          result: 'Warning sent. The jet now lands at 10:30, not 10:00.',
          steps: [clock('09:05'), ['system', { type: 'updateFlightMock', flightId: 'FLT-001', newEta: at('10:30'), sourceVersion: 2 }]],
        },
      },
      {
        fr: 'FR-M1-04',
        title: 'Try it before you do it',
        text: 'Pick a problem and see what it breaks. It uses a copy, so the real plan stays safe.',
        story: 'What if a jet is even later, or more jets come? Close the runway, bring a storm or take a machine away, and compare before with after.',
        role: 'duty',
        screen: '/operations/simulator',
        look: 'Scenario',
      },
      {
        fr: 'FR-M1-05',
        title: 'Follow the checklist',
        text: 'A ready-made checklist tells the team what to do about the late jet.',
        story: 'Each check has an owner: the supervisor, the driver desk or the concierge. The problem closes only when every check is done. The page keeps a list of who did what, and when.',
        role: 'duty',
        screen: '/operations/incidents?alert=ALR-001',
        look: 'Alerts',
        action: {
          button: 'Do the checklist',
          result: 'All 3 checks done. The problem is closed.',
          then: { screen: '/operations/incidents?id=INC-ETA-001', look: 'Incidents' },
          steps: [
            ['duty', { type: 'acknowledgeAlert', alertId: 'ALR-001' }],
            ['duty', { type: 'createIncident', alertId: 'ALR-001', playbookId: 'PB-ETA' }],
            ['duty', { type: 'approveCoordination', incidentId: 'INC-ETA-001' }],
            ...closeIncident('INC-ETA-001'),
          ],
        },
      },
    ],
  },
  {
    id: 'M2',
    name: 'Flights and runway',
    points: [
      {
        fr: 'FR-M2-01',
        title: 'One list for every flight',
        text: 'Aircraft type, registration, guests and times. Every desk reads the same list.',
        story: 'The airside controller works here. DEMO-101 now shows 10:30, because the flight feed changed it a minute ago. Click a row to change an estimate by hand.',
        role: 'airside',
        screen: '/airside',
        look: 'Flight schedule',
      },
      {
        fr: 'FR-M2-02',
        title: 'Say yes to a landing',
        text: 'A light jet asks to land at 12:40. The checks run by themselves.',
        story: 'The page checks the permit, the opening hours, the runway and the free stands. The controller reads the four answers and decides.',
        role: 'airside',
        screen: '/airside/slots?id=SLT-902',
        look: 'SLT-902',
        action: {
          button: 'Approve the slot',
          result: 'Approved. The jet is on the flight list, and it needs a stand.',
          steps: [['airside', { type: 'decideSlot', slotId: 'SLT-902', decision: 'Approved', reason: 'All checks pass' }]],
        },
      },
      {
        fr: 'FR-M2-03',
        title: 'Give the jet a stand',
        text: 'The system looks for a stand that is free, big enough and close to the lounge.',
        story: 'Each bar is an aircraft on its stand. Two aircraft never get the same stand at the same time. The controller can pick another stand by hand.',
        role: 'airside',
        screen: '/airside/stands',
        look: 'Stand plan',
        action: {
          button: 'Park it on stand 4',
          result: 'Stand 4 holds the new jet from 12:40.',
          steps: [['airside', { type: 'allocateStand', flightId: 'FLT-015', stand: 'Stand 4', reason: 'Free and wide enough' }]],
        },
      },
      {
        fr: 'FR-M2-04',
        title: 'Know when it can leave',
        text: 'DEMO-202 gets ready to go. The system predicts when its doors close.',
        story: 'Pilots, ground team and tower plan with the same two times: ready to leave, and allowed to start. The page shows how sure the prediction is.',
        role: 'airside',
        screen: '/airside/acdm?id=FLT-002',
        look: 'Prediction',
      },
      {
        fr: 'FR-M2-05',
        title: 'The camera sees the work',
        text: 'An apron camera sees the fuel truck at DEMO-202. Nobody has to type the time.',
        story: 'Fuel, food, guests on board, pushback: each step gets its time from the camera. The drawing stands in for a real camera. An officer confirms before the time counts.',
        role: 'airside',
        screen: '/airside/acdm?id=FLT-002',
        look: 'Turnaround steps',
        action: {
          button: 'Confirm the fuel time',
          result: 'Fuel confirmed at 08:58.',
          steps: [['airside', { type: 'confirmTurnStep', detectionId: 'CAM-917' }]],
        },
      },
      {
        fr: 'FR-M2-06',
        title: 'Keep the runway clean',
        text: 'The radar finds something on the runway. A small part can break an engine.',
        story: 'The map puts a dot where the object lies. One officer removes it, and the controller checks the runway again before the case closes.',
        role: 'airside',
        screen: '/airside/safety',
        look: 'Findings',
        action: {
          button: 'Find it and remove it',
          result: 'Removed and checked. The runway is clean.',
          steps: [
            ['system', { type: 'simulateFod' }],
            ['airside', { type: 'dispatchFod', findingId: 'FOD-001', officerId: 'ST-027' }],
            ['airside', { type: 'removeFod', findingId: 'FOD-001', note: 'Picked up and bagged' }],
            ['airside', { type: 'verifyFod', findingId: 'FOD-001' }],
            ['airside', { type: 'verifyFod', findingId: 'FOD-902' }],
          ],
        },
      },
      {
        fr: 'FR-M2-07',
        title: 'Move the birds away',
        text: '35 egrets sit where planes touch down. Send someone.',
        story: 'The airport lies between rice fields and the sea, so birds come at sunrise and sunset. The chart below shows the risk for each hour of the day.',
        role: 'airside',
        screen: '/airside/safety?tab=wildlife',
        look: 'Sightings',
        action: {
          button: 'Send the bird team',
          result: 'The birds left towards the rice fields.',
          steps: [
            ['system', { type: 'simulateBirdStrikeRisk' }],
            ['airside', { type: 'assignDispersal', sightingId: 'WLD-001', officerId: 'ST-027', method: 'Vehicle and siren' }],
            ['airside', { type: 'completeDispersal', sightingId: 'WLD-001', result: 'Flock left towards the rice fields' }],
          ],
        },
      },
      {
        fr: 'FR-M2-08',
        title: 'Is the wind too strong?',
        text: 'The wind picks up. Each plane has its own limit for wind from the side.',
        story: 'The weather station sends a new report. The system compares the wind with every flight still to come and lists those near their limit. The controller decides what happens.',
        role: 'airside',
        screen: '/airside/weather',
        look: 'Forecast impact',
        action: {
          button: 'Let the wind pick up',
          result: 'DEMO-101 stays under its limit. The controller keeps the landing.',
          steps: [
            ['system', { type: 'simulateWeather', level: 'strong-wind' }],
            ['airside', { type: 'decideWeatherImpact', flightId: 'FLT-001', decision: 'Dismissed', reason: 'Only the gusts come close. The steady wind stays under the limit.' }],
          ],
        },
      },
    ],
  },
  {
    id: 'M3',
    name: 'Guests',
    points: [
      {
        fr: 'FR-M3-01',
        title: 'Book in the guest app',
        text: 'The guest wants 5 services: plane handling, lounge, food, a car and valet parking.',
        story: 'This is the phone of Guest A. The app shows the full price first. Nobody pays anything yet.',
        role: 'guest',
        screen: '/guest/services',
        look: 'Premium lounge access',
        action: {
          button: 'Ask for 5 services',
          result: 'Price ready: Rp14,250,000 for 5 services.',
          then: { screen: '/guest/services', look: 'Your quotation' },
          steps: [['concierge', { type: 'quoteOrder', journeyId: 'JRN-001', codes: [...ALL_CODES] }]],
        },
      },
      {
        fr: 'FR-M3-02',
        title: 'Face check, only with a yes',
        text: 'The guest chooses. Saying no is fine: a person checks the passport.',
        story: 'The guest can flip this switch at any time. This demo never scans a real face.',
        role: 'guest',
        screen: '/guest/profile',
        look: 'Biometric One ID',
      },
      {
        fr: 'FR-M3-03',
        title: 'Ask the AI helper',
        text: 'Tap a question. The helper answers in Indonesian or English and never books by itself.',
        story: 'The helper reads the flight, price and lounge records. Questions about passports, customs or health go to a person.',
        role: 'guest',
        screen: '/guest/concierge',
        look: 'Questions to tap',
      },
      {
        fr: 'FR-M3-04',
        title: 'Hold the lounge seats',
        text: 'Say yes to the price. The system then holds the seats, the car and the parking bay.',
        story: 'Lounge A has 12 seats. When a lounge is full, the system says no and offers the other one. Guests never arrive to find no seat.',
        role: 'concierge',
        screen: '/passengers/lounge',
        look: 'Bookings today',
        action: {
          button: 'Confirm the booking',
          result: 'Booked. Lounge A holds seats for 2 guests.',
          steps: [['concierge', { type: 'confirmOrder', orderId: 'ORD-001', quoteVersion: 1 }]],
        },
      },
      {
        fr: 'FR-M3-04',
        title: 'The pass is on the phone',
        text: 'The booking becomes a QR pass. No paper, no waiting at a desk.',
        story: 'Guest A can also book a lounge alone here: pick the lounge, the time and the number of guests, then pay with QRIS. The menu opens on this page too.',
        role: 'guest',
        screen: '/guest/lounge',
        look: 'Lounge pass',
      },
      {
        fr: 'FR-M3-04',
        title: 'Scan at the lounge door',
        text: 'Guest O arrives, pays and shows the pass. The door checks it.',
        story: 'Green means welcome and shows the seats. Red says why: wrong code, used pass, too early or lounge full. The desk can scan with a camera or type the code.',
        role: 'concierge',
        screen: '/passengers/lounge/check-in',
        look: 'Last checks',
        action: {
          button: 'Scan the pass',
          result: 'Pass accepted. Guest O has seats A-05 and A-06.',
          steps: [
            ['concierge', { type: 'pay', target: 'RES-904', method: 'qris' }],
            ['concierge', { type: 'scanPass', code: passCode('RES-904'), via: 'scanner' }],
          ],
        },
      },
      {
        fr: 'FR-M3-04',
        title: 'Order to the seat',
        text: 'Two coffees and a fruit plate for seat A-05. The kitchen sees it at once.',
        story: 'This is the till of the lounge. The order goes to the kitchen and the bar, then to the seat. The guest pays by QRIS, card, cash or on account, and gets a receipt.',
        role: 'concierge',
        screen: '/passengers/lounge/pos?tab=tickets',
        look: 'Lounge orders',
        action: {
          button: 'Order, serve and pay',
          result: 'Served and paid by QRIS. The receipt is ready to print.',
          steps: [
            ['concierge', { type: 'posOrder', loungeId: 'LNG-A', seat: 'A-05', reservationId: 'RES-904', items: [{ menuId: 'MNU-007', qty: 2 }, { menuId: 'MNU-005', qty: 1 }] }],
            ...[0, 1, 2].map((): Step => ['concierge', { type: 'posAdvance', ticketId: 'POS-001' }]),
            ['concierge', { type: 'pay', target: 'POS-001', method: 'qris' }],
          ],
        },
      },
      {
        fr: 'FR-M3-05',
        title: 'Turn services into jobs',
        text: 'Each of the 5 services is now a job for the team.',
        story: 'FBO is the desk that looks after private jets. Every service has one owner and one checker. The bill later uses these same records.',
        role: 'concierge',
        screen: '/passengers/fbo',
        look: 'Service orders',
      },
      {
        fr: 'FR-M3-06',
        title: 'See the queue coming',
        text: 'The chart shows how full each area gets in the next hours.',
        story: 'The team can add people before a queue starts. Pick an area to see its forecast. The numbers are sample data.',
        role: 'concierge',
        screen: '/passengers/experience',
        look: 'Queue and occupancy forecast',
      },
      {
        fr: 'FR-M3-07',
        title: 'Listen to guests',
        text: 'Another guest is unhappy: the bags took too long.',
        story: 'The system reads each comment and marks it good, neutral or bad. A bad one opens a follow-up for the concierge.',
        role: 'concierge',
        screen: '/passengers/experience',
        look: 'Feedback sentiment',
        action: {
          button: 'Send and fix it',
          result: 'Bad review found. The concierge followed up.',
          steps: [
            ['concierge', { type: 'submitFeedback', guestId: 'PAX-003', rating: 2, text: 'Waited too long for the bags' }],
            ['concierge', { type: 'followUpFeedback', feedbackId: 'FB-003' }],
          ],
        },
      },
    ],
  },
  {
    id: 'M4',
    name: 'Security and safety',
    points: [
      {
        fr: 'FR-M4-01',
        title: 'Cameras that ask for help',
        text: 'A camera sees a bag with nobody near it. A person looks first.',
        story: 'The pictures are drawings, so this demo shows no real people. The system says how sure it is. A security officer confirms or dismisses, and nobody is stopped by the software.',
        role: 'avsec',
        screen: '/security',
        look: 'Detections',
        action: {
          button: 'Check the bag',
          result: 'The owner came back for it. Case closed.',
          steps: [
            ['system', { type: 'simulateDetection', kind: 'Unattended bag' }],
            ['avsec', { type: 'confirmDetection', detectionId: 'DET-001', officerId: 'ST-025', reason: 'A bag stands alone at the seats' }],
            ['avsec', { type: 'startResponse', detectionId: 'DET-001' }],
            ['avsec', { type: 'closeDetection', detectionId: 'DET-001', finding: 'The owner came back and opened the bag' }],
          ],
        },
      },
      {
        fr: 'FR-M4-02',
        title: 'Guard the fence and the beach',
        text: 'Someone stands at the north fence. Send a patrol.',
        story: 'One side of the airport is a beach. Heat cameras and fence sensors tell a person from a dog, a wave or the wind.',
        role: 'avsec',
        screen: '/security/perimeter',
        look: 'Alarms',
        action: {
          button: 'Send a patrol',
          result: 'A farmer looked for his goat. The fence is fine.',
          steps: [
            ['system', { type: 'simulatePerimeterAlarm', cause: 'Person', zoneId: 'N2' }],
            ['avsec', { type: 'dispatchPatrol', alarmId: 'PIA-001', officerId: 'ST-025' }],
            ['avsec', { type: 'arrivePatrol', alarmId: 'PIA-001' }],
            ['avsec', { type: 'closePerimeterAlarm', alarmId: 'PIA-001', cause: 'Person', finding: 'A farmer looked for his goat outside the fence' }],
          ],
        },
      },
      {
        fr: 'FR-M4-03',
        title: 'Only the right people get in',
        text: 'A badge was refused at a door. The supervisor looks at why.',
        story: 'Each door checks the pass, its areas, its end date and the face of the holder. When the door says no, a supervisor can let the person in with a written reason.',
        role: 'avsec',
        screen: '/security/access?tab=exceptions',
        look: 'Exceptions',
        action: {
          button: 'Let them in once',
          result: 'Door opened one time. The reason is in the log.',
          steps: [['avsec', { type: 'decideAccess', readId: 'RD-910', grant: true, reason: 'Collects guest bags with the concierge' }]],
        },
      },
      {
        fr: 'FR-M4-04',
        title: 'Look inside the bag',
        text: 'The X-ray marks a sharp shape. An officer opens the bag.',
        story: 'The system draws a box around what it noticed and names the category. The officer decides: clear, or open it by hand.',
        role: 'avsec',
        screen: '/security/screening',
        look: 'Latest bags',
        action: {
          button: 'Scan a bag',
          result: 'Scissors found. Security keeps them, and the guest goes on.',
          steps: [
            ['system', { type: 'simulateBag', laneId: 'LANE-1' }],
            ['avsec', { type: 'decideBag', bagId: 'BAG-001', decision: 'check', reason: '' }],
            ['avsec', { type: 'recordBagCheck', bagId: 'BAG-001', note: 'Scissors in the side pocket', seized: { item: 'Scissors', category: 'Sharp object', action: 'Kept by security' } }],
          ],
        },
      },
      {
        fr: 'FR-M4-05',
        title: 'Practise for a bad day',
        text: 'Run a fire drill: alarm, fire trucks, everyone out, count the people.',
        story: 'There is a plan for fire, an aircraft accident, an earthquake with a tsunami, and a bomb threat. Each step has an owner and a time limit.',
        role: 'avsec',
        screen: '/security/emergency',
        look: 'Building fire',
        action: {
          button: 'Run the fire drill',
          result: 'Everyone is counted. The drill is over.',
          then: { screen: '/security/emergency', look: 'Drills and activations' },
          steps: [
            ['avsec', { type: 'activateEmergency', planId: 'fire', mode: 'Drill', location: 'Terminal, ground floor' }],
            ...FIRE.steps.map((_, index): Step => ['avsec', { type: 'completeEmergencyStep', emergencyId: 'EMG-001', index }]),
            ...FIRE.points.map(([pointId, counted]): Step => ['avsec', { type: 'setHeadcount', emergencyId: 'EMG-001', pointId, counted }]),
            ['avsec', { type: 'standDown', emergencyId: 'EMG-001', reason: 'Building empty and everyone counted' }],
          ],
        },
      },
      {
        fr: 'FR-M4-06',
        title: 'Say it before it hurts',
        text: 'A worker saw oil on the service road. Anyone can report it, without a name.',
        story: 'The grid shows how likely and how bad each danger is. Red squares come first. Every report gets an owner and a date.',
        role: 'avsec',
        screen: '/security/sms',
        look: 'Risk matrix',
        action: {
          button: 'Report the oil',
          result: 'Reported. The ground team owns it now.',
          steps: [
            ['staff', { type: 'reportHazard', title: 'Oil on the service road', detail: 'A patch of one metre behind stand 2.', category: 'Vehicles', location: 'Apron service road', risk: { likelihood: 4, severity: 3 }, anonymous: true }],
            ['avsec', { type: 'assignHazard', hazardId: 'HZD-001', ownerId: 'ST-006', risk: { likelihood: 4, severity: 3 } }],
          ],
        },
      },
    ],
  },
  {
    id: 'M5',
    name: 'Ground team',
    points: [
      {
        fr: 'FR-M5-01',
        title: 'Give every job a person',
        text: 'The system checks skills, shifts and machines. The supervisor says yes.',
        story: 'The system suggests and the supervisor decides. It flags anyone with an expired certificate or two jobs at the same time.',
        role: 'supervisor',
        screen: '/ground',
        look: 'Task board',
        action: {
          button: 'Plan the team',
          result: '4 jobs have a person. The plane job has power unit GPU-001.',
          steps: [clock('09:10'), ['supervisor', { type: 'generatePlan' }], ['supervisor', { type: 'approveProposal', proposalId: 'PRP-001' }]],
        },
      },
      {
        fr: 'FR-M5-02',
        title: 'Find every machine',
        text: 'Power unit GPU-001 is ready for the jet. The map shows where it is.',
        story: 'The dots are power units, a tug and a belt loader. Click a dot to see its battery and its job.',
        role: 'supervisor',
        screen: '/ground/gse',
        look: 'Apron zone map',
      },
      {
        fr: 'FR-M5-03',
        title: 'Jobs on the staff phone',
        text: 'Staff open a job, tick the checklist and send it in. It works offline too.',
        story: 'This is the phone of a ground operator. The plane job opens at 10:15, so nobody starts too early. A supervisor checks the work afterwards.',
        role: 'staff',
        screen: '/staff',
        look: 'Ground handling',
      },
      {
        fr: 'FR-M5-04',
        title: 'Score the partners',
        text: 'Each partner company gets a score for doing jobs on time.',
        story: 'Two partner companies work here: one on the ground, one with the cars. The chart shows how often each was on time in the last 6 weeks. The history is sample data.',
        role: 'supervisor',
        screen: '/ground/performance',
        look: 'Vendor on-time share, last 6 weeks',
      },
    ],
  },
  {
    id: 'M6',
    name: 'Machines and energy',
    points: [
      {
        fr: 'FR-M6-01',
        title: 'One list of machines',
        text: 'All 24 machines and systems, each with its own history.',
        story: 'Open any row to see its repairs, documents and live readings. A machine on hold can never be given a job.',
        role: 'engineer',
        screen: '/assets/registry',
        look: 'Ground support equipment',
      },
      {
        fr: 'FR-M6-01',
        title: 'From a fault to a repair',
        text: 'A pay station in the car park is dead. Anyone can report a fault from any page.',
        story: 'The engineer turns the report into a repair job. The job lists the checks, the parts, the hours and the cost. A part that runs low gets ordered from here.',
        role: 'engineer',
        screen: '/assets/requests?id=MR-902',
        look: 'Inbox',
        action: {
          button: 'Make it a repair job',
          result: 'Repair job WO-001 is open, with an engineer and a checklist.',
          then: { screen: '/assets/work-orders/WO-001', look: 'Next step' },
          steps: [['engineer', { type: 'decideRequest', mrId: 'MR-902', decision: 'convert', ownerId: 'ST-019' }]],
        },
      },
      {
        fr: 'FR-M6-01',
        title: 'Every device has a pulse',
        text: 'Cameras, scanners, sensors and payment machines all report that they are alive.',
        story: 'The page covers all eight parts of the airport. When the plate camera stops, the gate team types the plates until it is back.',
        role: 'engineer',
        screen: '/devices?module=M7',
        look: 'Devices',
        action: {
          button: 'Break a camera and fix it',
          result: 'The camera went dark, the engineer restarted it, and it works again.',
          steps: [
            ['system', { type: 'setDeviceStatus', deviceId: 'DEV-047', status: 'offline' }],
            ['engineer', { type: 'restartDevice', deviceId: 'DEV-047' }],
          ],
        },
      },
      {
        fr: 'FR-M6-02',
        title: 'Stop it before it breaks',
        text: 'Power unit GPU-001 is getting too hot. Use the spare.',
        story: 'Heat and shaking both went over the limit. The engineer stops the unit and opens a repair job. The jet still gets power, from GPU-002.',
        role: 'engineer',
        screen: '/assets/AST-GPU-001',
        look: 'Temperature & vibration',
        action: {
          button: 'Stop it, use the spare',
          result: 'GPU-001 is stopped for repair. GPU-002 takes over.',
          then: { screen: '/assets/AST-GPU-001', look: 'Ground Power Unit 1' },
          steps: [
            ['system', { type: 'raiseConditionMock', assetId: 'AST-GPU-001' }],
            clock('09:15'),
            ['duty', { type: 'acknowledgeAlert', alertId: 'ALR-005' }],
            ['engineer', { type: 'approveHold', assetId: 'AST-GPU-001', reason: 'Temperature and vibration above demo threshold' }],
            clock('09:20'),
            ['supervisor', { type: 'assignBackup', taskId: 'TSK-001', assetId: 'AST-GPU-002' }],
            ...closeIncident('INC-ASSET-001'),
          ],
        },
      },
      {
        fr: 'FR-M6-03',
        title: 'Use less power',
        text: 'The lounge is quiet until the jet lands, so cooling can start 20 minutes later.',
        story: 'The system compares how full the building is with how much power it uses. The engineer says yes or no. Nothing changes by itself.',
        role: 'engineer',
        screen: '/assets/energy',
        look: 'Optimisation proposal',
        action: {
          button: 'Say yes to the plan',
          result: 'Plan approved: 880 kWh a day, down from 1,000 (simulated).',
          steps: [['engineer', { type: 'acceptRecommendation', recommendationId: 'REC-E01' }]],
        },
      },
      {
        fr: 'FR-M6-04',
        title: 'Watch for rust',
        text: 'The airport is by the sea. Sensors show which parts need a check.',
        story: 'Salt air eats metal. Four points are watched, and the utility pipe rack has the worst score. It needs a check first.',
        role: 'engineer',
        screen: '/assets/environment',
        look: 'Inspection points',
      },
      {
        fr: 'FR-M6-05',
        title: 'Power from the sun',
        text: 'Solar panels fill the battery. The charts show both.',
        story: 'This chart puts the power from the sun next to the power the airport uses. The next one shows how full the battery is.',
        role: 'engineer',
        screen: '/assets/environment',
        look: 'PV generation vs load, kW',
      },
    ],
  },
  {
    id: 'M7',
    name: 'Cars and travel',
    points: [
      {
        fr: 'FR-M7-01',
        title: 'Park without a ticket',
        text: 'A car drives up. The camera reads its plate and finds a bay.',
        story: 'The car park has 30 bays. If the camera reads the wrong plate, a person checks it by hand.',
        role: 'dispatcher',
        screen: '/mobility/parking',
        look: 'Reservations and ANPR',
        action: {
          button: 'Let the car in',
          result: 'Plate DEMO-777 matches. The car is parked.',
          steps: [
            clock('09:25'),
            ['dispatcher', { type: 'reserveParking', plate: 'DEMO-777' }],
            ['dispatcher', { type: 'parkingCheckIn', reservationId: 'PRK-002', anprPlate: 'DEMO-777' }],
          ],
        },
      },
      {
        fr: 'FR-M7-02',
        title: 'Book the guest car',
        text: 'The car has to be there when the late jet lands.',
        story: 'The pickup time follows the landing time. The system also checks that no other trip uses the van.',
        role: 'dispatcher',
        screen: '/mobility?trip=TRP-001',
        look: 'Trips',
        action: {
          button: 'Confirm the car',
          result: 'The car picks the guests up at 10:50.',
          steps: [['dispatcher', { type: 'confirmTrip', tripId: 'TRP-001' }]],
        },
      },
      {
        fr: 'FR-M7-02',
        title: 'Follow the car on the phone',
        text: 'The guest sees the driver, the plate and the car on the map.',
        story: 'Press Play on the phone. The clock runs one minute per second: the driver comes from Negara, picks the guests up and drives them to Medewi. The plane, the valet and the helpers show up here too. The positions are simulated.',
        role: 'guest',
        screen: '/guest/track?id=TRP-001',
        look: 'Live position',
      },
      {
        fr: 'FR-M7-03',
        title: 'Check the ferry',
        text: 'Going on to Java? Here are the next boats from Gilimanuk to Ketapang.',
        story: 'The ferry port is about 30 km away in a straight line. The times are sample data, and you cannot book here.',
        role: 'dispatcher',
        screen: '/mobility/connections',
        look: 'Ferry Gilimanuk–Ketapang',
      },
      {
        fr: 'FR-M7-04',
        title: 'Beat the traffic and go',
        text: 'The road is clear enough. The jet lands and the whole team gets to work.',
        story: 'From Negara town the road takes 18 to 28 minutes. One press plays the whole arrival, from 10:15 to 11:20: the jet lands, the team does its 5 jobs and the car leaves at 10:50.',
        role: 'dispatcher',
        screen: '/mobility/connections',
        look: 'Access-road travel time',
        action: {
          button: 'Land the jet',
          result: 'The guests are at the hotel. All 5 services are done and checked.',
          then: { screen: '/ground', look: 'Task board' },
          steps: ARRIVAL,
        },
      },
    ],
  },
  {
    id: 'M8',
    name: 'Money',
    points: [
      {
        fr: 'FR-M8-01',
        title: 'Make the bill',
        text: 'Only finished and checked work goes on the bill.',
        story: 'All 5 jobs were checked, so all 5 can be billed. One person makes the bill and another approves it. The same work can never be billed twice.',
        role: 'financeMaker',
        screen: '/finance/billing',
        look: 'Service lines',
        action: {
          button: 'Make the bill',
          result: '1 bill for 5 services: Rp14,250,000. A second person approved it.',
          steps: [
            clock('11:25'),
            ['financeMaker', { type: 'generateDraft', accountId: 'ACC-001', lineIds: ALL_CODES.map((_, i) => `LINE-00${i + 1}`) }],
            ['financeMaker', { type: 'requestApproval', invoiceId: 'INV-001' }],
            ['financeChecker', { type: 'issueInvoice', invoiceId: 'INV-001' }],
          ],
        },
      },
      {
        fr: 'FR-M8-02',
        title: 'Collect from the shops',
        text: 'A lounge shop sold Rp10,000,000. The airport gets 10%.',
        story: 'Shops pay the airport a part of their sales. The system does the sum from the contract. This money stays apart from the bill for the jet.',
        role: 'financeMaker',
        screen: '/finance/tenants',
        look: 'Demo Lounge Retail',
        action: {
          button: 'Work out the share',
          result: 'The airport gets Rp1,000,000. A second person checked it.',
          steps: [
            ['financeMaker', { type: 'calculateConcession', tenantId: 'TEN-001' }],
            ['financeChecker', { type: 'verifyConcession', tenantId: 'TEN-001' }],
          ],
        },
      },
      {
        fr: 'FR-M8-03',
        title: 'Set a busy-day price',
        text: 'Busy days are coming. Raise the lounge price by 10%.',
        story: 'Finance proposes a price and a second person approves it. Official airport fees never change here.',
        role: 'financeChecker',
        screen: '/finance/tariffs',
        look: 'Propose a price',
        action: {
          button: 'Raise the price',
          result: 'New bookings pay Rp825,000. Old bookings keep their price.',
          then: { screen: '/finance/tariffs', look: 'Tariff versions' },
          steps: [
            ['financeMaker', { type: 'proposeTariff', code: 'SVC-LNG', price: 825_000 }],
            ['financeChecker', { type: 'approveTariff', tariffId: 'TRF-V2' }],
          ],
        },
      },
      {
        fr: 'FR-M8-04',
        title: 'Get paid',
        text: 'The client pays. The payment goes to the accounting system.',
        story: 'The system matches the payment with the bill, then sends it to accounting. No real money moves in this demo.',
        role: 'financeMaker',
        screen: '/finance/invoices?id=INV-001',
        look: 'Invoices',
        action: {
          button: 'Take the payment',
          result: 'Paid: Rp14,250,000. Accounting has it too.',
          steps: [
            ['financeMaker', { type: 'recordPayment', invoiceId: 'INV-001', reference: 'PAY-REF-DEMO-001', amount: 14_250_000 }],
            ['financeMaker', { type: 'postErp', invoiceId: 'INV-001' }],
          ],
        },
      },
    ],
  },
]

export const POINTS = CHAPTERS.flatMap((chapter) => chapter.points)

/** Runs steps in order. The flow's script is fixed, so a refusal is a bug in the script and throws. */
export function play(state: DemoState, steps: readonly Step[], key: string): DemoState {
  return steps.reduce((s, [actor, body], i) => {
    const result = run(s, actor, { requestId: `${key}-${i}`, ...body } as Command)
    if (!result.ok) throw new Error(`${key}: ${body.type}: ${result.error.message}`)
    return result.state
  }, state)
}

/** The demo exactly as it stands at one stop of the flow, replayed from the 09:00 baseline. */
export function stateAt(flow: Flow | undefined): DemoState {
  if (!flow) return seed()
  const ran = POINTS.slice(0, flow.done ? flow.at + 1 : flow.at)
  const state = ran.reduce((s, p, i) => (p.action ? play(s, p.action.steps, `${p.fr}-${i}`) : s), seed())
  return { ...state, flow }
}

/** One press of the main button: run this point's action, then move to the next point. The last press starts over. */
export function nextStop(flow: Flow | undefined): Flow | undefined {
  if (!flow) return { at: 0, done: false }
  const point = POINTS[flow.at]
  if (!point) return undefined
  return point.action && !flow.done ? { at: flow.at, done: true } : { at: flow.at + 1, done: false }
}

export function previousStop({ at: index, done }: Flow): Flow | undefined {
  if (done) return { at: index, done: false }
  return index === 0 ? undefined : { at: index - 1, done: false }
}

/** The page for a stop: the site before the start, the closing summary after the last point. */
export function targetAt(flow: Flow | undefined): Target {
  if (!flow) return { screen: '/location', look: 'Where it is' }
  const point = POINTS[flow.at]
  if (!point) return { screen: '/demo', look: 'Closing summary' }
  return (flow.done && point.action?.then) || point
}
