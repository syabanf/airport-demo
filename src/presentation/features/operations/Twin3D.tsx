import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import { Vector3, type Group, type Mesh, type MeshStandardMaterial } from 'three'
import type { DomainEvent } from '@/domain/model'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { useTheme } from '../../hooks/useTheme'
import { cssColor } from '../../three/cssColor'
import { Label } from '../../three/Label'
import { prefersReducedMotion } from '../../ui/animate'
import { ALERT, RUNWAY, SCALE, scene, STATUS_TOKEN, type TwinObject } from './twinModel'

/** Scene materials that have no theme token: asphalt, concrete, glass, sea. Status colours always come from tokens. */
const PALETTE = {
  light: { sky: '#dde5ee', ground: '#cfd6cc', asphalt: '#4a4e55', taxi: '#5c6068', concrete: '#e3e2de', glass: '#9cc3e6', sea: '#6f9fcf', wall: '#b9b6ae', building: '#f4f3f1', panel: '#1f3354' },
  dark: { sky: '#0b1016', ground: '#1a2019', asphalt: '#22252a', taxi: '#2c3036', concrete: '#3a3b3e', glass: '#3f6f9a', sea: '#16304d', wall: '#4a4945', building: '#55575c', panel: '#1b2c48' },
}
type Pal = (typeof PALETTE)['light']

const YELLOW = '#e8b923'
const WHITE = '#f6f6f4'

/** Centre of an object in scene units. Plan sizes divide by SCALE; heights are already scene units. */
function centre(o: TwinObject): [number, number, number] {
  const [x, z] = scene(o.x + o.w / 2, o.y + o.d / 2)
  return [x, (o.alt ?? 0) + o.h / 2, z]
}

function Box({ size, at, color, opacity, emissive, cast = true }: { size: [number, number, number]; at: [number, number, number]; color: string; opacity?: number; emissive?: string; cast?: boolean }) {
  return (
    <mesh position={at} castShadow={cast} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.75} transparent={opacity !== undefined} opacity={opacity ?? 1} emissive={emissive ?? '#000000'} emissiveIntensity={emissive ? 0.6 : 0} />
    </mesh>
  )
}

/** Flat paint on the ground (markings, slot fills). */
function Paint({ x, z, w, d, color, y = 0.035, opacity = 1 }: { x: number; z: number; w: number; d: number; color: string; y?: number; opacity?: number }) {
  return (
    <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial color={color} transparent={opacity < 1} opacity={opacity} roughness={0.9} />
    </mesh>
  )
}

