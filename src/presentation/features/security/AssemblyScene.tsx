import type { Emergency } from '@/domain/avsecModel'
import { ASSEMBLY_POINTS } from '@/domain/seedAvsec'
import { cssColor } from '../../three/cssColor'
import { Person, Pin } from '../../three/parts'
import { scene } from '../../three/plan'
import { Stage } from '../../three/Stage'
import { PlanGround } from './PlanGround'

/** One figure for every two people, so a crowd of fifty still fits its point. */
const PER_FIGURE = 2

/** The assembly points with the people counted there. Grey figures are still missing. */
export default function AssemblyScene({ headcount, full }: { headcount: Emergency['headcount']; full: boolean }) {
  const [here, missing] = [cssColor('--color-success'), cssColor('--color-subtle')]
  return (
    <Stage label={`3D plan with the assembly points. ${headcount.map((p) => `${p.pointId}: ${p.counted ?? 0} of ${p.expected}`).join('. ')}`} camera={[0, 10.5, 12]} target={[0, 0, 0.2]} fit={20.5} full={full}>
      <PlanGround />
      {ASSEMBLY_POINTS.map((point) => {
        const used = headcount.find((p) => p.pointId === point.id)
        const counted = used?.counted ?? 0
        const [x, z] = scene(point.x, point.y)
        const color = used ? cssColor(counted >= used.expected ? '--color-success' : '--color-warning') : missing
        return (
          <group key={point.id}>
            <Pin at={[x, 0, z]} color={color} text={used ? `${point.id}: ${counted}/${used.expected}` : point.id} size={1.3} />
            {used &&
              Array.from({ length: Math.ceil(used.expected / PER_FIGURE) }, (_, i) => {
                const ring = 1 + Math.floor(i / 10)
                const angle = (i * Math.PI * 2) / 10 + ring * 0.3
                return <Person key={i} at={[x + Math.cos(angle) * (0.18 + ring * 0.2), 0.05, z + Math.sin(angle) * (0.18 + ring * 0.2)]} color={i * PER_FIGURE < counted ? here : missing} h={0.34} />
              })}
          </group>
        )
      })}
    </Stage>
  )
}
