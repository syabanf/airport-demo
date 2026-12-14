import { occupiedIn } from './lounge'
import type { DemoState } from './model'
import { sum } from './recordKit'
import { ENERGY, HOURS, RENEWABLE } from './samples'
import { fail, type Handlers, type Permissions, type Tx } from './tx'

/** A proposal worked out from the state. A person accepts it through its own command or rejects it with a reason. */
export interface Advice {
  id: string
  title: string
  why: string
  evidence: readonly string[]
  confidence: string
  limitations: string
  impact: string
}

export type ZoneMode = 'Comfort' | 'Eco' | 'Standby'
/** Share of the comfort load each mode uses. */
const MODE_LOAD: Record<ZoneMode, number> = { Comfort: 1, Eco: 0.9, Standby: 0.65 }
export const ZONE_MODES = Object.keys(MODE_LOAD) as ZoneMode[]
export interface BmsZone {
  id: string
  name: string
  /** The meter group in the consumption chart. */
  group: string
  loungeId?: string
  temperatureC: number
  setpointC: number
  occupancyPct: number
  mode: ZoneMode
  coolFrom: string
  /** Equipment rooms stay cold. Their setpoint has this ceiling. */
  maxSetpointC?: number
  /** Metered use at the original setpoint and mode. */
  baseline: { kwhDay: number; setpointC: number; mode: ZoneMode }
  /** Set when the pre-cooling plan is accepted. */
  planSavingKwh?: number
  log: { at: string; text: string }[]
}

type DispatchMode = 'Self-use' | 'Peak shaving' | 'Backup reserve'
export const DISPATCH_MODES: ReadonlyArray<{ id: DispatchMode; about: string }> = [
  { id: 'Self-use', about: 'Charges as soon as the sun is up and covers the evening load.' },
  { id: 'Peak shaving', about: 'Charges around noon and keeps the import from the grid level.' },
  { id: 'Backup reserve', about: 'Fills to 95% and holds it for a grid outage.' },
]
export interface BmsState {
  bmsZones: BmsZone[]
  bess: { mode: DispatchMode; log: { at: string; text: string }[] }
}
export type BmsCommand = { type: 'setZone'; zoneId: string; setpointC: number; mode: ZoneMode } | { type: 'setDispatch'; mode: DispatchMode }
export const bmsPermissions: Permissions<BmsCommand> = { setZone: ['engineer'], setDispatch: ['engineer'] }

const MIN_SETPOINT = 20
const MAX_SETPOINT = 27
export const bmsHandlers: Handlers<BmsCommand> = {
  setZone: (tx, c) => {
    const z = tx.get(tx.s.bmsZones, c.zoneId, 'Zone')
    const max = z.maxSetpointC ?? MAX_SETPOINT
    if (!(c.setpointC >= MIN_SETPOINT && c.setpointC <= max)) fail('invalid', `${z.name} takes a setpoint from ${MIN_SETPOINT} to ${max} °C`)
    if (z.maxSetpointC && c.mode === 'Standby') fail('invalid', `${z.name} holds equipment that runs all day. Standby is not allowed.`)
    if (z.setpointC === c.setpointC && z.mode === c.mode) fail('conflict', `${z.name} already runs at ${z.setpointC} °C in ${z.mode}`)
    const before = zoneKwh(z)
    const text = `${z.setpointC} °C ${z.mode} → ${c.setpointC} °C ${c.mode}`
    Object.assign(z, { temperatureC: Math.round((z.temperatureC + c.setpointC) * 5) / 10, setpointC: c.setpointC, mode: c.mode })
    z.log.push({ at: tx.s.clock, text })
    tx.emit('ZoneChanged', z.id, `${z.name}: ${text}. Daily use ${before} → ${zoneKwh(z)} kWh.`)
    tx.message = `${z.name} now plans ${zoneKwh(z)} kWh a day, it was ${before}`
  },
  setDispatch: (tx, c) => {
    const { bess } = tx.s
    if (bess.mode === c.mode) fail('conflict', `The battery already runs in ${c.mode}`)
    const text = `${bess.mode} → ${c.mode}`
    bess.mode = c.mode
    bess.log.push({ at: tx.s.clock, text })
    tx.emit('BatteryModeChanged', 'AST-BESS-001', `Battery mode ${text}. Highest grid import ${Math.max(...dispatch(c.mode).gridKw)} kW.`)
  },
}