/** Red or amber ring that breathes under anything in alert. */
function Pulse({ at, radius, color }: { at: [number, number]; radius: number; color: string }) {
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

function Runway({ o, pal }: { o: TwinObject; pal: Pal }) {
  const [cx, , cz] = centre(o)
  const len = o.w / SCALE
  const dashes = Array.from({ length: 26 }, (_, i) => -len / 2 + 1 + i * ((len - 2) / 25))
  return (
    <group>
      <Box size={[len, 0.03, o.d / SCALE]} at={[cx, 0.015, cz]} color={pal.asphalt} cast={false} />
      {dashes.map((x) => (
        <Paint key={x} x={cx + x} z={cz} w={0.32} d={0.05} color={WHITE} />
      ))}
      {[-1, 1].map((end) =>
        [-0.32, -0.2, -0.08, 0.08, 0.2, 0.32].map((dz) => <Paint key={`${end}${dz}`} x={cx + end * (len / 2 - 0.35)} z={cz + dz} w={0.45} d={0.06} color={WHITE} />),
      )}
    </group>
  )
}

/** Runway edge lights: the read-only airfield lighting circuit. */
function EdgeLights({ o }: { o: TwinObject }) {
  const len = RUNWAY.w / SCALE
  const [cx, cz] = scene(RUNWAY.x + RUNWAY.w / 2, RUNWAY.y + RUNWAY.d / 2)
  const half = RUNWAY.d / SCALE / 2 + 0.04
  const lit = o.status !== 'Unknown'
  const color = lit ? '#fff1b8' : '#777777'
  return (
    <group>
      {Array.from({ length: 24 }, (_, i) => -len / 2 + 0.2 + i * ((len - 0.4) / 23)).flatMap((x) =>
        [-1, 1].map((side) => (
          <mesh key={`${x}${side}`} position={[cx + x, 0.05, cz + side * half]}>
            <sphereGeometry args={[0.035, 8, 8]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={lit ? 1.4 : 0} />
          </mesh>
        )),
      )}
    </group>
  )
}

function Taxiway({ o, pal }: { o: TwinObject; pal: Pal }) {
  const [cx, , cz] = centre(o)
  const w = o.w / SCALE
  const d = o.d / SCALE
  return (
    <group>
      <Box size={[w, 0.02, d]} at={[cx, 0.01, cz]} color={pal.taxi} cast={false} />
      <Paint x={cx} z={cz} w={w > d ? w : 0.03} d={w > d ? 0.03 : d} color={YELLOW} y={0.025} />
    </group>
  )
}

function Stand({ o }: { o: TwinObject }) {
  const [cx, , cz] = centre(o)
  const w = o.w / SCALE
  const d = o.d / SCALE
  return (
    <group>
      <Paint x={cx} z={cz} w={0.03} d={d} color={YELLOW} y={0.05} />
      {[
        [cx, cz - d / 2, w, 0.03],
        [cx, cz + d / 2, w, 0.03],
        [cx - w / 2, cz, 0.03, d],
        [cx + w / 2, cz, 0.03, d],
      ].map(([x, z, pw, pd], i) => (
        <Paint key={i} x={x as number} z={z as number} w={pw as number} d={pd as number} color={WHITE} y={0.05} opacity={0.7} />
      ))}
      <Label text={`Stand ${o.label}`} position={[cx, 0.35, cz + d / 2 - 0.25]} />
    </group>
  )
}

function Terminal({ o, pal }: { o: TwinObject; pal: Pal }) {
  const [cx, , cz] = centre(o)
  const w = o.w / SCALE
  const d = o.d / SCALE
  return (
    <group>
      <Box size={[w, 0.08, d]} at={[cx, 0.04, cz]} color={pal.concrete} />
      <mesh position={[cx, 0.08 + o.h / 2, cz]}>
        <boxGeometry args={[w, o.h, d]} />
        <meshStandardMaterial color={pal.glass} transparent opacity={0.22} roughness={0.1} metalness={0.3} depthWrite={false} />
      </mesh>
      <mesh position={[cx, 0.08 + o.h / 2, cz]}>
        <boxGeometry args={[w, o.h, d]} />
        <meshBasicMaterial color={pal.glass} wireframe transparent opacity={0.35} />
      </mesh>
      {Array.from({ length: 9 }, (_, i) => -w / 2 + (i * w) / 8).map((x) => (
        <Box key={x} size={[0.04, o.h, 0.04]} at={[cx + x, 0.08 + o.h / 2, cz + d / 2]} color={pal.building} />
      ))}
      <Box size={[w + 0.1, 0.06, d + 0.1]} at={[cx, 0.08 + o.h + 0.03, cz]} color={pal.building} opacity={0.35} cast={false} />
    </group>
  )
}

function Tower({ o, pal }: { o: TwinObject; pal: Pal }) {
  const [cx, , cz] = centre(o)
  const arm = useRef<Group>(null)
  useFrame((_, dt) => {
    if (arm.current && !prefersReducedMotion()) arm.current.rotation.y += dt * 1.6
  })
  return (
    <group position={[cx, 0, cz]}>
      <mesh position={[0, o.h * 0.4, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.24, o.h * 0.8, 16]} />
        <meshStandardMaterial color={pal.building} roughness={0.6} />
      </mesh>
      <mesh position={[0, o.h * 0.86, 0]} castShadow>
        <cylinderGeometry args={[0.42, 0.3, 0.45, 12]} />
        <meshStandardMaterial color={pal.glass} transparent opacity={0.75} metalness={0.4} roughness={0.15} />
      </mesh>
      <Box size={[0.95, 0.06, 0.95]} at={[0, o.h * 0.86 + 0.26, 0]} color={pal.building} />
      <group ref={arm} position={[0, o.h * 0.86 + 0.42, 0]}>
        <Box size={[0.6, 0.05, 0.08]} at={[0, 0, 0]} color={WHITE} />
      </group>
    </group>
  )
}

/** Lounge floor glows by occupancy; one figure per seated guest. */
function Lounge({ o, pal }: { o: TwinObject; pal: Pal }) {
  const [cx, , cz] = centre(o)
  const w = o.w / SCALE
  const d = o.d / SCALE
  const seated = Math.round((o.fill ?? 0) * 12)
  const heat = cssColor(o.status === 'Warning' ? '--color-warning' : '--color-success')
  return (
    <group>
      <Paint x={cx} z={cz} w={w} d={d} color={heat} y={0.1} opacity={0.25 + (o.fill ?? 0) * 0.5} />
      {[[cx, cz - d / 2, w, 0.02], [cx - w / 2, cz, 0.02, d], [cx + w / 2, cz, 0.02, d]].map(([x, z, pw, pd], i) => (
        <Box key={i} size={[pw as number, 0.5, pd as number]} at={[x as number, 0.35, z as number]} color={pal.building} opacity={0.5} cast={false} />
      ))}
      {Array.from({ length: seated }, (_, i) => (
        <mesh key={i} position={[cx - w / 2 + 0.3 + (i % 6) * ((w - 0.6) / 5), 0.22, cz - d / 2 + 0.4 + Math.floor(i / 6) * 0.45]} castShadow>
          <capsuleGeometry args={[0.05, 0.12, 4, 8]} />
          <meshStandardMaterial color={pal.panel} />
        </mesh>
      ))}
    </group>
  )
}

function Wheels({ len, wid }: { len: number; wid: number }) {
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

/** Ground support vehicles: GPU, tug and belt loader, painted in their status colour. */
function Gse({ o, tint }: { o: TwinObject; tint: string }) {
  const [cx, , cz] = centre(o)
  const len = o.w / SCALE
  const wid = o.d / SCALE
  const type = o.label.split('-')[0]
  return (
    <group position={[cx, 0, cz]}>
      <Box size={[len, 0.1, wid]} at={[0, 0.12, 0]} color="#2b2d31" />
      {type === 'GPU' && (
        <>
          <Box size={[len * 0.8, 0.26, wid * 0.9]} at={[0, 0.3, 0]} color={tint} />
          <Box size={[0.05, 0.12, wid * 0.6]} at={[len / 2 - 0.05, 0.36, 0]} color="#2b2d31" />
        </>
      )}
      {type === 'TUG' && <Box size={[len * 0.35, 0.22, wid * 0.85]} at={[-len * 0.25, 0.28, 0]} color={tint} />}
      {type === 'BELT' && (
        <>
          <Box size={[len * 0.3, 0.2, wid * 0.8]} at={[-len * 0.3, 0.26, 0]} color={tint} />
          <mesh position={[len * 0.1, 0.38, 0]} rotation={[0, 0, 0.35]} castShadow>
            <boxGeometry args={[len * 0.85, 0.04, wid * 0.5]} />
            <meshStandardMaterial color={tint} />
          </mesh>
        </>
      )}
      <Wheels len={len} wid={wid} />
    </group>
  )
}

/** Generic business jet: fuselage, wings, tail and engines, nose along +x before rotation. */
function Jet({ o }: { o: TwinObject }) {
  const [cx, , cz] = centre(o)
  const y = (o.alt ?? 0) + 0.2
  const body = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (body.current && o.alt && !prefersReducedMotion()) body.current.position.y = y + Math.sin(clock.elapsedTime * 1.2) * 0.03
  })
  return (
    <group ref={body} position={[cx, y, cz]} rotation={[0, -(o.rot ?? 0), 0]}>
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
    </group>
  )
}

/** Executive van or shuttle; when the trip is on the road it drives the access road. */
function Car({ o, tint, moving }: { o: TwinObject; tint: string; moving: boolean }) {
  const [cx, , cz] = centre(o)
  const ref = useRef<Group>(null)
  const len = o.w / SCALE
  useFrame(({ clock }) => {
    if (!ref.current || !moving || prefersReducedMotion()) return
    ref.current.position.x = -10 + ((clock.elapsedTime * 0.9 + cx + 10) % 20)
  })
  return (
    <group ref={ref} position={[cx, 0, cz]}>
      <Box size={[len, 0.22, 0.28]} at={[0, 0.18, 0]} color={tint} />
      <Box size={[len * 0.6, 0.14, 0.26]} at={[-len * 0.05, 0.36, 0]} color="#1f2a38" />
      <Wheels len={len} wid={0.28} />
    </group>
  )
}

function Slot({ o, pal }: { o: TwinObject; pal: Pal }) {
  const [cx, , cz] = centre(o)
  const w = o.w / SCALE
  const d = o.d / SCALE
  const occupied = o.fill === 1
  const colour = occupied ? pal.taxi : cssColor(STATUS_TOKEN[o.status])
  return (
    <group>
      <Paint x={cx} z={cz} w={w} d={d} color={colour} y={0.03} opacity={occupied ? 0.6 : 0.45} />
      {occupied && <Box size={[w * 0.55, 0.16, d * 0.8]} at={[cx, 0.1, cz]} color={['#8d939b', '#c8ccd2', '#3c4048', '#9fb3c8'][o.label.charCodeAt(4) % 4] ?? '#8d939b'} />}
    </group>
  )
}

function Utility({ o, tint, pal }: { o: TwinObject; tint: string; pal: Pal }) {
  const [cx, , cz] = centre(o)
  const w = o.w / SCALE
  const d = o.d / SCALE
  const roof = o.assetId === 'AST-HVAC-001' ? 0.08 + 2.4 + 0.06 : 0
  if (o.kind === 'pv') {
    return (
      <group>
        {Array.from({ length: 4 }, (_, i) => (
          <mesh key={i} position={[cx, roof || 2.6, cz - d / 2 + 0.15 + i * (d / 4)]} rotation={[-0.35, 0, 0]} castShadow>
            <boxGeometry args={[w, 0.03, d / 4 - 0.05]} />
            <meshStandardMaterial color={pal.panel} metalness={0.6} roughness={0.25} emissive={tint} emissiveIntensity={0.08} />
          </mesh>
        ))}
      </group>
    )
  }
  if (o.kind === 'bess') {
    return (
      <group>
        {[-1, 0, 1].map((i) => (
          <group key={i}>
            <Box size={[w / 3 - 0.06, o.h, d]} at={[cx + (i * w) / 3, o.h / 2, cz]} color={pal.building} />
            <Box size={[w / 3 - 0.2, o.h * 0.5, 0.01]} at={[cx + (i * w) / 3, o.h / 2, cz + d / 2 + 0.006]} color={tint} />
          </group>
        ))}
      </group>
    )
  }
  if (o.kind === 'sensor') {
    return (
      <group>
        {[-1, 0, 1].map((i) => (
          <group key={i} position={[cx + i * 0.35, 0.5, cz]}>
            <Box size={[0.05, o.h, 0.05]} at={[0, o.h / 2, 0]} color={pal.wall} />
            <mesh position={[0, o.h + 0.05, 0]}>
              <sphereGeometry args={[0.07, 12, 12]} />
              <meshStandardMaterial color={tint} emissive={tint} emissiveIntensity={0.6} />
            </mesh>
          </group>
        ))}
      </group>
    )
  }
  // HVAC on the terminal roof, generator in the utility yard: housing with a status stripe and fans.
  const base = roof
  return (
    <group>
      <Box size={[w, o.h, d]} at={[cx, base + o.h / 2, cz]} color={pal.building} />
      <Box size={[w + 0.01, o.h * 0.18, d + 0.01]} at={[cx, base + o.h * 0.82, cz]} color={tint} />
      {o.assetId === 'AST-HVAC-001' && <Fans x={cx} y={base + o.h} z={cz} w={w} />}
    </group>
  )
}

function Fans({ x, y, z, w }: { x: number; y: number; z: number; w: number }) {
  const blades = useRef<Group>(null)
  useFrame((_, dt) => {
    if (blades.current && !prefersReducedMotion()) blades.current.children.forEach((c) => (c.rotation.y += dt * 6))
  })
  return (
    <group ref={blades}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[x + (s * w) / 4, y + 0.03, z]}>
          <cylinderGeometry args={[0.18, 0.18, 0.04, 6]} />
          <meshStandardMaterial color="#2b2d31" />
        </mesh>
      ))}
    </group>
  )
}

