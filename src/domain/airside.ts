import { airsideOfficers, airfieldStatus, CLOSES, FOD_KINDS, flightFromSlot, flightInfo, followsFeed, hasCamera, isDone, isLate, isOpenFinding, needsDecision, placeOf, riskOf, RUNWAY, SIZES, slotChecks, slotProposal, standOf, standProblem, stayConflict, stays, stayWith, stepLabel, suggestStand, turnSteps, weatherImpacts, weatherNow } from './airsideRules'
import type { Detection, Finding, FodKind, Inspection, Sighting, SlotDecision, SlotInput, SlotRequest, Species, StandProposal, Stay, StepId, WeatherDecision, WeatherLevel, WeatherState, Zone } from './airsideRules'
import { deviceDown } from './devices'
import type { DemoState, RoleId } from './model'
import { nextRecordId } from './records'
import { FOD_SAMPLES, weatherFor } from './seedAirside'
import { diffMin, isBefore, wita } from './time'
import { fail, raiseAlert, type Handlers, type Permissions, type Tx } from './tx'
import type { WorkItem } from './work'

export { airfieldStatus, flightInfo, weatherNow }
export type { AircraftSize, Condition, FlightInfo } from './airsideRules'
export { seedAirside } from './seedAirside'

/** M2 flight operations and airside. */
export interface AirsideState {
  slots: SlotRequest[]
  standProposals: StandProposal[]
  detections: Detection[]
  findings: Finding[]
  runway: { status: 'open' | 'hold'; since: string; reason: string }
  inspections: Inspection[]
  sightings: Sighting[]
  weather: WeatherState
  weatherDecisions: WeatherDecision[]
}

export type AirsideCommand =
  | { type: 'changeEstimate'; flightId: string; time: string; reason: string }
  | { type: 'setFlightActual'; flightId: string; time: string }
  | ({ type: 'requestSlot' } & SlotInput)
  | { type: 'setSlotPermit'; slotId: string; permitNo: string }
  | { type: 'moveSlot'; slotId: string; time: string }
  | { type: 'decideSlot'; slotId: string; decision: SlotDecision; reason: string }
  | { type: 'proposeStands' }
  | { type: 'allocateStand'; flightId: string; stand: string; reason: string }
  | { type: 'rejectStandProposal'; proposalId: string; reason: string }
  | { type: 'simulateApronCamera'; flightId: string }
  | { type: 'confirmTurnStep'; detectionId: string }
  | { type: 'correctTurnStep'; detectionId: string; time: string; reason: string }
  | { type: 'logTurnStep'; flightId: string; step: StepId; time: string }
  | { type: 'simulateFod' }
  | { type: 'dispatchFod'; findingId: string; officerId: string }
  | { type: 'removeFod'; findingId: string; note: string }
  | { type: 'verifyFod'; findingId: string }
  | { type: 'dismissFod'; findingId: string; reason: string }
  | { type: 'holdRunway'; reason: string }
  | { type: 'reopenRunway'; reason: string }
  | { type: 'logInspection'; surface: Inspection['surface']; note: string; finding?: { kind: FodKind; distanceM: number; offsetM: number } }
  | { type: 'logSighting'; species: Species; count: number; zone: Zone }
  | { type: 'simulateBirdStrikeRisk' }
  | { type: 'assignDispersal'; sightingId: string; officerId: string; method: string }
  | { type: 'completeDispersal'; sightingId: string; result: string }
  | { type: 'simulateWeather'; level: WeatherLevel }
  | { type: 'decideWeatherImpact'; flightId: string; decision: WeatherDecision['decision']; reason: string }

export const airsidePermissions: Permissions<AirsideCommand> = {
  changeEstimate: ['airside'],
  setFlightActual: ['airside'],
  requestSlot: ['airside', 'concierge'],
  setSlotPermit: ['airside', 'concierge'],
  moveSlot: ['airside'],
  decideSlot: ['airside'],
  proposeStands: ['airside'],
  allocateStand: ['airside'],
  rejectStandProposal: ['airside'],
  simulateApronCamera: ['system'],
  confirmTurnStep: ['airside', 'supervisor'],
  correctTurnStep: ['airside', 'supervisor'],
  logTurnStep: ['airside', 'supervisor'],
  simulateFod: ['system'],
  dispatchFod: ['airside'],
  removeFod: ['airside'],
  verifyFod: ['airside'],
  dismissFod: ['airside'],
  holdRunway: ['airside'],
  reopenRunway: ['airside'],
  logInspection: ['airside'],
  logSighting: ['airside'],
  simulateBirdStrikeRisk: ['system'],
  assignDispersal: ['airside'],
  completeDispersal: ['airside'],
  simulateWeather: ['system'],
  decideWeatherImpact: ['airside'],
}

