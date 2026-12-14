import type { Detection, DetectionKind } from '@/domain/avsecModel'
import { cssColor } from '../../three/cssColor'
import { Label } from '../../three/Label'
import { Box, CarBody, Frame, Paint, Person, usePal, WHITE, type Vec3 } from '../../three/parts'
import { Ground, Stage } from '../../three/Stage'

const TONE = { low: '--color-info', medium: '--color-warning', high: '--color-danger' } as const

/** The camera frame is 100 × 60. The floor starts at row 40 and comes closer further down. */
const UNIT = 12
const spot = ({ x, y, w, h }: Detection['box']) => ({ x: (x + w / 2 - 50) / UNIT, z: (y + h - 50) / 5, w: w / UNIT, h: h / UNIT })

function Entrance() {
  const pal = usePal()
  return (
    <>
      <Box size={[9, 0.04, 5]} at={[0, 0, 0.6]} color={pal.concrete} cast={false} />
      <Box size={[9, 0.18, 1.8]} at={[0, 2.5, -0.9]} color={pal.building} />
      {[-3, -1.3, 0.8, 2.5].map((x) => (
        <group key={x}>
          <Box size={[1.1, 2.4, 0.06]} at={[x, 1.2, -1.6]} color={pal.glass} opacity={0.55} />
          <Box size={[0.08, 2.4, 0.12]} at={[x - 0.6, 1.2, -1.6]} color={pal.wall} />
        </group>
      ))}
      <Box size={[9, 2.6, 0.1]} at={[0, 1.3, -1.75]} color={pal.wall} />
      {[-4, 4].map((x) => (
        <Box key={x} size={[0.18, 2.5, 0.18]} at={[x, 1.25, 0]} color={pal.building} />
      ))}
      <Person at={[2.1, 0, 0.2]} color="#8d939b" h={1.5} />
      <Person at={[3.1, 0, -0.2]} color="#8d939b" h={1.45} />
    </>
  )
}

function BaggageHall() {
  const pal = usePal()
  return (
    <>
      <Box size={[9, 0.04, 5]} at={[0, 0, 0.4]} color={pal.concrete} cast={false} />
      <Box size={[9, 2.8, 0.1]} at={[0, 1.4, -1.9]} color={pal.wall} />
      <Box size={[0.9, 2, 0.08]} at={[3.4, 1, -1.82]} color={pal.taxi} />
      <Box size={[5, 0.4, 1]} at={[-1.2, 0.2, -0.9]} color={pal.taxi} />
      {[-3.7, 1.3].map((x) => (
        <mesh key={x} position={[x, 0.2, -0.9]} castShadow>
          <cylinderGeometry args={[0.5, 0.5, 0.4, 24]} />
          <meshStandardMaterial color={pal.taxi} />
        </mesh>
      ))}
      <Box size={[5, 0.12, 0.3]} at={[-1.2, 0.46, -0.9]} color={pal.building} />
      {([[-2.9, '#3f6f9a'], [-1.5, '#8a5a44'], [-0.1, '#4a4e55']] as const).map(([x, color]) => (
        <Box key={x} size={[0.62, 0.42, 0.34]} at={[x, 0.62, -0.72]} color={color} />
      ))}
      <Paint x={1.9} z={0.4} w={0.08} d={4.6} color={cssColor('--color-warning')} y={0.04} />
      <Label text="Staff only" position={[3.4, 2.1, -1.7]} px={17} />
    </>
  )
}

function Gate() {
  const pal = usePal()
  return (
    <>
      <Ground color={pal.ground} />
      <Box size={[30, 0.03, 3.4]} at={[0, 0, 0.8]} color={pal.asphalt} cast={false} />
      {Array.from({ length: 12 }, (_, i) => (
        <Paint key={i} x={-6 + i * 1.1} z={0.8} w={0.5} d={0.07} color={WHITE} />
      ))}
      <Box size={[0.4, 1, 0.4]} at={[-1.4, 0.5, -1.1]} color={pal.building} />
      <group position={[-1.2, 0.95, -0.8]} rotation={[0, -0.5, 0.1]}>
        {Array.from({ length: 7 }, (_, i) => (
          <Box key={i} size={[0.5, 0.09, 0.09]} at={[0.25 + i * 0.5, 0, 0]} color={i % 2 ? WHITE : cssColor('--color-accent')} />
        ))}
      </group>
      {([[-3.1, 1.2, '#c8ccd2'], [3.4, 1.5, '#3c4048']] as const).map(([x, z, color]) => (
        <group key={x} position={[x, 0, z]} scale={1.8}>
          <CarBody color={color} />
        </group>
      ))}
    </>
  )
}

function Coast() {
  const pal = usePal()
  return (
    <>
      <Ground color={pal.sea} />
      <Box size={[40, 0.06, 6]} at={[0, 0, 1.6]} color="#d9caa3" cast={false} />
      {Array.from({ length: 11 }, (_, i) => (
        <Box key={i} size={[0.07, 1.5, 0.07]} at={[-5 + i, 0.75, -0.6]} color={pal.taxi} />
      ))}
      {[0.4, 0.8, 1.2].map((y) => (
        <Box key={y} size={[10, 0.03, 0.03]} at={[0, y, -0.6]} color={pal.taxi} />
      ))}
    </>
  )
}
const SETS: Record<string, () => React.JSX.Element> = { 'Terminal entrance': Entrance, 'Baggage hall': BaggageHall, 'Car park gate': Gate, 'Coastal fence': Coast }

const WARM = '#e39a3c'

/** Seven figures side by side and a step apart stand for a crowd. */
const CROWD: readonly Vec3[] = [[-0.42, 0, -0.3], [-0.28, 0, 0.2], [-0.12, 0, -0.1], [0, 0, 0.35], [0.14, 0, -0.35], [0.28, 0, 0.1], [0.42, 0, -0.15]]
function Subject({ kind, w, h }: { kind: DetectionKind; w: number; h: number }) {
  if (kind === 'Unattended bag')
    return (
      <>
        <Box size={[w * 0.6, h * 0.55, w * 0.35]} at={[0, h * 0.28, 0]} color={WARM} />
        <Box size={[w * 0.25, h * 0.2, 0.05]} at={[0, h * 0.62, 0]} color="#2b2d31" />
      </>
    )
  if (kind === 'Crowd density') return CROWD.map(([x, , z]) => <Person key={x} at={[x * w, 0, z]} color={WARM} h={h * 0.75} />)
  return <Person at={[0, 0, 0]} color={WARM} h={h * 0.9} />
}

/** What one camera sees, built as a small set. Figures carry no face. */
export default function CameraSet({ location, detections, label, still, full = false }: { location: string; detections: readonly Detection[]; label: string; still?: boolean; full?: boolean }) {
  const Set = SETS[location]
  return (
    <Stage label={label} camera={[0.6, 2.9, 6.6]} target={[0, 0.95, 0]} still={still} full={full}>
      {Set && <Set />}
      {detections.map((d) => {
        const { x, z, w, h } = spot(d.box)
        const deep = d.kind === 'Crowd density' ? 1.2 : Math.max(0.5, w * 0.7)
        return (
          <group key={d.id} position={[x, 0.03, z]}>
            <Subject kind={d.kind} w={w} h={h} />
            <Frame at={[0, h / 2, 0]} size={[w, h, deep]} color={cssColor(TONE[d.severity])} width={3} />
            <Label text={`${d.kind} ${d.confidence}%`} position={[0, h + 0.1, 0]} alert={d.severity === 'high'} px={still ? 17 : 22} />
          </group>
        )
      })}
    </Stage>
  )
}
