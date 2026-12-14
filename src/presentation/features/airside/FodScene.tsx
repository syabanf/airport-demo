import { FOD_KINDS, type Finding } from '@/domain/airsideRules'
import { cssColor } from '../../three/cssColor'
import { Label } from '../../three/Label'
import { Frame, Paint, usePal, WHITE } from '../../three/parts'
import { Ground, Stage } from '../../three/Stage'
import { FodShape } from './FodShape'

/** Close-up of one object on the asphalt, inside the box of the radar. */
export default function FodScene({ finding, full }: { finding: Finding; full: boolean }) {
  const pal = usePal()
  return (
    <Stage label={`3D close-up of the object: ${FOD_KINDS[finding.kind]}, ${finding.sizeCm} cm`} camera={[1.6, 1.9, 2.6]} full={full} spin>
      <Ground color={pal.asphalt} />
      <Paint x={1.5} z={0} w={0.25} d={30} color={WHITE} y={0} />
      <group position={[0, 0.2, 0]}>
        <FodShape kind={finding.kind} />
      </group>
      <Frame at={[0, 0.28, 0]} size={[1.7, 0.7, 1.3]} color={cssColor('--color-accent')} />
      <Label text={`${finding.sizeCm} cm, ${Math.round(finding.confidence * 100)}%`} position={[0, 0.75, 0]} alert />
    </Stage>
  )
}