/** One selectable thing in the scene: draws its kind, its status pulse, its label and its selection frame. */
function Thing({ o, pal, selected, readings, onSelect }: { o: TwinObject; pal: Pal; selected: boolean; readings: boolean; onSelect: (id: string) => void }) {
  const tint = cssColor(STATUS_TOKEN[o.status])
  const [cx, cy, cz] = centre(o)
  const top = (o.alt ?? 0) + (o.kind === 'facility' && o.assetId === 'AST-HVAC-001' ? 3.4 : o.kind === 'pv' ? 3.1 : o.kind === 'tower' ? o.h + 0.4 : o.kind === 'terminal' ? o.h + 0.5 : Math.max(o.h, 0.4) + 0.45)
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (!o.selectable) return
    e.stopPropagation()
    onSelect(o.id)
  }
  const hover = (on: boolean) => () => o.selectable && (document.body.style.cursor = on ? 'pointer' : '')
  const alert = ALERT.has(o.status)
  let body: ReactNode = null
  switch (o.kind) {
    case 'sea':
      body = <Paint x={cx} z={cz} w={o.w / SCALE + 30} d={o.d / SCALE} color={pal.sea} y={0.005} />
      break
    case 'seawall':
      body = <Box size={[o.w / SCALE + 30, o.h, o.d / SCALE]} at={[cx, o.h / 2, cz]} color={pal.wall} />
      break
    case 'runway':
      body = <Runway o={o} pal={pal} />
      break
    case 'taxiway':
      body = <Taxiway o={o} pal={pal} />
      break
    case 'apron':
      body = <Box size={[o.w / SCALE, 0.04, o.d / SCALE]} at={[cx, 0.02, cz]} color={pal.concrete} cast={false} />
      break
    case 'road':
      body = (
        <group>
          <Box size={[o.w / SCALE + 30, 0.02, o.d / SCALE]} at={[cx, 0.01, cz]} color={pal.asphalt} cast={false} />
          {Array.from({ length: 20 }, (_, i) => -9.5 + i).map((x) => (
            <Paint key={x} x={x} z={cz} w={0.4} d={0.035} color={WHITE} y={0.025} />
          ))}
        </group>
      )
      break
    case 'stand':
      body = <Stand o={o} />
      break
    case 'terminal':
      body = <Terminal o={o} pal={pal} />
      break
    case 'tower':
      body = <Tower o={o} pal={pal} />
      break
    case 'lounge':
      body = <Lounge o={o} pal={pal} />
      break
    case 'gse':
      body = <Gse o={o} tint={tint} />
      break
    case 'aircraft':
      body = <Jet o={o} />
      break
    case 'vehicle':
      body = <Car o={o} tint={o.status === 'Assigned' ? tint : pal.building} moving={o.status === 'Assigned'} />
      break
    case 'slot':
      body = <Slot o={o} pal={pal} />
      break
    case 'afl':
      body = <EdgeLights o={o} />
      break
    default:
      body = <Utility o={o} tint={tint} pal={pal} />
  }
  const named = ['aircraft', 'lounge', 'terminal', 'tower', 'gse', 'vehicle'].includes(o.kind)
  const text = readings && o.reading ? `${o.label} · ${o.reading}` : o.label
  return (
    <group onClick={click} onPointerOver={hover(true)} onPointerOut={hover(false)}>
      {body}
      {alert && <Pulse at={[cx, cz]} radius={Math.max(o.w, o.d) / SCALE / 1.4 + 0.15} color={tint} />}
      {(named || selected || alert || (readings && o.reading && o.kind !== 'slot')) && <Label text={text} position={[cx, top, cz]} alert={alert || selected} />}
      {selected && o.kind !== 'afl' && (
        <mesh position={[cx, Math.max(cy, 0.2), cz]}>
          <boxGeometry args={[o.w / SCALE + 0.2, Math.max(o.h, 0.3) + 0.2, o.d / SCALE + 0.2]} />
          <meshBasicMaterial color={cssColor('--color-accent')} wireframe />
        </mesh>
      )}
    </group>
  )
}

