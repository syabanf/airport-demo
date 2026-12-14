import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import { Shape, type Group } from 'three'
import { along, type Point } from '@/domain/routes'
import { PEAKS, RUNWAY_SITE, SITE } from '@/domain/site'
import { cssColor } from '../three/cssColor'
import { Label } from '../three/Label'
import { Box, CarBody, headingOf, JetBody, Mover, Pin, Pulse, Trail, usePal, type Vec3 } from '../three/parts'
import { Ground, Stage } from '../three/Stage'
import { prefersReducedMotion } from '../ui/animate'
import { LAND, LOCAL_ROADS, MAIN_ROADS, PIERS, RIVERS, VILLAGE, VILLAGE_ROADS } from './siteMap'

/** Subpaths of an SVG path that holds only M, L and Z. */
const parts = (d: string) =>
  d.split('M').filter(Boolean).map((sub) =>
    sub.replace('Z', '').split('L').map((pair) => {
      const [x = 0, y = 0] = pair.split(' ').map(Number)
      return [x, y] as const
    }),
  )
const shapes = (d: string) =>
  parts(d).map((ring) => {
    const s = new Shape()
    ring.forEach(([x, y], i) => (i ? s.lineTo(x, -y) : s.moveTo(x, -y)))
    return s
  })
const segments = (d: string): Vec3[] => parts(d).flatMap((run) => run.slice(1).flatMap(([x, y], i): Vec3[] => [[run[i]![0], 0, run[i]![1]], [x, 0, y]]))

/** Scene width of the map window. */
const WIDE = 20
/** Height of the land above the sea. */
const LAND_H = 0.14
/** The volcanoes stand this much too high, otherwise an island of 140 km looks flat. */
const PEAK_SCALE = 4

/** A slab of land. The shape is in kilometres, the height in scene units. */
function Slab({ d, h, color, opacity = 1 }: { d: string; h: number; color: string; opacity?: number }) {
  const shape = useMemo(() => shapes(d), [d])
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <extrudeGeometry args={[shape, { depth: h, bevelEnabled: false }]} />
      <meshStandardMaterial color={color} roughness={1} transparent={opacity < 1} opacity={opacity} />
    </mesh>
  )
}
function Roads({ d, y, color, width }: { d: string; y: number; color: string; width: number }) {
  const points = useMemo(() => segments(d), [d])
  return <Line segments points={points} position={[0, y, 0]} color={color} lineWidth={width} />
}

/** A jet that comes in over the strait again and again. */
function Landing({ k }: { k: number }) {
  const jet = useRef<Group>(null)
  const half = (RUNWAY_SITE.length / 2) * k
  useFrame(({ clock }) => {
    if (!jet.current) return
    const t = prefersReducedMotion() ? 0.7 : (clock.elapsedTime / 9) % 1
    const x = -half - 6 + t * (half * 2 + 5.4)
    jet.current.position.set(x, 0.12 + Math.max(0, -half - x) * 0.32, 0)
  })
  return (
    <group ref={jet} scale={0.75}>
      <JetBody />
    </group>
  )
}
function ExampleAirport({ k }: { k: number }) {
  const pal = usePal()
  const half = RUNWAY_SITE.length / 2
  return (
    <group rotation={[0, (-RUNWAY_SITE.angle * Math.PI) / 180, 0]}>
      <group scale={k}>
        <Box size={[RUNWAY_SITE.length, 0.008, 0.06]} at={[0, 0.004, 0]} color={pal.asphalt} cast={false} />
        {Array.from({ length: 16 }, (_, i) => (
          <Box key={i} size={[0.06, 0.002, 0.005]} at={[-half + 0.12 + i * 0.122, 0.01, 0]} color="#fff" cast={false} />
        ))}
        <Box size={[0.75, 0.006, 0.16]} at={[0.05, 0.003, -0.13]} color={pal.concrete} cast={false} />
        <Box size={[0.5, 0.06, 0.09]} at={[0, 0.03, -0.27]} color={pal.building} />
        <Box size={[0.22, 0.04, 0.07]} at={[0.42, 0.02, -0.27]} color={cssColor('--color-accent')} />
        <Box size={[0.03, 0.13, 0.03]} at={[-0.34, 0.065, -0.27]} color={pal.building} />
      </group>
      <Landing k={k} />
    </group>
  )
}

