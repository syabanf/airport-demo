import type { Point } from './routes'

/** Rooms of the demo terminal on a 100 × 126 plan. Every walk follows the hall between the two columns of rooms. */
interface Room {
  name: string
  x: number
  y: number
  w: number
  h: number
  /** Where a walk enters the room. */
  door: Point
}
export const ROOMS = {
  stand: { name: 'Stand 2', x: 8, y: 6, w: 36, h: 18, door: { x: 44, y: 15 } },
  arrival: { name: 'Arrival hall', x: 8, y: 36, w: 36, h: 18, door: { x: 44, y: 45 } },
  help: { name: 'Help desk', x: 52, y: 36, w: 40, h: 18, door: { x: 52, y: 45 } },
  'lounge-a': { name: 'Lounge A', x: 52, y: 62, w: 40, h: 24, door: { x: 52, y: 74 } },
  'lounge-b': { name: 'Lounge B', x: 8, y: 62, w: 36, h: 24, door: { x: 44, y: 74 } },
  curb: { name: 'Curb side', x: 8, y: 102, w: 48, h: 18, door: { x: 48, y: 102 } },
  park: { name: 'Car park', x: 62, y: 102, w: 30, h: 18, door: { x: 62, y: 111 } },
} satisfies Record<string, Room>
export type RoomId = keyof typeof ROOMS
export const ROOM_IDS = Object.keys(ROOMS) as RoomId[]

const HALL = 48
export function walk(from: RoomId, to: RoomId): Point[] {
  const [a, b] = [ROOMS[from].door, ROOMS[to].door]
  return [a, { x: HALL, y: a.y }, { x: HALL, y: b.y }, b]
}
export const walkMinutes = (from: RoomId, to: RoomId) => Math.max(2, Math.round(Math.abs(ROOMS[from].door.y - ROOMS[to].door.y) / 15))

/** The room behind a place name on a service request. */
export const roomOf = (place: string): RoomId => (place === 'Aircraft stand' ? 'stand' : (ROOM_IDS.find((id) => ROOMS[id].name === place) ?? 'arrival'))
