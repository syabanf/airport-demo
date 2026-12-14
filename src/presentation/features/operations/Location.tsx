import { useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { MapPin } from 'lucide-react'
import { kmFromSite, NEARBY, SITE, type Place } from '@/domain/site'
import { cn } from '@/lib/cn'
import { LinkButton, PageIntro } from '../../business/parts'
import { useFullscreen } from '../../hooks/useFullscreen'
import { prefersReducedMotion } from '../../ui/animate'
import { Card, CardHeader } from '../../ui/Card'
import { FullscreenButton } from '../../ui/FullscreenButton'
import { Tabs } from '../../ui/Tabs'
import { LAND, LOCAL_ROADS, MAIN_ROADS, PIERS, RIVERS, VILLAGE, VILLAGE_ROADS } from './siteMap'

type Zoom = 'bali' | 'negara' | 'site'
/** Map windows in kilometres: centre and width. The height follows the 16:10 frame. */
const VIEWS: Record<Zoom, { x: number; y: number; width: number }> = {
  bali: { x: 48, y: 14, width: 170 },
  negara: { x: 2, y: -3.5, width: 30 },
  site: { x: 0.6, y: 0.1, width: 7 },
}
const ZOOMS = [
  { value: 'bali', label: 'Bali' },
  { value: 'negara', label: 'Negara' },
  { value: 'site', label: 'Site' },
] as const

/** Example airport: a runway of about 2 km along the coast, drawn inside the village. The real layout is not decided here. */
const RUNWAY = { x: 0.55, y: 0.32, length: 2.07, angle: 15.4 }

const line = { fill: 'none', vectorEffect: 'non-scaling-stroke' } as const

/** Where a name sits next to its dot, in pin units. */
const LABEL = {
  right: { x: 1.8, y: 0.7 },
  above: { x: 1.8, y: -1.4 },
  below: { x: 1.8, y: 2.9 },
  under: { x: 0, y: 5.6, textAnchor: 'middle' },
} as const

/** A dot and a name that keep their size on screen at every zoom. `unit` is the kilometres that cover 1% of the map, or 5.5 pixels on small maps. */
function Pin({ place, unit, note, main = false, label = 'right' }: { place: Place; unit: number; note?: string; main?: boolean; label?: keyof typeof LABEL }) {
  return (
    <g transform={`translate(${place.x} ${place.y}) scale(${unit})`}>
      <circle r={main ? 1.1 : 0.7} fill={main ? 'var(--color-accent)' : 'var(--color-fg)'} stroke="var(--color-card)" strokeWidth={0.3} />
      <text {...LABEL[label]} fontSize={main ? 2.5 : 2} fontWeight={main ? 700 : 600} fill="var(--color-fg)" stroke="var(--color-card)" strokeWidth={0.6} paintOrder="stroke">
        {place.name}
        {note && (
          <tspan fontWeight={500} fill="var(--color-muted)">
            {' '}
            {note}
          </tspan>
        )}
      </text>
    </g>
  )
}

function ExampleAirport({ unit }: { unit: number }) {
  const half = RUNWAY.length / 2
  return (
    <g transform={`translate(${RUNWAY.x} ${RUNWAY.y}) rotate(${RUNWAY.angle})`}>
      <rect x={-half} y={-0.03} width={RUNWAY.length} height={0.06} fill="var(--color-fg)" />
      <line x1={-half + 0.06} x2={half - 0.06} y1={0} y2={0} stroke="var(--color-card)" strokeWidth={1} strokeDasharray="6 5" {...line} />
      <rect x={-0.25} y={-0.25} width={0.5} height={0.14} rx={0.02} fill="var(--color-control)" stroke="var(--color-fg)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      <rect x={0.0} y={-0.35} width={0.28} height={0.09} rx={0.02} fill="var(--color-accent)" />
      <line x1={-half - 6} x2={-half} y1={0} y2={0} stroke="var(--color-info-text)" strokeWidth={2} strokeDasharray="8 7" {...line} />
      <path d="M2.4 0L-1.2 1.5L-0.5 0L-1.2 -1.5Z" fill="var(--color-accent)" stroke="var(--color-card)" strokeWidth={0.25}>
        {!prefersReducedMotion() && <animateTransform attributeName="transform" type="translate" from={`${-half - 4}`} to={`${half - 0.4}`} dur="7s" repeatCount="indefinite" additive="sum" />}
        <animateTransform attributeName="transform" type="scale" from={`${unit}`} to={`${unit}`} dur="7s" repeatCount="indefinite" additive="sum" />
      </path>
    </g>
  )
}

/** Real coast, roads and village boundary around Pengambengan, with an example airport and its approach on top. */
export function Location() {
  const [zoom, setZoom] = useState<Zoom>('bali')
  const [view, setView] = useState(VIEWS.bali)
  const [viewer, full, toggleFull] = useFullscreen<HTMLDivElement>()
  const camera = useRef({ ...VIEWS.bali })
  const map = useRef<SVGSVGElement>(null)
  const [pixels, setPixels] = useState(800)

  useEffect(() => {
    if (!map.current) return
    const size = new ResizeObserver(([entry]) => entry && setPixels(entry.contentRect.width))
    size.observe(map.current)
    return () => size.disconnect()
  }, [])

  useEffect(() => {
    const goal = VIEWS[zoom]
    const cam = camera.current
    const from = { ...cam }
    const step = { t: 0 }
    // Width eases on a log scale, so the zoom speed looks even from the island down to the runway.
    const tween = gsap.to(step, {
      t: 1,
      duration: prefersReducedMotion() ? 0 : 1.8,
      ease: 'power2.inOut',
      onUpdate: () => {
        const width = from.width * (goal.width / from.width) ** step.t
        const p = goal.width === from.width ? step.t : (from.width - width) / (from.width - goal.width)
        Object.assign(cam, { width, x: from.x + (goal.x - from.x) * p, y: from.y + (goal.y - from.y) * p })
        setView({ ...cam })
      },
    })
    return () => {
      tween.kill()
    }
  }, [zoom])

  const height = view.width * 0.625
  const unit = (view.width / pixels) * Math.max(pixels / 100, 5.5)
  const near = view.width < 60
  return (
    <>
      <PageIntro action={<LinkButton to="/operations/twin">Open the 3D twin</LinkButton>}>
        {SITE.name} is planned in Pengambengan, on the south-west coast of Bali. The coast, roads and village are real map data. The airport on top is an example, not the final layout.
      </PageIntro>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <Card>
          <CardHeader title="Where it is" action={<Tabs label="Zoom" value={zoom} onChange={setZoom} options={ZOOMS} />} />
          <div ref={viewer} className={cn('overflow-hidden bg-info-soft', full ? 'fixed inset-0 z-[1000]' : 'relative rounded-panel')}>
            <svg ref={map} viewBox={`${view.x - view.width / 2} ${view.y - height / 2} ${view.width} ${height}`} role="img" aria-label={`Map of ${SITE.name} in Pengambengan, Jembrana, Bali`} className={cn('block w-full', full ? 'h-full' : 'aspect-[16/10]')} preserveAspectRatio="xMidYMid slice">
              <path d={LAND} fill="var(--color-card)" stroke="var(--color-line-strong)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
              <path d={VILLAGE} fill="var(--color-accent-soft)" stroke="var(--color-accent)" strokeWidth={near ? 1.5 : 0.5} vectorEffect="non-scaling-stroke" />
              {near && (
                <>
                  <path d={RIVERS} stroke="var(--color-info)" strokeWidth={1.5} {...line} />
                  <path d={VILLAGE_ROADS} stroke="var(--color-line-strong)" strokeWidth={1.5} {...line} />
                  <path d={LOCAL_ROADS} stroke="var(--color-subtle)" strokeWidth={2.5} {...line} />
                  <path d={PIERS} stroke="var(--color-fg)" strokeWidth={1.5} {...line} />
                  <ExampleAirport unit={unit} />
                </>
              )}
              <path d={MAIN_ROADS} stroke="var(--color-subtle)" strokeWidth={near ? 2.5 : 1} {...line} />
              {NEARBY.map((p) => (
                <Pin key={p.name} place={p} unit={unit} note={`${kmFromSite(p)} km`} label={p.name === 'Medewi' ? 'below' : 'right'} />
              ))}
              {view.width < 15 && (
                <>
                  <Pin place={{ name: 'Fishing port', x: -1.43, y: -0.68 }} unit={unit} />
                  <Pin place={{ name: 'Pengambengan village', x: 0, y: 0 }} unit={unit} label="above" />
                </>
              )}
              <Pin place={{ name: SITE.name, ...RUNWAY }} note={near ? '(example)' : undefined} unit={unit} main label={near ? 'under' : 'right'} />
            </svg>
            <p className="absolute bottom-3 left-3 rounded-full bg-card/85 px-3 py-1 text-xs text-muted">
              Map data ©{' '}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">
                OpenStreetMap contributors
              </a>
            </p>
            <FullscreenButton full={full} onToggle={toggleFull} />
          </div>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Address" icon={<MapPin aria-hidden className="size-5 text-accent" />} />
            <dl className="space-y-2 text-sm">
              {SITE.facts.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-muted">{k}</dt>
                  <dd className="text-right font-semibold tabular">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card>
            <CardHeader title="How far" />
            <ul className="space-y-2 text-sm">
              {NEARBY.map((p) => (
                <li key={p.name} className="flex items-center justify-between gap-3">
                  <span>
                    <span className="block font-semibold">{p.name}</span>
                    <span className="text-xs text-muted">{p.why}</span>
                  </span>
                  <span className="font-semibold tabular">{kmFromSite(p)} km</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">Straight line from the village centre. Roads are longer.</p>
          </Card>
        </div>
      </div>
    </>
  )
}
