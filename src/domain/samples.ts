/**
 * Synthetic series for the Should and Could screens. Every value is a demo sample, never a measurement,
 * and every screen that shows one carries the SIMULATED label.
 */

export const HOURS = ['06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17'] as const

/** FR-M6-03: hourly kWh, normalised baseline vs scenario projection (1,000 vs 880 kWh/day equivalent). */
export const ENERGY = {
  baseline: [62, 70, 82, 90, 96, 98, 94, 92, 90, 86, 74, 66],
  projected: [56, 62, 72, 78, 84, 86, 82, 80, 78, 76, 66, 60],
  occupancy: [8, 14, 22, 30, 46, 52, 40, 36, 44, 38, 24, 16],
  byZone: [
    { key: 'terminal', label: 'Terminal HVAC', value: 420, slot: 1 },
    { key: 'lounge', label: 'Lounges', value: 190, slot: 2 },
    { key: 'apron', label: 'Apron and GSE charging', value: 160, slot: 3 },
    { key: 'utility', label: 'Utility plant', value: 140, slot: 4 },
    { key: 'landside', label: 'Landside and parking', value: 90, slot: 5 },
  ],
  baselineDay: 1000,
  projectedDay: 880,
}

/** FR-M6-05: PV generation and battery state of charge by hour. */
export const RENEWABLE = {
  pvKw: [0, 18, 64, 120, 168, 190, 196, 182, 150, 104, 46, 8],
  socPct: [62, 60, 61, 66, 72, 79, 85, 90, 92, 90, 84, 76],
  loadKw: [210, 240, 290, 330, 360, 372, 360, 350, 340, 320, 280, 240],
}

/** FR-M6-04: coastal exposure index by week and inspection points. */
export const COASTAL = {
  weeks: ['W23', 'W24', 'W25', 'W26', 'W27', 'W28'],
  corrosionIndex: [2.1, 2.2, 2.4, 2.4, 2.6, 2.7],
  humidityPct: [78, 81, 84, 83, 86, 88],
  points: [
    { id: 'CP-01', label: 'Seawall anchor A', index: 2.9, status: 'watch' as const, lastInspected: '2027-06-28' },
    { id: 'CP-02', label: 'Apron light mast 4', index: 2.2, status: 'ok' as const, lastInspected: '2027-07-02' },
    { id: 'CP-03', label: 'Utility pipe rack', index: 3.4, status: 'inspect' as const, lastInspected: '2027-06-12' },
    { id: 'CP-04', label: 'Terminal canopy frame', index: 1.8, status: 'ok' as const, lastInspected: '2027-07-05' },
  ],
}

/** FR-M3-06: synthetic queue forecast with an uncertainty band, per area. */
export const QUEUE = {
  areas: [
    { id: 'ciq', label: 'CIQ hall (reference)', forecast: [2, 3, 6, 9, 14, 11, 7, 5], low: [1, 2, 4, 6, 10, 8, 5, 3], high: [3, 5, 8, 12, 18, 14, 9, 7], capacity: 16 },
    { id: 'security', label: 'Security screening (reference)', forecast: [3, 4, 7, 8, 12, 10, 6, 4], low: [2, 3, 5, 6, 9, 7, 4, 3], high: [4, 6, 9, 11, 15, 13, 8, 6], capacity: 14 },
    { id: 'lounge', label: 'Lounge A occupancy', forecast: [4, 4, 5, 6, 9, 10, 8, 6], low: [3, 3, 4, 5, 7, 8, 6, 5], high: [5, 5, 7, 8, 11, 12, 10, 8], capacity: 12 },
  ],
  slots: ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30'],
}

/** FR-M7-04: access-road travel time (minutes) from Negara town to the curb, by hour. */
export const TRAFFIC = {
  hours: ['09', '10', '11', '12', '13', '14', '15', '16'],
  minutes: [18, 22, 26, 24, 20, 19, 23, 28],
  free: 16,
}

/** FR-M7-03: mock ferry timetable Gilimanuk–Ketapang. Information only, no booking. */
export const FERRY = [
  { id: 'FRY-1', depart: '11:30', arrive: '12:30', from: 'Gilimanuk', to: 'Ketapang', status: 'On time (simulated)' },
  { id: 'FRY-2', depart: '12:15', arrive: '13:15', from: 'Gilimanuk', to: 'Ketapang', status: 'On time (simulated)' },
  { id: 'FRY-3', depart: '13:00', arrive: '14:00', from: 'Gilimanuk', to: 'Ketapang', status: 'Delayed 15 min (simulated)' },
]

/** FR-M5-04: vendor scorecard history (last 6 weeks, share of tasks on time). */
export const VENDOR_HISTORY = {
  weeks: ['W23', 'W24', 'W25', 'W26', 'W27', 'W28'],
  'VEN-001': [0.91, 0.93, 0.9, 0.94, 0.95, 0.93],
  'VEN-002': [0.88, 0.9, 0.92, 0.89, 0.93, 0.94],
}
export const VENDORS = [
  { id: 'VEN-001', name: 'Ground Partner (fictional)', scope: 'Ground handling, catering delivery', slaMinutes: 5 },
  { id: 'VEN-002', name: 'Mobility Partner (fictional)', scope: 'Executive transfers, shuttles', slaMinutes: 10 },
]

/** FR-M8-03: editable revenue forecast inputs. Volume × average price, no model accuracy claimed. */
export const FORECAST = {
  months: ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan'],
  movements: [42, 38, 46, 50, 64, 58],
  avgServiceValue: 14_250_000,
  attachRate: 0.6,
}

/** FR-M1-03: alerts raised per day over the last 14 days, by severity. */
export const ALERT_HISTORY = Array.from({ length: 14 }, (_, i) => ({
  day: `${String(i + 1).padStart(2, '0')} Jul`,
  critical: [0, 1, 0, 0, 2, 0, 1, 0, 0, 1, 0, 0, 1, 0][i] ?? 0,
  warning: [2, 3, 1, 2, 4, 2, 3, 1, 2, 3, 2, 1, 3, 2][i] ?? 0,
}))

/** FR-M3-07: CSAT by week (synthetic submitted ratings). */
export const CSAT = { weeks: ['W23', 'W24', 'W25', 'W26', 'W27', 'W28'], score: [4.4, 4.5, 4.3, 4.6, 4.5, 4.7] }

/** SRS §2.2 targets. Shown as targets only, never as demo results. */
export const SRS_TARGETS = [
  { label: 'On-time departure', target: '≥ 90%' },
  { label: 'Premium curb-to-gate', target: '≤ 15 min' },
  { label: 'Unplanned equipment disruption', target: '−30% vs year-1 baseline' },
  { label: 'Building energy saving', target: '≥ 15%' },
  { label: 'Critical service availability', target: '≥ 99.95%' },
] as const

/** GSE track over the morning for the fleet map (x, y on the 100 × 60 apron plan). */
export const GSE_TRACK: Record<string, Array<{ x: number; y: number }>> = {
  'AST-GPU-001': [{ x: 22, y: 44 }, { x: 26, y: 40 }, { x: 30, y: 38 }],
  'AST-GPU-002': [{ x: 14, y: 46 }],
  'AST-TUG-001': [{ x: 30, y: 52 }, { x: 26, y: 50 }, { x: 22, y: 50 }],
  'AST-BELT-001': [{ x: 46, y: 50 }, { x: 42, y: 49 }, { x: 40, y: 48 }],
}
