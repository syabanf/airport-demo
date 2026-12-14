import type { PerimeterZone } from '@/domain/avsecModel'
import { cssColor } from '../../three/cssColor'
import { Label } from '../../three/Label'
import { Box, Patch, Person, Pick, Pulse } from '../../three/parts'
import { scene } from '../../three/plan'
import { Stage } from '../../three/Stage'
import { PlanGround } from './PlanGround'

interface PerimeterSceneProps {
  zones: readonly { zone: PerimeterZone; color: string; alarm: boolean }[]
  /** The thermal camera sees the beach. */
  thermal: boolean
  selected?: string
  full: boolean
  onPick: (id: string) => void
}

/** The fence as a wall per zone, in the colour of its state. */
export default function PerimeterScene({ zones, thermal, selected, full, onPick }: PerimeterSceneProps) {
  return (
    <Stage label="3D plan of the perimeter. The zone buttons below give the same states as text." camera={[0, 11, 12.5]} target={[0, 0, 0.4]} fit={21} full={full} live={zones.some((z) => z.alarm)}>
      <PlanGround />
      {thermal && <Patch points={[scene(50, 43), scene(28, 57), scene(72, 57)]} color={cssColor('--color-warning')} opacity={0.35} y={0.05} />}
      {zones.map(({ zone, color, alarm }) => {
        const [x1, y1, x2, y2] = zone.line
        const [a, b] = [scene(x1, y1), scene(x2, y2)]
        const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        const along = x1 === x2
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]) - 0.15
        const tint = cssColor(color)
        const h = selected === zone.id ? 0.95 : 0.6
        const posts = Math.max(2, Math.round(length / 0.8))
        return (
          <Pick key={zone.id} position={[x, 0, z]} onPick={() => onPick(zone.id)}>
            <Box size={along ? [0.07, h, length] : [length, h, 0.07]} at={[0, h / 2, 0]} color={tint} opacity={0.6} />
            {Array.from({ length: posts }, (_, i) => {
              const at = -length / 2 + (i * length) / (posts - 1)
              return <Box key={i} size={[0.08, h + 0.12, 0.08]} at={along ? [0, h / 2 + 0.06, at] : [at, h / 2 + 0.06, 0]} color={tint} />
            })}
            <Label text={selected === zone.id ? `${zone.id} ${zone.name}` : zone.id} position={[0, h + 0.2, 0]} alert={alarm || selected === zone.id} />
            {alarm && <Pulse at={[0, 0]} radius={0.9} color={cssColor('--color-danger')} />}
            {alarm && <Person at={along ? [0.4, 0, 0] : [0, 0, 0.4]} color={cssColor('--color-danger')} h={0.6} />}
          </Pick>
        )
      })}
    </Stage>
  )
}
