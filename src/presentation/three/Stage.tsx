import { useLayoutEffect, useRef, type ComponentRef, type ReactNode } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useTheme, type Theme } from '../hooks/useTheme'
import { prefersReducedMotion } from '../ui/animate'
import { PerspectiveCamera, Vector3 } from 'three'
import { LabelLayout } from './Label'
import { PALETTE, type Vec3 } from './parts'

export interface StageProps {
  label: string
  camera: Vec3
  target?: Vec3
  /** Scene units that must fit across the frame, on a phone as on a wide screen. Without it the camera stays where `camera` puts it. */
  fit?: number
  /** A fixed picture without orbit controls, for small tiles. */
  still?: boolean
  /** Draws every frame. Other scenes draw only when something changes. */
  live?: boolean
  /** Slowly turns until the viewer takes over. */
  spin?: boolean
  /** Full screen adds wheel zoom. On the page the wheel keeps scrolling the page. */
  full?: boolean
  /** Distance at which the fog hides everything. */
  far?: number
  fov?: number
  children: ReactNode
}

/** Moves the camera along its line of sight until `fit` units fill the width of the frame. */
function Fit({ camera: from, target, fit }: { camera: Vec3; target: Vec3; fit: number }) {
  const camera = useThree((s) => s.camera)
  const aspect = useThree((s) => s.size.width / s.size.height)
  const invalidate = useThree((s) => s.invalidate)
  // A string, because the scenes pass new arrays on each render and the camera must not jump back then.
  const line = [...from, ...target].join()
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return
    const n = line.split(',').map(Number)
    const end = new Vector3().fromArray(n, 3)
    const ray = new Vector3().fromArray(n).sub(end)
    camera.position.copy(ray.setLength(fit / (2 * Math.tan((camera.fov * Math.PI) / 360) * aspect)).add(end))
    camera.lookAt(end)
    invalidate()
  }, [camera, aspect, fit, line, invalidate])
  return null
}

/** Day or night light with one shadow. */
export function Sun({ theme }: { theme: Theme }) {
  const night = theme === 'dark'
  const pal = PALETTE[theme]
  return (
    <>
      <hemisphereLight args={night ? ['#b9c6d8', '#5a6270', 2.6] : [pal.sky, pal.ground, 1.1]} />
      <directionalLight position={[8, 16, 9]} intensity={night ? 2 : 1.6} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-16} shadow-camera-right={16} shadow-camera-top={12} shadow-camera-bottom={-12} />
    </>
  )
}

/** Canvas, light, ground and camera of every small 3D scene. `offsetSize` ignores the scale of a card that is still animating in. */
export function Stage({ label, camera, target = [0, 0, 0], fit, still, live, spin, full = false, far = 60, fov = 42, children }: StageProps) {
  const [theme] = useTheme()
  const pal = PALETTE[theme]
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const moves = (live || spin) && !prefersReducedMotion()
  return (
    <div role="img" aria-label={label} className="absolute inset-0">
      <Canvas resize={{ offsetSize: true }} key={theme} shadows="percentage" dpr={[1, 2]} frameloop={moves ? 'always' : 'demand'} camera={{ position: camera, fov, near: far / 2000, far: far * 2 }} onCreated={({ camera: c }) => c.lookAt(...target)} onPointerMissed={() => (document.body.style.cursor = '')}>
        <color attach="background" args={[pal.sky]} />
        <fog attach="fog" args={[pal.sky, far * 0.5, far]} />
        <Sun theme={theme} />
        {children}
        <LabelLayout />
        {fit && <Fit camera={camera} target={target} fit={fit} />}
        {!still && (
          <OrbitControls
            ref={controls}
            makeDefault
            target={target}
            enableZoom={full}
            enablePan={full}
            autoRotate={spin && moves}
            autoRotateSpeed={0.8}
            onStart={() => controls.current && (controls.current.autoRotate = false)}
            maxPolarAngle={Math.PI / 2.1}
          />
        )}
      </Canvas>
    </div>
  )
}

/** Ground far past the edge of the plan. */
export function Ground({ color, y = -0.02 }: { color: string; y?: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} receiveShadow>
      <planeGeometry args={[160, 160]} />
      <meshStandardMaterial color={color} roughness={1} />
    </mesh>
  )
}
