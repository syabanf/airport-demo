import type { AirsideState } from './airside'
import type { Detection, Finding, Period, Sighting, SlotRequest, StepId, WeatherLevel, WeatherState } from './airsideRules'
import { addMin, at } from './time'

/** The airside day at 09:00. Ids start at 901 so they never collide with ids a command makes. */

// ---------------------------------------------------------------- weather

type Report = Omit<WeatherState, 'issue' | 'observedAt' | 'history' | 'periods'> & { periods: readonly (Omit<Period, 'from'> & { from: string | number })[] }
/** One synthetic report per level. A number is minutes after the observation, a text is a time of day. */
const REPORTS: Record<WeatherLevel, Report> = {
  normal: {
    level: 'normal', tempC: 29, dewC: 24, pressure: 1011, rainMm: 0,
    periods: [
      { from: 0, dir: 140, kt: 9, gust: 12, visibilityKm: 10, sky: 'FEW020' },
      { from: '16:00', dir: 170, kt: 19, gust: 24, visibilityKm: 10, sky: 'SCT018' },
      { from: '19:00', dir: 120, kt: 6, gust: 9, visibilityKm: 10, sky: 'FEW020' },
    ],
  },
  'strong-wind': {
    level: 'strong-wind', tempC: 28, dewC: 23, pressure: 1008, rainMm: 0,
    periods: [
      { from: 0, dir: 180, kt: 22, gust: 27, visibilityKm: 8, sky: 'SCT015' },
      { from: 240, dir: 160, kt: 15, gust: 20, visibilityKm: 10, sky: 'SCT018' },
    ],
  },
  storm: {
    level: 'storm', tempC: 24, dewC: 23, pressure: 1004, rainMm: 18,
    periods: [
      { from: 0, dir: 190, kt: 38, gust: 50, visibilityKm: 1.5, sky: 'TSRA BKN008CB' },
      { from: 120, dir: 180, kt: 21, gust: 28, visibilityKm: 5, sky: 'RA BKN012' },
      { from: 240, dir: 130, kt: 10, gust: 14, visibilityKm: 10, sky: 'SCT020' },
    ],
  },
}
export function weatherFor(level: WeatherLevel, observedAt: string, issue: number): Omit<WeatherState, 'history'> {
  const { periods, ...report } = REPORTS[level]
  const timed = periods.map((p) => ({ ...p, from: typeof p.from === 'number' ? addMin(observedAt, p.from) : at(p.from) }))
  return { ...report, issue, observedAt, periods: timed.filter((p, i) => i === 0 || Date.parse(p.from) > Date.parse(observedAt)) }
}
const HISTORY: readonly [string, number, number][] = [['06:00', 4, 6], ['06:30', 5, 7], ['07:00', 5, 8], ['07:30', 6, 9], ['08:00', 8, 11], ['08:30', 8, 12], ['09:00', 9, 12]]

// ---------------------------------------------------------------- runway

/** What the simulated radar reports, one after the other. */
export const FOD_SAMPLES: readonly Pick<Finding, 'kind' | 'sizeCm' | 'distanceM' | 'offsetM' | 'confidence'>[] = [
  { kind: 'plastic', sizeCm: 40, distanceM: 1480, offsetM: 9, confidence: 0.83 },
  { kind: 'stone', sizeCm: 6, distanceM: 260, offsetM: -11, confidence: 0.71 },
  { kind: 'tyre', sizeCm: 18, distanceM: 620, offsetM: -4, confidence: 0.94 },
  { kind: 'bolt', sizeCm: 4, distanceM: 1100, offsetM: 2, confidence: 0.88 },
  { kind: 'tool', sizeCm: 22, distanceM: 1730, offsetM: 6, confidence: 0.91 },
]
const FINDINGS: readonly Finding[] = [
  {
    id: 'FOD-901', kind: 'stone', sizeCm: 5, distanceM: 340, offsetM: -12, confidence: 0.76, source: 'radar', status: 'Verified', foundAt: at('06:20'), officerId: 'ST-027',
    history: [{ at: at('06:20'), text: 'Detected by the FOD radar' }, { at: at('06:22'), text: 'Airside operations officer sent to the object' }, { at: at('06:31'), text: 'Object removed' }, { at: at('06:36'), text: 'Second sweep clear, removal verified' }],
  },
  {
    id: 'FOD-902', kind: 'bolt', sizeCm: 3, distanceM: 870, offsetM: 5, confidence: 0.89, source: 'radar', status: 'Removed', foundAt: at('08:44'), officerId: 'ST-027',
    history: [{ at: at('08:44'), text: 'Detected by the FOD radar' }, { at: at('08:46'), text: 'Airside operations officer sent to the object' }, { at: at('08:55'), text: 'Object removed: steel bolt, 3 cm, handed to the store' }],
  },
]
const sighting = (n: number, time: string, species: Sighting['species'], count: number, zone: Sighting['zone'], source: Sighting['source'], risk: Sighting['risk'], task?: Sighting['task']): Sighting => ({ id: `WLD-${n}`, at: at(time), species, count, zone, source, risk, task })

