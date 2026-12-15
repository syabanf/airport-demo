import { lazy, Suspense, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { History } from 'lucide-react'
import { conditionOf, type Condition } from '@/domain/condition'
import { cn } from '@/lib/cn'
import { LinkButton, PageIntro } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useFullscreen } from '../../hooks/useFullscreen'
import { useSetParam } from '../../hooks/useParam'
import { Card, CardHeader } from '../../ui/Card'
import { FullscreenButton } from '../../ui/FullscreenButton'
import { Skeleton } from '../../ui/States'
import { Switch } from '../../ui/Switch'
import { Tabs } from '../../ui/Tabs'
import { TwinInspector } from './TwinInspector'
import { ALERT, STATUS_TEXT, STATUS_TOKEN, twinObjects, type Layer, type TwinObject, type TwinStatus } from '../../business/twinModel'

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

interface Replay {
  id: string
  step: number
}
const readingsAt = (c: Condition, step: number) => c.signals.map((x) => `${x.label.toLowerCase()} ${x.values[step]} ${x.unit}`.replace(' index', '')).join(' · ')

/** Plays the readings of the selected machine back. The last step is the live one. */
function ReplayCard({ name, condition, step, onStep }: { name: string; condition: Condition; step?: number; onStep: (step?: number) => void }) {
  const last = condition.labels.length - 1
  const at = step ?? last
  return (
    <Card>
      <CardHeader title="Replay history" icon={<History aria-hidden className="size-4 text-muted" />} />
      <label htmlFor="twin-replay" className="text-xs text-muted">
        {name}, {condition.source}
      </label>
      <input id="twin-replay" type="range" min={0} max={last} value={at} onChange={(e) => onStep(Number(e.target.value) === last ? undefined : Number(e.target.value))} className="mt-2 w-full accent-[var(--color-accent)]" />
      <p className="mt-2 text-sm tabular">
        {condition.labels[at]}: {readingsAt(condition, at)}
      </p>
      <p className="mt-1 text-xs text-muted">
        {step === undefined ? 'Live status. Move the slider back to see earlier readings.' : 'Earlier readings on the plan. Move the slider to the end for live status.'} Samples are simulated. Move the clock in{' '}
        <Link to="/demo" className="underline">
          Demo Studio
        </Link>{' '}
        to watch flights land.
      </p>
    </Card>
  )
}

export function Twin() {
  const { state } = useDemo()
  const [params] = useSearchParams()
  const set = useSetParam()
  const view = params.get('view') === '2d' ? '2d' : '3d'
  const [viewer, full, toggleFull] = useFullscreen<HTMLDivElement>()
  const [layers, setLayers] = useState<ReadonlySet<Layer>>(new Set(LAYERS.map((l) => l.id)))
  const [readings, setReadings] = useState(true)
  const [asked] = useState(() => params.has('asset'))
  const selected = params.get('asset') ?? 'AST-GPU-001'
  const asset = state.assets.find((a) => a.id === selected)
  const [replay, setReplay] = useState<Replay>()
  const condition = asset && conditionOf(state, asset)
  const step = replay?.id === selected ? replay.step : undefined
  const feed = state.feeds.find((f) => f.id === 'telemetry')
  const stale = feed?.status === 'stale' || feed?.status === 'offline'

  const all = twinObjects(state).map((o): TwinObject => {
    if (o.id !== selected || !condition || step === undefined) return o
    const over = condition.signals.every((x) => ((x.values[step] ?? x.normal) - x.normal) / (x.limit - x.normal) >= 1)
    return { ...o, status: over ? 'Warning' : 'Available', reading: `${readingsAt(condition, step)} (replay)` }
  })
  const objects = all.filter((o) => layers.has(o.layer))
  const pick = all.find((o) => o.id === selected)
  const alerts = objects.filter((o) => ALERT.has(o.status))

  function select(id: string) {
    set('asset', id)
    setReplay(undefined)
  }
  function toggle(layer: Layer) {
    const next = new Set(layers)
    if (next.has(layer)) next.delete(layer)
    else next.add(layer)
    setLayers(next)
  }

  return (
    <>
      <PageIntro action={pick?.link && <LinkButton to={pick.link}>Open {pick.label}</LinkButton>}>
        Every object on this plan is a live record. Flights follow the clock, machines show their status, lounges and parking show who is there. The twin shows equipment and never controls it.
      </PageIntro>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader
            title="Airport twin"
            action={
              <Tabs
                label="View"
                value={view}
                onChange={(v) => set('view', v)}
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
                <Twin3D objects={objects} selected={selected} onSelect={select} readings={readings} clock={state.clock} stale={stale} events={state.events.slice(-3).toReversed()} startClose={asked} className={full ? 'h-full' : 'h-[min(560px,70vh)]'} />
              </Suspense>
            ) : (
              <div className={cn(full && 'grid h-full place-items-center p-4')}>
                <Plan objects={objects} selected={selected} onSelect={select} />
              </div>
            )}
            {full && (
              <div className="absolute inset-x-3 bottom-16 max-h-[45%] overflow-y-auto overscroll-contain rounded-card shadow-float md:top-16 md:right-3 md:bottom-auto md:left-auto md:max-h-[calc(100%-6rem)] md:w-[360px]">
                <TwinInspector id={selected} object={pick} asset={asset} />
              </div>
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
          <p className="mt-2 text-xs text-muted">
            3D models: Poly Haven (CC0); on Sketchfab, cars by comrade1280, people by Ujjwal-Chauhan, containers by europhil, baggage tractor and belt loader by promptkettle, ground power unit by omri_ha_muglob (
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline">
              CC BY 4.0
            </a>
            ), people by denysalmaral and the Pilatus PC-24 by helijah (Sketchfab Free Standard).
          </p>
        </Card>

        <div className="space-y-4">
          <TwinInspector id={selected} object={pick} asset={asset} />

          <Card>
            <CardHeader title="In alert" />
            {alerts.length === 0 ? (
              <p className="text-sm text-muted">Nothing in the twin is in warning or on hold.</p>
            ) : (
              <ul className="space-y-2">
                {alerts.map((o) => (
                  <li key={o.id}>
                    <button type="button" onClick={() => select(o.id)} className="flex w-full cursor-pointer items-center gap-2 rounded-panel bg-raised px-3 py-2 text-left text-sm hover:bg-control">
                      <span aria-hidden className="size-2.5 rounded-full" style={{ background: `var(${STATUS_TOKEN[o.status]})` }} />
                      <span className="min-w-0 flex-1 truncate">{o.detail}</span>
                      <span className="text-xs text-muted">{STATUS_TEXT[o.status]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {asset && condition && <ReplayCard name={asset.name} condition={condition} step={step} onStep={(next) => setReplay(next === undefined ? undefined : { id: selected, step: next })} />}
        </div>
      </div>
    </>
  )
}
