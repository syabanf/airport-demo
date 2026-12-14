/**
 * The demo runs on one fictional day, 15 July 2027, in WITA (Asia/Makassar, UTC+8).
 * Timestamps are stored as ISO UTC strings and shown in WITA. Only commands move the clock.
 */
export const DEMO_DAY = '2027-07-15'
const OFFSET_MIN = 8 * 60
const MIN = 60_000

/** "09:00" WITA on the demo day → ISO UTC. */
export function at(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number)
  const utc = Date.UTC(2027, 6, 15, 0, 0) + (h * 60 + m - OFFSET_MIN) * MIN
  return new Date(utc).toISOString().replace('.000Z', 'Z')
}

export const addMin = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * MIN).toISOString().replace('.000Z', 'Z')
export const diffMin = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / MIN)
export const isBefore = (a: string, b: string) => Date.parse(a) < Date.parse(b)

/** ISO UTC → "09:00" in WITA. */
export function wita(iso: string): string {
  const d = new Date(Date.parse(iso) + OFFSET_MIN * MIN)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** ISO UTC → "15 Jul 2027" in WITA. */
export function witaDate(iso: string): string {
  const d = new Date(Date.parse(iso) + OFFSET_MIN * MIN)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

/** Half-open intervals [a1, a2) and [b1, b2) overlap. A task ending at 10:30 does not clash with one starting at 10:30. */
export const overlaps = (a1: string, a2: string, b1: string, b2: string) => Date.parse(a1) < Date.parse(b2) && Date.parse(b1) < Date.parse(a2)