// ---------------------------------------------------------------- energy

/** Each degree warmer saves 6% of a zone's cooling energy (demo rule). */
const SAVING_PER_DEGREE = 0.06
export const zoneKwh = (z: Pick<BmsZone, 'setpointC' | 'mode' | 'baseline' | 'planSavingKwh'>) =>
  Math.round((z.baseline.kwhDay - (z.planSavingKwh ?? 0)) * (1 - SAVING_PER_DEGREE * (z.setpointC - z.baseline.setpointC)) * (MODE_LOAD[z.mode] / MODE_LOAD[z.baseline.mode]))

export const occupancyOf = (s: DemoState, z: BmsZone) => {
  const lounge = s.lounges.find((l) => l.id === z.loungeId)
  return lounge ? Math.round((occupiedIn(s, lounge) / lounge.capacity) * 100) : z.occupancyPct
}

export const ENERGY_REC = 'REC-E01'
/** What the later pre-cooling saves per zone, in kWh: the chiller and the lounge fans run 20 minutes less. */
const PLAN_SAVING: Record<string, number> = { 'BMS-901': 44, 'BMS-902': 36, 'BMS-903': 23, 'BMS-904': 17 }
const planAccepted = (s: DemoState) => s.recommendations.some((r) => r.id === ENERGY_REC && r.state === 'Accepted')

/** Planned use with every accepted change, hour by hour and per meter group. */
export function energyNow(s: DemoState) {
  const accepted = planAccepted(s)
  const groups = ENERGY.byZone.map((g) => ({ ...g, value: sum(s.bmsZones.filter((z) => z.group === g.key), zoneKwh) }))
  const day = sum(groups, (g) => g.value)
  const shape = accepted ? ENERGY.projected : ENERGY.baseline
  const shapeDay = sum(shape, (v) => v)
  return { accepted, groups, day, hourly: shape.map((v) => Math.round((v * day * 10) / shapeDay) / 10) }
}

export function applyEnergyPlan(tx: Tx, title: string) {
  for (const z of tx.s.bmsZones) z.planSavingKwh = PLAN_SAVING[z.id]
  const lounge = tx.s.bmsZones.find((z) => z.loungeId === 'LNG-A')
  if (lounge) {
    lounge.coolFrom = '10:00'
    lounge.log.push({ at: tx.s.clock, text: 'Cooling starts at 10:00, 20 minutes later' })
  }
  const { day } = energyNow(tx.s)
  tx.emit('RecommendationAccepted', ENERGY_REC, `${title}: accepted. Plan for today is ${day} kWh (simulated).`)
  tx.message = `Plan for today is now ${day} kWh, the baseline is ${ENERGY.baselineDay}`
}

const QUIET_PCT = 40
const COMFORT_LIMIT = 25
/** Proposes a warmer setpoint for a zone that stays below 40% occupancy. */
export function zoneAdvice(s: DemoState, z: BmsZone): (Advice & { setpointC: number }) | undefined {
  const occupancy = occupancyOf(s, z)
  if (z.maxSetpointC || occupancy >= QUIET_PCT || z.setpointC >= COMFORT_LIMIT) return undefined
  const setpointC = Math.min(COMFORT_LIMIT, z.setpointC + 1.5)
  const saving = zoneKwh(z) - zoneKwh({ ...z, setpointC })
  return {
    id: `zone:${z.id}:${z.setpointC}`,
    setpointC,
    title: `${z.name}: ${z.setpointC} → ${setpointC} °C`,
    why: `Occupancy is ${occupancy}%, below the ${QUIET_PCT}% line. A warmer setpoint keeps the zone inside the comfort band.`,
    evidence: [`Occupancy ${occupancy}%`, `Zone temperature ${z.temperatureC} °C`, `Metered use ${zoneKwh(z)} kWh a day`],
    confidence: 'High: direct rule on occupancy and setpoint',
    limitations: `Comfort band ends at ${COMFORT_LIMIT} °C. Uses 6% per degree, a demo rule.`,
    impact: `About ${saving} kWh less per day in this zone`,
  }
}

// ---------------------------------------------------------------- battery

/** 1% of the battery is 10 kWh. */
const KWH_PER_PCT = 10
const gridAlone = RENEWABLE.loadKw.map((load, i) => load - (RENEWABLE.pvKw[i] ?? 0))

