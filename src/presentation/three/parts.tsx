import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import { Shape, type Group, type Mesh, type MeshStandardMaterial } from 'three'
import { useTheme } from '../hooks/useTheme'
import { prefersReducedMotion } from '../ui/animate'
import { cssColor } from './cssColor'
import { Label } from './Label'
import { SCALE, scene } from './plan'

/** Parts that every 3D scene shares. Sizes are scene units. */
export type Vec3 = [number, number, number]

/** Scene materials that have no theme token: asphalt, concrete, glass, sea. Status colours always come from tokens. */
export const PALETTE = {
  light: { sky: '#dde5ee', ground: '#cfd6cc', asphalt: '#4a4e55', taxi: '#5c6068', concrete: '#e3e2de', glass: '#9cc3e6', sea: '#6f9fcf', wall: '#b9b6ae', building: '#f4f3f1', panel: '#1f3354' },
  dark: { sky: '#0b1016', ground: '#1a2019', asphalt: '#22252a', taxi: '#2c3036', concrete: '#3a3b3e', glass: '#3f6f9a', sea: '#16304d', wall: '#4a4945', building: '#55575c', panel: '#1b2c48' },
}
export type Pal = (typeof PALETTE)['light']

export const YELLOW = '#e8b923'
export const WHITE = '#f6f6f4'

/** Scene colours of the current theme. */
export function usePal(): Pal {
  const [theme] = useTheme()
  return PALETTE[theme]
}

export function Box({ size, at, color, opacity, emissive, cast = true }: { size: Vec3; at: Vec3; color: string; opacity?: number; emissive?: string; cast?: boolean }) {
  return (
    <mesh position={at} castShadow={cast} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.75} transparent={opacity !== undefined} opacity={opacity ?? 1} emissive={emissive ?? '#000000'} emissiveIntensity={emissive ? 0.6 : 0} />
    </mesh>
  )
}

/** Flat paint on the ground (markings, slot fills). */
export function Paint({ x, z, w, d, color, y = 0.035, opacity = 1 }: { x: number; z: number; w: number; d: number; color: string; y?: number; opacity?: number }) {
  return (
    <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial color={color} transparent={opacity < 1} opacity={opacity} roughness={0.9} />
    </mesh>
  )
}

/** Red or amber ring that breathes under anything in alert. */
export function Pulse({ at, radius, color }: { at: [number, number]; radius: number; color: string }) {
  const mesh = useRef<Mesh>(null)
  useFrame(({ clock }) => {
    const m = mesh.current
    if (!m) return
    const t = prefersReducedMotion() ? 0.5 : (clock.elapsedTime % 1.6) / 1.6
    m.scale.setScalar(1 + t * 0.8)
    ;(m.material as MeshStandardMaterial).opacity = 0.75 * (1 - t)
  })
  return (
    <mesh ref={mesh} position={[at[0], 0.06, at[1]]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radius * 0.82, radius, 48]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.8} transparent opacity={0.6} depthWrite={false} />
    </mesh>
  )
}

export function Wheels({ len, wid }: { len: number; wid: number }) {
  return (
    <>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[(sx * len) / 2.8, 0.06, (sz * wid) / 2]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 0.05, 12]} />
            <meshStandardMaterial color="#1a1a1a" />
          </mesh>
        )),
      )}
    </>
  )
}

/** Generic business jet, nose along +x: fuselage, wings, tail and engines. */
export function JetBody() {
  return (
    <>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <capsuleGeometry args={[0.1, 1.05, 6, 16]} />
        <meshStandardMaterial color={WHITE} roughness={0.35} metalness={0.2} />
      </mesh>
      <Box size={[0.28, 0.02, 1.15]} at={[0.02, -0.02, 0]} color={WHITE} />
      <Box size={[0.18, 0.02, 0.42]} at={[-0.58, 0.18, 0]} color={WHITE} />
      <mesh position={[-0.55, 0.12, 0]} rotation={[0, 0, -0.5]} castShadow>
        <boxGeometry args={[0.22, 0.24, 0.02]} />
        <meshStandardMaterial color={cssColor('--color-accent')} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[-0.38, 0.06, s * 0.17]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.045, 0.05, 0.24, 12]} />
          <meshStandardMaterial color="#3b3d42" metalness={0.5} />
        </mesh>
      ))}
      <Box size={[0.5, 0.03, 0.01]} at={[0.15, 0.04, 0.1]} color="#1b2c48" />
      <Box size={[0.5, 0.03, 0.01]} at={[0.15, 0.04, -0.1]} color="#1b2c48" />
    </>
  )
}

/** Plain figure without a face. The feet stand on y = 0. */
export function Person({ at, color, h = 0.36 }: { at: Vec3; color: string; h?: number }) {
  return (
    <group position={at} scale={h / 0.36}>
      <mesh position={[0, 0.13, 0]} castShadow>
        <capsuleGeometry args={[0.055, 0.15, 4, 10]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.31, 0]} castShadow>
        <sphereGeometry args={[0.05, 14, 12]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
    </group>
  )
}

