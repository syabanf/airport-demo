import type { DemoState, Guest, Journey } from '@/domain/model'
import { liveLine } from '@/domain/orders'
import { StatusPill, type Tone } from '../../ui/Badge'

/** Back-office lists show a guest by alias and id only. */
export const maskedGuest = (g: Guest) => `${g.name} · ${g.id}`

export const JOURNEY_STATUS: Record<Journey['status'], { label: string; tone: Tone }> = {
  registered: { label: 'Registered', tone: 'neutral' },
  planned: { label: 'Planned', tone: 'info' },
  'in-service': { label: 'In service', tone: 'info' },
  completed: { label: 'Completed', tone: 'success' },
}
export function JourneyStatus({ status }: { status: Journey['status'] }) {
  return <StatusPill tone={JOURNEY_STATUS[status].tone}>{JOURNEY_STATUS[status].label}</StatusPill>
}

export function journeyProgress(s: DemoState, j: Journey) {
  const order = s.orders.find((o) => o.journeyId === j.id)
  const lines = order ? s.lines.filter((l) => l.orderId === order.id && liveLine(l)) : []
  return { lines, done: lines.filter((l) => l.status === 'Verified' || l.status === 'Billed').length }
}
