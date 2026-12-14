import type { FodKind } from '@/domain/airsideRules'
import { Box } from '../../three/parts'

const STEEL = '#8b9097'

/** The object on the runway, about 1 unit wide. */
export function FodShape({ kind }: { kind: FodKind }) {
  switch (kind) {
    case 'bolt':
      return (
        <group rotation={[0, 0.5, Math.PI / 2]}>
          <mesh position={[0, 0.45, 0]} castShadow>
            <cylinderGeometry args={[0.3, 0.3, 0.22, 6]} />
            <meshStandardMaterial color={STEEL} metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, -0.1, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.14, 0.95, 18]} />
            <meshStandardMaterial color={STEEL} metalness={0.7} roughness={0.35} />
          </mesh>
          {Array.from({ length: 7 }, (_, i) => (
            <mesh key={i} position={[0, -0.52 + i * 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.145, 0.018, 8, 20]} />
              <meshStandardMaterial color="#5b6068" metalness={0.7} roughness={0.4} />
            </mesh>
          ))}
        </group>
      )
    case 'tyre':
      return (
        <group rotation={[-Math.PI / 2, 0, 0]}>
          <mesh castShadow>
            <torusGeometry args={[0.6, 0.18, 10, 28, 2.1]} />
            <meshStandardMaterial color="#1e1f22" roughness={0.95} />
          </mesh>
        </group>
      )
    case 'plastic':
      return (
        <mesh scale={[0.7, 0.16, 0.5]} rotation={[0.1, 0.4, 0.1]} castShadow>
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color="#dfe9f2" transparent opacity={0.75} roughness={0.25} flatShading />
        </mesh>
      )
    case 'stone':
      return (
        <mesh scale={[0.6, 0.4, 0.5]} rotation={[0.2, 0.6, 0]} castShadow>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#8d867b" roughness={1} flatShading />
        </mesh>
      )
    case 'tool':
      return (
        <group rotation={[0, 0.6, 0]}>
          <Box size={[1, 0.08, 0.16]} at={[0, 0, 0]} color={STEEL} />
          <Box size={[0.26, 0.1, 0.12]} at={[0.58, 0, 0.14]} color={STEEL} />
          <Box size={[0.26, 0.1, 0.12]} at={[0.58, 0, -0.14]} color={STEEL} />
        </group>
      )
  }
}