/** Passenger car or van, nose along +x, 1 unit long at scale 1. */
export function CarBody({ color }: { color: string }) {
  return (
    <>
      <Box size={[1, 0.22, 0.44]} at={[0, 0.2, 0]} color={color} />
      <Box size={[0.56, 0.17, 0.4]} at={[-0.04, 0.39, 0]} color="#1f2a38" />
      <Box size={[0.5, 0.03, 0.4]} at={[-0.04, 0.48, 0]} color={color} />
      <Wheels len={1} wid={0.42} />
    </>
  )
}

/** A box given in plan units, standing on the ground. `h` is in scene units. */
export function Block({ x, y, w, d, h, color, opacity, base = 0, cast }: { x: number; y: number; w: number; d: number; h: number; color: string; opacity?: number; base?: number; cast?: boolean }) {
  const [cx, cz] = scene(x + w / 2, y + d / 2)
  return <Box size={[w / SCALE, h, d / SCALE]} at={[cx, base + h / 2, cz]} color={color} opacity={opacity} cast={cast} />
}

/** A flat shape on the ground. The points are scene units east and south. */
export function Patch({ points, color, y = 0.04, opacity = 1 }: { points: readonly (readonly [number, number])[]; color: string; y?: number; opacity?: number }) {
  const key = points.join(' ')
  const shape = useMemo(() => {
    const s = new Shape()
    key.split(' ').forEach((pair, i) => {
      const [px = 0, pz = 0] = pair.split(',').map(Number)
      if (i) s.lineTo(px, -pz)
      else s.moveTo(px, -pz)
    })
    return s
  }, [key])
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]}>
      <shapeGeometry args={[shape]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} side={2} />
    </mesh>
  )
}

/** The edges of a box, as thick lines. Detections and selections use it. */
export function Frame({ at, size, color, width = 2.5 }: { at: Vec3; size: Vec3; color: string; width?: number }) {
  const points = useMemo(() => {
    const [a, b, c] = size.map((n) => n / 2) as Vec3
    const ends: Vec3[] = []
    for (const s of [-1, 1]) for (const t of [-1, 1]) ends.push([-a, s * b, t * c], [a, s * b, t * c], [s * a, -b, t * c], [s * a, b, t * c], [s * a, t * b, -c], [s * a, t * b, c])
    return ends
  }, [size])
  return <Line segments points={points} position={at} color={color} lineWidth={width} />
}

/** Makes its children clickable. Without `onPick` it only groups them. */
export function Pick({ onPick, children, ...place }: { onPick?: () => void; children: ReactNode; position?: Vec3; rotation?: Vec3; scale?: number }) {
  // A click can open another page while the pointer is still over the object.
  useEffect(() => () => void (document.body.style.cursor = ''), [])
  if (!onPick) return <group {...place}>{children}</group>
  const cursor = (value: string) => () => (document.body.style.cursor = value)
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onPick()
  }
  return (
    <group {...place} onClick={click} onPointerOver={cursor('pointer')} onPointerOut={cursor('')}>
      {children}
    </group>
  )
}

/** Map pin: a ball on a stem with its name above. */
export function Pin({ at, color, text, selected, onPick, size = 1 }: { at: Vec3; color: string; text?: string; selected?: boolean; onPick?: () => void; size?: number }) {
  const stem = 0.7 * size
  return (
    <Pick position={at} onPick={onPick}>
      <mesh position={[0, stem / 2, 0]}>
        <cylinderGeometry args={[0.025 * size, 0.025 * size, stem, 8]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, stem, 0]} castShadow>
        <sphereGeometry args={[(selected ? 0.22 : 0.16) * size, 20, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} roughness={0.4} />
      </mesh>
      {text && <Label text={text} position={[0, stem + 0.26 * size, 0]} alert={selected} />}
    </Pick>
  )
}

/** A route on the ground: the part behind is solid, the dashes ahead flow to the end. */
export function Trail({ done, ahead, color, behind = color, width = 4 }: { done: readonly Vec3[]; ahead: readonly Vec3[]; color: string; behind?: string; width?: number }) {
  const line = useRef<ComponentRef<typeof Line>>(null)
  useFrame((_, dt) => {
    if (line.current && !prefersReducedMotion()) line.current.material.dashOffset -= dt * 0.5
  })
  return (
    <>
      {ahead.length > 1 && <Line ref={line} points={ahead} color={color} lineWidth={width} dashed dashSize={0.28} gapSize={0.2} />}
      {done.length > 1 && <Line points={done} color={behind} lineWidth={width} />}
    </>
  )
}

/** Glides to each new place and turns its nose (+x) to the heading. */
export function Mover({ to, heading, children }: { to: Vec3; heading: number; children: ReactNode }) {
  const group = useRef<Group>(null)
  const [start] = useState({ to, heading })
  useFrame((_, dt) => {
    const g = group.current
    if (!g) return
    const k = prefersReducedMotion() ? 1 : 1 - Math.exp(-dt * 3)
    g.position.set(g.position.x + (to[0] - g.position.x) * k, g.position.y + (to[1] - g.position.y) * k, g.position.z + (to[2] - g.position.z) * k)
    const turn = heading - g.rotation.y
    g.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * k
  })
  return (
    <group ref={group} position={start.to} rotation={[0, start.heading, 0]}>
      {children}
    </group>
  )
}

/** The turn around the vertical axis that points +x from `a` to `b`. */
export const headingOf = (a: Vec3, b: Vec3) => -Math.atan2(b[2] - a[2], b[0] - a[0])
