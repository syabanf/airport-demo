import type { StepId, TurnStep } from '@/domain/airsideRules'
import { stepLabel } from '@/domain/airsideRules'
import { cssColor } from '../../three/cssColor'
import { Label } from '../../three/Label'
import { Box, Frame, JetBody, Paint, Person, usePal, Wheels, YELLOW, type Vec3 } from '../../three/parts'
import { Ground, Stage } from '../../three/Stage'
import { GseBody } from '../../three/Things'

const CAB = '#2b2d31'
const DRESS = { white: '#eef0f2', yellow: '#e8b923', green: '#3d7a5a', blue: '#3f6f9a' }

/** A truck with its cab at +x and a body that can stand on a lift. */
function Truck({ color, lift = 0 }: { color: string; lift?: number }) {
  return (
    <>
      <Box size={[1.3, 0.08, 0.5]} at={[0, 0.14, 0]} color={CAB} />
      <Box size={[0.32, 0.36, 0.48]} at={[0.48, 0.34, 0]} color={DRESS.white} />
      {lift > 0 && <Box size={[0.5, lift, 0.1]} at={[-0.15, 0.18 + lift / 2, 0]} color={CAB} />}
      <Box size={[0.86, 0.46, 0.5]} at={[-0.18, 0.42 + lift, 0]} color={color} />
      <Wheels len={1.2} wid={0.48} />
    </>
  )
}
/** Steps up to a door 0.75 above the ground, along -z. */
const Stairs = () => (
  <>
    {Array.from({ length: 7 }, (_, i) => (
      <Box key={i} size={[0.42, 0.05, 0.16]} at={[0, 0.1 + i * 0.1, 0.5 - i * 0.12]} color={DRESS.white} />
    ))}
    {[-0.22, 0.22].map((x) => (
      <mesh key={x} position={[x, 0.58, 0.14]} rotation={[0.7, 0, 0]}>
        <boxGeometry args={[0.03, 0.03, 1]} />
        <meshStandardMaterial color={CAB} />
      </mesh>
    ))}
  </>
)

/** The jet is 4.6 long with its nose at +x. Each step stands where it works, with the box the camera draws around it. */
const SPOTS: Record<StepId, { at: Vec3; turn?: number; size: Vec3; body: React.JSX.Element }> = {
  chocks: { at: [-0.4, 0, 0.75], size: [0.9, 0.35, 0.5], body: <>{[-0.25, 0.25].map((x) => <Box key={x} size={[0.16, 0.14, 0.3]} at={[x, 0.07, 0]} color={DRESS.yellow} />)}</> },
  stairs: { at: [1.35, 0, 1], size: [0.7, 1.1, 1.2], body: <Stairs /> },
  unloading: { at: [-1.75, 0, 1.15], turn: Math.PI / 2, size: [1.4, 0.9, 0.8], body: <group scale={1.5}><GseBody name="BELT" len={0.85} wid={0.4} tint={DRESS.yellow} /></group> },
  cleaning: { at: [0.35, 0, 2.2], size: [1.5, 0.9, 0.7], body: <Truck color={DRESS.blue} /> },
  fueling: { at: [-0.7, 0, 2.5], size: [1.5, 0.9, 0.7], body: <><Truck color={DRESS.green} /><Box size={[0.05, 0.05, 1.3]} at={[-0.3, 0.12, -0.85]} color={CAB} /></> },
  catering: { at: [1.1, 0, -1.35], turn: Math.PI / 2, size: [1.5, 1.25, 0.7], body: <Truck color={DRESS.white} lift={0.4} /> },
  boarding: { at: [1.9, 0, 2.1], size: [1.2, 0.8, 0.9], body: <>{[-0.4, -0.1, 0.2, 0.45].map((x, i) => <Person key={x} at={[x, 0, (i % 2) * 0.22]} color={DRESS.blue} h={0.62} />)}</> },
  pushback: { at: [3.1, 0, 0], size: [1.3, 0.75, 0.9], body: <group rotation={[0, Math.PI, 0]} scale={1.6}><GseBody name="TUG" len={0.7} wid={0.42} tint={DRESS.yellow} /></group> },
}

/** The turnaround on its stand. The newest step the camera saw carries the red box. */
export default function TurnScene({ steps, camera, full }: { steps: readonly TurnStep[]; camera: string; full: boolean }) {
  const pal = usePal()
  const seen = steps.filter((x) => x.detection).toSorted((a, b) => Date.parse(a.detection?.at ?? '') - Date.parse(b.detection?.at ?? ''))
  const latest = seen.at(-1)
  const shown = latest?.id === 'pushback' ? [latest] : seen
  return (
    <Stage label={`3D picture of ${camera}. Detected: ${seen.map((x) => x.label).join(', ') || 'the aircraft only'}.`} camera={[2.6, 3.8, 7]} target={[0.4, 0.5, 0.5]} fit={10} full={full}>
      <Ground color={pal.concrete} />
      <Paint x={0.6} z={0} w={8} d={0.05} color={YELLOW} y={0.01} />
      <Paint x={2.6} z={0} w={0.05} d={1.2} color={YELLOW} y={0.01} />
      <group position={[0, 0.78, 0]} scale={3.6}>
        <JetBody />
      </group>
      {([[1.5, 0], [-0.4, 0.6], [-0.4, -0.6]] as const).map(([x, z]) => (
        <group key={`${x}${z}`}>
          <Box size={[0.06, 0.6, 0.06]} at={[x, 0.4, z]} color={CAB} />
          <mesh position={[x, 0.12, z]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.13, 0.13, 0.14, 18]} />
            <meshStandardMaterial color="#1a1a1a" />
          </mesh>
        </group>
      ))}
      {shown.map((x) => {
        const { at, turn = 0, size, body } = SPOTS[x.id]
        const sideways = turn !== 0
        return (
          <group key={x.id} position={at}>
            <group rotation={[0, turn, 0]}>{body}</group>
            <Frame at={[0, size[1] / 2, 0]} size={sideways ? [size[2], size[1], size[0]] : size} color={cssColor(x === latest ? '--color-accent' : '--color-info-text')} width={x === latest ? 3 : 1.5} />
            <Label text={x === latest ? `${stepLabel(x.id)} ${Math.round((x.detection?.confidence ?? 0) * 100)}%` : stepLabel(x.id)} position={[0, size[1] + 0.08, 0]} alert={x === latest} />
          </group>
        )
      })}
    </Stage>
  )
}
