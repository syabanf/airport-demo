import type { Trip } from '@/domain/model'
import { diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'

const HOUR = 3_600_000

/** One bar per trip. The axis runs from the first pickup to the last drop-off, in whole hours. */
export function TripTimeline({ trips, now, selected, onPick }: { trips: readonly Trip[]; now: string; selected?: string; onPick: (id: string) => void }) {
  if (trips.length === 0) return <p className="text-sm text-muted">No trip to draw.</p>
  const from = Math.floor(Math.min(...trips.map((t) => Date.parse(t.pickupAt))) / HOUR) * HOUR
  const to = Math.ceil(Math.max(...trips.map((t) => Date.parse(t.dropoffAt))) / HOUR) * HOUR
  const start = new Date(from).toISOString()
  const hours = (to - from) / HOUR
  const pos = (iso: string) => Math.min(100, Math.max(0, (diffMin(iso, start) / (hours * 60)) * 100))
  const every = Math.ceil(hours / 8)
  const marks = Array.from({ length: Math.floor(hours / every) + 1 }, (_, i) => new Date(from + i * every * HOUR).toISOString())
  const bar = (pickupAt: string, t: Trip) => ({ left: `${pos(pickupAt)}%`, width: `${Math.max(9, pos(t.dropoffAt) - pos(t.pickupAt))}%` })
  return (
    <div className="-mx-5 overflow-x-auto px-5">
      <div className="min-w-[720px]">
        <div className="relative mb-2 h-4 text-xs text-subtle tabular">
          {marks.map((m) => (
            <span key={m} className="absolute -translate-x-1/2 first:translate-x-0" style={{ left: `${pos(m)}%` }}>
              {wita(m)}
            </span>
          ))}
        </div>
        <ul className="relative space-y-1.5">
          {Date.parse(now) > from && Date.parse(now) < to && <li aria-hidden className="absolute inset-y-0 z-10 w-0.5 bg-accent" style={{ left: `${pos(now)}%` }} />}
          {trips.map((t) => (
            <li key={t.id} className="relative h-9 rounded-xl bg-raised">
              <button
                type="button"
                onClick={() => onPick(t.id)}
                aria-label={`${t.id}, ${t.label}, ${wita(t.pickupAt)} to ${wita(t.dropoffAt)}`}
                className={cn('absolute inset-y-1 cursor-pointer overflow-hidden rounded-lg px-1 text-left text-xs font-medium whitespace-nowrap', t.id === selected ? 'bg-accent-strong text-white' : 'bg-invert text-on-invert')}
                style={bar(t.pickupAt, t)}
              >
                {t.id}
              </button>
              {t.proposedPickupAt && <span aria-hidden className="absolute inset-y-1 rounded-lg border-2 border-dashed border-warning" style={bar(t.proposedPickupAt, t)} />}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
