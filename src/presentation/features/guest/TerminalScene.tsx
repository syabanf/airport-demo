import type { ReactNode } from 'react'
import { along, type Point } from '@/domain/routes'
import { ROOM_IDS, ROOMS, type RoomId } from '@/domain/terminal'
import { cssColor } from '../../three/cssColor'
import { Label } from '../../three/Label'
import { Box, CarBody, headingOf, JetBody, Mover, Person, Pin, Pulse, Trail, usePal, type Vec3 } from '../../three/parts'
import { Ground, Stage } from '../../three/Stage'
import type { TerminalViewProps } from './TerminalPlan'

/** The plan is 100 × 126. The scene is 10 × 12.6. */
const put = (p: Point, h = 0.06): Vec3 => [(p.x - 50) / 10, h, (p.y - 63) / 10]
const WALL = 0.42
/** Half the width of a door, in plan units. */
const DOOR = 5

/** Walls around a room, open at its door. */
function Walls({ id, color, solid }: { id: RoomId; color: string; solid: boolean }) {
  const { x, y, w, h, door } = ROOMS[id]
  const sides: [Point, Point][] = [
    [{ x, y }, { x: x + w, y }],
    [{ x, y: y + h }, { x: x + w, y: y + h }],
    [{ x, y }, { x, y: y + h }],
    [{ x: x + w, y }, { x: x + w, y: y + h }],
  ]
  const pieces = sides.flatMap(([a, b]): [Point, Point][] => {
    const flat = a.y === b.y
    const open = flat ? door.y === a.y : door.x === a.x
    if (!open) return [[a, b]]
    return flat
      ? [[a, { x: Math.max(a.x, door.x - DOOR), y: a.y }], [{ x: Math.min(b.x, door.x + DOOR), y: a.y }, b]]
      : [[a, { x: a.x, y: Math.max(a.y, door.y - DOOR) }], [{ x: a.x, y: Math.min(b.y, door.y + DOOR) }, b]]
  })
  return pieces.map(([a, b]) => {
    const [p, q] = [put(a), put(b)]
    return <Box key={`${a.x},${a.y},${b.x},${b.y}`} size={[Math.max(0.06, q[0] - p[0]), WALL, Math.max(0.06, q[2] - p[2])]} at={[(p[0] + q[0]) / 2, WALL / 2, (p[2] + q[2]) / 2]} color={color} opacity={solid ? 0.95 : 0.6} />
  })
}

const SOFA = '#8fa3b8'
const row = (n: number, gap: number, draw: (x: number) => ReactNode) => Array.from({ length: n }, (_, i) => draw((i - (n - 1) / 2) * gap))
const chairs = row(4, 0.7, (x) => (
  <group key={x} position={[x, 0, 0.3]}>
    <Box size={[0.36, 0.16, 0.36]} at={[0, 0.14, 0]} color={SOFA} />
    <Box size={[0.36, 0.3, 0.08]} at={[0, 0.24, -0.16]} color={SOFA} />
  </group>
))
const cars = (n: number) =>
  row(n, 0.75, (x) => (
    <group key={x} position={[x, 0.04, 0.2]} rotation={[0, Math.PI / 2, 0]} scale={0.8}>
      <CarBody color={x > 0 ? '#c8ccd2' : '#3c4048'} />
    </group>
  ))
/** What stands in each room, around its centre. */
const INSIDE: Record<RoomId, ReactNode> = {
  stand: (
    <group position={[-0.2, 0.3, 0.1]} scale={1.5}>
      <JetBody />
    </group>
  ),
  arrival: (
    <>
      <Box size={[2.2, 0.16, 0.4]} at={[-0.2, 0.08, 0.3]} color="#3c4048" />
      {row(3, 0.6, (x) => <Box key={x} size={[0.26, 0.2, 0.18]} at={[x - 0.2, 0.26, 0.3]} color={x ? '#8a5a44' : '#3f6f9a'} />)}
    </>
  ),
  help: (
    <>
      <Box size={[1.5, 0.3, 0.3]} at={[0.4, 0.15, 0.3]} color="#a77b52" />
      <Person at={[0.4, 0, 0]} color="#2f6db5" h={0.55} />
    </>
  ),
  'lounge-a': chairs,
  'lounge-b': chairs,
  curb: cars(2),
  park: cars(3),
}

export default function TerminalScene({ label, active, here, route, live, full }: TerminalViewProps & { full: boolean }) {
  const pal = usePal()
  const red = cssColor('--color-accent')
  const info = cssColor('--color-info-text')
  const moved = live && along(live.route, live.share)
  const ahead = moved?.ahead.map((p) => put(p, 0.1))
  const done = moved?.done.map((p) => put(p, 0.1))
  const spot = moved && put(moved.at, 0.06)
  return (
    <Stage label={label} camera={[0, 13, 8.5]} target={[0, 0, 0.3]} fit={10.6} full={full} live>
      <Ground color={pal.ground} />
      <Box size={[9.4, 0.05, 7]} at={[0, 0.005, -0.5]} color={pal.concrete} cast={false} />
      {ROOM_IDS.map((id) => {
        const { x, y, w, h, name } = ROOMS[id]
        const outside = id === 'stand' || id === 'curb' || id === 'park'
        const [cx, , cz] = put({ x: x + w / 2, y: y + h / 2 })
        return (
          <group key={id}>
            <Box size={[w / 10, 0.03, h / 10]} at={[cx, 0.035, cz]} color={id === active ? cssColor('--color-accent-soft') : outside ? pal.asphalt : pal.building} cast={false} />
            {!outside && <Walls id={id} color={id === active ? red : pal.glass} solid={id === active} />}
            <group position={[cx, 0.05, cz]}>{INSIDE[id]}</group>
            <Label text={name} position={[cx, 0.75, cz - h / 20 + 0.1]} alert={id === active} px={22} />
          </group>
        )
      })}
      {route && <Trail done={[]} ahead={route.map((p) => put(p, 0.1))} color={red} width={6} />}
      {here && <Pin at={put(ROOMS[here].door)} color={info} text="You" size={0.8} />}
      {live && ahead && done && spot && (
        <>
          <Trail done={done} ahead={ahead} color={info} behind={red} width={5} />
          <Mover to={spot} heading={headingOf(spot, ahead[1] ?? spot)}>
            {live.kind === 'valet' ? <CarBody color={red} /> : <Person at={[0, 0, 0]} color={red} h={0.75} />}
            <Label text={live.label} position={[0, 0.85, 0]} alert px={22} />
          </Mover>
          <Pulse at={[spot[0], spot[2]]} radius={0.5} color={red} />
        </>
      )}
    </Stage>
  )
}
