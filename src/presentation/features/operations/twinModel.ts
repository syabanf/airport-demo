import type { Asset, DemoState, Flight } from '@/domain/model'
import { COASTAL, ENERGY, RENEWABLE } from '@/domain/samples'
import { diffMin, wita } from '@/domain/time'

/**
 * The twin's world model, built from live demo state on a generic 100 × 60 plan (x east, y south).
 * The layout is conceptual: no DED, BIM or real facility drawing. The 3D scene and the 2D plan both draw it.
 */
export type Layer = 'airside' | 'terminal' | 'equipment' | 'utilities' | 'landside'
export type Kind =
  | 'sea'
  | 'seawall'
  | 'runway'
  | 'taxiway'
  | 'apron'
  | 'stand'
  | 'terminal'
  | 'tower'
  | 'lounge'
  | 'gse'
  | 'facility'
  | 'pv'
  | 'bess'
  | 'afl'
  | 'sensor'
  | 'aircraft'
  | 'vehicle'
  | 'road'
  | 'slot'
export type TwinStatus = 'Available' | 'Assigned' | 'Warning' | 'Hold' | 'Maintenance' | 'Unknown' | 'Zone'

export interface TwinObject {
  id: string
  label: string
  layer: Layer
  kind: Kind
  x: number
  y: number
  w: number
  d: number
  h: number
  /** Height above ground, for aircraft in flight. */
  alt?: number
  /** Heading in radians around the vertical axis; 0 points east. */
  rot?: number
  status: TwinStatus
  assetId?: string
  detail: string
  /** Inspector rows. */
  facts: ReadonlyArray<readonly [string, string]>
  /** Live sensor or occupancy reading shown as a floating badge. */
  reading?: string
  link?: string
  selectable: boolean
  /** Occupied share for lounges and slots, 0–1. */
  fill?: number
}

/** Token per status: the same colour in the 2D plan, the 3D scene and the legend. */
export const STATUS_TOKEN: Record<TwinStatus, string> = {
  Available: '--color-success',
  Assigned: '--color-info',
  Warning: '--color-warning',
  Hold: '--color-danger',
  Maintenance: '--color-warning',
  Unknown: '--color-subtle',
  Zone: '--color-line-strong',
}
export const STATUS_TEXT: Record<TwinStatus, string> = {
  Available: 'Available',
  Assigned: 'Assigned or moving',
  Warning: 'Condition warning',
  Hold: 'Maintenance hold',
  Maintenance: 'Under maintenance',
  Unknown: 'Unknown (stale data)',
  Zone: 'Zone',
}
export const ALERT: ReadonlySet<TwinStatus> = new Set(['Warning', 'Hold'])

export function assetStatus(asset: Asset, stale: boolean): TwinStatus {
  if (stale) return 'Unknown'
  if (asset.availability === 'MaintenanceHold' || asset.availability === 'OutOfService') return 'Hold'
  if (asset.availability === 'UnderMaintenance') return 'Maintenance'
  if (asset.health === 'Warning' || asset.health === 'Critical') return 'Warning'
  if (asset.health === 'Unknown') return 'Unknown'
  return asset.availability === 'Assigned' ? 'Assigned' : 'Available'
}

/** Stand n (1–4) on the apron. */
export const standBox = (n: number) => ({ x: 11 + (n - 1) * 10, y: 19, w: 8, d: 10 })
export const RUNWAY = { x: 4, y: 6, w: 92, d: 5 }

const zone = (o: Omit<TwinObject, 'status' | 'facts' | 'selectable'> & Partial<Pick<TwinObject, 'facts' | 'selectable'>>): TwinObject => ({
  status: 'Zone',
  facts: [],
  selectable: true,
  ...o,
})

