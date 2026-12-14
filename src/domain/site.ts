/** The planned site. Positions are kilometres east (x) and south (y) of Pengambengan village centre. */
export const SITE = {
  name: 'Bali Exclusive Airport',
  facts: [
    ['Village', 'Pengambengan'],
    ['District', 'Negara'],
    ['Regency', 'Jembrana'],
    ['Province', 'Bali'],
    ['Village centre', '8.3917° S, 114.5873° E'],
  ],
} as const

export interface Place {
  name: string
  x: number
  y: number
}
export const NEARBY: readonly (Place & { why: string })[] = [
  { name: 'Negara', x: 2.25, y: -8.52, why: 'Nearest town' },
  { name: 'Medewi', x: 24.62, y: 3.02, why: 'Partner hotel (demo)' },
  { name: 'Gilimanuk', x: -16.53, y: -25.31, why: 'Ferry port to Java' },
  { name: 'Ngurah Rai', x: 63.87, y: 39.42, why: 'Bali main airport' },
]

/** The three highest volcanoes of Bali, with their height in metres. */
export const PEAKS: readonly (Place & { height: number })[] = [
  { name: 'Batukaru', x: 55.5, y: -6.4, height: 2276 },
  { name: 'Batur', x: 86.8, y: -16.6, height: 1717 },
  { name: 'Agung', x: 101.4, y: -5.4, height: 3142 },
]
/** Example airport: a runway of about 2 km along the coast, drawn inside the village. The real layout is not decided here. */
export const RUNWAY_SITE = { x: 0.55, y: 0.32, length: 2.07, angle: 15.4 }

/** Straight-line distance from the village centre, in whole kilometres. Roads are longer. */
export const kmFromSite = (p: Place) => Math.round(Math.hypot(p.x, p.y))
