import type { Advice } from './bms'
import type { Asset, DemoState } from './model'
import { DEMO_THRESHOLD } from './rules'
import { diffMin, wita } from './time'

/** One measured value with its normal level and the level that calls for work. A limit below normal means "must not drop". */
interface SignalSpec {
  label: string
  unit: string
  normal: number
  limit: number
}
interface Profile {
  /** Asset class shown in the picker. */
  name: string
  signals: readonly [SignalSpec, SignalSpec]
  failure: string
  action: string
}
const GPU: Profile = {
  name: 'Ground power unit',
  signals: [
    { label: 'Temperature', unit: '°C', normal: 55, limit: DEMO_THRESHOLD.temperature },
    { label: 'Vibration', unit: 'index', normal: 1.2, limit: DEMO_THRESHOLD.vibration },
  ],
  failure: 'Cooling fan or bearing wear',
  action: 'Inspect the cooling fan and bearing',
}
const PROFILES: Record<string, Profile> = {
  GPU,
  HVAC: { name: 'Cooling plant', signals: [{ label: 'Compressor vibration', unit: 'mm/s', normal: 0.8, limit: 3 }, { label: 'Condenser temperature', unit: '°C', normal: 38, limit: 50 }], failure: 'Compressor bearing wear', action: 'Replace the compressor bearing kit and clean the condenser' },
  Generator: { name: 'Standby generator', signals: [{ label: 'Coolant temperature', unit: '°C', normal: 78, limit: 98 }, { label: 'Start battery', unit: 'V', normal: 26.5, limit: 23.5 }], failure: 'Weak start battery', action: 'Load-test the start battery and check the coolant' },
  AFL: { name: 'Airfield lighting', signals: [{ label: 'Insulation resistance', unit: 'MΩ', normal: 50, limit: 10 }, { label: 'Lamps out', unit: '%', normal: 0, limit: 5 }], failure: 'Water in a cable joint', action: 'Ask the maker to test the circuit joints' },
  'Belt loader': { name: 'Belt loader', signals: [{ label: 'Belt motor current', unit: 'A', normal: 18, limit: 30 }, { label: 'Vibration', unit: 'mm/s', normal: 1, limit: 3 }], failure: 'Belt slip and roller wear', action: 'Tension the belt and check the rollers' },
  Pump: { name: 'Pump', signals: [{ label: 'Seal temperature', unit: '°C', normal: 42, limit: 70 }, { label: 'Vibration', unit: 'mm/s', normal: 0.9, limit: 3 }], failure: 'Seal wear', action: 'Replace the seal kit' },
  'Solar PV': { name: 'Solar PV', signals: [{ label: 'Output below expected', unit: '%', normal: 2, limit: 20 }, { label: 'Panel temperature', unit: '°C', normal: 45, limit: 75 }], failure: 'Salt and dust on the panels', action: 'Clean the panels and test each string' },
  BESS: { name: 'Battery storage', signals: [{ label: 'Cell spread', unit: 'mV', normal: 10, limit: 50 }, { label: 'Cell temperature', unit: '°C', normal: 25, limit: 45 }], failure: 'Cell imbalance', action: 'Run a balancing charge' },
}
const STRUCTURE: Profile = { name: 'Structure', signals: [{ label: 'Metal loss', unit: 'mm/y', normal: 0.04, limit: 0.2 }, { label: 'Humidity', unit: '%', normal: 78, limit: 95 }], failure: 'Corrosion under the coating', action: 'Measure the thickness and repair the coating' }
const MACHINE: Profile = { name: 'Other equipment', signals: [{ label: 'Temperature', unit: '°C', normal: 40, limit: 70 }, { label: 'Vibration', unit: 'mm/s', normal: 1, limit: 3 }], failure: 'General wear', action: 'Inspect the moving parts and the electrical joints' }

const profileOf = (a: Asset) => PROFILES[a.type] ?? (a.category === 'Structure' ? STRUCTURE : MACHINE)
export const conditionClass = (a: Asset) => profileOf(a).name

export interface Signal extends SignalSpec {
  values: number[]
}
export interface Condition {
  labels: string[]
  signals: Signal[]
  /** 0 is normal, 100 is at the limit. */
  score: number
  state: 'Normal' | 'Watch' | 'Warning'
  /** Time left until the limit at the current trend. */
  life: string
  source: string
  failure: string
  action: string
}