const STATIC: readonly TwinObject[] = [
  zone({ id: 'Z-SEA', label: 'Bali Strait', layer: 'airside', kind: 'sea', x: 0, y: -6, w: 100, d: 8, h: 0.02, detail: 'Coastal edge of the site', selectable: false }),
  zone({ id: 'Z-WALL', label: 'Seawall', layer: 'airside', kind: 'seawall', x: 0, y: 2, w: 100, d: 1, h: 0.5, detail: 'Coastal protection', selectable: false }),
  zone({ id: 'Z-RWY', label: 'Runway', layer: 'airside', kind: 'runway', ...RUNWAY, h: 0.03, detail: 'Generic runway strip. Airfield control stays with AirNav and the OEM systems.', facts: [['Use', 'Monitoring only'], ['Control', 'AirNav / OEM']] }),
  zone({ id: 'Z-TWY', label: 'Taxiway', layer: 'airside', kind: 'taxiway', x: 8, y: 13.5, w: 80, d: 2.2, h: 0.03, detail: 'Parallel taxiway', selectable: false }),
  zone({ id: 'Z-TWY-A', label: 'Link A', layer: 'airside', kind: 'taxiway', x: 18, y: 11, w: 2.2, d: 3, h: 0.03, detail: 'Runway link', selectable: false }),
  zone({ id: 'Z-TWY-B', label: 'Link B', layer: 'airside', kind: 'taxiway', x: 72, y: 11, w: 2.2, d: 3, h: 0.03, detail: 'Runway link', selectable: false }),
  zone({ id: 'Z-APRON', label: 'Apron', layer: 'airside', kind: 'apron', x: 8, y: 16, w: 44, d: 22, h: 0.04, detail: 'Generic apron with four stands', facts: [['Stands', '4'], ['GSE depot', 'South-west corner']] }),
  zone({ id: 'Z-TERM', label: 'Terminal', layer: 'terminal', kind: 'terminal', x: 54, y: 20, w: 30, d: 16, h: 2.4, detail: 'Generic two-lounge premium terminal', facts: [['Lounges', 'A and B'], ['Roof', 'PV array, HVAC plant']] }),
  zone({ id: 'Z-TWR', label: 'Control tower', layer: 'terminal', kind: 'tower', x: 90, y: 16.5, w: 3, d: 3, h: 2.8, detail: 'Shown for context. ATC belongs to AirNav Indonesia.', facts: [['Owner', 'AirNav Indonesia'], ['In BEA-AIMS', 'Not controlled']] }),
  zone({ id: 'Z-ROAD', label: 'Access road', layer: 'landside', kind: 'road', x: 0, y: 40, w: 100, d: 3, h: 0.03, detail: 'Landside access from Negara', selectable: false }),
]

const PLACES: Record<string, { x: number; y: number; w: number; d: number; h: number }> = {
  'AST-HVAC-001': { x: 76, y: 22, w: 5, d: 4, h: 0.9 },
  'AST-PV-001': { x: 56, y: 20.8, w: 18, d: 5, h: 0.25 },
  'AST-GEN-001': { x: 90, y: 26, w: 7, d: 5, h: 1.6 },
  'AST-BESS-001': { x: 90, y: 33, w: 7, d: 4, h: 1.2 },
  'AST-AFL-001': { ...RUNWAY, h: 0.1 },
  'AST-COR-001': { x: 30, y: 1.6, w: 6, d: 1.6, h: 0.9 },
}
const GSE_SIZE: Record<string, { w: number; d: number; h: number }> = {
  GPU: { w: 3, d: 2, h: 0.9 },
  Tug: { w: 3.4, d: 2, h: 0.8 },
  'Belt loader': { w: 4.2, d: 1.8, h: 0.9 },
}

function hourIndex(clock: string) {
  const h = Number(wita(clock).slice(0, 2))
  return Math.min(11, Math.max(0, h - 6))
}

/** Where a GSE unit sits: beside the stand of the flight it serves, or parked in the depot. */
function gsePlace(s: DemoState, a: Asset, depotIndex: number) {
  const size = GSE_SIZE[a.type] ?? { w: 3, d: 2, h: 0.8 }
  const live = s.assignments.find((x) => x.assetId === a.id && x.state === 'Approved' && s.tasks.find((t) => t.id === x.taskId)?.status !== 'Verified')
  if (live) {
    const flight = s.flights.find((f) => f.id === 'FLT-001')
    const stand = standBox(Number(flight?.stand?.replace(/\D/g, '') || 2))
    return { x: stand.x + stand.w + 0.4, y: stand.y + 2.5, ...size }
  }
  return { x: 10 + depotIndex * 4.6, y: 32.5, ...size }
}

const ON_STAND_AFTER = 6