// ---------------------------------------------------------------- helpers

const needReason = (reason: string, what: string) => void (reason.trim() || fail('invalid', `Give a reason for ${what}`))
function notInFuture(s: DemoState, time: string) {
  if (isBefore(s.clock, time)) fail('invalid', `${wita(time)} is still to come. The demo clock says ${wita(s.clock)}.`)
}
/** Closes the control room alerts that point to a record which is settled now. */
function resolveAlerts(tx: Tx, ref: string) {
  for (const a of tx.s.alerts) if (a.impactRefs.includes(ref)) a.status = 'Resolved'
}

const RUNWAY_REF = 'RWY-1028'

// ---------------------------------------------------------------- stands

const pendingOf = (s: DemoState, stay: Stay) => s.standProposals.find((p) => p.status === 'Pending' && (p.flightId === stay.arrival?.id || p.flightId === stay.departure?.id))
/** Proposals that still have their flight. */
export const openStandProposals = (s: DemoState) => s.standProposals.filter((p) => p.status === 'Pending' && s.flights.some((f) => f.id === p.flightId))

function proposeFor(tx: Tx, stay: Stay) {
  const best = suggestStand(stay, stays(tx.s))
  if (!best || best.stand === stay.lead.stand || pendingOf(tx.s, stay)) return
  tx.s.standProposals.push({ id: tx.id('STP'), flightId: stay.lead.id, from: stay.lead.stand, status: 'Pending', createdAt: tx.s.clock, ...best })
}
/** Proposes a stand for every aircraft without one, and for the later aircraft of each clash. */
function fixStands(tx: Tx) {
  for (const stay of stays(tx.s)) {
    if (stay.departure?.status === 'departed') continue
    const earlier = stays(tx.s).filter((o) => isBefore(o.from, stay.from) || (o.from === stay.from && o.lead.id < stay.lead.id))
    if (!stay.lead.stand || stayConflict(stay, earlier)) proposeFor(tx, stay)
  }
}

// ---------------------------------------------------------------- turnaround

const CAMERA_CONFIDENCE = [0.96, 0.91, 0.88, 0.72]
function stayToLog(s: DemoState, flightId: string): Stay {
  const stay = stayWith(s, flightId) ?? fail('not-found', `Flight ${flightId} does not exist`)
  if (stay.arrival && !isDone(stay.arrival)) fail('conflict', `${stay.arrival.displayNo} has not landed. Set its landing time on the flight schedule first.`)
  return stay
}
function addDetection(tx: Tx, d: Omit<Detection, 'id'>, late: number) {
  const flight = tx.get(tx.s.flights, d.flightId, 'Flight')
  tx.s.detections.push({ id: tx.id('CAM'), ...d })
  const text = `${flight.displayNo}: ${stepLabel(d.step)} at ${wita(d.at)}${late > 0 ? `, ${late} min behind plan` : ', on plan'}`
  tx.emit('TurnaroundStepSeen', flight.id, text, late > 5 ? { roles: ['supervisor', 'airside'], title: text, to: `/airside/acdm?id=${flight.id}` } : undefined)
  tx.message = text
}

// ---------------------------------------------------------------- findings and weather

