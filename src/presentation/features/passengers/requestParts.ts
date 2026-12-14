import { REQUEST_KINDS, REQUEST_TYPES, requestDue, requestOpen, type RequestKind, type RequestStatus, type ServiceRequest } from '@/domain/care'
import type { DemoState } from '@/domain/model'
import { diffMin, wita } from '@/domain/time'
import { maskedGuest } from './journey'

export const STEP_LABEL: Partial<Record<RequestStatus, string>> = { New: 'Accept', Accepted: 'On the way', OnTheWay: 'Mark done' }
export const kindsFor = (audience: 'guest' | 'fbo') => REQUEST_KINDS.filter((k) => REQUEST_TYPES[k].audience === audience)
export const kindOptions = (kinds: readonly RequestKind[]) => kinds.map((value) => ({ value, label: REQUEST_TYPES[value].name }))

/** Who asked: a guest alias or a flight number. */
export function requester(s: DemoState, r: ServiceRequest): string {
  const guest = s.guests.find((g) => g.id === r.guestId)
  return guest ? maskedGuest(guest) : (s.flights.find((f) => f.id === r.flightId)?.displayNo ?? 'Unknown')
}

/** Countdown to the promised time. Closed requests show when they ended. */
export function due(s: DemoState, r: ServiceRequest): { text: string; late: boolean } {
  if (!requestOpen(r)) return { text: `Closed ${wita(r.steps.at(-1)?.at ?? r.raisedAt)}`, late: false }
  const left = diffMin(requestDue(r), s.clock)
  return left < 0 ? { text: `${-left} min late`, late: true } : { text: `${left} min left`, late: false }
}