/** Aircraft position from the demo clock: approach, rollout and taxi, then the stand. Departures sit on their stand until ETD. Remote stands are outside the model. */
function aircraft(s: DemoState, f: Flight): TwinObject | null {
  if (!/^Stand [1-4]$/.test(f.stand ?? '')) return null
  const toEta = diffMin(f.estimatedAt, s.clock)
  const stand = standBox(Number(f.stand?.replace(/\D/g, '') || 1))
  const base = { id: f.id, label: f.displayNo, layer: 'airside' as const, kind: 'aircraft' as const, w: 6.5, d: 6, h: 1.6, status: 'Assigned' as const, link: `/operations?flight=${f.id}`, selectable: true }
  const facts: Array<readonly [string, string]> = [
    ['Flight', `${f.displayNo} · ${f.category}`],
    [f.direction === 'arrival' ? 'ETA' : 'ETD', `${wita(f.estimatedAt)} WITA${f.previousEstimate ? ` (was ${wita(f.previousEstimate)})` : ''}`],
    ['Stand', f.stand ?? '—'],
    ['Source', 'AODB mock, simulated'],
  ]
  if (f.direction === 'departure') {
    if (toEta <= 0) return null
    return { ...base, rot: Math.PI / 2, x: stand.x + 0.75, y: stand.y + 2, detail: `On ${f.stand}, departs ${wita(f.estimatedAt)} WITA`, facts, status: 'Zone', reading: `ETD ${wita(f.estimatedAt)}` }
  }
  if (toEta > 90) return null
  if (toEta > 0) {
    // Inbound: slides along the approach path towards the west threshold as ETA nears.
    const p = 1 - toEta / 90
    return { ...base, x: 1 + p * 3, y: RUNWAY.y - 0.5, alt: 0.4 + (1 - p) * 2.2, detail: `On approach, ${toEta} min to touchdown`, facts, reading: `${toEta} min out` }
  }
  if (-toEta < ON_STAND_AFTER) return { ...base, x: 36, y: 12.3, detail: 'Landed, taxiing to stand', facts, reading: 'Taxiing' }
  return { ...base, rot: Math.PI / 2, x: stand.x + 0.75, y: stand.y + 2, detail: `On ${f.stand}`, facts, status: 'Zone', reading: 'On stand' }
}