/** Approach path from the west, dashed, while an arrival is still in the air. */
function Approach({ o }: { o: TwinObject }) {
  const [, z] = scene(0, RUNWAY.y + RUNWAY.d / 2)
  const [tx] = scene(RUNWAY.x, 0)
  return <Line points={[[-12.5, 3.2, z], [tx, 0.25, z]]} color={cssColor('--color-info')} lineWidth={1.5} dashed dashSize={0.3} gapSize={0.2} key={o.id} />
}

export const PRESETS = {
  overview: { label: 'Overview', pos: [0, 14.5, 11.5], target: [0, 0, -0.6] },
  airside: { label: 'Airside', pos: [-6, 6.5, 6], target: [-4, 0, -2.6] },
  terminal: { label: 'Terminal', pos: [10, 5.5, 7], target: [3.6, 0.6, 0] },
  utilities: { label: 'Utilities', pos: [15, 6, -2], target: [8.4, 0.4, 0.5] },
  landside: { label: 'Landside', pos: [10, 7, 14], target: [5, 0, 4.6] },
} as const
export type Preset = keyof typeof PRESETS

type Controls = ComponentRef<typeof OrbitControls>

/** Orbit controls plus a camera that eases to its goal; any drag by the user stops the move. */
function Rig({ goal }: { goal: { pos: Vector3; target: Vector3 } }) {
  const { camera } = useThree()
  const controls = useRef<Controls | null>(null)
  const moving = useRef(true)
  useEffect(() => {
    moving.current = true
  }, [goal])
  useFrame((_, dt) => {
    const c = controls.current
    if (!moving.current || !c) return
    const k = prefersReducedMotion() ? 1 : Math.min(1, dt * 2.5)
    camera.position.lerp(goal.pos, k)
    c.target.lerp(goal.target, k)
    c.update()
    if (camera.position.distanceTo(goal.pos) < 0.02) moving.current = false
  })
  return <OrbitControls ref={controls} makeDefault enableDamping onStart={() => (moving.current = false)} minDistance={3} maxDistance={34} maxPolarAngle={Math.PI / 2.1} />
}

