import { Component, Suspense, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import { Vector3 } from 'three'
import type { DomainEvent } from '@/domain/model'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { RUNWAY, type TwinObject } from '../../business/twinModel'
import { useTheme } from '../../hooks/useTheme'
import { cssColor } from '../../three/cssColor'
import { LabelLayout } from '../../three/Label'
import { PALETTE } from '../../three/parts'
import { scene } from '../../three/plan'
import { Sun } from '../../three/Stage'
import { centre, Marks, Thing } from '../../three/Things'
import { ROOFTOP, TwinModel } from '../../three/TwinModel'
import { prefersReducedMotion } from '../../ui/animate'

/** Approach path from the west, dashed, while an arrival is still in the air. */
function Approach({ o }: { o: TwinObject }) {
  const [, z] = scene(0, RUNWAY.y + RUNWAY.d / 2)
  const [tx] = scene(RUNWAY.x, 0)
  return <Line points={[[-12.5, 3.2, z], [tx, 0.25, z]]} color={cssColor('--color-info')} lineWidth={1.5} dashed dashSize={0.3} gapSize={0.2} key={o.id} />
}

/** Draws the procedural scene when the Blender model cannot load. */
class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export const PRESETS = {
  overview: { label: 'Overview', pos: [0, 14.5, 11.5], target: [0, 0, -0.6] },
  airside: { label: 'Airside', pos: [-6, 6.5, 6], target: [-4, 0, -2.6] },
  terminal: { label: 'Terminal', pos: [10, 5.5, 7], target: [3.6, 0.6, 0] },
  utilities: { label: 'Utilities', pos: [15, 6, -2], target: [8.4, 0.4, 0.5] },
  landside: { label: 'Landside', pos: [10, 7, 14], target: [5, 0, 4.6] },
  inside: { label: 'Inside', pos: [5.6, 1.5, 1.6], target: [3.2, 0.1, -0.5] },
} as const
export type Preset = keyof typeof PRESETS

type Controls = ComponentRef<typeof OrbitControls>

/** Orbit controls plus a camera that eases to its goal; any drag by the user stops the move. */
/** Inside, the camera may come close enough to stand in a lounge or a cabin. */
function Rig({ goal, inside }: { goal: { pos: Vector3; target: Vector3 }; inside: boolean }) {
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
  return <OrbitControls ref={controls} makeDefault enableDamping onStart={() => (moving.current = false)} minDistance={inside ? 0.3 : 3} maxDistance={34} maxPolarAngle={Math.PI / 2.1} />
}

interface Twin3DProps {
  objects: readonly TwinObject[]
  selected: string | null
  onSelect: (id: string) => void
  readings: boolean
  clock: string
  stale: boolean
  events: readonly DomainEvent[]
  /** Opens on the selected object. Without it the camera starts with the overview. */
  startClose: boolean
  className?: string
}

/**
 * A live airport twin: the Blender model, with every node bound to a record in the demo state, so status, positions
 * and readings change as the scenario runs. The procedural scene stands in while the model loads or if it fails.
 * Generic layout; nothing here controls equipment.
 */
export default function Twin3D({ objects, selected, onSelect, readings, clock, stale, events, startClose, className }: Twin3DProps) {
  const [theme] = useTheme()
  const pal = PALETTE[theme]
  const [preset, setPreset] = useState<Preset | null>(startClose ? null : 'overview')
  const [inside, setInside] = useState(false)
  const focus = objects.find((o) => o.id === selected)
  // A string key keeps the goal stable across re-renders until the focused object moves or the preset changes.
  const focusAt = focus && preset === null ? centre(focus).join(',') : ''
  const cabin = focus?.kind === 'aircraft'

  const goal = useMemo(() => {
    if (focusAt) {
      const [x, y, z] = focusAt.split(',').map(Number) as [number, number, number]
      // Inside, the camera stops at a lounge, or half as far from a cabin, instead of framing it from outside.
      const k = cabin ? 0.5 : 1
      return inside ? { pos: new Vector3(x + 0.9 * k, 0.3 + 0.6 * k, z + 1.1 * k), target: new Vector3(x, Math.min(y, 0.3), z) } : { pos: new Vector3(x + 3, y + 2.8, z + 3.6), target: new Vector3(x, y, z) }
    }
    const p = PRESETS[preset ?? 'overview']
    return { pos: new Vector3(...p.pos), target: new Vector3(...p.target) }
  }, [preset, focusAt, inside, cabin])
  const inbound = objects.filter((o) => o.kind === 'aircraft' && o.alt)
  const pick = (id: string) => {
    setPreset(null)
    onSelect(id)
  }
  const procedural = (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 1]} receiveShadow>
        <planeGeometry args={[80, 60]} />
        <meshStandardMaterial color={pal.ground} roughness={1} />
      </mesh>
      {objects.map((o) => (
        <Thing key={o.id} o={o} pal={pal} selected={o.id === selected} readings={readings} onSelect={pick} />
      ))}
    </>
  )

  return (
    <div className={cn('relative overflow-hidden', className)} role="img" aria-label={`Live 3D airport twin with ${objects.length} bound objects. Selected: ${selected ?? 'none'}.`}>
      <Canvas resize={{ offsetSize: true }} key={theme} shadows="percentage" dpr={[1, 2]} camera={{ position: [0, 14.5, 11.5], fov: 42 }} onCreated={({ gl }) => (gl.localClippingEnabled = true)} onPointerMissed={() => document.body.style.cursor = ''}>
        <color attach="background" args={[pal.sky]} />
        <fog attach="fog" args={[pal.sky, 24, 48]} />
        <Sun theme={theme} />
        <ModelBoundary fallback={procedural}>
          <Suspense fallback={procedural}>
            <TwinModel objects={objects} inside={inside} onSelect={pick} />
            {objects
              .filter((o) => !(inside && ROOFTOP.has(o.id)))
              .map((o) => (
                <Marks key={o.id} o={o} selected={o.id === selected} readings={readings} />
              ))}
          </Suspense>
        </ModelBoundary>
        {inbound.map((o) => (
          <Approach key={`ap-${o.id}`} o={o} />
        ))}
        <LabelLayout />
        <Rig goal={goal} inside={inside} />
      </Canvas>

      <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap gap-1 rounded-full bg-card/85 p-1 shadow-card backdrop-blur">
          {(Object.keys(PRESETS) as Preset[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={preset === k}
              onClick={() => {
                setPreset(k)
                if (k === 'inside') setInside(true)
              }}
              className={cn('h-7 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors', preset === k ? 'bg-invert text-on-invert' : 'text-muted hover:text-fg')}
            >
              {PRESETS[k].label}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={inside}
            onClick={() => setInside(!inside)}
            className={cn('h-7 cursor-pointer rounded-full border px-3 text-xs font-medium transition-colors', inside ? 'border-transparent bg-accent text-on-ink' : 'border-line-strong text-muted hover:text-fg')}
          >
            See inside
          </button>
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
