import type { WorkItem } from './work'
import { conciergeReply, type ConciergeReply } from './concierge'
import { closeDesk, declineDesk, openDesk, seedCrowd, setAutoDesks, type AreaId, type CrowdState } from './crowd'
import { deviceDown } from './devices'
import { importReviews, openFollowUp, replyFeedback } from './feedback'
import type { Actor, DemoState, Guest, Journey, Language, RoleId, ServiceCode } from './model'
import { amendOrder, liveLine, nextId, type Amendment } from './orders'
import { addMin, at, diffMin, isBefore, wita } from './time'
import { fail, type Handlers, type Permissions, type Tx } from './tx'

// ---------------------------------------------------------------- service requests

export type RequestKind = 'luggage' | 'wheelchair' | 'buggy' | 'porter' | 'refreshment' | 'lost' | 'other' | 'crew' | 'hotel' | 'baggage' | 'catering' | 'onward'
export interface RequestType {
  name: string
  hint: string
  /** Guests ask from the phone; FBO requests belong to a flight. */
  audience: 'guest' | 'fbo'
  /** Whose phone it lands on. */
  team: 'concierge' | 'staff'
  /** Promised response time. */
  minutes: number
}
export const REQUEST_TYPES: Record<RequestKind, RequestType> = {
  luggage: { name: 'Luggage help', hint: 'Pick up, deliver or store bags', audience: 'guest', team: 'staff', minutes: 10 },
  wheelchair: { name: 'Wheelchair', hint: 'From the aircraft, lounge or car', audience: 'guest', team: 'staff', minutes: 10 },
  buggy: { name: 'Buggy ride', hint: 'Short ride inside the terminal area', audience: 'guest', team: 'staff', minutes: 8 },
  porter: { name: 'Meet me at the curb', hint: 'An officer waits at the drop-off point', audience: 'guest', team: 'concierge', minutes: 10 },
  refreshment: { name: 'Refreshment', hint: 'Water, towel or blanket', audience: 'guest', team: 'concierge', minutes: 5 },
  lost: { name: 'Lost item', hint: 'Describe the item and where you last had it', audience: 'guest', team: 'concierge', minutes: 15 },
  other: { name: 'Something else', hint: 'Tell the concierge what you need', audience: 'guest', team: 'concierge', minutes: 10 },
  crew: { name: 'Crew transport', hint: 'Crew pick-up and rest room', audience: 'fbo', team: 'concierge', minutes: 30 },
  hotel: { name: 'Hotel booking', hint: 'Rooms for crew or guests', audience: 'fbo', team: 'concierge', minutes: 45 },
  baggage: { name: 'Baggage handling', hint: 'Unload, tag and deliver', audience: 'fbo', team: 'staff', minutes: 20 },
  catering: { name: 'Aircraft catering', hint: 'Meals and galley stock', audience: 'fbo', team: 'staff', minutes: 60 },
  onward: { name: 'Onward transport', hint: 'Car, shuttle or helicopter', audience: 'fbo', team: 'concierge', minutes: 30 },
}
export const REQUEST_KINDS = Object.keys(REQUEST_TYPES) as RequestKind[]
export const PLACES = ['Aircraft stand', 'Lounge A', 'Lounge B', 'Arrival hall', 'Curb side', 'Car park'] as const

export type RequestStatus = 'New' | 'Accepted' | 'OnTheWay' | 'Done' | 'Cancelled'
export interface ServiceRequest {
  id: string
  kind: RequestKind
  guestId?: string
  flightId?: string
  place: string
  qty: number
  detail: string
  wantedAt: string
  raisedAt: string
  raisedBy: Actor
  status: RequestStatus
  /** The officer who accepted it. */
  officer?: string
  steps: { at: string; text: string }[]
  rating?: number
}
const NEXT: Partial<Record<RequestStatus, RequestStatus>> = { New: 'Accepted', Accepted: 'OnTheWay', OnTheWay: 'Done' }
export const nextRequestStep = (r: ServiceRequest) => NEXT[r.status]
export const requestOpen = (r: ServiceRequest) => r.status !== 'Done' && r.status !== 'Cancelled'
export const requestDue = (r: ServiceRequest) => addMin(r.wantedAt, REQUEST_TYPES[r.kind].minutes)

// ---------------------------------------------------------------- what a flight has arranged