// ---------------------------------------------------------------- slots

const slot = (n: number, r: Omit<SlotRequest, 'id' | 'status' | 'requestedAt' | 'time'> & Partial<SlotRequest>, time: string, requested: string): SlotRequest => ({ id: `SLT-${n}`, status: 'Requested', ...r, time: at(time), requestedAt: at(requested) })
const SLOTS: readonly SlotRequest[] = [
  slot(901, { accountId: 'ACC-006', size: 'Midsize', registration: 'PK-D09', direction: 'arrival', groundMin: 240, pax: 3, place: 'Singapore', purpose: 'Business', permitNo: 'LP-2688', status: 'Approved', decidedAt: at('07:25'), reason: 'All checks pass', flightId: 'FLT-009' }, '11:15', '07:10'),
  slot(902, { accountId: 'ACC-003', size: 'Light', registration: 'PK-X21', direction: 'arrival', groundMin: 120, pax: 4, place: 'Surabaya', purpose: 'Private charter', permitNo: 'LP-2701' }, '12:40', '08:05'),
  slot(903, { accountId: 'ACC-007', size: 'Heavy', registration: 'N-X77', direction: 'arrival', groundMin: 180, pax: 9, place: 'Singapore', purpose: 'Private charter', permitNo: 'LP-2704' }, '13:40', '08:12'),
  slot(904, { accountId: 'ACC-004', size: 'Turboprop', registration: 'PK-X40', direction: 'departure', groundMin: 60, pax: 7, place: 'Lombok', purpose: 'Private charter', permitNo: '' }, '15:30', '08:31'),
  slot(905, { accountId: 'ACC-005', size: 'Helicopter', registration: 'PK-XH2', direction: 'arrival', groundMin: 60, pax: 3, place: 'Denpasar', purpose: 'Business', permitNo: 'LP-2709' }, '22:40', '08:48'),
  slot(906, { accountId: 'ACC-010', size: 'Light', registration: 'PK-X18', direction: 'arrival', groundMin: 60, pax: 5, place: 'Jakarta', purpose: 'Business', permitNo: 'LP-2650', status: 'Rejected', decidedAt: at('07:48'), reason: 'The permit expired on 30 June 2027' }, '10:20', '07:40'),
]

// ---------------------------------------------------------------- turnaround

const steps = (from: number, flightId: string, times: readonly (readonly [StepId, string])[]): Detection[] =>
  times.map(([step, time], i) => ({ id: `CAM-${from + i}`, flightId, step, at: at(time), confidence: 1, source: 'officer', status: 'Confirmed' }))
const DETECTIONS: readonly Detection[] = [
  ...steps(901, 'FLT-005', [['chocks', '06:52'], ['stairs', '06:55'], ['unloading', '06:58'], ['cleaning', '07:12']]),
  ...steps(905, 'FLT-006', [['fueling', '06:12'], ['cleaning', '06:41'], ['catering', '06:46'], ['boarding', '07:11'], ['pushback', '07:33']]),
  ...steps(910, 'FLT-007', [['chocks', '08:17'], ['unloading', '08:30'], ['cleaning', '08:38']]),
  ...steps(913, 'FLT-008', [['fueling', '07:41'], ['catering', '08:04'], ['boarding', '08:22'], ['pushback', '08:41']]),
  { id: 'CAM-917', flightId: 'FLT-002', step: 'fueling', at: at('08:58'), confidence: 0.93, source: 'camera', status: 'Detected' },
]

export const seedAirside = (): AirsideState =>
  structuredClone({
    slots: [...SLOTS],
    standProposals: [
      { id: 'STP-901', flightId: 'FLT-013', stand: 'Stand 3', from: 'Remote 1', reason: 'Stand 3 is free from 17:30 to 22:00, takes Light aircraft and is 130 m from the lounge, 290 m closer than Remote 1.', confidence: 0.91, status: 'Pending' as const, createdAt: at('08:50') },
    ],
    detections: [...DETECTIONS],
    findings: [...FINDINGS],
    runway: { status: 'open' as const, since: at('06:00'), reason: 'Morning inspection clear' },
    inspections: [
      { id: 'INS-901', at: at('05:45'), surface: 'Dry' as const, result: 'Clear' as const, note: 'Opening round, lights and markings checked' },
      { id: 'INS-902', at: at('08:00'), surface: 'Dry' as const, result: 'Clear' as const, note: 'Round after the first departures' },
    ],
    sightings: [
      sighting(901, '06:15', 'Egret', 12, 'Threshold 28', 'radar', 'High', { officerId: 'ST-027', method: 'Vehicle and siren', status: 'Done', result: 'Flock left towards the rice fields' }),
      sighting(902, '07:20', 'Swallow', 8, 'Coastal edge', 'officer', 'Low'),
      sighting(903, '08:35', 'Seagull', 6, 'Touchdown zone', 'radar', 'Medium'),
    ],
    weather: { ...weatherFor('normal', at('09:00'), 1), history: HISTORY.map(([time, kt, gust]) => ({ at: at(time), kt, gust })) },
    weatherDecisions: [],
  })
