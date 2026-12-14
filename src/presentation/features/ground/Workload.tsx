import { workload } from '@/domain/roster'
import { diffMin } from '@/domain/time'
import { cn } from '@/lib/cn'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Card, CardHeader } from '../../ui/Card'
import { RecLink } from '../../business/parts'

/** People needed against people on shift, hour by hour. A click shows the flights behind the number. */
export function Workload() {
  const { state } = useDemo()
  const [hour, setHour] = useParam('hour')
  const load = workload(state)
  const top = Math.max(...load.map((h) => Math.max(h.need, h.have)))
  const open = load.find((h) => h.hour === hour)
  return (
    <Card className="mb-4">
      <CardHeader
        title="Ground staff per hour"
        action={
          <span className="flex gap-3 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-info" /> Needed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-fg" /> On shift
            </span>
          </span>
        }
      />
      <div className="-mx-5 overflow-x-auto px-5" role="region" aria-label="Ground staff per hour" tabIndex={0}>
        <div className="grid min-w-[760px] grid-cols-16 gap-1.5">
          {load.map((h) => {
            const short = h.need > h.have
            const past = diffMin(state.clock, h.start) >= 60
            return (
              <button
                key={h.hour}
                type="button"
                aria-pressed={hour === h.hour}
                aria-label={`${h.hour}: ${h.need} needed, ${h.have} on shift${short ? ', short' : ''}`}
                onClick={() => setHour(hour === h.hour ? undefined : h.hour)}
                className={cn('cursor-pointer rounded-panel p-1.5 text-center', hour === h.hour ? 'bg-control' : short && !past ? 'bg-danger-soft' : 'bg-raised hover:bg-control', past && 'opacity-50')}
              >
                <span aria-hidden className="flex h-20 items-end justify-center gap-1">
                  <span className="w-2.5 rounded-sm bg-info" style={{ height: `${(h.need / top) * 100}%` }} />
                  <span className="w-2.5 rounded-sm bg-fg" style={{ height: `${(h.have / top) * 100}%` }} />
                </span>
                <span className={cn('mt-1.5 block text-xs font-semibold tabular', short && !past && 'text-danger')}>
                  {h.need}/{h.have}
                </span>
                <span className="block font-mono text-[11px] text-muted">{h.hour.slice(0, 2)}</span>
              </button>
            )
          })}
        </div>
      </div>
      {open && (
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-panel bg-raised p-3 text-sm">
          <span className="font-medium">
            {open.hour}: {open.need} needed, {open.have} on shift.
          </span>
          {open.flights.length ? open.flights.map((f) => <RecLink key={f.id} id={f.id}>{`${f.displayNo} ${f.direction}, ${f.stand}`}</RecLink>) : 'No flights in this hour.'}
        </p>
      )}
    </Card>
  )
}
