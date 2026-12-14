import type { DemoState, Flight } from '@/domain/model'

/** Service lines booked for the guests of a flight. */
export function linesOf(s: DemoState, f: Flight) {
  const journeys = s.journeys.filter((j) => j.flightId === f.id).map((j) => j.id)
  const orders = s.orders.filter((o) => journeys.includes(o.journeyId)).map((o) => o.id)
  return s.lines.filter((l) => orders.includes(l.orderId))
}
export function tasksOf(s: DemoState, f: Flight) {
  const lines = new Set(linesOf(s, f).map((l) => l.id))
  return s.tasks.filter((t) => lines.has(t.lineId))
}
