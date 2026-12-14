import { APRON, STANDS, YARD } from '@/domain/gse'
import { Label } from './Label'
import { Block, Box, JetBody, Paint, Pick, usePal, WHITE, YELLOW } from './parts'
import { scene, spot } from './plan'
import { Ground } from './Stage'

/** The example apron: runway, four stands, three remote stands, the helipad, the equipment yard and the road. */
export function Apron() {
  const pal = usePal()
  return (
    <>
      <Ground color={pal.ground} />
      <Block x={-20} y={3} w={140} d={6} h={0.03} color={pal.asphalt} cast={false} />
      {Array.from({ length: 24 }, (_, i) => (
        <Paint key={i} x={-11.5 + i} z={scene(0, 6)[1]} w={0.45} d={0.06} color={WHITE} />
      ))}
      <Block x={APRON.x - 3} y={APRON.y - 2} w={APRON.w + 4} d={APRON.h + 2} h={0.04} color={pal.concrete} cast={false} />
      <Block x={YARD.x} y={YARD.y} w={YARD.w} d={YARD.h} h={0.05} color={pal.taxi} cast={false} />
      <Block x={70} y={4} w={26} d={12} h={0.9} color={pal.building} />
      <Block x={78} y={-20} w={10} d={120} h={0.03} color={pal.asphalt} cast={false} />
      {Array.from({ length: 12 }, (_, i) => (
        <Paint key={i} x={scene(83, 0)[0]} z={-5.5 + i} w={0.05} d={0.5} color={WHITE} />
      ))}
      {Object.entries(STANDS).map(([name, p]) => {
        const [x, z] = scene(p.x, p.y)
        return (
          <group key={name} position={[x, 0.06, z]}>
            <Paint x={0} z={0} w={0.04} d={1.1} color={YELLOW} y={0} />
            <Paint x={0} z={-0.55} w={0.7} d={0.04} color={YELLOW} y={0} />
          </group>
        )
      })}
      <Label text="Equipment yard" position={spot(YARD.x + YARD.w - 8, YARD.y + YARD.h - 1, 0.1)} />
      <Label text="Utility" position={spot(83, 10, 1)} />
      <Label text="Landside road" position={spot(84, 46, 0.2)} />
    </>
  )
}
/** An aircraft on its stand, nose to the equipment yard. */
export function ParkedJet({ stand, name, selected, onPick }: { stand: string; name: string; selected?: boolean; onPick?: () => void }) {
  const p = STANDS[stand]
  if (!p) return null
  const [x, z] = scene(p.x, p.y)
  return (
    <Pick position={[x, 0, z]} onPick={onPick}>
      <group position={[0, 0.24, 0]} rotation={[0, -Math.PI / 2, 0]} scale={0.85}>
        {stand === 'Helipad' ? <Helicopter /> : <JetBody />}
      </group>
      <Label text={name} position={[0, 0.6, 0]} alert={selected} />
    </Pick>
  )
}

function Helicopter() {
  return (
    <>
      <mesh scale={[1.5, 1, 1]} castShadow>
        <sphereGeometry args={[0.18, 18, 14]} />
        <meshStandardMaterial color={WHITE} roughness={0.35} />
      </mesh>
      <Box size={[0.7, 0.05, 0.05]} at={[-0.5, 0.04, 0]} color={WHITE} />
      <Box size={[0.05, 0.2, 0.02]} at={[-0.84, 0.1, 0]} color="#c9141b" />
      <Box size={[1.3, 0.01, 0.07]} at={[0, 0.24, 0]} color="#2b2d31" />
      <Box size={[0.07, 0.01, 1.3]} at={[0, 0.24, 0]} color="#2b2d31" />
      {[-0.13, 0.13].map((z) => (
        <Box key={z} size={[0.6, 0.02, 0.02]} at={[0, -0.2, z]} color="#2b2d31" />
      ))}
    </>
  )
}