function addFinding(tx: Tx, f: Pick<Finding, 'kind' | 'sizeCm' | 'distanceM' | 'offsetM' | 'confidence' | 'source'>): Finding {
  const finding: Finding = { id: tx.id('FOD'), status: 'New', foundAt: tx.s.clock, history: [{ at: tx.s.clock, text: f.source === 'radar' ? 'Detected by the FOD radar' : 'Found during an inspection round' }], ...f }
  tx.s.findings.push(finding)
  const ev = tx.emit('FodDetected', finding.id, `${FOD_KINDS[f.kind]}, ${placeOf(finding)}`, { roles: ['airside', 'duty'], title: `${finding.id}: ${FOD_KINDS[f.kind]} on the runway`, to: `/airside/safety?id=${finding.id}` })
  raiseAlert(tx, { sourceEventId: ev.id, title: `${FOD_KINDS[f.kind]} on ${RUNWAY.name}`, detail: `${placeOf(finding)}, confidence ${Math.round(f.confidence * 100)}%. The airside controller decides about the runway.`, severity: 'critical', origin: f.source === 'radar' ? 'AI-assisted rule' : 'rule', impactRefs: [finding.id] })
  tx.message = `${finding.id}: ${FOD_KINDS[f.kind]}, ${placeOf(finding)}`
  return finding
}
/** Moves a finding one step on and refuses any other order. */
function moveFinding(tx: Tx, id: string, from: readonly Finding['status'][], to: Finding['status'], text: string): Finding {
  const f = tx.get(tx.s.findings, id, 'Finding')
  if (!from.includes(f.status)) fail('conflict', `${f.id} is ${f.status}. This step needs ${from.join(' or ')}.`)
  f.status = to
  f.history.push({ at: tx.s.clock, text })
  tx.emit(`Fod${to}`, f.id, `${f.id}: ${text}`)
  if (!isOpenFinding(f)) resolveAlerts(tx, f.id)
  return f
}
function officerName(tx: Tx, officerId: string): string {
  return (airsideOfficers(tx.s).find((x) => x.id === officerId) ?? fail('invalid', 'Pick an officer of the airside team')).name
}
function addSighting(tx: Tx, x: Pick<Sighting, 'species' | 'count' | 'zone' | 'source'>): Sighting {
  const sighting: Sighting = { id: tx.id('WLD'), at: tx.s.clock, risk: riskOf(x.count, x.zone, x.species), ...x }
  tx.s.sightings.push(sighting)
  const text = `${x.count} × ${x.species.toLowerCase()} at ${x.zone.toLowerCase()}, risk ${sighting.risk.toLowerCase()}`
  const ev = tx.emit('WildlifeSighted', sighting.id, text, sighting.risk === 'High' ? { roles: ['airside', 'duty'], title: text, to: `/airside/safety?tab=wildlife&id=${sighting.id}` } : undefined)
  if (sighting.risk === 'High') raiseAlert(tx, { sourceEventId: ev.id, title: `Bird strike risk at ${x.zone.toLowerCase()}`, detail: `${text}. Assign a dispersal task before the next movement.`, severity: 'warning', origin: x.source === 'radar' ? 'AI-assisted rule' : 'rule', impactRefs: [sighting.id] })
  tx.message = text
  return sighting
}

// ---------------------------------------------------------------- commands

function openSlot(tx: Tx, id: string): SlotRequest {
  const r = tx.get(tx.s.slots, id, 'Slot request')
  if (r.status === 'Approved' || r.status === 'Rejected') fail('conflict', `${r.id} is already ${r.status.toLowerCase()}`)
  return r
}

