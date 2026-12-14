import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'
import { components, RUNWAY } from '@/domain/airsideRules'
import { cssColor } from '../../three/cssColor'
import { Label } from '../../three/Label'
import { Box, JetBody, Paint, usePal, WHITE } from '../../three/parts'
import { Ground, Stage } from '../../three/Stage'
import { prefersReducedMotion } from '../../ui/animate'

const rad = (degrees: number) => (degrees * Math.PI) / 180
/** Arrows start here against the wind and leave at the other side. */
const REACH = 4.2
const ARROWS = [[-2.4, 0.4, 0], [-1.2, 1.1, 2.6], [0, 0.7, 5], [1.2, 1.3, 1.4], [2.4, 0.5, 3.8]] as const

/** Arrows that fly with the wind, faster in stronger wind. North is away from the viewer. */
function Wind({ dir, kt }: { dir: number; kt: number }) {
  const group = useRef<Group>(null)
  const color = cssColor('--color-accent')
  useFrame((_, dt) => {
    if (prefersReducedMotion()) return
    group.current?.children.forEach((arrow) => {
      arrow.position.z += dt * (0.6 + kt * 0.12)
      if (arrow.position.z > REACH) arrow.position.z = -REACH
    })
  })
  return (
    <group ref={group} rotation={[0, -rad(dir), 0]}>
      {ARROWS.map(([x, y, start]) => (
        <group key={x} position={[x, y, start - REACH]}>
          <Box size={[0.06, 0.06, 0.9]} at={[0, 0, 0]} color={color} />
          <mesh position={[0, 0, 0.6]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <coneGeometry args={[0.16, 0.36, 16]} />
            <meshStandardMaterial color={color} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

export default function WindScene({ dir, kt, gust, full }: { dir: number; kt: number; gust: number; full: boolean }) {
  const pal = usePal()
  const { cross } = components(dir, kt)
  return (
    <Stage label={`3D view of the wind from ${dir} degrees at ${kt} knots, gusts ${gust}. Across ${RUNWAY.name}: ${cross} knots.`} camera={[0, 6.2, 7.4]} target={[0, 0.2, 0]} fit={9.6} full={full} live>
      <Ground color={pal.ground} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
        <ringGeometry args={[3.9, 4, 72]} />
        <meshBasicMaterial color={pal.wall} />
      </mesh>
      {(['N', 'E', 'S', 'W'] as const).map((c, i) => (
        <Label key={c} text={c} position={[Math.sin((i * Math.PI) / 2) * 3.7, 0.05, -Math.cos((i * Math.PI) / 2) * 3.7]} />
      ))}
      <group rotation={[0, -rad(RUNWAY.heading), 0]}>
        <Box size={[0.95, 0.04, 6.4]} at={[0, 0.02, 0]} color={pal.asphalt} cast={false} />
        {Array.from({ length: 9 }, (_, i) => (
          <Paint key={i} x={0} z={-2.4 + i * 0.6} w={0.05} d={0.34} color={WHITE} y={0.05} />
        ))}
        <group position={[0, 0.75, 0.6]} rotation={[0, Math.PI / 2, 0]}>
          <JetBody />
        </group>
      </group>
      <Wind dir={dir} kt={kt} />
      <Label text={`${cross} kt across the runway`} position={[0, 1.5, 0]} alert />
    </Stage>
  )
}
