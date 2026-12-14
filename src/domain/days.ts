import { addMin, wita, witaDate } from './time'

/** Calendar days as "2027-07-15", for plans and documents that run longer than the demo day. */
const DAY_MS = 86_400_000
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10)
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS)
/** The WITA day of an instant. */
export const dayOf = (iso: string) => addMin(iso, 8 * 60).slice(0, 10)
/** "2027-06-02", "10:00" in WITA → ISO UTC. */
export const onDay = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+08:00`).toISOString().replace('.000Z', 'Z')
/** "2027-07-15" → "15 Jul". */
export const dayText = (day: string) => witaDate(onDay(day, '12:00')).replace(/ \d{4}$/, '')
/** "14:30" today, "17 Jul 14:30" on another day. */
export const whenText = (iso: string, clock: string) => (dayOf(iso) === dayOf(clock) ? wita(iso) : `${dayText(dayOf(iso))} ${wita(iso)}`)
