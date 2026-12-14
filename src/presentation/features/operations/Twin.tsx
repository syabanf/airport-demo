import { lazy, Suspense, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { History } from 'lucide-react'
import { DEMO_THRESHOLD } from '@/domain/rules'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { LinkButton, PageIntro, SimTag } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useFullscreen } from '../../hooks/useFullscreen'
import { Card, CardHeader } from '../../ui/Card'
import { FullscreenButton } from '../../ui/FullscreenButton'
import { Skeleton } from '../../ui/States'
import { Switch } from '../../ui/Switch'
import { Tabs } from '../../ui/Tabs'
import { ALERT, STATUS_TEXT, STATUS_TOKEN, twinObjects, type Layer, type TwinObject, type TwinStatus } from './twinModel'

const Twin3D = lazy(() => import('./Twin3D'))

const LAYERS: ReadonlyArray<{ id: Layer; label: string }> = [
  { id: 'airside', label: 'Airside' },
  { id: 'terminal', label: 'Terminal' },
  { id: 'equipment', label: 'Ground equipment' },
  { id: 'utilities', label: 'Utilities' },
  { id: 'landside', label: 'Landside' },
]
const LEGEND: readonly TwinStatus[] = ['Available', 'Assigned', 'Warning', 'Maintenance', 'Hold', 'Unknown']