const WEEKS = 12
const LAST_WEEK = 28
/** Where the weekly trend of an asset ends, from its health score. 100 health is normal, 78 is at the limit. */
const progress = (healthScore: number) => Math.min(0.98, Math.max(0.05, (100 - healthScore) / 22))
const WATCH = 60
const WARNING = 90
const digits = (spec: SignalSpec) => (Math.abs(spec.limit - spec.normal) < 1 ? 1000 : Math.abs(spec.limit - spec.normal) < 10 ? 100 : 10)

function weekly(a: Asset, spec: SignalSpec, end: number): number[] {
  const seed = [...a.id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 997, 7)
  return Array.from({ length: WEEKS }, (_, i) => {
    const wiggle = i === WEEKS - 1 ? 0 : (((seed + i * 37) % 11) - 5) / 250
    const share = end * ((i + 1) / WEEKS) ** 1.6 + wiggle
    return Math.round((spec.normal + (spec.limit - spec.normal) * Math.max(0, share)) * digits(spec)) / digits(spec)
  })
}
const shareOf = (s: Signal, value = s.values.at(-1) ?? s.normal) => (value - s.normal) / (s.limit - s.normal)

/** Samples until a signal reaches its limit, from the slope of its last four samples. */
function samplesLeft(s: Signal): number {
  const back = s.values.at(-4) ?? s.values[0] ?? s.normal
  const slope = (shareOf(s) - shareOf(s, back)) / 3
  return shareOf(s) >= 1 ? 0 : slope <= 0 ? Infinity : (1 - shareOf(s)) / slope
}
function lifeText(samples: number, minutesPerSample: number): string {
  const minutes = samples * minutesPerSample
  if (minutes <= 0) return 'At the limit now'
  if (minutes < 120) return `About ${Math.round(minutes)} minutes`
  const days = minutes / 1440
  return days > 365 ? 'More than a year' : days >= 60 ? `About ${Math.round(days / 30)} months` : `About ${Math.max(1, Math.round(days))} days`
}

/** The trend, anomaly score and remaining life of one asset. Same input, same answer. */
export function conditionOf(s: DemoState, a: Asset): Condition {
  const profile = profileOf(a)
  const live = s.telemetry.filter((t) => t.assetId === a.id)
  const end = progress(a.healthScore)
  const values = live.length ? [live.map((t) => t.temperature), live.map((t) => t.vibration)] : [weekly(a, profile.signals[0], end), weekly(a, profile.signals[1], end * 0.8)]
  const signals = profile.signals.map((spec, i): Signal => ({ ...spec, values: values[i] ?? [] }))
  const score = Math.min(100, Math.max(0, Math.round(Math.max(...signals.map((x) => shareOf(x))) * 100)))
  const left = signals.map(samplesLeft)
  const step = live.length > 1 ? diffMin(live[1]!.at, live[0]!.at) : 7 * 1440
  // The live rule needs both readings over the limit, so the slower one decides.
  const samples = live.length ? Math.max(...left) : Math.min(...left)
  return {
    labels: live.length ? live.map((t) => wita(t.at)) : Array.from({ length: WEEKS }, (_, i) => `W${LAST_WEEK - WEEKS + 1 + i}`),
    signals,
    score,
    state: score >= WARNING ? 'Warning' : score >= WATCH ? 'Watch' : 'Normal',
    life: lifeText(samples, step),
    source: live.length ? `${live.length} live samples` : `${WEEKS} weekly samples`,
    failure: profile.failure,
    action: profile.action,
  }
}

/** Proposes a condition-based work order once an asset leaves the normal band. */
export function conditionAdvice(s: DemoState, a: Asset): Advice | undefined {
  const c = conditionOf(s, a)
  if (c.state === 'Normal') return undefined
  return {
    id: `condition:${a.id}:${c.score}`,
    title: `${c.action}: ${a.name}`,
    why: `${c.signals.map((x) => `${x.label} is ${x.values.at(-1)} ${x.unit}, limit ${x.limit}`).join('. ')}. The pattern fits ${c.failure.toLowerCase()}.`,
    evidence: [c.source, `Anomaly score ${c.score} of 100`, `Remaining life: ${c.life.toLowerCase()}`],
    confidence: c.state === 'Warning' ? 'High: a signal is at its limit' : 'Medium: steady trend, limit not reached',
    limitations: 'Synthetic readings and demo limits. The engineer confirms on site.',
    impact: a.criticality === 'High' ? 'High criticality: a failure stops a service' : 'A planned repair avoids downtime during a turnaround',
  }
}