export interface FboSkip {
  flightId: string
  kind: RequestKind
}
const FBO_KINDS = REQUEST_KINDS.filter((k) => REQUEST_TYPES[k].audience === 'fbo')
/** An order line that covers the same need, so nobody asks twice. */
const COVERED_BY: Partial<Record<RequestKind, ServiceCode>> = { baggage: 'SVC-GH', catering: 'SVC-CAT', onward: 'SVC-TRP' }
export type FboProgress = 'Missing' | 'Not needed' | 'On the order' | RequestStatus
export interface FboItem {
  kind: RequestKind
  progress: FboProgress
  request?: ServiceRequest
  /** The order line, when the service order covers it. */
  lineId?: string
}
export function fboChecklist(s: DemoState, flightId: string): FboItem[] {
  const journeys = s.journeys.filter((j) => j.flightId === flightId)
  const orders = s.orders.filter((o) => o.confirmedAt && journeys.some((j) => j.id === o.journeyId))
  return FBO_KINDS.map((kind): FboItem => {
    const request = s.serviceRequests.findLast((r) => r.flightId === flightId && r.kind === kind && r.status !== 'Cancelled')
    if (request) return { kind, request, progress: request.status }
    const line = s.lines.find((l) => l.serviceCode === COVERED_BY[kind] && liveLine(l) && orders.some((o) => o.id === l.orderId))
    if (line) return { kind, lineId: line.id, progress: 'On the order' }
    return { kind, progress: s.fboSkipped.some((x) => x.flightId === flightId && x.kind === kind) ? 'Not needed' : 'Missing' }
  })
}

// ---------------------------------------------------------------- conversations

export interface ChatMessage {
  from: 'guest' | 'ai' | 'concierge'
  text: string
  at: string
  voice?: boolean
  reply?: Omit<ConciergeReply, 'text'>
}
/** One thread per guest. The assistant answers until a person takes over. */
export interface Conversation {
  id: string
  guestId: string
  mode: 'ai' | 'person'
  /** Set while the guest waits for a person. */
  waitingSince?: string
  messages: ChatMessage[]
}

// ---------------------------------------------------------------- One ID touchpoints

export const TOUCHPOINTS = { curb: 'Curb side', checkin: 'Check-in', security: 'Security', boarding: 'Boarding' } as const
export type TouchpointId = keyof typeof TOUCHPOINTS
export interface TouchpointPass {
  id: string
  guestId: string
  point: TouchpointId
  method: 'face' | 'document'
  at: string
}

export interface CareState extends CrowdState {
  serviceRequests: ServiceRequest[]
  conversations: Conversation[]
  touchpoints: TouchpointPass[]
  /** FBO services a flight does not need. */
  fboSkipped: FboSkip[]
}
export type CareCommand =
  | { type: 'requestService'; kind: RequestKind; guestId?: string; flightId?: string; place: string; qty: number; detail: string; wantedAt?: string }
  | { type: 'advanceRequest'; serviceRequestId: string }
  | { type: 'cancelRequest'; serviceRequestId: string; reason: string }
  | { type: 'rateRequest'; serviceRequestId: string; rating: number }
  | { type: 'askConcierge'; text: string; voice?: boolean }
  | { type: 'callConcierge' }
  | { type: 'messageGuest'; guestId: string; text: string }
  | { type: 'closeChat'; conversationId: string }
  | { type: 'passTouchpoint'; guestId: string; point: TouchpointId; method: TouchpointPass['method'] }
  | { type: 'setPreference'; guestId: string; preference: string; language: Language }
  | { type: 'createJourney'; accountId: string; flightId: string; guestIds: string[] }
  | ({ type: 'amendOrder' } & Amendment)
  | { type: 'takeChat'; conversationId: string }
  | ({ type: 'skipFbo' } & FboSkip)
  | { type: 'openDesk'; area: AreaId }
  | { type: 'closeDesk'; area: AreaId }
  | { type: 'declineDesk'; area: AreaId; reason: string }
  | { type: 'setAutoDesks'; on: boolean }
  | { type: 'importReviews' }
  | { type: 'replyFeedback'; feedbackId: string; text: string }
  | { type: 'openFollowUp'; feedbackId: string }