/** State of charge and grid import per hour for one battery mode. */
export function dispatch(mode: DispatchMode): { socPct: number[]; gridKw: number[] } {
  const soc = [RENEWABLE.socPct[0] ?? 0]
  const level = Math.ceil(sum(gridAlone, (v) => v) / gridAlone.length) + 10
  const gridKw = gridAlone.map((grid, i) => {
    const now = soc[i] ?? 0
    const next =
      mode === 'Self-use' ? (RENEWABLE.socPct[i + 1] ?? now - 8)
      : mode === 'Peak shaving' ? now - (grid - level) / KWH_PER_PCT
      : Math.min(95, now + 6)
    soc.push(Math.round(next * 10) / 10)
    return Math.round(grid + (next - now) * KWH_PER_PCT)
  })
  return { socPct: soc.slice(0, HOURS.length), gridKw }
}

export function batteryAdvice(s: DemoState): Advice | undefined {
  if (s.bess.mode !== 'Self-use') return undefined
  const [now, next] = [dispatch('Self-use'), dispatch('Peak shaving')].map((d) => Math.max(...d.gridKw)) as [number, number]
  return {
    id: 'battery:peak',
    title: 'Switch the battery to peak shaving',
    why: `The battery charges from 08:00, when the site already imports the most. Charging around noon uses surplus sun.`,
    evidence: [`Highest import today ${now} kW`, 'PV peaks at 196 kW at 12:00', `Battery at ${RENEWABLE.socPct[0]}% at 06:00`],
    confidence: 'Medium: one day of load and PV samples',
    limitations: 'Clouds lower the PV output and move the charging window.',
    impact: `Highest grid import ${now} → ${next} kW`,
  }
}

// ---------------------------------------------------------------- photovoltaic strings

const STRING_SHARE = { equal: [0.34, 0.33, 0.33], degraded: [0.44, 0.43, 0.13] } as const
/** Three strings per inverter. A degraded inverter loses most of its third string. */
export function pvStrings(s: DemoState) {
  return s.devices
    .filter((d) => d.kind === 'PV inverter')
    .flatMap((inverter, n) => {
      const running = inverter.status === 'online' || inverter.status === 'degraded'
      const output = running ? (inverter.metrics.find((m) => m.label === 'Output')?.value ?? 0) : 0
      return STRING_SHARE[inverter.status === 'degraded' ? 'degraded' : 'equal'].map((share, i) => ({
        id: `PV-${n + 1}${'ABC'[i]}`,
        inverter,
        kw: Math.round(output * share),
        status: !running ? inverter.status : inverter.status === 'degraded' && i === 2 ? ('degraded' as const) : ('online' as const),
      }))
    })
}

// ---------------------------------------------------------------- seed

const zone = (n: number, name: string, group: string, kwhDay: number, temperatureC: number, setpointC: number, occupancyPct: number, mode: ZoneMode, more: Partial<BmsZone> = {}): BmsZone => ({
  id: `BMS-${n}`, name, group, temperatureC, setpointC, occupancyPct, mode, coolFrom: '05:30', baseline: { kwhDay, setpointC, mode }, log: [], ...more,
})
/** The zone meters add up to the 1,000 kWh baseline in `ENERGY`. */
export const seedBms = (): BmsState => ({
  bmsZones: [
    zone(901, 'Departure hall', 'terminal', 230, 23.4, 23, 46, 'Comfort'),
    zone(902, 'Arrivals hall', 'terminal', 190, 22.9, 22.5, 22, 'Comfort'),
    zone(903, 'Lounge A', 'lounge', 110, 23.2, 23, 0, 'Comfort', { loungeId: 'LNG-A', coolFrom: '09:40' }),
    zone(904, 'Lounge B', 'lounge', 80, 23.8, 23.5, 0, 'Eco', { loungeId: 'LNG-B', coolFrom: '09:40' }),
    zone(905, 'GSE workshop', 'apron', 160, 26.1, 26, 12, 'Eco'),
    zone(906, 'Control and data rooms', 'utility', 140, 20.8, 21, 30, 'Comfort', { maxSetpointC: 22, coolFrom: 'All day' }),
    zone(907, 'Parking hall', 'landside', 90, 24.3, 24, 18, 'Comfort'),
  ],
  bess: { mode: 'Self-use', log: [] },
})
