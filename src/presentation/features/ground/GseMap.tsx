import { lazy } from 'react'
import { onStandNow, stays } from '@/domain/airsideRules'
import { APRON, STANDS, unitFix, YARD, type Point } from '@/domain/gse'
import type { Asset } from '@/domain/model'
import { cn } from '@/lib/cn'
import { useDemo } from '../../hooks/demo'
import { View3D } from '../../three/View3D'
import { GEOFENCE, unitColor } from './gsePlan'

const GseScene = lazy(() => import('./GseScene'))

const ZONES = [YARD, APRON, { label: 'Utility', x: 70, y: 4, w: 26, h: 12 }, { label: 'Runway (generic)', x: 4, y: 3, w: 62, h: 6 }]
const LEGEND = [
  ['bg-success', 'Available'],
  ['bg-info', 'Assigned'],
  ['bg-warning', 'Condition warning'],
  ['bg-danger', 'On hold or outside'],
] as const

export function GseMap({ units, selected, onPick }: { units: Asset[]; selected?: string; onPick: (id: string) => void }) {
  const { state } = useDemo()
  const placed = units.map((unit) => ({ unit, fix: unitFix(state, unit) }))
  /** The label moves above the dot when another unit stands where it would print. */
  const crowded = ({ x, y }: Point) => placed.some(({ fix: { pos } }) => pos.x > x && pos.x - x < 13 && Math.abs(pos.y - y) < 3)
  const planes = onStandNow(stays(state), state.clock).map((x) => ({ stand: x.lead.stand!, name: x.lead.displayNo }))
  const plan = (
      <svg viewBox="0 0 100 60" role="group" aria-label="Generic apron plan with equipment positions" className="w-full rounded-panel bg-raised">
        {ZONES.map((z) => (
          <g key={z.label}>
            <rect x={z.x} y={z.y} width={z.w} height={z.h} rx={1.5} className="fill-control stroke-line-strong" strokeWidth={0.2} />
            <text x={z.x + 1} y={z === APRON ? z.y + z.h - 1 : z.y + 2.6} className="fill-muted" fontSize={1.8}>
              {z.label}
            </text>
          </g>
        ))}
        <rect x={GEOFENCE.x} y={GEOFENCE.y} width={GEOFENCE.w} height={GEOFENCE.h} rx={2.5} fill="none" stroke="var(--color-info)" strokeWidth={0.3} strokeDasharray="1.2 0.8" />
        <text x={66.5} y={56} textAnchor="end" fontSize={1.7} className="fill-info-text">
          Geofence
        </text>
        <path d="M70 36H98V56H70Z" className="fill-canvas" />
        <text x={71} y={38.6} fontSize={1.8} className="fill-muted">
          Landside road
        </text>
        {Object.entries(STANDS).map(([name, p]) => (
          <g key={name}>
            <path d={`M${p.x - 2} ${p.y - 2.4}v3.4h4v-3.4`} fill="none" className="stroke-subtle" strokeWidth={0.25} />
            <text x={p.x} y={p.y - 2.8} textAnchor="middle" fontSize={1.5} className="fill-muted">
              {name}
            </text>
          </g>
        ))}
        {placed.map(({ unit: a, fix: { pos, trail, zone, live } }) => {
          const tag = a.id.replace('AST-', '')
          return (
            <g key={a.id}>
              <polyline points={trail.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" className="stroke-subtle" strokeWidth={0.3} strokeDasharray="0.8 0.6" />
              <g
                role="button"
                tabIndex={0}
                aria-pressed={selected === a.id}
                aria-label={`${a.name}, ${zone === 'outside' ? 'outside the geofence' : `in the ${zone}`}${live ? '' : ', last known position'}`}
                className="cursor-pointer outline-none focus-visible:[&>circle]:stroke-fg"
                onClick={() => onPick(a.id)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return
                  e.preventDefault()
                  onPick(a.id)
                }}
              >
                <circle cx={pos.x} cy={pos.y} r={3.2} fill="transparent" />
                <circle cx={pos.x} cy={pos.y} r={selected === a.id ? 2.2 : 1.6} fill={unitColor(a, zone === 'outside')} opacity={live ? 1 : 0.6} stroke="var(--color-card)" strokeWidth={0.5} />
                <text {...(crowded(pos) ? { x: pos.x, y: pos.y - 2.4, textAnchor: 'middle' } : { x: pos.x + 2.4, y: pos.y + 0.6 })} fontSize={1.8} className="fill-fg">
                  {tag}
                </text>
              </g>
            </g>
          )
        })}
      </svg>
  )
  return (
    <>
      <View3D plan={plan} scene={(full) => <GseScene placed={placed} planes={planes} selected={selected} full={full} onPick={onPick} />} />
      <p className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
        {LEGEND.map(([color, text]) => (
          <span key={text} className="flex items-center gap-1">
            <span className={cn('size-2 rounded-full', color)} /> {text}
          </span>
        ))}
        <span>Faded: last known position</span>
      </p>
    </>
  )
}