export const airsideHandlers: Handlers<AirsideCommand> = {
  changeEstimate: (tx, c) => {
    const { s } = tx
    const flight = tx.get(s.flights, c.flightId, 'Flight')
    if (isDone(flight)) fail('conflict', `${flight.displayNo} has already ${flight.status}`)
    if (followsFeed(s, flight)) fail('conflict', `Guest services follow ${flight.displayNo}, so its estimate comes from the airport database. Send the update through that feed.`)
    if (isBefore(c.time, s.clock)) fail('invalid', `${wita(c.time)} has passed. Enter a later time.`)
    if (isBefore(CLOSES, c.time)) fail('invalid', 'The airport closes at 22:00. Enter an earlier time.')
    needReason(c.reason, 'the new estimate')
    const stay = stayWith(s, flight.id)
    const [arrival, departure] = [stay?.arrival, stay?.departure].map((f) => (f?.id === flight.id ? c.time : f?.estimatedAt))
    if (arrival && departure && !isBefore(arrival, departure)) fail('conflict', flight.direction === 'arrival' ? `The same aircraft leaves as ${stay?.departure?.displayNo} at ${wita(departure)}. Move that departure first.` : `The same aircraft arrives as ${stay?.arrival?.displayNo} at ${wita(arrival)}. Enter a later time.`)
    Object.assign(flight, { previousEstimate: flight.estimatedAt, estimatedAt: c.time, updatedAt: s.clock })
    flight.status = isLate(flight) ? 'delayed' : 'scheduled'
    const text = `${flight.displayNo} estimate ${wita(flight.previousEstimate ?? flight.scheduledAt)} → ${wita(c.time)}: ${c.reason}`
    tx.emit('FlightScheduleUpdated', flight.id, text, { roles: ['duty', 'supervisor', 'concierge'], title: text, to: `/airside?id=${flight.id}` })
    for (const j of s.journeys.filter((x) => x.flightId === flight.id)) j.notifications.push({ at: s.clock, text: `${flight.displayNo} is now expected at ${wita(c.time)} WITA.` })
    // A proposal made for the old time no longer holds.
    for (const p of s.standProposals) if (p.flightId === flight.id && p.status === 'Pending') Object.assign(p, { status: 'Rejected', decidedAt: s.clock, note: 'The estimate changed' })
    const before = openStandProposals(s).length
    fixStands(tx)
    if (openStandProposals(s).length > before) tx.message = `${flight.displayNo} is now expected at ${wita(c.time)}. A stand proposal waits for you.`
  },
  setFlightActual: (tx, c) => {
    const { s } = tx
    const flight = tx.get(s.flights, c.flightId, 'Flight')
    const landing = flight.direction === 'arrival'
    const verb = landing ? 'landed' : 'departed'
    if (isDone(flight)) fail('conflict', `${flight.displayNo} has already ${flight.status}`)
    notInFuture(s, c.time)
    if (diffMin(flight.estimatedAt, c.time) > 60) fail('invalid', `${flight.displayNo} is expected at ${wita(flight.estimatedAt)}. ${wita(c.time)} is more than an hour early, so change the estimate first.`)
    if (s.runway.status === 'hold' && !isBefore(c.time, s.runway.since)) fail('conflict', `The runway is on hold since ${wita(s.runway.since)}. Reopen it or enter an earlier time.`)
    const inbound = landing ? undefined : stayWith(s, flight.id)?.arrival
    if (inbound && !isDone(inbound)) fail('conflict', `The aircraft arrives as ${inbound.displayNo}. Set its landing time first.`)
    Object.assign(flight, { previousEstimate: flight.estimatedAt, estimatedAt: c.time, status: verb, updatedAt: s.clock })
    tx.emit(landing ? 'FlightLanded' : 'FlightDeparted', flight.id, `${flight.displayNo} ${verb} at ${wita(c.time)}`, { roles: ['duty', 'supervisor', 'concierge'], title: `${flight.displayNo} ${verb}`, to: `/airside?id=${flight.id}` })
  },

  requestSlot: (tx, c) => {
    const { s } = tx
    const { type: _, ...input } = c
    tx.get(s.accounts, c.accountId, 'Operator')
    const registration = c.registration.trim().toUpperCase()
    if (!/^[A-Z0-9-]{4,8}$/.test(registration)) fail('invalid', 'Enter the registration with 4 to 8 letters, digits or dashes, for example PK-X21')
    if (!c.place.trim()) fail('invalid', `Enter the ${c.direction === 'arrival' ? 'origin' : 'destination'}`)
    const { seats } = SIZES[c.size]
    if (!Number.isInteger(c.pax) || c.pax < 0 || c.pax > seats) fail('invalid', `A ${c.size} aircraft carries 0 to ${seats} passengers`)
    if (isBefore(c.time, s.clock)) fail('invalid', `${wita(c.time)} has passed. Ask for a later time.`)
    const twin = s.slots.find((r) => r.registration === registration && r.time === c.time && r.status !== 'Rejected')
    if (twin) fail('conflict', `${twin.id} already asks for ${registration} at ${wita(c.time)}`)
    const slot: SlotRequest = { ...input, id: tx.id('SLT'), registration, place: c.place.trim(), permitNo: c.permitNo.trim().toUpperCase(), status: 'Requested', requestedAt: s.clock }
    s.slots.push(slot)
    tx.emit('SlotRequested', slot.id, `${registration}, ${c.size} ${c.direction} at ${wita(c.time)}`, { roles: ['airside'], title: `${slot.id}: slot request for ${wita(c.time)}`, to: `/airside/slots?id=${slot.id}` })
    tx.message = `${slot.id} is in the queue`
  },
  setSlotPermit: (tx, c) => {
    const r = openSlot(tx, c.slotId)
    const permitNo = c.permitNo.trim().toUpperCase()
    if (!permitNo) fail('invalid', 'Enter the permit number')
    Object.assign(r, { permitNo, status: 'Requested' })
    tx.emit('SlotPermitAdded', r.id, `Permit ${permitNo} added to ${r.id}`)
  },
  moveSlot: (tx, c) => {
    const r = openSlot(tx, c.slotId)
    if (isBefore(c.time, tx.s.clock)) fail('invalid', `${wita(c.time)} has passed. Pick a later time.`)
    tx.emit('SlotMoved', r.id, `${r.id} moved from ${wita(r.time)} to ${wita(c.time)} after agreement with the operator`)
    Object.assign(r, { time: c.time, status: 'Requested' })
  },
  decideSlot: (tx, c) => {
    const { s } = tx
    const r = openSlot(tx, c.slotId)
    needReason(c.reason, 'the decision')
    if (r.status === c.decision) fail('conflict', `${r.id} is already ${c.decision.toLowerCase()}`)
    if (c.decision === 'Approved') {
      if (isBefore(r.time, s.clock)) fail('conflict', `${wita(r.time)} has passed. Move the slot first.`)
      const failed = slotChecks(s, r).find((x) => x.state === 'fail')
      if (failed) fail(failed.label === 'Runway capacity' || failed.label === 'Stand' ? 'capacity' : 'conflict', `${r.id} cannot be approved. ${failed.label}: ${failed.detail}.`)
    }
    const proposal = slotProposal(s, r)
    Object.assign(r, { status: c.decision, decidedAt: s.clock, reason: c.reason, overrode: proposal.decision !== c.decision })
    if (c.decision === 'Approved') {
      const flight = flightFromSlot(s, r, nextRecordId('FLT', s.flights, s.counters))
      r.flightId = flight.id
      s.flights.push(flight)
      fixStands(tx)
      tx.message = `${flight.displayNo} is in the schedule. Its stand proposal waits for you.`
    }
    tx.emit(`Slot${c.decision}`, r.id, `${r.id} ${c.decision.toLowerCase()}: ${c.reason}`, { roles: ['concierge', 'duty'], title: `${r.id} ${c.decision.toLowerCase()}`, to: `/airside/slots?id=${r.id}` })
  },

  proposeStands: (tx) => {
    const { s } = tx
    const before = openStandProposals(s).length
    fixStands(tx)
    // A move is also worth a proposal when the guests save 200 m or more and the aircraft is not here yet.
    for (const stay of stays(s)) {
      const now = standOf(stay.lead.stand)
      const best = suggestStand(stay, stays(s))
      if (stay.arrival && !isDone(stay.arrival) && now && best && now.loungeM - (standOf(best.stand)?.loungeM ?? 0) >= 200) proposeFor(tx, stay)
    }
    const added = openStandProposals(s).length - before
    tx.message = added ? `${added} new stand proposal${added > 1 ? 's' : ''}` : 'The plan holds. No better stand is free.'
  },
  allocateStand: (tx, c) => {
    const { s } = tx
    const stay = stayWith(s, c.flightId) ?? fail('not-found', `Flight ${c.flightId} does not exist`)
    if (stay.departure?.status === 'departed') fail('conflict', `${stay.departure.displayNo} has departed`)
    if (stay.lead.stand === c.stand) fail('conflict', `${stay.lead.displayNo} already has ${c.stand}`)
    const problem = standProblem(stay, c.stand, stays(s))
    if (problem) fail('conflict', `${problem}. Pick another stand.`)
    const proposal = pendingOf(s, stay)
    const asProposed = proposal?.stand === c.stand
    if (!asProposed) needReason(c.reason, 'your own choice of stand')
    if (proposal) Object.assign(proposal, { status: asProposed ? 'Approved' : 'Overridden', decidedAt: s.clock, note: c.reason || 'Accepted as proposed' })
    for (const f of [stay.arrival, stay.departure]) if (f) tx.get(s.flights, f.id, 'Flight').stand = c.stand
    tx.emit('StandAllocated', stay.lead.id, `${stay.lead.displayNo} gets ${c.stand} from ${wita(stay.from)} to ${wita(stay.to)}`, { roles: ['supervisor', 'duty'], title: `${stay.lead.displayNo}: ${c.stand}`, to: `/airside/stands?id=${stay.lead.id}` })
  },
  rejectStandProposal: (tx, c) => {
    const p = tx.get(tx.s.standProposals, c.proposalId, 'Stand proposal')
    if (p.status !== 'Pending') fail('conflict', `${p.id} is already ${p.status.toLowerCase()}`)
    needReason(c.reason, 'the rejection')
    Object.assign(p, { status: 'Rejected', decidedAt: tx.s.clock, note: c.reason })
    tx.emit('StandProposalRejected', p.flightId, `${p.id} rejected, ${p.from ? `${p.from} stays` : 'the flight still needs a stand'}: ${c.reason}`)
  },

  simulateApronCamera: (tx, c) => {
    const { s } = tx
    if (deviceDown(s, 'Apron camera')) fail('conflict', 'Both apron cameras are offline. Log the time by hand.')
    const stay = stayToLog(s, c.flightId)
    if (!hasCamera(stay)) fail('conflict', `${stay.stand ?? 'This flight has no stand, so it'} has no camera. Log the time by hand.`)
    const next = turnSteps(s, stay).find((x) => !x.detection) ?? fail('conflict', 'The camera has seen every step of this turnaround')
    if (diffMin(next.planned, s.clock) > 60) fail('conflict', `${next.label} is planned at ${wita(next.planned)}. Move the demo clock closer to it first.`)
    addDetection(tx, { flightId: next.flightId, step: next.id, at: s.clock, confidence: CAMERA_CONFIDENCE[s.detections.length % CAMERA_CONFIDENCE.length] ?? 0.9, source: 'camera', status: 'Detected' }, next.late)
  },
  confirmTurnStep: (tx, c) => {
    const d = tx.get(tx.s.detections, c.detectionId, 'Detection')
    if (d.status !== 'Detected') fail('conflict', `${d.id} is already ${d.status.toLowerCase()}`)
    d.status = 'Confirmed'
    tx.emit('DetectionConfirmed', d.flightId, `${stepLabel(d.step)} at ${wita(d.at)} confirmed`)
  },
  correctTurnStep: (tx, c) => {
    const d = tx.get(tx.s.detections, c.detectionId, 'Detection')
    notInFuture(tx.s, c.time)
    needReason(c.reason, 'the correction')
    if (c.time === d.at) fail('invalid', 'The time is the same. Confirm it, or enter another one.')
    tx.emit('DetectionCorrected', d.flightId, `${stepLabel(d.step)} corrected from ${wita(d.at)} to ${wita(c.time)}: ${c.reason}`)
    Object.assign(d, { at: c.time, seenAt: d.seenAt ?? d.at, status: 'Corrected', note: c.reason })
  },
  logTurnStep: (tx, c) => {
    const stay = stayToLog(tx.s, c.flightId)
    const step = turnSteps(tx.s, stay).find((x) => x.id === c.step) ?? fail('invalid', `${stepLabel(c.step)} is not part of this turnaround`)
    if (step.detection) fail('conflict', `${step.label} is already logged at ${wita(step.detection.at)}. Correct that time.`)
    notInFuture(tx.s, c.time)
    addDetection(tx, { flightId: step.flightId, step: step.id, at: c.time, confidence: 1, source: 'officer', status: 'Confirmed' }, Math.max(0, diffMin(c.time, step.planned)))
  },

  simulateFod: (tx) => {
    const { s } = tx
    if (deviceDown(s, 'FOD radar')) fail('conflict', 'Both FOD radars are offline. Log the object in an inspection round.')
    const n = s.findings.length
    const sample = FOD_SAMPLES[n % FOD_SAMPLES.length]!
    addFinding(tx, { ...sample, distanceM: (sample.distanceM + n * 130) % RUNWAY.lengthM, source: 'radar' })
  },
  dispatchFod: (tx, c) => {
    const name = officerName(tx, c.officerId)
    const busy = tx.s.findings.find((f) => f.status === 'Dispatched' && f.officerId === c.officerId)
    if (busy) fail('conflict', `${name} is still on the way to ${busy.id}. Pick another officer.`)
    moveFinding(tx, c.findingId, ['New'], 'Dispatched', `${name} sent to the object`).officerId = c.officerId
  },
  removeFod: (tx, c) => {
    moveFinding(tx, c.findingId, ['Dispatched'], 'Removed', `Object removed${c.note.trim() ? `: ${c.note.trim()}` : ''}`)
  },
  verifyFod: (tx, c) => {
    moveFinding(tx, c.findingId, ['Removed'], 'Verified', 'Second sweep clear, removal verified')
  },
  dismissFod: (tx, c) => {
    needReason(c.reason, 'the false alarm')
    moveFinding(tx, c.findingId, ['New', 'Dispatched'], 'Dismissed', `Closed as a false alarm: ${c.reason}`).note = c.reason
  },
  holdRunway: (tx, c) => {
    const { s } = tx
    if (s.runway.status === 'hold') fail('conflict', `The runway is already on hold since ${wita(s.runway.since)}`)
    needReason(c.reason, 'the hold')
    s.runway = { status: 'hold', since: s.clock, reason: c.reason }
    const next = s.flights.filter((f) => !isDone(f) && diffMin(f.estimatedAt, s.clock) <= 60)
    const ev = tx.emit('RunwayHeld', RUNWAY_REF, `${RUNWAY.name} on hold: ${c.reason}`, { roles: ['duty', 'supervisor', 'executive'], title: 'Runway on hold', to: '/airside/safety' })
    raiseAlert(tx, { sourceEventId: ev.id, title: 'Runway on hold', detail: `${c.reason}. ${next.length ? `${next.map((f) => f.displayNo).join(', ')} due within the hour.` : 'No movement is due within the hour.'}`, severity: 'critical', origin: 'rule', impactRefs: [RUNWAY_REF, ...next.map((f) => f.id)] })
  },
  reopenRunway: (tx, c) => {
    const { s } = tx
    if (s.runway.status === 'open') fail('conflict', 'The runway is open')
    const open = s.findings.filter(isOpenFinding)
    if (open.length) fail('conflict', `Verify or dismiss ${open.map((f) => f.id).join(', ')} before you reopen the runway`)
    needReason(c.reason, 'the reopening')
    const minutes = diffMin(s.clock, s.runway.since)
    s.runway = { status: 'open', since: s.clock, reason: c.reason }
    resolveAlerts(tx, RUNWAY_REF)
    tx.emit('RunwayReopened', RUNWAY_REF, `${RUNWAY.name} open again after ${minutes} min: ${c.reason}`, { roles: ['duty', 'supervisor', 'executive'], title: 'Runway open again', to: '/airside/safety' })
  },
  logInspection: (tx, c) => {
    const { s } = tx
    const found = c.finding
    if (found && !(found.distanceM >= 0 && found.distanceM <= RUNWAY.lengthM && Math.abs(found.offsetM) <= RUNWAY.widthM / 2)) fail('invalid', `The runway is ${RUNWAY.lengthM} m long and ${RUNWAY.widthM / 2} m wide on each side of the centre line`)
    const finding = found && addFinding(tx, { ...found, sizeCm: 5, confidence: 1, source: 'inspection' })
    const round: Inspection = { id: tx.id('INS'), at: s.clock, surface: c.surface, result: finding ? 'Finding' : 'Clear', note: c.note.trim(), findingId: finding?.id }
    s.inspections.push(round)
    tx.emit('RunwayInspected', RUNWAY_REF, `${round.id}: surface ${c.surface.toLowerCase()}, ${finding ? `found ${finding.id}` : 'no object found'}`)
    tx.message = `${round.id} logged${finding ? `, ${finding.id} opened` : ''}`
  },

  logSighting: (tx, c) => {
    if (!Number.isInteger(c.count) || c.count < 1 || c.count > 500) fail('invalid', 'Enter a number of animals from 1 to 500')
    addSighting(tx, { species: c.species, count: c.count, zone: c.zone, source: 'officer' })
  },
  simulateBirdStrikeRisk: (tx) => {
    if (deviceDown(tx.s, 'Bird radar')) fail('conflict', 'The bird radar is offline. Log the sighting by hand.')
    addSighting(tx, { species: 'Egret', count: 35, zone: 'Touchdown zone', source: 'radar' })
  },
  assignDispersal: (tx, c) => {
    const x = tx.get(tx.s.sightings, c.sightingId, 'Sighting')
    if (x.task) fail('conflict', `${x.id} already has a dispersal task`)
    const name = officerName(tx, c.officerId)
    x.task = { officerId: c.officerId, method: c.method, status: 'Assigned' }
    tx.emit('DispersalAssigned', x.id, `${name} sent with ${c.method.toLowerCase()}`)
  },
  completeDispersal: (tx, c) => {
    const x = tx.get(tx.s.sightings, c.sightingId, 'Sighting')
    const task = x.task ?? fail('conflict', 'Assign a dispersal task first')
    if (task.status === 'Done') fail('conflict', `The dispersal for ${x.id} is done`)
    needReason(c.result, 'closing the task')
    Object.assign(task, { status: 'Done', result: c.result })
    resolveAlerts(tx, x.id)
    tx.emit('DispersalDone', x.id, `${x.id}: ${c.result}`)
  },

  simulateWeather: (tx, c) => {
    const { s } = tx
    if (deviceDown(s, 'AWOS station')) fail('conflict', 'The weather station is offline. Restart it on the device page.')
    const next = weatherFor(c.level, s.clock, s.weather.issue + 1)
    const now = next.periods[0]!
    s.weather = { ...next, history: [...s.weather.history.filter((h) => h.at !== s.clock), { at: s.clock, kt: now.kt, gust: now.gust }].slice(-8) }
    const feed = s.feeds.find((f) => f.id === 'weather')
    if (feed) feed.updatedAt = s.clock
    for (const m of s.devices.filter((d) => d.kind === 'AWOS station').flatMap((d) => d.metrics)) m.value = m.unit === 'kt' ? now.kt : s.weather.pressure
    const condition = weatherNow(s)
    const affected = weatherImpacts(s).filter(needsDecision).length
    tx.emit('WeatherReported', 'WX-AWOS', `${condition.label}: ${condition.detail}`, { roles: ['airside', 'duty'], title: `${condition.label}, ${affected} flight${affected === 1 ? '' : 's'} to review`, to: '/airside/weather' })
    tx.message = `${condition.label}. ${affected} flight${affected === 1 ? '' : 's'} to review.`
  },
  decideWeatherImpact: (tx, c) => {
    const { s } = tx
    const x = weatherImpacts(s).find((i) => i.flight.id === c.flightId) ?? fail('not-found', `${c.flightId} is not among the flights still to come`)
    if (x.decision) fail('conflict', `You decided on ${x.flight.displayNo} at ${wita(x.decision.at)} for this weather report`)
    if (x.state === 'ok') fail('conflict', `The wind stays under the limit for ${x.flight.displayNo}`)
    needReason(c.reason, 'the decision')
    const decision: WeatherDecision = { flightId: c.flightId, issue: s.weather.issue, decision: c.decision, reason: c.reason, at: s.clock }
    const ev = tx.emit('WeatherImpactDecided', c.flightId, `${x.flight.displayNo}: weather impact ${c.decision === 'Raised' ? 'sent to the control room' : 'dismissed'}. ${c.reason}`)
    if (c.decision === 'Raised')
      decision.alertId = raiseAlert(tx, {
        sourceEventId: ev.id, title: `Crosswind for ${x.flight.displayNo} at ${wita(x.flight.estimatedAt)}`,
        detail: `${x.cross} kt, gusts ${x.gustCross} kt, limit ${x.limit} kt. ${c.reason}`, severity: x.state === 'above' ? 'critical' : 'warning', origin: 'AI-assisted rule', impactRefs: [c.flightId],
      }).id
    s.weatherDecisions.push(decision)
  },
}

