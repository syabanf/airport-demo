import { Line } from '@react-three/drei'
import type { UnitFix } from '@/domain/gse'
import type { Asset } from '@/domain/model'
import { Apron, ParkedJet } from '../../three/Apron'
import { cssColor } from '../../three/cssColor'
import { Label } from '../../three/Label'
import { Frame, Pick, Pulse } from '../../three/parts'
import { spot } from '../../three/plan'
import { Stage } from '../../three/Stage'
import { GseBody } from '../../three/Things'
import { GEOFENCE, unitColor } from './gsePlan'

interface GseSceneProps {
  placed: readonly { unit: Asset; fix: UnitFix }[]
  planes: readonly { stand: string; name: string }[]
  selected?: string
  full: boolean
  onPick: (id: string) => void
}
/** Lines sit this far above the concrete. */
const LINE = 0.07

export default function GseScene({ placed, planes, selected, full, onPick }: GseSceneProps) {
  const { x, y, w, h } = GEOFENCE
  return (
    <Stage label={`3D apron with ${placed.length} units of ground equipment`} camera={[-1.2, 11, 11.5]} target={[-0.6, 0, 0.6]} fit={24} full={full} live>
      <Apron />
      <Line points={[spot(x, y, LINE), spot(x + w, y, LINE), spot(x + w, y + h, LINE), spot(x, y + h, LINE), spot(x, y, LINE)]} color={cssColor('--color-info')} lineWidth={2.5} dashed dashSize={0.25} gapSize={0.15} />
      {planes.map((p) => (
        <ParkedJet key={p.stand} {...p} />
      ))}
      {placed.map(({ unit, fix }) => {
        const color = cssColor(unitColor(unit, fix.zone === 'outside'))
        const at = spot(fix.pos.x, fix.pos.y, 0.05)
        const from = fix.trail.at(-2) ?? fix.pos
        const moved = from.x !== fix.pos.x || from.y !== fix.pos.y
        const name = unit.id.replace('AST-', '')
        return (
          <group key={unit.id}>
            {fix.trail.length > 1 && <Line points={fix.trail.map((p) => spot(p.x, p.y, 0.08))} color={cssColor('--color-info')} lineWidth={2} dashed dashSize={0.12} gapSize={0.1} />}
            <Pick position={at} onPick={() => onPick(unit.id)}>
              <group rotation={[0, moved ? -Math.atan2(fix.pos.y - from.y, fix.pos.x - from.x) : 0, 0]}>
                <GseBody name={name} len={0.75} wid={0.42} tint={color} />
              </group>
              {selected === unit.id && <Frame at={[0, 0.3, 0]} size={[1, 0.7, 0.7]} color={cssColor('--color-accent')} />}
              <Label text={selected === unit.id && !fix.live ? `${name} · last known` : name} position={[0, 0.62, 0]} alert={selected === unit.id} px={18} />
            </Pick>
            {fix.zone === 'outside' && <Pulse at={[at[0], at[2]]} radius={0.6} color={cssColor('--color-danger')} />}
          </group>
        )
      })}
    </Stage>
  )
}