export const carePermissions: Permissions<CareCommand> = {
  requestService: ['guest', 'concierge'],
  advanceRequest: ['concierge', 'staff'],
  cancelRequest: ['guest', 'concierge'],
  rateRequest: ['guest'],
  askConcierge: ['guest'],
  callConcierge: ['guest'],
  messageGuest: ['concierge'],
  closeChat: ['concierge'],
  passTouchpoint: ['concierge', 'avsec', 'guest'],
  setPreference: ['guest', 'concierge'],
  createJourney: ['concierge'],
  amendOrder: ['concierge'],
  takeChat: ['concierge'],
  skipFbo: ['concierge'],
  // The area decides which of these three may act.
  openDesk: ['concierge', 'duty', 'avsec'],
  closeDesk: ['concierge', 'duty', 'avsec'],
  declineDesk: ['concierge', 'duty', 'avsec'],
  setAutoDesks: ['concierge'],
  importReviews: ['concierge', 'system'],
  replyFeedback: ['concierge'],
  openFollowUp: ['concierge'],
}

const GUEST = 'PAX-001'
const JOINED: Record<Language, string> = {
  ID: 'Saya concierge lead. Saya ambil alih percakapan ini.',
  EN: 'This is the concierge lead. I have taken over this conversation.',
  ZH: '我是礼宾主管，现在由我为您服务。',
  JA: 'コンシェルジュ責任者です。ここからは私が対応します。',
}
export const ownGuest = (tx: Tx, guestId: string | undefined) => {
  if (tx.actor === 'guest' && guestId !== GUEST) fail('forbidden', 'Guests act for themselves only')
}
function threadOf(tx: Tx, guest: Guest): Conversation {
  const found = tx.s.conversations.find((c) => c.guestId === guest.id)
  if (found) return found
  const thread: Conversation = { id: tx.id('CHT'), guestId: guest.id, mode: 'ai', messages: [] }
  tx.s.conversations.push(thread)
  return tx.s.conversations.at(-1) as Conversation
}
function handOver(tx: Tx, thread: Conversation, guest: Guest) {
  Object.assign(thread, { mode: 'person', waitingSince: thread.waitingSince ?? tx.s.clock })
  tx.emit('ChatHandedOver', guest.id, `${guest.name} waits for a concierge`, { roles: ['concierge'], title: `${guest.name} waits for a person in chat`, to: `/passengers/concierge?chat=${thread.id}` })
}

