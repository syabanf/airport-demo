import { lazy } from 'react'
import { ROOM_IDS, ROOMS, type RoomId } from '@/domain/terminal'
import type { Tracked } from '@/domain/tracking'
import { LiveLine } from '../../business/RoadMap'
import { View3D } from '../../three/View3D'

const TerminalScene = lazy(() => import('./TerminalScene'))

export interface TerminalViewProps {
  label: string
  active?: RoomId
  /** The room the guest is in. */
  here?: RoomId
  /** A walk to show, or a person or car on its way. */
  route?: Tracked['route']
  live?: Tracked
}

/** The demo terminal on a 100 × 126 plan, with the walk and the people on it. */
export function TerminalView(view: TerminalViewProps) {
  const { label, active, here, route, live } = view
  const me = here && ROOMS[here].door
  const plan = (
    <svg viewBox="4 2 92 122" role="img" aria-label={label} className="w-full">
      {ROOM_IDS.map((id) => {
        const r = ROOMS[id]
        return (
          <g key={id}>
            <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="4" fill={id === active ? 'var(--color-accent-soft)' : 'var(--color-raised)'} stroke={id === active ? 'var(--color-accent)' : 'var(--color-line-strong)'} strokeWidth="0.6" />
            <text x={r.x + 3} y={r.y + 7} fontSize="4.2" fontWeight="600" fill="var(--color-fg)">
              {r.name}
            </text>
          </g>
        )
      })}
      {route && <polyline points={route.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="var(--color-accent)" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" strokeDasharray="3 2.4" className="animate-flow" />}
      {me && <circle cx={me.x} cy={me.y} r="2.6" fill="var(--color-info-text)" stroke="var(--color-card)" strokeWidth="1" />}
      {live && <LiveLine {...live} unit={0.3} />}
    </svg>
  )
  return <View3D className="aspect-[4/5]" plan={plan} scene={(full) => <TerminalScene {...view} full={full} />} />
}