/** The SVG plan: the same bound objects and colours as the 3D scene, for low-power browsers and print. */
function Plan({ objects, selected, onSelect }: { objects: readonly TwinObject[]; selected: string | null; onSelect: (id: string) => void }) {
  const onMap = objects.filter((o) => o.x >= 0 && o.y >= -1 && o.kind !== 'sea')
  return (
    <svg viewBox="0 -2 100 62" role="img" aria-label="Generic conceptual 2D plan" className="h-auto max-h-full w-full bg-raised">
      {onMap.map((o) => {
        const zone = o.status === 'Zone'
        const active = o.id === selected
        const fill = o.kind === 'runway' || o.kind === 'taxiway' || o.kind === 'road' ? 'var(--color-subtle)' : zone ? 'var(--color-control)' : `var(${STATUS_TOKEN[o.status]})`
        const big = o.w * o.d > 60
        return (
          <g
            key={o.id}
            role={o.selectable ? 'button' : undefined}
            tabIndex={o.selectable ? 0 : undefined}
            aria-label={o.selectable ? `${o.label}: ${o.detail}` : undefined}
            aria-pressed={o.selectable ? active : undefined}
            className={o.selectable ? 'cursor-pointer outline-none' : undefined}
            onClick={() => o.selectable && onSelect(o.id)}
            onKeyDown={(e) => o.selectable && (e.key === 'Enter' || e.key === ' ') && onSelect(o.id)}
          >
            <rect x={o.x} y={o.y} width={o.w} height={o.d} rx={big ? 1 : 0.5} fill={fill} opacity={o.kind === 'slot' ? 0.6 : 1} stroke={active ? 'var(--color-fg)' : 'none'} strokeWidth={0.5} />
            {o.kind !== 'slot' && o.kind !== 'stand' && (big || o.selectable) && (
              <text x={o.x + o.w / 2} y={big ? o.y + 2.4 : o.y + o.d + 2.2} textAnchor="middle" fontSize={big ? 1.9 : 1.6} fill={o.kind === 'runway' ? 'var(--color-card)' : 'var(--color-muted)'}>
                {o.label}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

export function Twin() {
  const { state } = useDemo()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === '2d' ? '2d' : '3d'
  const [viewer, full, toggleFull] = useFullscreen<HTMLDivElement>()
  const [layers, setLayers] = useState<ReadonlySet<Layer>>(new Set(LAYERS.map((l) => l.id)))
  const [readings, setReadings] = useState(true)
  const [selected, setSelected] = useState<string | null>('AST-GPU-001')
  const samples = state.telemetry.filter((t) => t.assetId === 'AST-GPU-001')
  const [replay, setReplay] = useState<number | null>(null)
  const sample = replay === null ? undefined : samples[replay]
  const shown = sample ?? samples[samples.length - 1]
  const feed = state.feeds.find((f) => f.id === 'telemetry')
  const stale = feed?.status === 'stale' || feed?.status === 'offline'

  const objects = twinObjects(state)
    .filter((o) => layers.has(o.layer))
    .map((o): TwinObject => {
      if (!sample || o.id !== 'AST-GPU-001') return o
      const over = sample.temperature >= DEMO_THRESHOLD.temperature && sample.vibration >= DEMO_THRESHOLD.vibration
      return { ...o, status: over ? 'Warning' : 'Available', reading: `${sample.temperature} °C · vib ${sample.vibration} (replay)` }
    })
  const pick = objects.find((o) => o.id === selected)
  const alerts = objects.filter((o) => ALERT.has(o.status))

  function toggle(layer: Layer) {
    const next = new Set(layers)
    if (next.has(layer)) next.delete(layer)
    else next.add(layer)
    setLayers(next)
  }

  return (
    <>
      <PageIntro action={<LinkButton to="/assets/AST-GPU-001">Open GPU-001 asset</LinkButton>}>
        A live twin of a generic airport layout. Every object is bound to a record: flights follow the AODB clock, equipment shows its status and readings, lounges and parking show occupancy. Nothing here controls equipment.
      </PageIntro>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader
            title="Airport twin"
            action={
              <Tabs
                label="View"
                value={view}
                onChange={(v) => setParams((p) => (p.set('view', v), p), { replace: true })}
                options={[
                  { value: '3d', label: '3D' },
                  { value: '2d', label: '2D plan' },
                ]}
              />
            }
          />
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {LAYERS.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={layers.has(l.id)}
                onClick={() => toggle(l.id)}
                className={cn('h-8 cursor-pointer rounded-full border px-3 text-xs font-medium transition-colors', layers.has(l.id) ? 'border-transparent bg-invert text-on-invert' : 'border-line-strong bg-raised text-muted hover:text-fg')}
              >
                {l.label}
              </button>
            ))}
            {view === '3d' && (
              <span className="ml-auto flex items-center gap-2 text-xs text-muted">
                Sensor readings <Switch label="Show sensor readings" checked={readings} onChange={setReadings} />
              </span>
            )}
          </div>
          <div ref={viewer} className={cn('overflow-hidden bg-card', full ? 'fixed inset-0 z-[1000]' : 'relative rounded-panel')}>
            {view === '3d' ? (
              <Suspense fallback={<Skeleton className="h-[560px]" />}>
                <Twin3D objects={objects} selected={selected} onSelect={setSelected} readings={readings} clock={state.clock} stale={stale} events={[...state.events].reverse().slice(0, 3)} className={full ? 'h-full' : 'h-[min(560px,70vh)]'} />
              </Suspense>
            ) : (
              <div className={cn(full && 'grid h-full place-items-center p-4')}>
                <Plan objects={objects} selected={selected} onSelect={setSelected} />
              </div>
            )}
            {full && pick && (
              <p className="pointer-events-none absolute top-32 left-3 md:top-16 md:right-3 md:left-auto rounded-panel bg-card/90 px-4 py-3 text-sm shadow-card backdrop-blur">
                <span className="block font-semibold">{pick.label}</span>
                {pick.detail}
                {pick.reading && <span className="block text-muted tabular">{pick.reading}</span>}
              </p>
            )}
            <FullscreenButton full={full} onToggle={toggleFull} />
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Status legend">
            {LEGEND.map((s) => (
              <li key={s} className="flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-sm" style={{ background: `var(${STATUS_TOKEN[s]})` }} />
                {STATUS_TEXT[s]}
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Inspector" action={<SimTag />} />
            {pick ? (
              <div className="space-y-3 text-sm">
                <div>
                  <p className="font-semibold">{pick.detail}</p>
                  <p className="font-mono text-xs text-muted">{pick.id}</p>
                </div>
                {pick.status !== 'Zone' && (
                  <p className="flex items-center gap-2">
                    <span aria-hidden className="size-2.5 rounded-sm" style={{ background: `var(${STATUS_TOKEN[pick.status]})` }} />
                    {STATUS_TEXT[pick.status]}
                  </p>
                )}
                {pick.reading && (
                  <p className="rounded-panel bg-info-soft px-3 py-2 text-xs font-semibold text-info-text">
                    Live reading: <span className="tabular">{pick.reading}</span>
                  </p>
                )}
                {pick.facts.length > 0 && (
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 rounded-panel bg-raised p-3 text-xs">
                    {pick.facts.map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-muted">{k}</dt>
                        <dd className="tabular">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {pick.link && <LinkButton to={pick.link}>Open the record</LinkButton>}
              </div>
            ) : (
              <p className="text-sm text-muted">Click any aircraft, vehicle, lounge, slot or equipment unit.</p>
            )}
          </Card>

          <Card>
            <CardHeader title="In alert" />
            {alerts.length === 0 ? (
              <p className="text-sm text-muted">Nothing in the twin is in warning or on hold.</p>
            ) : (
              <ul className="space-y-2">
                {alerts.map((o) => (
                  <li key={o.id}>
                    <button type="button" onClick={() => setSelected(o.id)} className="flex w-full cursor-pointer items-center gap-2 rounded-panel bg-raised px-3 py-2 text-left text-sm hover:bg-control">
                      <span aria-hidden className="size-2.5 rounded-full" style={{ background: `var(${STATUS_TOKEN[o.status]})` }} />
                      <span className="min-w-0 flex-1 truncate">{o.detail}</span>
                      <span className="text-xs text-muted">{STATUS_TEXT[o.status]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Replay history" icon={<History aria-hidden className="size-4 text-muted" />} />
            <label htmlFor="twin-replay" className="text-xs text-muted">
              GPU-001 synthetic samples ({samples.length})
            </label>
            <input
              id="twin-replay"
              type="range"
              min={0}
              max={Math.max(0, samples.length - 1)}
              value={replay ?? samples.length - 1}
              onChange={(e) => {
                const i = Number(e.target.value)
                setReplay(i === samples.length - 1 ? null : i)
              }}
              className="mt-2 w-full accent-[var(--color-accent)]"
            />
            {shown && (
              <p className="mt-2 text-sm tabular">
                {wita(shown.at)} WITA · {shown.temperature} °C · vibration {shown.vibration}
              </p>
            )}
            <p className="mt-1 text-xs text-muted">
              {replay === null ? 'Showing live status.' : 'Replaying synthetic history. Move to the end for live status.'} Move the demo clock in <Link to="/demo" className="underline">Demo Studio</Link> to watch flights land.
            </p>
          </Card>
        </div>
      </div>
    </>
  )
}
