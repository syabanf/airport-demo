import type { ReactNode } from 'react'
import { flagged, type BagItem, type ScreenedBag } from '@/domain/avsecModel'
import { cssColor } from '../../three/cssColor'
import { Label } from '../../three/Label'
import { Frame, type Vec3 } from '../../three/parts'
import { Stage } from '../../three/Stage'

/** X-ray colours: orange organic, blue metal, green mixed. Nothing hides what lies behind it. */
const TINT = { organic: '--color-warning', metal: '--color-info-text', mixed: '--color-success' } as const
function Glass({ tint, opacity = 0.5 }: { tint: keyof typeof TINT; opacity?: number }) {
  const color = cssColor(TINT[tint])
  return <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} transparent opacity={opacity} depthWrite={false} side={2} />
}
function Slab({ size, at = [0, 0, 0], tint, opacity, turn = 0 }: { size: Vec3; at?: Vec3; tint: keyof typeof TINT; opacity?: number; turn?: number }) {
  return (
    <mesh position={at} rotation={[0, 0, turn]}>
      <boxGeometry args={size} />
      <Glass tint={tint} opacity={opacity} />
    </mesh>
  )
}
function Ring({ at, r, tube }: { at: Vec3; r: number; tube: number }) {
  return (
    <mesh position={at}>
      <torusGeometry args={[r, tube, 12, 28]} />
      <Glass tint="metal" opacity={0.9} />
    </mesh>
  )
}

/** Each item fills a box of 1 × 1, so the bag can stretch it to its size. Depth is in the same unit. */
const ITEMS: Record<BagItem['shape'], ReactNode> = {
  laptop: (
    <>
      <Slab size={[1, 1, 0.12]} tint="mixed" opacity={0.35} />
      <Slab size={[0.86, 0.5, 0.06]} at={[0, 0.2, 0.05]} tint="mixed" />
      <Slab size={[0.32, 0.22, 0.1]} at={[-0.28, -0.3, 0]} tint="metal" opacity={0.75} />
      <Slab size={[0.34, 0.22, 0.1]} at={[0.22, -0.3, 0]} tint="metal" opacity={0.6} />
    </>
  ),
  clothes: (
    <mesh scale={[0.52, 0.5, 0.3]}>
      <icosahedronGeometry args={[1, 2]} />
      <Glass tint="organic" opacity={0.25} />
    </mesh>
  ),
  phone: (
    <>
      <Slab size={[1, 1, 0.14]} tint="mixed" />
      <Slab size={[0.55, 0.5, 0.1]} at={[0, -0.1, 0]} tint="metal" opacity={0.8} />
    </>
  ),
  bottle: (
    <>
      <mesh position={[0, -0.16, 0]}>
        <cylinderGeometry args={[0.46, 0.46, 0.66, 24]} />
        <Glass tint="organic" opacity={0.6} />
      </mesh>
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.18, 0.46, 0.16, 24]} />
        <Glass tint="organic" opacity={0.6} />
      </mesh>
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.18, 0.18, 0.18, 20]} />
        <Glass tint="organic" opacity={0.9} />
      </mesh>
    </>
  ),
  keys: (
    <>
      <Ring at={[-0.24, 0, 0]} r={0.22} tube={0.045} />
      <Slab size={[0.56, 0.1, 0.06]} at={[0.24, 0.13, 0]} turn={0.4} tint="metal" opacity={0.9} />
      <Slab size={[0.56, 0.1, 0.06]} at={[0.24, -0.13, 0.05]} turn={-0.4} tint="metal" opacity={0.9} />
    </>
  ),
  scissors: (
    <>
      <Ring at={[-0.34, 0.24, 0]} r={0.13} tube={0.035} />
      <Ring at={[-0.34, -0.24, 0.05]} r={0.13} tube={0.035} />
      <Slab size={[0.84, 0.08, 0.05]} at={[0.12, -0.04, 0]} turn={-0.45} tint="metal" opacity={0.95} />
      <Slab size={[0.84, 0.08, 0.05]} at={[0.12, 0.04, 0.05]} turn={0.45} tint="metal" opacity={0.95} />
    </>
  ),
  book: (
    <>
      <Slab size={[1, 1, 0.3]} tint="organic" opacity={0.4} />
      <Slab size={[0.12, 1, 0.32]} at={[-0.45, 0, 0]} tint="organic" opacity={0.7} />
    </>
  ),
  shoes: [0.2, -0.22].map((y) => (
    <mesh key={y} position={[y / 2, y, y]} rotation={[0, 0, Math.PI / 2]}>
      <capsuleGeometry args={[0.16, 0.45, 6, 16]} />
      <Glass tint="organic" opacity={0.4} />
    </mesh>
  )),
  battery: (
    <>
      <Slab size={[1, 1, 0.35]} tint="metal" opacity={0.25} />
      {[-0.3, 0, 0.3].map((x) => (
        <mesh key={x} position={[x, 0, 0]}>
          <cylinderGeometry args={[0.11, 0.11, 0.74, 16]} />
          <Glass tint="metal" opacity={0.85} />
        </mesh>
      ))}
    </>
  ),
}

/** The frame is 100 × 64, as on the flat picture. */
const UNIT = 12
const DEPTH = 1.5
export default function BagScene({ bag, full }: { bag: ScreenedBag; full: boolean }) {
  const mark = flagged(bag)
  const shell = cssColor('--color-info-text')
  const danger = cssColor('--color-danger')
  return (
    <Stage label={`3D X-ray of ${bag.id}. Inside: ${bag.items.map((i) => i.shape).join(', ')}. ${mark?.flag ? `Marked: ${mark.flag.category} ${mark.flag.confidence}%` : 'Nothing marked'}`} camera={[2.6, 1.8, 7.6]} full={full} spin>
      <mesh position={[0, -0.16, 0]}>
        <boxGeometry args={[80 / UNIT, 52 / UNIT, DEPTH]} />
        <meshStandardMaterial color={shell} transparent opacity={0.09} depthWrite={false} side={2} />
      </mesh>
      <Frame at={[0, -0.16, 0]} size={[80 / UNIT, 52 / UNIT, DEPTH]} color={shell} width={1.5} />
      <mesh position={[0, 2, 0]}>
        <torusGeometry args={[0.6, 0.07, 10, 24, Math.PI]} />
        <meshStandardMaterial color={shell} transparent opacity={0.6} />
      </mesh>
      {bag.items.map((item, n) => {
        const [w, h] = [item.w / UNIT, item.h / UNIT]
        const at: Vec3 = [(item.x + item.w / 2 - 50) / UNIT, (32 - item.y - item.h / 2) / UNIT, ((n % 3) - 1) * 0.4]
        const deep = Math.min(w, h, 1.2)
        return (
          <group key={n} position={at}>
            <group scale={[w, h, deep]}>{ITEMS[item.shape]}</group>
            {item === mark && item.flag && (
              <>
                <Frame at={[0, 0, 0]} size={[w + 0.2, h + 0.2, deep * 0.6 + 0.2]} color={danger} width={3} />
                <Label text={`${item.flag.category} ${item.flag.confidence}%`} position={[0, h / 2 + 0.16, 0]} alert px={24} />
              </>
            )}
          </group>
        )
      })}
    </Stage>
  )
}
