import type { TwinObject } from '../../business/twinModel'
import { usePal } from '../../three/parts'
import { SCALE } from '../../three/plan'
import { Ground, Stage } from '../../three/Stage'
import { centre, Thing } from '../../three/Things'

/** One object of the digital twin on its own, in the colour of its status. */
export default function AssetScene({ object, full }: { object: TwinObject; full: boolean }) {
  const pal = usePal()
  const [x, , z] = centre(object)
  const size = Math.max(object.w / SCALE, object.d / SCALE, object.h)
  return (
    <Stage label={`3D model of ${object.label}`} camera={[2, 1.8, 3]} target={[0, object.h / 2, 0]} fit={Math.max(1.8, size * 2.6)} full={full} spin live>
      <Ground color={pal.concrete} />
      <group position={[-x, -(object.alt ?? 0), -z]}>
        <Thing o={object} pal={pal} selected={false} readings onSelect={() => undefined} />
      </group>
    </Stage>
  )
}