export const careHandlers: Handlers<CareCommand> = {
  requestService: (tx, c) => {
    const { s } = tx
    ownGuest(tx, c.guestId)
    const kind = REQUEST_TYPES[c.kind]
    const guest = c.guestId ? tx.get(s.guests, c.guestId, 'Guest') : undefined
    const flight = c.flightId ? tx.get(s.flights, c.flightId, 'Flight') : undefined
    if (!guest && !flight) fail('invalid', 'Pick a guest or a flight')
    if (!Number.isInteger(c.qty) || c.qty < 1) fail('invalid', 'Set a number of 1 or more')
    if (c.wantedAt && isBefore(c.wantedAt, s.clock)) fail('invalid', `${wita(c.wantedAt)} has passed. Pick a later time.`)
    if ((c.kind === 'other' || c.kind === 'lost') && !c.detail.trim()) fail('invalid', 'Tell us a little more')
    const twin = s.serviceRequests.find((r) => requestOpen(r) && r.kind === c.kind && r.guestId === c.guestId && r.flightId === c.flightId)
    if (twin && c.kind !== 'other') fail('conflict', `${twin.id} already asks for this and is ${twin.status === 'New' ? 'waiting for an officer' : 'in progress'}`)
    const r: ServiceRequest = {
      id: tx.id('SRV'), kind: c.kind, guestId: guest?.id, flightId: flight?.id, place: c.place, qty: c.qty, detail: c.detail, wantedAt: c.wantedAt ?? s.clock, raisedAt: s.clock, raisedBy: tx.actor, status: 'New',
      steps: [{ at: s.clock, text: 'Request sent' }],
    }
    s.serviceRequests.push(r)
    tx.emit('ServiceRequested', r.id, `${kind.name} for ${guest?.name ?? flight?.displayNo} at ${r.place}`, { roles: [kind.team], title: `${kind.name} at ${r.place}`, to: kind.team === 'staff' ? '/staff/requests' : `/passengers/requests?id=${r.id}` })
    tx.message = `${r.id} sent. Someone responds within ${kind.minutes} minutes.`
  },
  advanceRequest: (tx, c) => {
    const r = tx.get(tx.s.serviceRequests, c.serviceRequestId, 'Service request')
    const next = NEXT[r.status] ?? fail('conflict', `${r.id} is ${r.status}`)
    r.status = next
    r.officer ??= tx.actor === 'staff' ? 'Ground operator A' : 'Concierge lead'
    const text = { Accepted: `${r.officer} accepted your request`, OnTheWay: `${r.officer} is on the way to ${r.place}`, Done: 'Completed' }[next as 'Accepted' | 'OnTheWay' | 'Done']
    r.steps.push({ at: tx.s.clock, text })
    tx.emit('ServiceRequestMoved', r.id, `${r.id} ${REQUEST_TYPES[r.kind].name}: ${text}`)
  },
  cancelRequest: (tx, c) => {
    const r = tx.get(tx.s.serviceRequests, c.serviceRequestId, 'Service request')
    ownGuest(tx, r.guestId)
    if (!requestOpen(r)) fail('conflict', `${r.id} is ${r.status}`)
    if (!c.reason.trim()) fail('invalid', 'Give a reason')
    r.status = 'Cancelled'
    r.steps.push({ at: tx.s.clock, text: `Cancelled: ${c.reason}` })
    tx.emit('ServiceRequestCancelled', r.id, `${r.id} cancelled: ${c.reason}`)
  },
  rateRequest: (tx, c) => {
    const r = tx.get(tx.s.serviceRequests, c.serviceRequestId, 'Service request')
    ownGuest(tx, r.guestId)
    if (r.status !== 'Done') fail('conflict', 'Rate it after the service is done')
    r.rating = c.rating
    tx.emit('ServiceRequestRated', r.id, `${r.id} rated ${c.rating} of 5`)
  },
  askConcierge: (tx, c) => {
    const text = c.text.trim()
    if (!text) fail('invalid', 'Type a message')
    const guest = tx.get(tx.s.guests, GUEST, 'Guest')
    const thread = threadOf(tx, guest)
    thread.messages.push({ from: 'guest', text, at: tx.s.clock, voice: c.voice })
    if (thread.mode === 'person') {
      thread.waitingSince ??= tx.s.clock
      tx.emit('ChatMessage', guest.id, `${guest.name}: ${text}`, { roles: ['concierge'], title: `${guest.name} wrote in chat`, to: `/passengers/concierge?chat=${thread.id}` })
      return
    }
    const { text: answer, ...reply } = conciergeReply(text, tx.s)
    thread.messages.push({ from: 'ai', text: answer, at: tx.s.clock, reply })
    if (reply.handover) handOver(tx, thread, guest)
  },
  callConcierge: (tx) => {
    const guest = tx.get(tx.s.guests, GUEST, 'Guest')
    const thread = threadOf(tx, guest)
    if (thread.mode === 'person') fail('conflict', 'A concierge already has this conversation')
    handOver(tx, thread, guest)
    tx.message = 'A concierge reads this conversation and replies here'
  },
  messageGuest: (tx, c) => {
    const guest = tx.get(tx.s.guests, c.guestId, 'Guest')
    if (!c.text.trim()) fail('invalid', 'Type a message')
    const thread = threadOf(tx, guest)
    thread.messages.push({ from: 'concierge', text: c.text.trim(), at: tx.s.clock })
    Object.assign(thread, { mode: 'person', waitingSince: undefined })
    tx.emit('ChatMessage', guest.id, `Concierge to ${guest.name}: ${c.text.trim()}`, guest.id === GUEST ? { roles: ['guest'], title: 'The concierge replied', to: '/guest/concierge' } : undefined)
  },
  closeChat: (tx, c) => {
    const thread = tx.get(tx.s.conversations, c.conversationId, 'Conversation')
    Object.assign(thread, { mode: 'ai', waitingSince: undefined })
    thread.messages.push({ from: 'concierge', text: 'I return you to the assistant. Call me again at any time.', at: tx.s.clock })
    tx.emit('ChatReturned', thread.guestId, `${thread.id} returned to the assistant`)
  },
  passTouchpoint: (tx, c) => {
    const { s } = tx
    ownGuest(tx, c.guestId)
    const guest = tx.get(s.guests, c.guestId, 'Guest')
    const done = s.touchpoints.find((t) => t.guestId === guest.id && t.point === c.point)
    if (done) fail('conflict', `${guest.name} already passed ${TOUCHPOINTS[c.point]}`)
    if (c.method === 'face' && !guest.biometricConsent) fail('conflict', `${guest.name} has not given biometric consent. Use the document check.`)
    if (c.method === 'face' && deviceDown(s, 'Biometric gate')) fail('conflict', 'The biometric gates are offline. Use the document check.')
    s.touchpoints.push({ id: tx.id('TPT'), guestId: guest.id, point: c.point, method: c.method, at: s.clock })
    tx.emit('TouchpointPassed', guest.id, `${guest.name} passed ${TOUCHPOINTS[c.point]} by ${c.method === 'face' ? 'face match (simulated)' : 'document check'}`)
  },
  setPreference: (tx, c) => {
    ownGuest(tx, c.guestId)
    const guest = tx.get(tx.s.guests, c.guestId, 'Guest')
    Object.assign(guest, { preference: c.preference.trim() || 'No preference recorded', language: c.language })
    tx.emit('PreferenceChanged', guest.id, `${guest.name} prefers: ${guest.preference}`, tx.actor === 'guest' ? { roles: ['concierge'], title: `${guest.name} changed a preference`, to: `/data/guests?q=${guest.id}` } : undefined)
  },
  createJourney: (tx, c) => {
    const { s } = tx
    const account = tx.get(s.accounts, c.accountId, 'Account')
    const flight = tx.get(s.flights, c.flightId, 'Flight')
    if (flight.status === 'landed' || flight.status === 'departed') fail('conflict', `${flight.displayNo} has ${flight.status}. Pick a later flight.`)
    const guests = [...new Set(c.guestIds)].map((id) => tx.get(s.guests, id, 'Guest'))
    if (guests.length === 0) fail('invalid', 'Pick at least one guest')
    const stranger = guests.find((g) => g.accountId !== account.id)
    if (stranger) fail('invalid', `${stranger.name} belongs to another account`)
    const taken = s.journeys.find((j) => j.flightId === flight.id)
    if (taken) fail('conflict', `${flight.displayNo} already has journey ${taken.id}. Open it to add services.`)
    const journey: Journey = { id: nextId(tx, 'JRN', s.journeys), accountId: account.id, flightId: flight.id, guestIds: guests.map((g) => g.id), conciergeId: 'ST-001', status: 'registered', clearance: 'Authorized processing pending (simulated)', notifications: [{ at: s.clock, text: `Your journey on ${flight.displayNo} is registered.` }] }
    s.journeys.push(journey)
    tx.emit('JourneyRegistered', journey.id, `${journey.id} registered: ${guests.map((g) => g.name).join(', ')} on ${flight.displayNo}`, { roles: ['duty'], title: `${journey.id} on ${flight.displayNo}`, to: `/passengers/${journey.id}` }, journey.id)
    tx.message = `${journey.id} is ready. Quote its services next.`
  },
  amendOrder,
  takeChat: (tx, c) => {
    const thread = tx.get(tx.s.conversations, c.conversationId, 'Conversation')
    if (thread.mode === 'person' && !thread.waitingSince) fail('conflict', 'A concierge already has this conversation')
    Object.assign(thread, { mode: 'person', waitingSince: undefined })
    thread.messages.push({ from: 'concierge', text: JOINED[tx.s.guests.find((g) => g.id === thread.guestId)?.language ?? 'EN'], at: tx.s.clock })
    tx.emit('ChatTaken', thread.guestId, `The concierge lead joined ${thread.id}`)
  },
  skipFbo: (tx, c) => {
    const flight = tx.get(tx.s.flights, c.flightId, 'Flight')
    const entry = fboChecklist(tx.s, flight.id).find((x) => x.kind === c.kind) ?? fail('invalid', `${REQUEST_TYPES[c.kind].name} is a guest service`)
    if (entry.request || entry.lineId) fail('conflict', `${entry.request?.id ?? entry.lineId} already covers ${REQUEST_TYPES[c.kind].name.toLowerCase()}`)
    const skipped = entry.progress === 'Not needed'
    if (skipped) tx.s.fboSkipped = tx.s.fboSkipped.filter((x) => x.flightId !== flight.id || x.kind !== c.kind)
    else tx.s.fboSkipped.push({ flightId: flight.id, kind: c.kind })
    tx.emit('FboChecklistChanged', flight.id, `${flight.displayNo}: ${REQUEST_TYPES[c.kind].name.toLowerCase()} ${skipped ? 'needed again' : 'not needed'}`)
  },
  openDesk,
  closeDesk,
  declineDesk,
  setAutoDesks,
  importReviews,
  replyFeedback,
  openFollowUp,
}