export interface Live {
  route: readonly Point[]
  share: number
  kind: 'car' | 'jet'
  name: string
}
/** The route on the land with the car on it, or the jet coming down along its path. */
function LiveRoute({ live, put }: { live: Live; put: (p: Point, y?: number) => Vec3 }) {
  const { at, done, ahead } = along(live.route, live.share)
  const flies = live.kind === 'jet'
  const height = (i: number, n: number, high: number, low: number) => (flies ? high + ((low - high) * i) / Math.max(1, n - 1) : 0.02)
  const here = flies ? (1 - live.share) * 4 + 0.1 : 0
  const back = done.map((p, i) => put(p, height(i, done.length, 4, here)))
  const front = ahead.map((p, i) => put(p, height(i, ahead.length, here, 0.1)))
  const spot = put(at, flies ? here : 0)
  const [a, b] = front.length > 1 ? [spot, front[1]!] : [back.at(-2) ?? spot, spot]
  const red = cssColor('--color-accent')
  return (
    <>
      <Trail done={back} ahead={front} color={cssColor('--color-info-text')} behind={red} />
      <Pin at={put(live.route.at(-1)!)} color={cssColor('--color-fg')} size={0.8} />
      <Mover to={spot} heading={headingOf(a, b)}>
        <group scale={flies ? 1.5 : 1.3}>{flies ? <JetBody /> : <CarBody color={red} />}</group>
        <Label text={live.name} position={[0, 0.9, 0]} alert />
      </Mover>
      <Pulse at={[spot[0], spot[2]]} radius={0.9} color={red} />
    </>
  )
}

interface MapSceneProps {
  label: string
  /** Map window in kilometres: centre and width. */
  view: { x: number; y: number; width: number }
  places?: readonly (Point & { name: string; main?: boolean })[]
  /** Draws the example airport. */
  airport?: boolean
  live?: Live
  full: boolean
}

/** The real coast, roads and villages as a model. A window of any width fills the frame. */
export default function MapScene({ label, view, places = [], airport, live, full }: MapSceneProps) {
  const pal = usePal()
  const k = WIDE / view.width
  const put = (p: Point, y = 0): Vec3 => [(p.x - view.x) * k, LAND_H + y, (p.y - view.y) * k]
  const near = view.width < 60
  const road = cssColor('--color-subtle')
  return (
    <Stage label={label} camera={[0, 13, 13]} target={[0, 0, 0.4]} fit={WIDE} full={full} live far={90}>
      <Ground color={pal.sea} y={0} />
      <group scale={[k, 1, k]} position={[-view.x * k, 0, -view.y * k]}>
        <Slab d={LAND} h={LAND_H} color={pal.concrete} />
        <Slab d={VILLAGE} h={LAND_H + 0.004} color={cssColor('--color-accent')} opacity={near ? 0.22 : 0.7} />
        {near && (
          <>
            <Roads d={RIVERS} y={LAND_H + 0.008} color={cssColor('--color-info')} width={1.5} />
            <Roads d={VILLAGE_ROADS} y={LAND_H + 0.01} color={cssColor('--color-line-strong')} width={1.5} />
            <Roads d={LOCAL_ROADS} y={LAND_H + 0.012} color={road} width={2.5} />
            <Roads d={PIERS} y={LAND_H + 0.012} color={cssColor('--color-fg')} width={1.5} />
          </>
        )}
        <Roads d={MAIN_ROADS} y={LAND_H + 0.014} color={road} width={near ? 2.5 : 1.2} />
      </group>
      {!near &&
        PEAKS.map((p) => {
          const h = (p.height / 1000) * PEAK_SCALE * k
          return (
            <group key={p.name} position={put(p)}>
              <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
                <coneGeometry args={[p.height * 0.0042 * k, h, 20, 4]} />
                <meshStandardMaterial color="#7f8f7a" roughness={1} flatShading />
              </mesh>
              <Label text={`${p.name} ${p.height.toLocaleString('en')} m`} position={[0, h + 0.05, 0]} px={17} />
            </group>
          )
        })}
      {airport && near && (
        <group position={put(RUNWAY_SITE, 0.01)}>
          <ExampleAirport k={k} />
          <Label text={`${SITE.name} (example)`} position={[0, 0.8, 0]} alert />
        </group>
      )}
      {places.map((p) => (
        <Pin key={p.name} at={put(p)} color={cssColor(p.main ? '--color-accent' : '--color-fg')} text={p.name} selected={p.main} size={p.main ? 1.2 : 0.8} />
      ))}
      {live && <LiveRoute live={live} put={put} />}
    </Stage>
  )
}