/** Builds the twin from live state. A stale or offline telemetry feed greys every telemetry-bound object. */
export function twinObjects(s: DemoState): TwinObject[] {
  const feed = s.feeds.find((f) => f.id === 'telemetry')
  const stale = feed?.status === 'stale' || feed?.status === 'offline'
  const hi = hourIndex(s.clock)
  const out: TwinObject[] = [...STATIC]

  for (let n = 1; n <= 4; n++) {
    const flight = s.flights.find((f) => f.stand === `Stand ${n}`)
    out.push(zone({ id: `Z-STAND-${n}`, label: String(n), layer: 'airside', kind: 'stand', ...standBox(n), h: 0.05, detail: `Stand ${n}`, facts: flight ? [['Assigned flight', flight.displayNo]] : [['Assigned flight', 'None']], selectable: false }))
  }

  const lounges = s.lounges.map((l, i): TwinObject => {
    const held = s.reservations.filter((r) => r.loungeId === l.id && r.status === 'Reserved').reduce((t, r) => t + r.quantity, 0)
    const ratio = l.occupied / l.capacity
    return {
      id: l.id,
      label: l.name,
      layer: 'terminal',
      kind: 'lounge',
      x: 57 + i * 13,
      y: 27.5,
      w: 11,
      d: 7,
      h: 0.15,
      status: ratio >= 0.9 ? 'Warning' : 'Available',
      detail: `${l.occupied} of ${l.capacity} seats occupied`,
      facts: [['Occupied', `${l.occupied} / ${l.capacity}`], ['Reserved', String(held)], ['Free', String(l.capacity - l.occupied - held)]],
      reading: `${l.occupied}/${l.capacity} seated`,
      link: '/passengers/lounge',
      selectable: true,
      fill: ratio,
    }
  })

  let depot = 0
  // The model has room for six units of ground equipment and for the plant with a fixed place.
  const modelled = [...s.assets.filter((a) => a.category === 'GSE').slice(0, 6), ...s.assets.filter((a) => PLACES[a.id])]
  const assets = modelled.map((a): TwinObject => {
    const gse = a.category === 'GSE'
    const place = gse ? gsePlace(s, a, depot++) : PLACES[a.id]!
    const status = assetStatus(a, stale)
    const last = s.telemetry.filter((t) => t.assetId === a.id).at(-1)
    const reading = stale
      ? 'No data'
      : a.id === 'AST-GPU-001' && last
        ? `${last.temperature} °C · vib ${last.vibration}`
        : a.type === 'HVAC'
          ? `${ENERGY.projected[hi]} kWh/h`
          : a.type === 'Solar PV'
            ? `${RENEWABLE.pvKw[hi]} kW`
            : a.type === 'BESS'
              ? `SOC ${RENEWABLE.socPct[hi]}%`
              : a.type === 'Corrosion'
                ? `Index ${COASTAL.corrosionIndex.at(-1)}`
                : a.type === 'AFL'
                  ? 'Read-only'
                  : a.battery !== undefined
                    ? `${a.battery}% battery`
                    : a.availability
    return {
      id: a.id,
      assetId: a.id,
      label: a.id.replace('AST-', ''),
      layer: gse ? 'equipment' : a.type === 'AFL' ? 'airside' : 'utilities',
      kind: gse ? 'gse' : a.type === 'Solar PV' ? 'pv' : a.type === 'BESS' ? 'bess' : a.type === 'AFL' ? 'afl' : a.type === 'Corrosion' ? 'sensor' : 'facility',
      ...place,
      status,
      detail: a.name,
      facts: [['Availability', a.availability], ['Health', `${a.health} · ${a.healthScore}/100 (illustrative)`], ['Last telemetry', `${wita(a.lastTelemetryAt)} WITA`]],
      reading,
      link: `/assets/${a.id}`,
      selectable: true,
    }
  })

  const planes = s.flights.map((f) => aircraft(s, f)).filter((x): x is TwinObject => x !== null)

  const vehicles = s.trips
    .filter((t) => t.status !== 'Cancelled' && t.status !== 'Verified' && Math.abs(diffMin(t.pickupAt, s.clock)) <= 120)
    .map((t, i): TwinObject => {
      const moving = t.status === 'Dispatched' || t.status === 'InProgress'
      const v = s.vehicles.find((x) => x.id === t.vehicleId)
      return {
        id: t.id,
        label: t.vehicleId,
        layer: 'landside',
        kind: 'vehicle',
        x: moving ? 30 + i * 18 : 60 + i * 6,
        y: moving ? 40.6 : 38,
        w: v?.kind === 'Shuttle' ? 4 : 3,
        d: 1.6,
        h: 0.8,
        status: moving ? 'Assigned' : 'Zone',
        detail: `${t.label} · pickup ${wita(t.pickupAt)} WITA`,
        facts: [['Trip', t.id], ['Vehicle', v?.name ?? t.vehicleId], ['Pickup', `${wita(t.pickupAt)} WITA`], ['Status', t.status]],
        reading: moving ? 'On the road' : `Pickup ${wita(t.pickupAt)}`,
        link: `/mobility?trip=${t.id}`,
        selectable: true,
      }
    })

  const slots = s.parking.map((p, i): TwinObject => {
    const row = Math.floor(i / 10)
    return {
      id: p.id,
      label: p.id,
      layer: 'landside',
      kind: 'slot',
      x: 50 + (i % 10) * 4.8,
      y: 45 + row * 4.6,
      w: 3.6,
      d: 3.8,
      h: 0.02,
      status: p.status === 'available' ? 'Available' : p.status === 'reserved' ? 'Assigned' : 'Zone',
      detail: `Slot ${p.id}: ${p.status}`,
      facts: [['Slot', p.id], ['Status', p.status], ['Plate', p.plate ?? '—']],
      link: '/mobility/parking',
      selectable: true,
      fill: p.status === 'occupied' ? 1 : 0,
    }
  })

  return [...out, ...lounges, ...assets, ...planes, ...vehicles, ...slots]
}

/** Plan point to scene units (20 × 12 scene, centred). */
export const SCALE = 5
export const scene = (x: number, y: number): [number, number] => [(x - 50) / SCALE, (y - 30) / SCALE]