const request = (n: number, kind: RequestKind, who: Partial<Pick<ServiceRequest, 'guestId' | 'flightId'>>, place: string, time: string, status: RequestStatus, detail: string, qty = 1, wanted = time): ServiceRequest => {
  const officer = status === 'New' ? undefined : REQUEST_TYPES[kind].team === 'staff' ? 'Ground operator B' : 'Concierge lead'
  return {
    id: `SRV-${n}`, kind, ...who, place, qty, detail, wantedAt: at(wanted), raisedAt: at(time), raisedBy: 'concierge', status, officer,
    steps: [{ at: at(time), text: 'Request sent' }, ...(officer ? [{ at: addMin(at(time), 3), text: `${officer} accepted your request` }] : []), ...(status === 'Done' ? [{ at: addMin(at(wanted), 12), text: 'Completed' }] : [])],
  }
}
export const seedCare = (): CareState => ({
  ...seedCrowd(),
  fboSkipped: [{ flightId: 'FLT-010', kind: 'hotel' }, { flightId: 'FLT-010', kind: 'catering' }],
  serviceRequests: [
    request(901, 'wheelchair', { guestId: 'PAX-014' }, 'Aircraft stand', '08:55', 'New', 'Arrives on DEMO-113, needs a ramp', 1, '17:30'),
    request(902, 'luggage', { guestId: 'PAX-005' }, 'Lounge A', '08:45', 'Accepted', 'Four bags to the car', 4),
    request(903, 'refreshment', { guestId: 'PAX-006' }, 'Lounge B', '08:40', 'Done', 'Blanket and warm water'),
    request(904, 'crew', { flightId: 'FLT-009' }, 'Aircraft stand', '08:30', 'Accepted', 'Two pilots to the rest room', 2, '11:20'),
    request(905, 'catering', { flightId: 'FLT-002' }, 'Aircraft stand', '08:50', 'New', 'Eight cold meals, one vegetarian', 8, '11:00'),
    request(906, 'hotel', { flightId: 'FLT-011' }, 'Arrival hall', '08:10', 'Done', 'Three rooms near the airport', 3),
  ],
  conversations: [
    {
      id: 'CHT-901', guestId: 'PAX-008', mode: 'person', waitingSince: at('08:52'),
      messages: [
        { from: 'guest', text: 'Can I get a meeting room with a screen at 11:30?', at: at('08:51') },
        { from: 'ai', text: 'I cannot answer that with confidence. I am handing you to a concierge so a person can help.', at: at('08:52'), reply: { intent: 'handover', language: 'EN', handover: true, sources: [] } },
      ],
    },
    {
      id: 'CHT-902', guestId: 'PAX-005', mode: 'ai',
      messages: [
        { from: 'guest', text: 'Wifi di lounge apa?', at: at('08:20') },
        { from: 'ai', text: 'Pilih jaringan BEA-Guest, lalu masukkan kode pass lounge Anda. Gratis dan berlaku 24 jam.', at: at('08:20'), reply: { intent: 'faq', language: 'ID', sources: ['Lounge Policy'] } },
      ],
    },
  ],
  touchpoints: [
    { id: 'TPT-901', guestId: 'PAX-005', point: 'curb', method: 'face', at: at('07:40') },
    { id: 'TPT-902', guestId: 'PAX-005', point: 'checkin', method: 'face', at: at('07:48') },
    { id: 'TPT-903', guestId: 'PAX-007', point: 'curb', method: 'document', at: at('08:02') },
  ],
})
export const requestsFor = (s: DemoState, team: RequestType['team']) => s.serviceRequests.filter((r) => REQUEST_TYPES[r.kind].team === team)

/** Open work of this module for one role. `work.ts` adds it to "Your work". */
export function careWork(s: DemoState, role: RoleId): WorkItem[] {
  if (role !== 'concierge') return []
  const name = (id?: string) => s.guests.find((g) => g.id === id)?.name ?? s.flights.find((f) => f.id === id)?.displayNo ?? ''
  return [
    ...s.conversations.filter((c) => c.waitingSince).map((c): WorkItem => ({ id: c.id, title: `Answer ${name(c.guestId)} in chat`, detail: `Waiting since ${wita(c.waitingSince!)}`, to: `/passengers/concierge?chat=${c.id}`, urgent: diffMin(s.clock, c.waitingSince!) >= 10 })),
    ...requestsFor(s, 'concierge').filter((r) => r.status === 'New').map((r): WorkItem => ({ id: r.id, title: `Accept ${r.id} ${REQUEST_TYPES[r.kind].name}`, detail: `${name(r.guestId ?? r.flightId)} at ${r.place}, due ${wita(requestDue(r))}`, to: `/passengers/requests?id=${r.id}`, urgent: isBefore(requestDue(r), s.clock) })),
  ]
}
