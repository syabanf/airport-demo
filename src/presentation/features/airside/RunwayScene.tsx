import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'
import { FOD_KINDS, RUNWAY, type Finding, type Sighting } from '@/domain/airsideRules'
import { cssColor } from '../../three/cssColor'
import { Label } from '../../three/Label'
import { Box, Paint, Patch, Pick, Pin, Pulse, usePal, WHITE, YELLOW } from '../../three/parts'
import { Ground, Stage } from '../../three/Stage'
import { prefersReducedMotion } from '../../ui/animate'
import { FodShape } from './FodShape'
import { mapX, mapY, placeSightings, type RunwayMapProps } from './runwayPlan'

/** The drawing is 1000 × 260. The scene is 20 wide. */
const put = (x: number, y: number): [number, number] => [(x - 500) / 50, (y - 130) / 50]
const FINDING: Partial<Record<Finding['status'], string>> = { New: '--color-accent', Dispatched: '--color-warning', Removed: '--color-info' }
const RISK: Record<Sighting['risk'], string> = { High: '--color-accent', Medium: '--color-warning', Low: '--color-info' }
const FLOCK = 7

/** Birds that circle over their zone. Seven at most stand for the whole flock. */
function Flock({ count, color }: { count: number; color: string }) {
  const group = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!group.current || prefersReducedMotion()) return
    group.current.rotation.y = clock.elapsedTime * 0.5
    group.current.children.forEach((bird, i) => {
      const flap = Math.sin(clock.elapsedTime * 7 + i) * 0.5
      bird.children.forEach((wing, side) => (wing.rotation.x = side ? flap : -flap))
    })
  })
  return (
    <group ref={group} scale={1.5}>
      {Array.from({ length: Math.min(FLOCK, count) }, (_, i) => {
        const a = (i / Math.min(FLOCK, count)) * Math.PI * 2
        return (
          <group key={i} position={[Math.cos(a) * 0.45, 0.5 + (i % 3) * 0.1, Math.sin(a) * 0.45]} rotation={[0, -a, 0]}>
            {[-1, 1].map((side) => (
              <group key={side}>
                <Box size={[0.07, 0.015, 0.16]} at={[0, 0, side * 0.08]} color={color} />
              </group>
            ))}
          </group>
        )
      })}
    </group>
  )
}

export default function RunwayScene({ findings, sightings, held, selected, full, onPick }: RunwayMapProps & { full: boolean }) {
  const pal = usePal()
  const [, strip] = put(0, 116)
  return (
    <Stage label={`3D view of ${RUNWAY.name}, ${RUNWAY.lengthM} m long, ${held ? 'on hold' : 'open'}. The sea lies behind it, the apron in front.`} camera={[0, 7.6, 10.5]} target={[0, 0, 0.1]} fit={20} full={full} live>
      <Ground color={pal.ground} />
      <Patch points={[[-60, -60], [60, -60], [60, -1.9], [-60, -1.9]]} color={pal.sea} y={0.01} />
      <Box size={[60, 0.22, 0.16]} at={[0, 0.11, -1.85]} color={pal.wall} />
      <Box size={[17.6, 0.04, 1.6]} at={[0, 0.02, strip]} color={pal.asphalt} cast={false} />
      {Array.from({ length: 17 }, (_, i) => (
        <Paint key={i} x={-7 + i * 0.875} z={strip} w={0.5} d={0.05} color={WHITE} y={0.05} />
      ))}
      {[-1, 1].flatMap((end) => [-0.6, -0.36, -0.12, 0.12, 0.36, 0.6].map((dz) => <Paint key={`${end}${dz}`} x={end * 8.4} z={strip + dz} w={0.5} d={0.1} color={WHITE} y={0.05} />))}
      {held && [-0.86, 0.86].map((dz) => <Box key={dz} size={[17.8, 0.12, 0.08]} at={[0, 0.08, strip + dz]} color={cssColor('--color-danger')} />)}
      {[-6, 6].map((x) => (
        <Box key={x} size={[0.5, 0.03, 1]} at={[x, 0.015, 0.98]} color={pal.taxi} cast={false} />
      ))}
      <Box size={[12.5, 0.03, 0.4]} at={[0, 0.015, 1.3]} color={pal.taxi} cast={false} />
      <Paint x={0} z={1.3} w={12.4} d={0.03} color={YELLOW} y={0.04} />
      <Box size={[6, 0.04, 1.1]} at={[-1, 0.02, 1.95]} color={pal.concrete} cast={false} />
      {([['Sea side', put(90, 20)], ['10', put(115, 116)], ['28', put(885, 116)], ['Apron', put(330, 240)]] as const).map(([text, [x, z]]) => (
        <Label key={text} text={text} position={[x, 0.08, z]} px={17} />
      ))}
      {findings.map((f) => {
        const [x, z] = put(mapX(f.distanceM), mapY(f.offsetM))
        const color = cssColor(FINDING[f.status] ?? '--color-subtle')
        return (
          <Pick key={f.id} position={[x, 0.05, z]} onPick={() => onPick(f.id)}>
            <group scale={0.2} position={[0, 0.08, 0]}>
              <FodShape kind={f.kind} />
            </group>
            <Pin at={[0, 0.1, 0]} color={color} text={`${f.id} ${FOD_KINDS[f.kind]}`} selected={f.id === selected} />
            <Pulse at={[0, 0]} radius={0.35} color={color} />
          </Pick>
        )
      })}
      {placeSightings(sightings).map(({ x, left, top }) => {
        const [sx, sz] = put(left, top)
        return (
          <Pick key={x.id} position={[sx, 0, sz]} onPick={() => onPick(x.id)}>
            <Flock count={x.count} color={cssColor(RISK[x.risk])} />
            <Label text={`${x.count} ${x.species}`} position={[0, 1.2, 0]} alert={x.id === selected} />
          </Pick>
        )
      })}
    </Stage>
  )
}
