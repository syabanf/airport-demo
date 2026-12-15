import { useRef, type ReactNode } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import type { Group } from 'three'
import { ALERT, RUNWAY, STATUS_TOKEN, type TwinObject } from '../business/twinModel'
import { prefersReducedMotion } from '../ui/animate'
import { cssColor } from './cssColor'
import { Label } from './Label'
import { Box, Frame, JetBody, Paint, Pulse, WHITE, Wheels, YELLOW, type Pal } from './parts'
import { SCALE, scene } from './plan'

/** The objects of the airport twin. Each one draws the live record behind it. */

/** Centre of an object in scene units. Plan sizes divide by SCALE; heights are already scene units. */
export function centre(o: TwinObject): [number, number, number] {
  const [x, z] = scene(o.x + o.w / 2, o.y + o.d / 2)
  return [x, (o.alt ?? 0) + o.h / 2, z]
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
      <Label text={`Stand ${o.label}`} position={[cx, 0.35, cz + d / 2 - 0.25]} px={15} />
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

/** Ground support vehicles painted in their status colour. Types without a shape of their own get a plain body. */
export function GseBody({ name, len, wid, tint }: { name: string; len: number; wid: number; tint: string }) {
  const type = name.split('-')[0]
  return (
    <>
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
      {!['GPU', 'TUG', 'BELT'].includes(type ?? '') && <Box size={[len * 0.7, 0.3, wid * 0.85]} at={[0, 0.32, 0]} color={tint} />}
      <Wheels len={len} wid={wid} />
    </>
  )
}

/** The jet on its stand, or bobbing on approach. */
function Jet({ o }: { o: TwinObject }) {
  const [cx, , cz] = centre(o)
  const y = (o.alt ?? 0) + 0.2
  const body = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (body.current && o.alt && !prefersReducedMotion()) body.current.position.y = y + Math.sin(clock.elapsedTime * 1.2) * 0.03
  })
  return (
    <group ref={body} position={[cx, y, cz]} rotation={[0, -(o.rot ?? 0), 0]}>
      <JetBody />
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
  const base = o.alt ?? 0
  if (o.kind === 'pv') {
    return (
      <group>
        {Array.from({ length: 4 }, (_, i) => (
          <mesh key={i} position={[cx, base, cz - d / 2 + 0.15 + i * (d / 4)]} rotation={[-0.35, 0, 0]} castShadow>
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
  // Any other plant: housing with a status stripe, fans on the cooling units.
  return (
    <group>
      <Box size={[w, o.h, d]} at={[cx, base + o.h / 2, cz]} color={pal.building} />
      <Box size={[w + 0.01, o.h * 0.18, d + 0.01]} at={[cx, base + o.h * 0.82, cz]} color={tint} />
      {o.label.startsWith('HVAC') && <Fans x={cx} y={base + o.h} z={cz} w={w} />}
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

/** The status pulse, label and selection frame of a thing, over whatever body draws it. */
export function Marks({ o, selected, readings }: { o: TwinObject; selected: boolean; readings: boolean }) {
  const tint = cssColor(STATUS_TOKEN[o.status])
  const [cx, cy, cz] = centre(o)
  const top = (o.alt ?? 0) + (o.kind === 'tower' ? o.h + 0.4 : o.kind === 'terminal' ? o.h + 0.5 : Math.max(o.h, 0.4) + 0.45)
  const alert = ALERT.has(o.status)
  const named = ['aircraft', 'lounge', 'terminal', 'tower', 'gse', 'vehicle'].includes(o.kind)
  const text = readings && o.reading ? `${o.label} · ${o.reading}` : o.label
  return (
    <>
      {alert && <Pulse at={[cx, cz]} radius={Math.max(o.w, o.d) / SCALE / 1.4 + 0.15} color={tint} />}
      {(named || selected || alert || (readings && o.reading && o.kind !== 'slot')) && <Label text={text} position={[cx, top, cz]} alert={alert || selected} px={17} />}
      {selected && o.kind !== 'afl' && <Frame at={[cx, Math.max(cy, 0.2), cz]} size={[o.w / SCALE + 0.2, Math.max(o.h, 0.3) + 0.2, o.d / SCALE + 0.2]} color={cssColor('--color-accent')} />}
    </>
  )
}

/** One selectable thing in the scene: draws its kind, its status pulse, its label and its selection frame. */
export function Thing({ o, pal, selected, readings, onSelect }: { o: TwinObject; pal: Pal; selected: boolean; readings: boolean; onSelect: (id: string) => void }) {
  const tint = cssColor(STATUS_TOKEN[o.status])
  const [cx, , cz] = centre(o)
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (!o.selectable) return
    e.stopPropagation()
    onSelect(o.id)
  }
  const hover = (on: boolean) => () => o.selectable && (document.body.style.cursor = on ? 'pointer' : '')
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
      body = (
        <group position={[cx, 0, cz]}>
          <GseBody name={o.label} len={o.w / SCALE} wid={o.d / SCALE} tint={tint} />
        </group>
      )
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
  return (
    <group onClick={click} onPointerOver={hover(true)} onPointerOut={hover(false)}>
      {body}
      <Marks o={o} selected={selected} readings={readings} />
    </group>
  )
}