// ---------------------------------------------------------------- work

/** Open work of this module for one role. `work.ts` adds it to "Your work". */
export function airsideWork(s: DemoState, role: RoleId): WorkItem[] {
  if (role !== 'airside') return []
  const flightNo = (id: string) => s.flights.find((f) => f.id === id)?.displayNo ?? id
  const next: Partial<Record<Finding['status'], string>> = { New: 'Send an officer to', Dispatched: 'Confirm the removal of', Removed: 'Verify' }
  const toConfirm = s.detections.filter((d) => d.status === 'Detected')
  return [
    ...s.findings.filter(isOpenFinding).map((f) => ({ id: f.id, title: `${next[f.status]} ${f.id}`, detail: `${FOD_KINDS[f.kind]}, ${placeOf(f)}`, to: `/airside/safety?id=${f.id}`, urgent: f.status !== 'Removed' })),
    ...(s.runway.status === 'hold' ? [{ id: RUNWAY_REF, title: 'Decide about the runway hold', detail: s.runway.reason, to: '/airside/safety', urgent: true }] : []),
    ...s.sightings.filter((x) => x.risk === 'High' && x.task?.status !== 'Done').map((x) => ({ id: x.id, title: `${x.task ? 'Close' : 'Assign'} the dispersal task for ${x.id}`, detail: `${x.count} × ${x.species.toLowerCase()} at ${x.zone.toLowerCase()}`, to: `/airside/safety?tab=wildlife&id=${x.id}`, urgent: true })),
    ...s.slots.filter((r) => r.status === 'Requested').map((r) => ({ id: r.id, title: `Decide slot ${r.id}`, detail: `${r.registration}, ${r.direction} at ${wita(r.time)}`, to: `/airside/slots?id=${r.id}` })),
    ...openStandProposals(s).map((p) => ({ id: p.id, title: `Decide ${p.stand} for ${flightNo(p.flightId)}`, detail: p.reason, to: `/airside/stands?id=${p.flightId}` })),
    ...weatherImpacts(s).filter(needsDecision).map((x) => ({ id: `${x.flight.id}-wx`, title: `Review the wind for ${x.flight.displayNo}`, detail: `Gusts ${x.gustCross} kt across, limit ${x.limit} kt`, to: '/airside/weather', urgent: x.state === 'above' })),
    ...(toConfirm.length ? [{ id: 'detections', title: `Confirm ${toConfirm.length} turnaround time${toConfirm.length > 1 ? 's' : ''}`, detail: toConfirm.map((d) => `${stepLabel(d.step)} ${flightNo(d.flightId)}`).join(', '), to: `/airside/acdm?id=${toConfirm[0]?.flightId}` }] : []),
  ]
}