interface Twin3DProps {
  objects: readonly TwinObject[]
  selected: string | null
  onSelect: (id: string) => void
  readings: boolean
  clock: string
  stale: boolean
  events: readonly DomainEvent[]
  className?: string
}

/**
 * A live, procedural airport twin: every mesh is bound to a record in the demo state, so status, positions and
 * readings change as the scenario runs. Generic layout; nothing here controls equipment.
 */
export default function Twin3D({ objects, selected, onSelect, readings, clock, stale, events, className }: Twin3DProps) {
  const [theme] = useTheme()
  const pal = PALETTE[theme === 'dark' ? 'dark' : 'light']
  const [preset, setPreset] = useState<Preset | null>('overview')
  const focus = objects.find((o) => o.id === selected)
  // A string key keeps the goal stable across re-renders until the focused object moves or the preset changes.
  const focusAt = focus && preset === null ? centre(focus).join(',') : ''

  const goal = useMemo(() => {
    if (focusAt) {
      const [x, y, z] = focusAt.split(',').map(Number) as [number, number, number]
      return { pos: new Vector3(x + 3, y + 2.8, z + 3.6), target: new Vector3(x, y, z) }
    }
    const p = PRESETS[preset ?? 'overview']
    return { pos: new Vector3(...p.pos), target: new Vector3(...p.target) }
  }, [preset, focusAt])
  const inbound = objects.filter((o) => o.kind === 'aircraft' && o.alt)
  const pick = (id: string) => {
    setPreset(null)
    onSelect(id)
  }

  return (
    <div className={cn('relative overflow-hidden', className)} role="img" aria-label={`Live 3D airport twin with ${objects.length} bound objects. Selected: ${selected ?? 'none'}.`}>
      <Canvas key={theme} shadows dpr={[1, 2]} camera={{ position: [0, 14.5, 11.5], fov: 42 }} onPointerMissed={() => document.body.style.cursor = ''}>
        <color attach="background" args={[pal.sky]} />
        <fog attach="fog" args={[pal.sky, 24, 48]} />
        <hemisphereLight args={[pal.sky, pal.ground, theme === 'dark' ? 0.55 : 0.9]} />
        <directionalLight
          position={[10, 16, 8]}
          intensity={theme === 'dark' ? 0.9 : 1.5}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-16}
          shadow-camera-right={16}
          shadow-camera-top={12}
          shadow-camera-bottom={-12}
        />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 1]} receiveShadow>
          <planeGeometry args={[80, 60]} />
          <meshStandardMaterial color={pal.ground} roughness={1} />
        </mesh>
        {objects.map((o) => (
          <Thing key={o.id} o={o} pal={pal} selected={o.id === selected} readings={readings} onSelect={pick} />
        ))}
        {inbound.map((o) => (
          <Approach key={`ap-${o.id}`} o={o} />
        ))}
        <Rig goal={goal} />
      </Canvas>

      <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap gap-1 rounded-full bg-card/85 p-1 shadow-card backdrop-blur">
          {(Object.keys(PRESETS) as Preset[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={preset === k}
              onClick={() => setPreset(k)}
              className={cn('h-7 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors', preset === k ? 'bg-invert text-on-invert' : 'text-muted hover:text-fg')}
            >
              {PRESETS[k].label}
            </button>
          ))}
        </div>
        <span className={cn('inline-flex h-9 items-center gap-2 rounded-full px-3 text-xs font-semibold shadow-card backdrop-blur', stale ? 'bg-warning-soft text-warning' : 'bg-card/85 text-fg')}>
          <span aria-hidden className={cn('size-2 rounded-full', stale ? 'bg-warning' : 'animate-pulse bg-success')} />
          {stale ? 'Telemetry stale' : 'Live'} · {wita(clock)} WITA · simulated
        </span>
      </div>

      {events.length > 0 && (
        <ol aria-label="Latest events" className="pointer-events-none absolute bottom-3 left-3 max-w-[min(420px,70%)] space-y-1">
          {events.map((e) => (
            <li key={e.id} className="truncate rounded-xl bg-card/85 px-3 py-1.5 text-xs shadow-card backdrop-blur">
              <span className="mr-2 font-mono text-muted">{wita(e.occurredAt)}</span>
              {e.summary}
            </li>
          ))}
        </ol>
      )}
      <p className="pointer-events-none absolute right-16 bottom-4 hidden rounded-full bg-card/85 px-3 py-1 text-xs text-muted backdrop-blur sm:block">Drag to orbit · scroll to zoom · click to inspect</p>
    </div>
  )
}
