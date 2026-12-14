import { lazy } from 'react'
import { Car, KeyRound, PersonStanding, Plane, type LucideIcon } from 'lucide-react'
import { along, type Point } from '@/domain/routes'
import type { Tracked } from '@/domain/tracking'
import { View3D } from '../three/View3D'
import { LAND, LOCAL_ROADS, MAIN_ROADS, VILLAGE_ROADS } from './siteMap'

const MapScene = lazy(() => import('./MapScene'))
const ICON: Record<Tracked['kind'], LucideIcon> = { flight: Plane, car: Car, valet: KeyRound, officer: PersonStanding }
/** Milliseconds of a glide to the next position: one tick of the playing demo clock. */
export const TICK = 900

const pointsOf = (route: readonly Point[]) => route.map((p) => `${p.x},${p.y}`).join(' ')

/** The line behind and ahead of a marker that glides along it. `unit` is the size of one screen pixel in map units. */
export function LiveLine({ route, share, kind, unit }: Pick<Tracked, 'route' | 'share' | 'kind'> & { unit: number }) {
  const { at, done, ahead } = along(route, share)
  const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round', strokeWidth: 4 * unit } as const
  const Icon = ICON[kind]
  const r = 15 * unit
  return (
    <>
      <polyline points={pointsOf(ahead)} stroke="var(--color-info-text)" strokeDasharray={`${7 * unit} ${7 * unit}`} {...line} />
      <polyline points={pointsOf(done)} stroke="var(--color-accent)" {...line} />
      <g style={{ transform: `translate(${at.x}px, ${at.y}px)`, transition: `transform ${TICK}ms linear` }}>
        <circle r={r * 1.5} fill="var(--color-accent)" opacity={0.2} className="animate-pulse" />
        <circle r={r} fill="var(--color-accent-strong)" stroke="var(--color-card)" strokeWidth={2 * unit} />
        <Icon x={-r * 0.6} y={-r * 0.6} width={r * 1.2} height={r * 1.2} color="white" />
      </g>
    </>
  )
}

export function MapCredit({ children }: { children?: string }) {
  return (
    <p className="mt-2 text-xs text-muted">
      Map data ©{' '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">
        OpenStreetMap contributors
      </a>
      . {children}
    </p>
  )
}

const MAP_PX = 340
/** A route over the real roads with the car or jet where the clock says it is. */
export function RoadMap({ route, share, kind, name, label, className = 'aspect-square' }: Pick<Tracked, 'route' | 'share' | 'kind'> & { name: string; label: string; className?: string }) {
  const xs = route.map((p) => p.x)
  const ys = route.map((p) => p.y)
  const [left, top] = [Math.min(...xs), Math.min(...ys)]
  const [w, h] = [Math.max(...xs) - left, Math.max(...ys) - top]
  const size = Math.max(w, h) * 1.3
  const unit = size / MAP_PX
  const end = route.at(-1)!
  const [x, y] = [left + w / 2, top + h / 2]
  const road = { fill: 'none', vectorEffect: 'non-scaling-stroke' } as const
  const plan = (
    <svg viewBox={`${x - size / 2} ${y - size / 2} ${size} ${size}`} role="img" aria-label={label} className={`w-full rounded-panel bg-info-soft ${className}`}>
      <path d={LAND} fill="var(--color-card)" stroke="var(--color-line-strong)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      {size < 60 && (
        <>
          <path d={VILLAGE_ROADS} stroke="var(--color-line-strong)" strokeWidth={1} {...road} />
          <path d={LOCAL_ROADS} stroke="var(--color-line-strong)" strokeWidth={2.5} {...road} />
        </>
      )}
      <path d={MAIN_ROADS} stroke="var(--color-line-strong)" strokeWidth={2.5} {...road} />
      <circle cx={end.x} cy={end.y} r={6 * unit} fill="var(--color-fg)" stroke="var(--color-card)" strokeWidth={2 * unit} />
      <LiveLine route={route} share={share} kind={kind} unit={unit} />
    </svg>
  )
  return (
    <>
      <View3D className={className} plan={plan} scene={(full) => <MapScene label={label} view={{ x, y, width: size * 1.15 }} live={{ route, share, kind: kind === 'flight' ? 'jet' : 'car', name }} full={full} />} />
      <MapCredit />
    </>
  )
}
