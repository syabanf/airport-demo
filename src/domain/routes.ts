/**
 * Road routes from the airport curb, traced over the roads in `siteMap.ts` and simplified.
 * Units are kilometres east (x) and south (y) of Pengambengan village centre, as in `site.ts`.
 * Map data © OpenStreetMap contributors, ODbL.
 */
export interface Point {
  x: number
  y: number
}
const line = (text: string): Point[] =>
  text.split(' ').map((pair) => {
    const [x = 0, y = 0] = pair.split(',').map(Number)
    return { x, y }
  })

export const ROUTES = {
  negara: line('0.25,-0.16 0.47,-0.45 0.75,-0.58 1,-0.8 1.24,-1.31 1.27,-1.97 1.52,-2.37 2.43,-2.42 3.38,-2.28 3.87,-4.23 3.95,-4.25 4.02,-4.78 3.54,-4.82 3.63,-5.49 3.51,-5.86 3.01,-5.89 2.89,-6.58 2.79,-6.75 2.61,-6.79 2.26,-7.35 2.34,-7.87 2.14,-8.18 2.18,-8.58'),
  medewi: line('0.25,-0.16 0.47,-0.45 1,-0.8 1.24,-1.31 1.27,-1.97 1.52,-2.37 2.43,-2.42 3.38,-2.28 3.69,-3.49 6.07,-3.29 6.14,-3.4 10.3,-2.2 10.6,-2 10.5,-1.7 11.8,-1.4 13.7,-0.4 17.5,-0.2 18.6,0.1 20.3,1.1 21.7,0.9 22.9,1.3 23.8,2.3 24,2.2 24.3,3.1 24.7,3.2'),
  gilimanuk: line('0.25,-0.16 -0.64,0.13 -1.24,-0.97 -1.78,-1.44 -2.32,-2.17 -1.89,-2.67 -1.51,-4.44 -1.3,-4.9 -6.4,-8.1 -8.5,-11 -8.9,-11.3 -9.7,-13 -10.2,-13.1 -10.6,-13.7 -11.2,-15.1 -11.7,-15.2 -14.5,-18.1 -15.1,-19.1 -16.6,-23.9 -16.8,-24.9 -16.4,-25.4'),
  'ngurah rai': line('0.25,-0.16 1,-0.8 1.52,-2.37 3.38,-2.28 3.69,-3.49 6.14,-3.4 10.3,-2.2 10.6,-2 10.5,-1.7 11.8,-1.4 13.7,-0.4 17.5,-0.2 18.6,0.1 20.3,1.1 21.7,0.9 22.9,1.3 23.8,2.3 24.7,3.2 25.5,2.6 25.8,3.2 26.7,3.8 28.7,4 30.1,4.6 30.7,5.4 32.1,5.6 32.9,6.4 36.07,8.27 37.3,8.6 38.5,9.5 39.4,10.4 40,10.7 41.7,11.5 43,13.1 43.9,13.6 44.9,14.7 45.9,15.1 47.3,13.4 47.6,11.8 48.9,12.4 49.8,11 50.7,11.1 53,12.3 53.4,12.8 55.4,13.4 56.6,15.2 57.8,15.7 59.5,17.6 62.2,18.6 64.5,19 65.4,19.6 66.2,21.1 65.9,23.6 64.8,24.2 64.7,27.1 64,28.7 63.6,30.6 63.6,32.1 64.2,32.5 66,35.7 65.1,37.6 65.6,39.2 65.36,39.98'),
} satisfies Record<string, Point[]>

const span = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
export const lengthOf = (route: readonly Point[]) => route.slice(1).reduce((sum, p, i) => sum + span(route[i]!, p), 0)

/** Splits a route at a share of its length: the part behind, the part ahead and the point between them. */
export function along(route: readonly Point[], share: number): { at: Point; done: Point[]; ahead: Point[] } {
  let left = lengthOf(route) * Math.min(1, Math.max(0, share))
  for (let i = 1; i < route.length; i++) {
    const [a, b] = [route[i - 1]!, route[i]!]
    const d = span(a, b)
    if (left <= d) {
      const k = d === 0 ? 0 : left / d
      const at = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
      return { at, done: [...route.slice(0, i), at], ahead: [at, ...route.slice(i)] }
    }
    left -= d
  }
  const at = route.at(-1)!
  return { at, done: [...route], ahead: [at] }
}
