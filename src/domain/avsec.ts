import type { Condition } from './airside'
import { accessProblem, activeEmergency, day, deviceSilent, flagged, isOpenDetection, isOverdue, laneWait, onDuty, passEnd, planOf, RISK_LIMIT, riskScore, type AccessRead, type Area, type AvsecState, type Detection, type DetectionKind, type Emergency, type EmergencyPlan, type Hazard, type HazardCategory, type PatrolEntry, type PerimeterAlarm, type PerimeterCause, type Risk, type ScreenedBag, type SecurityPass, type SeizedItem } from './avsecModel'
import { ROLES } from './catalogue'
import type { DemoState, RoleId, Staff } from './model'
import { BAG_CONTENTS, DETECTION_KINDS, PERIMETER_CAUSES, PLANS } from './seedAvsec'
import { addMin, diffMin, isBefore, witaDate } from './time'
import { fail, raiseAlert, type Handlers, type Permissions, type Tx } from './tx'
import type { WorkItem } from './work'

export type { AvsecState }
export { seedAvsec } from './seedAvsec'

/** M4 security and safety. Cameras, sensors and the X-ray propose; an officer decides every case. */
export type AvsecCommand =
  | { type: 'confirmDetection'; detectionId: string; officerId: string; reason: string }
  | { type: 'dismissDetection'; detectionId: string; reason: string }
  | { type: 'startResponse'; detectionId: string }
  | { type: 'closeDetection'; detectionId: string; finding: string }
  | { type: 'raiseSecurityAlert'; refId: string }
  | { type: 'setZoneArmed'; zoneId: string; armed: boolean; reason: string }
  | { type: 'dispatchPatrol'; alarmId: string; officerId: string }
  | { type: 'arrivePatrol'; alarmId: string }
  | { type: 'closePerimeterAlarm'; alarmId: string; cause: PerimeterCause; finding: string }
  | { type: 'logPatrol'; zoneId: string; officerId: string; finding: string }
  | { type: 'setDoorLock'; doorId: string; locked: boolean; reason: string }
  | { type: 'issuePass'; staffId: string; areas: Area[]; months: number }
  | { type: 'changePassAreas'; passId: string; areas: Area[] }
  | { type: 'setPassSuspended'; passId: string; suspended: boolean; reason: string }
  | { type: 'renewPass'; passId: string; months: number }
  | { type: 'readBadge'; staffId: string; doorId: string; via: AccessRead['via']; faceMatches: boolean }
  | { type: 'decideAccess'; readId: string; grant: boolean; reason: string }
  | { type: 'setLaneOpen'; laneId: string; open: boolean }
  | { type: 'decideBag'; bagId: string; decision: 'clear' | 'check'; reason: string }
  | { type: 'recordBagCheck'; bagId: string; note: string; seized?: SeizedItem }
  | { type: 'activateEmergency'; planId: EmergencyPlan['id']; mode: Emergency['mode']; location: string }
  | { type: 'completeEmergencyStep'; emergencyId: string; index: number }
  | { type: 'moveRescueUnit'; unitId: string }
  | { type: 'setHeadcount'; emergencyId: string; pointId: string; counted: number }
  | { type: 'sendEmergencyNotice'; emergencyId: string; to: string; text: string }
  | { type: 'standDown'; emergencyId: string; reason: string }
  | { type: 'reportHazard'; title: string; detail: string; category: HazardCategory; location: string; risk: Risk; anonymous: boolean }
  | { type: 'assignHazard'; hazardId: string; ownerId: string; risk: Risk }
  | { type: 'addHazardAction'; hazardId: string; label: string; ownerId: string; dueAt: string }
  | { type: 'completeHazardAction'; hazardId: string; actionId: string }
  | { type: 'closeHazard'; hazardId: string; residual: Risk; evidence: string }
  | { type: 'simulateDetection'; kind: DetectionKind }
  | { type: 'simulatePerimeterAlarm'; cause?: PerimeterCause; zoneId?: string }
  | { type: 'simulateBag'; laneId?: string }

export const avsecPermissions: Permissions<AvsecCommand> = {
  confirmDetection: ['avsec'],
  dismissDetection: ['avsec'],
  startResponse: ['avsec'],
  closeDetection: ['avsec'],
  raiseSecurityAlert: ['avsec'],
  setZoneArmed: ['avsec'],
  dispatchPatrol: ['avsec'],
  arrivePatrol: ['avsec'],
  closePerimeterAlarm: ['avsec'],
  logPatrol: ['avsec'],
  setDoorLock: ['avsec'],
  issuePass: ['avsec'],
  changePassAreas: ['avsec'],
  setPassSuspended: ['avsec'],
  renewPass: ['avsec'],
  readBadge: ['avsec', 'system'],
  decideAccess: ['avsec'],
  setLaneOpen: ['avsec'],
  decideBag: ['avsec'],
  recordBagCheck: ['avsec'],
  activateEmergency: ['avsec'],
  completeEmergencyStep: ['avsec'],
  moveRescueUnit: ['avsec'],
  setHeadcount: ['avsec'],
  sendEmergencyNotice: ['avsec'],
  standDown: ['avsec'],
  reportHazard: ['avsec', 'airside', 'duty', 'concierge', 'supervisor', 'staff', 'engineer', 'dispatcher', 'financeMaker', 'financeChecker', 'executive'],
  assignHazard: ['avsec'],
  addHazardAction: ['avsec'],
  completeHazardAction: ['avsec'],
  closeHazard: ['avsec'],
  simulateDetection: ['system'],
  simulatePerimeterAlarm: ['system'],
  simulateBag: ['system'],
}

// ---------------------------------------------------------------- command helpers

const required = (text: string, sentence: string) => text.trim() || fail('invalid', sentence)
function officer(tx: Tx, id: string): Staff {
  const x = tx.get(tx.s.staff, id, 'Officer')
  if (!onDuty(tx.s, 'avsec').includes(x)) fail('conflict', `${x.name} is not on a security shift now. Pick another officer.`)
  return x
}
/** Closes the control room alert of a finished case, unless an incident already took it over. */
function settleAlert(tx: Tx, alertId?: string) {
  const alert = tx.s.alerts.find((a) => a.id === alertId)
  if (alert && !alert.incidentId) alert.status = 'Resolved'
}
/** The device page shows how many zones a fence sensor guards. */
function syncArmedCount(tx: Tx, deviceId: string) {
  const metric = tx.s.devices.find((d) => d.id === deviceId)?.metrics.find((m) => m.label === 'Zones armed')
  if (metric) metric.value = tx.s.perimeterZones.filter((z) => z.deviceId === deviceId && z.armed).length
}
function patrol(tx: Tx, zoneId: string, officerId: string, text: string, alarmId?: string) {
  const entry: PatrolEntry = { id: tx.id('PTL'), at: tx.s.clock, zoneId, officerId, text, alarmId }
  tx.s.patrolLog.push(entry)
  return entry
}
function checkRisk(r: Risk) {
  for (const v of [r.likelihood, r.severity]) if (!Number.isInteger(v) || v < 1 || v > 5) fail('invalid', 'Pick likelihood and severity from 1 to 5')
}
function checkAreas(areas: Area[]) {
  if (areas.length === 0) fail('invalid', 'Pick at least one area')
}
function activeOf(tx: Tx, id: string): Emergency {
  const e = tx.get(tx.s.emergencies, id, 'Emergency')
  if (e.status !== 'Active') fail('conflict', `${e.id} ended. Its report stays as it was.`)
  return e
}
function openHazard(tx: Tx, id: string): Hazard {
  const h = tx.get(tx.s.hazards, id, 'Report')
  if (h.status === 'Closed') fail('conflict', `${h.id} is closed. Report the hazard again if it came back.`)
  return h
}
/** A decided bag leaves the queue and counts for its lane. */
function finishBag(tx: Tx, bag: ScreenedBag, status: 'Cleared' | 'Released' | 'Seized', note: string) {
  Object.assign(bag, { status, note, decidedAt: tx.s.clock })
  const lane = tx.get(tx.s.screeningLanes, bag.laneId, 'Lane')
  lane.queue = Math.max(0, lane.queue - 1)
  lane.screened += 1
  if (flagged(bag) && status !== 'Seized') lane.falseAlarms += 1
}
const times = (tx: Tx, key: string) => (tx.s.counters[key] = (tx.s.counters[key] ?? 0) + 1) - 1

export const avsecHandlers: Handlers<AvsecCommand> = {
  // ---------------------------------------------------------------- video
  confirmDetection: (tx, c) => {
    const d = tx.get(tx.s.cameraDetections, c.detectionId, 'Detection')
    if (d.status !== 'New') fail('conflict', `${d.id} is already ${d.status.toLowerCase()}`)
    const reason = required(c.reason, 'Say what you see on the camera')
    const who = officer(tx, c.officerId)
    const { action, minutes } = DETECTION_KINDS[d.kind]
    d.status = 'Confirmed'
    d.task = { officerId: who.id, action, dueAt: addMin(tx.s.clock, minutes) }
    d.log.push({ at: tx.s.clock, text: `Confirmed: ${reason}. Task for ${who.name}.` })
    tx.emit('SecurityDetectionConfirmed', d.id, `${d.kind} confirmed. ${who.name} has ${minutes} minutes.`)
  },
  dismissDetection: (tx, c) => {
    const d = tx.get(tx.s.cameraDetections, c.detectionId, 'Detection')
    if (d.status !== 'New') fail('conflict', `${d.id} is ${d.status.toLowerCase()}. Close it with a finding.`)
    d.finding = required(c.reason, 'Give a reason for the dismissal')
    d.status = 'Dismissed'
    d.log.push({ at: tx.s.clock, text: `Dismissed: ${d.finding}` })
    tx.emit('SecurityDetectionDismissed', d.id, `${d.kind} dismissed: ${d.finding}`)
  },
  startResponse: (tx, c) => {
    const d = tx.get(tx.s.cameraDetections, c.detectionId, 'Detection')
    if (d.status !== 'Confirmed') fail('conflict', d.status === 'New' ? 'Confirm the detection first' : `${d.id} is already ${d.status.toLowerCase()}`)
    d.status = 'Responding'
    d.log.push({ at: tx.s.clock, text: 'Officer on the way' })
    tx.emit('SecurityResponseStarted', d.id, `Officer on the way for ${d.kind.toLowerCase()}`)
  },
  closeDetection: (tx, c) => {
    const d = tx.get(tx.s.cameraDetections, c.detectionId, 'Detection')
    if (d.status !== 'Responding') fail('conflict', isOpenDetection(d) ? 'Send the officer first, then close with what they found' : `${d.id} is already ${d.status.toLowerCase()}`)
    d.finding = required(c.finding, 'Write down what the officer found')
    d.status = 'Closed'
    d.log.push({ at: tx.s.clock, text: `Closed: ${d.finding}` })
    settleAlert(tx, d.alertId)
    tx.emit('SecurityDetectionClosed', d.id, `${d.kind} closed: ${d.finding}`)
  },
  raiseSecurityAlert: (tx, c) => {
    const { s } = tx
    const d = s.cameraDetections.find((x) => x.id === c.refId)
    const a = s.perimeterAlarms.find((x) => x.id === c.refId)
    const source = d ?? a ?? fail('not-found', `${c.refId} does not exist`)
    if (source.alertId) fail('conflict', `The duty manager already has ${source.alertId}`)
    if (source.status === 'Closed' || source.status === 'Dismissed') fail('conflict', `${source.id} is ${source.status.toLowerCase()}`)
    if (source.status === 'New') fail('conflict', d ? 'Confirm the detection first' : 'Send a patrol first')
    const place = d ? s.devices.find((x) => x.id === d.deviceId)?.location : s.perimeterZones.find((z) => z.id === a?.zoneId)?.name
    const title = `${d ? d.kind : 'Perimeter alarm'} at ${place}`
    const ev = tx.emit('SecurityAlertRaised', source.id, `${source.id} sent to the control room: ${title}`, { roles: ['duty'], title, to: '/operations/incidents' })
    const alert = raiseAlert(tx, { sourceEventId: ev.id, title, detail: `${d ? 'An officer confirmed it' : 'A patrol is on it'}. ${d?.evidence ?? a?.reading}.`, severity: d?.severity === 'high' || a?.cause === 'Person' ? 'critical' : 'warning', origin: 'AI-assisted rule', impactRefs: [source.id, ...(d ? [d.deviceId] : [])] })
    source.alertId = alert.id
    tx.message = `${alert.id} is with the duty manager, who acknowledges it and opens the incident`
  },
  simulateDetection: (tx, c) => {
    const { s } = tx
    const { severity, confidence, evidence, box, place } = DETECTION_KINDS[c.kind]
    const cameras = s.devices.filter((x) => (x.kind === 'CCTV camera' || x.kind === 'Thermal camera') && !deviceSilent(s, x.id))
    const camera = cameras.find((x) => x.location === place) ?? cameras[0] ?? fail('conflict', 'No camera is online. Restart one on the device page.')
    const d: Detection = { id: tx.id('DET'), kind: c.kind, deviceId: camera.id, at: s.clock, severity, confidence, evidence, box, status: 'New', log: [] }
    s.cameraDetections.push(d)
    tx.emit('SecurityDetection', d.id, `${d.kind} at ${camera.location}, confidence ${confidence}%`, { roles: ['avsec'], title: `${d.kind} at ${camera.location}`, to: `/security?id=${d.id}` })
  },

  // ---------------------------------------------------------------- perimeter
  setZoneArmed: (tx, c) => {
    const z = tx.get(tx.s.perimeterZones, c.zoneId, 'Zone')
    if (z.armed === c.armed) fail('conflict', `${z.name} is already ${c.armed ? 'armed' : 'disarmed'}`)
    const reason = required(c.reason, `Give a reason to ${c.armed ? 'arm' : 'disarm'} the zone`)
    const open = tx.s.perimeterAlarms.find((a) => a.zoneId === z.id && a.status !== 'Closed')
    if (open && !c.armed) fail('conflict', `Close ${open.id} before you disarm ${z.name}`)
    z.armed = c.armed
    z.disarmReason = c.armed ? undefined : reason
    syncArmedCount(tx, z.deviceId)
    tx.emit('SecurityZoneChanged', z.id, `${z.name} ${c.armed ? 'armed' : 'disarmed'}: ${reason}`)
  },
  dispatchPatrol: (tx, c) => {
    const a = tx.get(tx.s.perimeterAlarms, c.alarmId, 'Alarm')
    if (a.status !== 'New') fail('conflict', `${a.id} is already ${a.status.toLowerCase()}`)
    const who = officer(tx, c.officerId)
    Object.assign(a, { status: 'Dispatched', officerId: who.id, dispatchedAt: tx.s.clock })
    patrol(tx, a.zoneId, who.id, `Sent to ${a.id}`, a.id)
    tx.emit('SecurityPatrolSent', a.id, `${who.name} sent to ${a.id}`)
  },
  arrivePatrol: (tx, c) => {
    const a = tx.get(tx.s.perimeterAlarms, c.alarmId, 'Alarm')
    if (a.status !== 'Dispatched' || !a.officerId) return fail('conflict', a.status === 'New' ? 'Send a patrol first' : `${a.id} is already ${a.status.toLowerCase()}`)
    Object.assign(a, { status: 'Arrived', arrivedAt: tx.s.clock })
    patrol(tx, a.zoneId, a.officerId, 'Arrived at the zone', a.id)
    tx.emit('SecurityPatrolArrived', a.id, `Patrol arrived ${diffMin(tx.s.clock, a.dispatchedAt ?? a.at)} min after dispatch`)
  },
  closePerimeterAlarm: (tx, c) => {
    const a = tx.get(tx.s.perimeterAlarms, c.alarmId, 'Alarm')
    if (a.status === 'Closed') fail('conflict', `${a.id} is already closed`)
    if (a.status === 'Dispatched') fail('conflict', 'Record the arrival first')
    if (a.status === 'New' && (a.cause === 'Person' || c.cause === 'Person')) fail('conflict', 'A person at the fence needs a patrol on the spot. Send one first.')
    const finding = required(c.finding, 'Write down what you found')
    Object.assign(a, { status: 'Closed', closedAt: tx.s.clock, confirmedCause: c.cause, finding })
    if (a.officerId) patrol(tx, a.zoneId, a.officerId, `Closed as ${c.cause.toLowerCase()}: ${finding}`, a.id)
    settleAlert(tx, a.alertId)
    tx.emit('SecurityAlarmClosed', a.id, `${a.id} closed as ${c.cause.toLowerCase()}: ${finding}`)
  },
  logPatrol: (tx, c) => {
    const z = tx.get(tx.s.perimeterZones, c.zoneId, 'Zone')
    const who = officer(tx, c.officerId)
    const entry = patrol(tx, z.id, who.id, `Routine round: ${required(c.finding, 'Write down what you saw')}`)
    tx.emit('SecurityPatrolLogged', entry.id, `${who.name} walked ${z.name}`)
  },
  simulatePerimeterAlarm: (tx, c) => {
    const { s } = tx
    const n = times(tx, 'perimeterSample')
    const cause = c.cause ?? (['Person', 'Animal', 'Wave', 'Wind'] as const)[n % 4]!
    const { confidence, reading, beach } = PERIMETER_CAUSES[cause]
    const live = s.perimeterZones.filter((z) => z.armed && !deviceSilent(s, z.deviceId) && !s.perimeterAlarms.some((a) => a.zoneId === z.id && a.status !== 'Closed'))
    const wanted = c.zoneId ? tx.get(s.perimeterZones, c.zoneId, 'Zone') : undefined
    if (wanted && !live.includes(wanted)) fail('conflict', `${wanted.name} cannot report now: it is disarmed, offline or already in alarm`)
    const side = live.filter((z) => z.beach === beach)
    const z = wanted ?? side[(n + 1) % (side.length || 1)] ?? live[0] ?? fail('conflict', 'No armed zone can report. Arm a zone or restart the fence sensor.')
    const a: PerimeterAlarm = { id: tx.id('PIA'), zoneId: z.id, at: s.clock, cause, confidence, reading, status: 'New' }
    s.perimeterAlarms.push(a)
    tx.emit('SecurityPerimeterAlarm', a.id, `${z.name}: ${cause.toLowerCase()}, confidence ${confidence}%`, { roles: ['avsec'], title: `Perimeter alarm at ${z.name}`, to: `/security/perimeter?id=${a.id}` })
  },

  // ---------------------------------------------------------------- access
  setDoorLock: (tx, c) => {
    const d = tx.get(tx.s.accessDoors, c.doorId, 'Door')
    if (d.locked === c.locked) fail('conflict', `${d.name} is already ${c.locked ? 'locked' : 'unlocked'}`)
    d.unlockReason = c.locked ? undefined : required(c.reason, 'Give a reason to unlock the door')
    d.locked = c.locked
    tx.emit('SecurityDoorChanged', d.id, `${d.name} ${d.locked ? 'locked' : `unlocked: ${d.unlockReason}`}`)
  },
  issuePass: (tx, c) => {
    const { s } = tx
    const staff = tx.get(s.staff, c.staffId, 'Staff member')
    const held = s.securityPasses.find((p) => p.staffId === staff.id)
    if (held) fail('conflict', `${staff.name} already holds ${held.id}. Renew it or change its areas.`)
    checkAreas(c.areas)
    const validUntil = passEnd(s.clock, c.months, staff)
    if (validUntil < day(s.clock)) fail('conflict', `The certificate of ${staff.name} expired on ${staff.certificationValidUntil}. Renew it first.`)
    const p: SecurityPass = { id: tx.id('PAS'), staffId: staff.id, areas: c.areas, validUntil, issuedAt: s.clock, log: [{ at: s.clock, text: `Issued until ${witaDate(validUntil)}` }] }
    s.securityPasses.push(p)
    tx.emit('SecurityPassIssued', p.id, `${p.id} issued to ${staff.name} for ${p.areas.join(', ')}, valid until ${witaDate(validUntil)}`)
  },
  changePassAreas: (tx, c) => {
    const p = tx.get(tx.s.securityPasses, c.passId, 'Pass')
    checkAreas(c.areas)
    p.areas = c.areas
    p.log.push({ at: tx.s.clock, text: `Areas set to ${c.areas.join(', ')}` })
    tx.emit('SecurityPassChanged', p.id, `${p.id} opens ${c.areas.join(', ')}`)
  },
  setPassSuspended: (tx, c) => {
    const p = tx.get(tx.s.securityPasses, c.passId, 'Pass')
    if (!!p.suspended === c.suspended) fail('conflict', `${p.id} is ${c.suspended ? 'already' : 'not'} suspended`)
    const reason = required(c.reason, c.suspended ? 'Give a reason for the suspension' : 'Say why the pass may open doors again')
    p.suspended = c.suspended ? reason : undefined
    p.log.push({ at: tx.s.clock, text: `${c.suspended ? 'Suspended' : 'Suspension lifted'}: ${reason}` })
    tx.emit('SecurityPassChanged', p.id, `${p.id} ${c.suspended ? 'suspended' : 'active again'}: ${reason}`)
  },
  renewPass: (tx, c) => {
    const p = tx.get(tx.s.securityPasses, c.passId, 'Pass')
    const staff = tx.get(tx.s.staff, p.staffId, 'Staff member')
    if (p.suspended) fail('conflict', `${p.id} is suspended. Lift the suspension first.`)
    const end = passEnd(tx.s.clock, c.months, staff)
    if (end < day(tx.s.clock)) fail('conflict', `The certificate of ${staff.name} expired on ${staff.certificationValidUntil}. Renew it on the staff list first.`)
    if (end <= p.validUntil) fail('conflict', `${p.id} already runs until ${witaDate(p.validUntil)}. Pick a longer period or renew the certificate.`)
    p.validUntil = end
    p.log.push({ at: tx.s.clock, text: `Renewed until ${witaDate(end)}` })
    tx.emit('SecurityPassRenewed', p.id, `${p.id} renewed until ${witaDate(end)}`)
  },
  readBadge: (tx, c) => {
    const { s } = tx
    const staff = tx.get(s.staff, c.staffId, 'Staff member')
    const door = tx.get(s.accessDoors, c.doorId, 'Door')
    if (c.via === 'reader' && deviceSilent(s, door.deviceId)) fail('conflict', `The reader of ${door.name} is offline. Check the pass by hand.`)
    if (c.via === 'manual' && tx.actor === 'system') fail('forbidden', 'An officer checks the pass at the door', 'avsec')
    const id = tx.id('RD')
    const faceScore = c.via === 'reader' ? (c.faceMatches ? 91 + (Number(id.slice(3)) % 8) : 43) : undefined
    const problem = accessProblem(s, staff, door, faceScore, c.faceMatches)
    s.accessReads.push({ id, at: s.clock, staffId: staff.id, doorId: door.id, via: c.via, faceScore, status: problem ? 'Pending' : 'Granted', reason: problem ?? (c.via === 'reader' ? 'Pass and face match' : 'Pass and photo match') })
    if (problem) tx.emit('SecurityAccessException', door.id, `${staff.name} at ${door.name}: ${problem}`, { roles: ['avsec'], title: `Decide access at ${door.name}`, to: '/security/access?tab=exceptions' })
    tx.message = problem ? `${door.name} stays shut. ${problem}. An officer decides.` : `${door.name} opened for ${staff.name}`
  },
  decideAccess: (tx, c) => {
    const r = tx.get(tx.s.accessReads, c.readId, 'Read')
    if (r.status !== 'Pending') fail('conflict', `${r.id} is already decided`)
    const decision = required(c.reason, 'Give a reason for the decision')
    const pass = tx.s.securityPasses.find((p) => p.staffId === r.staffId)
    if (c.grant && pass?.suspended) fail('conflict', `${pass.id} is suspended: ${pass.suspended}. Lift the suspension or refuse.`)
    Object.assign(r, { status: c.grant ? 'GrantedOnce' : 'Refused', decision })
    const who = tx.s.staff.find((x) => x.id === r.staffId)?.name ?? r.staffId
    tx.emit('SecurityAccessDecided', r.doorId, `${who} ${c.grant ? 'let in once' : 'refused'}: ${decision}`)
  },

  // ---------------------------------------------------------------- screening
  setLaneOpen: (tx, c) => {
    const { s } = tx
    const lane = tx.get(s.screeningLanes, c.laneId, 'Lane')
    if (lane.open === c.open) fail('conflict', `${lane.name} is already ${c.open ? 'open' : 'closed'}`)
    if (c.open && deviceSilent(s, lane.deviceId)) fail('conflict', `The X-ray of ${lane.name} is offline. Restart it on the device page first.`)
    if (!c.open) {
      const waiting = s.screenedBags.find((b) => b.laneId === lane.id && (b.status === 'Waiting' || b.status === 'ManualCheck'))
      if (waiting) fail('conflict', `Decide ${waiting.id} before you close ${lane.name}`)
      const other = s.screeningLanes.find((l) => l.id !== lane.id && l.open) ?? fail('conflict', `${lane.name} is the only open lane. Open the other one first.`)
      other.queue += lane.queue
      lane.queue = 0
    }
    lane.open = c.open
    tx.emit('SecurityLaneChanged', lane.id, `${lane.name} ${c.open ? 'opened' : 'closed, its queue moved to the other lane'}`)
  },
  decideBag: (tx, c) => {
    const b = tx.get(tx.s.screenedBags, c.bagId, 'Bag')
    if (b.status !== 'Waiting') fail('conflict', `${b.id} is already decided`)
    const marked = flagged(b)?.flag
    if (c.decision === 'check') {
      b.status = 'ManualCheck'
      b.note = c.reason.trim()
      tx.get(tx.s.screeningLanes, b.laneId, 'Lane').checks += 1
      tx.emit('SecurityBagHeld', b.id, `${b.id} goes to the manual check`)
      return
    }
    const note = marked ? required(c.reason, `The AI marked ${marked.category.toLowerCase()}. Say why the bag is safe.`) : c.reason.trim()
    finishBag(tx, b, 'Cleared', note)
    tx.emit('SecurityBagCleared', b.id, `${b.id} cleared${note ? `: ${note}` : ''}`)
  },
  recordBagCheck: (tx, c) => {
    const b = tx.get(tx.s.screenedBags, c.bagId, 'Bag')
    if (b.status !== 'ManualCheck') fail('conflict', b.status === 'Waiting' ? 'Send the bag to the manual check first' : `${b.id} is already decided`)
    const note = required(c.note, 'Write down what the check showed')
    if (c.seized) b.seized = { ...c.seized, item: required(c.seized.item, 'Name the item you took out') }
    finishBag(tx, b, b.seized ? 'Seized' : 'Released', note)
    tx.emit('SecurityBagChecked', b.id, b.seized ? `${b.seized.item} taken from ${b.id}. ${b.seized.action}.` : `${b.id} checked by hand and released`)
  },
  simulateBag: (tx, c) => {
    const { s } = tx
    const ready = s.screeningLanes.filter((l) => l.open && !deviceSilent(s, l.deviceId))
    const lane = (c.laneId ? ready.find((l) => l.id === c.laneId) : ready.toSorted((a, b) => laneWait(a) - laneWait(b))[0]) ?? fail('conflict', 'This needs an open lane with a working X-ray')
    // The first demo bag carries scissors, so the manual check has something to find.
    const items = BAG_CONTENTS[(times(tx, 'bagSample') + 2) % BAG_CONTENTS.length]!
    const flight = s.flights.filter((f) => f.direction === 'departure' && !isBefore(f.estimatedAt, s.clock)).toSorted((a, b) => Date.parse(a.estimatedAt) - Date.parse(b.estimatedAt))[0]
    const b: ScreenedBag = { id: tx.id('BAG'), laneId: lane.id, at: s.clock, traveller: flight ? `Guest bag, ${flight.displayNo}` : 'Staff bag', items: structuredClone(items), status: 'Waiting', note: '' }
    s.screenedBags.push(b)
    lane.queue += 1
    const mark = flagged(b)?.flag
    tx.emit('SecurityBagScanned', b.id, `${b.id} on ${lane.name}: ${mark ? `${mark.category.toLowerCase()} marked, confidence ${mark.confidence}%` : 'nothing marked'}`)
  },

  // ---------------------------------------------------------------- emergency
  activateEmergency: (tx, c) => {
    const { s } = tx
    const running = activeEmergency(s)
    if (running) fail('conflict', `${running.id} is still active. Stand it down first.`)
    const plan = PLANS.find((p) => p.id === c.planId) ?? fail('not-found', 'No such plan')
    const location = required(c.location, 'Say where it happens')
    const drill = c.mode === 'Drill'
    const alarm = `${drill ? 'DRILL. ' : ''}${plan.name}, ${location}.`
    const order = plan.id === 'tsunami' ? 'Go to high ground now.' : 'Go to your assembly point.'
    const e: Emergency = {
      id: tx.id('EMG'), planId: plan.id, mode: c.mode, status: 'Active', location, startedAt: s.clock,
      steps: plan.steps.map((x) => ({ label: x.label, owner: x.owner, dueAt: addMin(s.clock, x.minutes) })),
      notices: plan.notices.map(([to, channel]) => ({ at: s.clock, to, channel, text: `${alarm} ${channel === 'Phone' ? 'Open your response plan.' : order}` })),
      headcount: plan.points.map(([pointId, expected]) => ({ pointId, expected })),
    }
    s.emergencies.push(e)
    const ev = tx.emit('SecurityEmergencyStarted', e.id, `${drill ? 'Drill' : 'Emergency'}: ${plan.name}, ${location}`, { roles: ['duty', 'executive', 'airside', 'engineer'], title: `${drill ? 'Drill' : 'EMERGENCY'}: ${plan.name}`, to: `/security/emergency?id=${e.id}` })
    if (!drill) e.alertId = raiseAlert(tx, { sourceEventId: ev.id, title: `${plan.name}: ${location}`, detail: `The security supervisor activated the ${plan.name.toLowerCase()} plan. ${e.notices.length} groups have the message.`, severity: 'critical', origin: 'rule', impactRefs: [e.id] }).id
    tx.message = `${e.id} started. ${e.notices.length} groups have the message${e.alertId ? `, ${e.alertId} is with the duty manager` : ''}.`
  },
  completeEmergencyStep: (tx, c) => {
    const e = activeOf(tx, c.emergencyId)
    const step = e.steps[c.index] ?? fail('not-found', 'No such step')
    if (step.doneAt) fail('conflict', 'This step is already done')
    step.doneAt = tx.s.clock
    tx.emit('SecurityEmergencyStep', e.id, `Done: ${step.label}`)
  },
  moveRescueUnit: (tx, c) => {
    const u = tx.get(tx.s.rescueUnits, c.unitId, 'Unit')
    const e = activeEmergency(tx.s) ?? fail('conflict', 'No plan is active. Start a drill or a real activation first.')
    u.status = ({ Ready: 'Dispatched', Dispatched: 'OnScene', OnScene: 'Ready' } as const)[u.status]
    tx.emit('SecurityUnitMoved', e.id, `${u.name} ${{ Ready: 'is back and ready', Dispatched: `is on the way to ${e.location}`, OnScene: 'is on scene' }[u.status]}`)
  },
  setHeadcount: (tx, c) => {
    const e = activeOf(tx, c.emergencyId)
    const point = e.headcount.find((p) => p.pointId === c.pointId) ?? fail('not-found', 'This plan does not use that assembly point')
    if (!Number.isInteger(c.counted) || c.counted < 0 || c.counted > 500) fail('invalid', 'Enter a whole number from 0 to 500')
    point.counted = c.counted
    const missing = point.expected - c.counted
    tx.emit('SecurityHeadcount', e.id, `${c.counted} of ${point.expected} people counted at ${c.pointId}${missing > 0 ? `, ${missing} missing` : ''}`)
  },
  sendEmergencyNotice: (tx, c) => {
    const e = activeOf(tx, c.emergencyId)
    const text = required(c.text, 'Write the message')
    e.notices.push({ at: tx.s.clock, to: required(c.to, 'Pick who gets the message'), channel: 'App', text: `${e.mode === 'Drill' ? 'DRILL. ' : ''}${text}` })
    tx.emit('SecurityNoticeSent', e.id, `Message to ${c.to}: ${text}`)
  },
  standDown: (tx, c) => {
    const e = activeOf(tx, c.emergencyId)
    const uncounted = e.headcount.filter((p) => p.counted === undefined).map((p) => p.pointId)
    if (uncounted.length) fail('conflict', `Count the people at ${uncounted.join(' and ')} first`)
    e.reason = required(c.reason, 'Say why it is safe to stand down')
    Object.assign(e, { status: 'StoodDown', endedAt: tx.s.clock })
    for (const u of tx.s.rescueUnits) u.status = 'Ready'
    settleAlert(tx, e.alertId)
    tx.emit('SecurityEmergencyEnded', e.id, `${planOf(e.planId).name} stood down after ${diffMin(tx.s.clock, e.startedAt)} min: ${e.reason}`, { roles: ['duty', 'executive', 'airside', 'engineer'], title: `${e.id} stood down`, to: `/security/emergency?id=${e.id}` })
  },

  // ---------------------------------------------------------------- safety reports
  reportHazard: (tx, c) => {
    checkRisk(c.risk)
    const h: Hazard = { id: tx.id('HZD'), title: required(c.title, 'Say what the hazard is'), detail: c.detail.trim(), category: c.category, location: required(c.location, 'Say where it is'), reportedAt: tx.s.clock, reporter: c.anonymous || tx.actor === 'system' ? 'Anonymous' : ROLES[tx.actor].name, risk: c.risk, status: 'New', actions: [] }
    tx.s.hazards.push(h)
    const ev = tx.emit('SecurityHazardReported', h.id, `${h.title}, ${h.location}`, { roles: ['avsec'], title: `New safety report: ${h.title}`, to: `/security/sms?id=${h.id}` })
    // The audit log keeps no role either, so an anonymous report stays anonymous.
    if (c.anonymous) ev.actor = 'system'
    tx.message = `${h.id} is with the safety team`
  },
  assignHazard: (tx, c) => {
    const h = openHazard(tx, c.hazardId)
    const owner = tx.get(tx.s.staff, c.ownerId, 'Staff member')
    checkRisk(c.risk)
    Object.assign(h, { ownerId: owner.id, risk: c.risk, status: 'ActionAssigned' })
    tx.emit('SecurityHazardAssigned', h.id, `${owner.name} owns ${h.id}, risk score ${riskScore(h.risk)}`)
  },
  addHazardAction: (tx, c) => {
    const h = openHazard(tx, c.hazardId)
    if (!h.ownerId) fail('conflict', 'Name a risk owner first')
    const who = tx.get(tx.s.staff, c.ownerId, 'Staff member')
    const label = required(c.label, 'Say what has to happen')
    if (!isBefore(tx.s.clock, c.dueAt)) fail('invalid', 'The due time has passed. Pick a later one.')
    h.actions.push({ id: `A${h.actions.length + 1}`, label, ownerId: who.id, dueAt: c.dueAt })
    tx.emit('SecurityHazardAction', h.id, `${who.name}: ${label}`)
  },
  completeHazardAction: (tx, c) => {
    const h = openHazard(tx, c.hazardId)
    const a = tx.get(h.actions, c.actionId, 'Action')
    if (a.doneAt) fail('conflict', 'This action is already done')
    a.doneAt = tx.s.clock
    tx.emit('SecurityHazardAction', h.id, `Done: ${a.label}`)
  },
  closeHazard: (tx, c) => {
    const h = openHazard(tx, c.hazardId)
    checkRisk(c.residual)
    if (h.actions.length === 0) fail('conflict', 'Add at least one action before you close the report')
    const open = h.actions.filter((a) => !a.doneAt).length
    if (open) fail('conflict', `${open} action${open > 1 ? 's are' : ' is'} still open`)
    const evidence = required(c.evidence, 'Describe the evidence that the risk went down')
    if (riskScore(c.residual) >= RISK_LIMIT) fail('conflict', `A residual score of ${riskScore(c.residual)} is still high. Add another action.`)
    if (riskScore(c.residual) > riskScore(h.risk)) fail('invalid', 'The residual risk is above the first score. Assess the report again.')
    Object.assign(h, { status: 'Closed', residual: c.residual, evidence, closedAt: tx.s.clock })
    tx.emit('SecurityHazardClosed', h.id, `${h.id} closed, score ${riskScore(h.risk)} to ${riskScore(c.residual)}`)
  },
}

// ---------------------------------------------------------------- what other modules read

/** Open work of this module for one role. `work.ts` adds it to "Your work". */
export function avsecWork(s: DemoState, role: RoleId): WorkItem[] {
  if (role !== 'avsec') return []
  const place = (deviceId: string) => s.devices.find((d) => d.id === deviceId)?.location ?? deviceId
  const zoneName = (id: string) => s.perimeterZones.find((z) => z.id === id)?.name ?? id
  const running = activeEmergency(s)
  const step = running?.steps.find((x) => !x.doneAt)
  return [
    ...(running ? [{ id: running.id, title: `${running.mode === 'Drill' ? 'Run the drill' : 'Lead the response'}: ${planOf(running.planId).name}`, detail: step ? `Next: ${step.label}` : 'All steps done. Stand down.', to: `/security/emergency?id=${running.id}`, urgent: true }] : []),
    ...s.cameraDetections.filter((d) => d.status === 'New').map((d) => ({ id: d.id, title: `Check ${d.kind.toLowerCase()} at ${place(d.deviceId)}`, detail: `Confidence ${d.confidence}%, ${d.severity} priority`, to: `/security?id=${d.id}`, urgent: d.severity !== 'low' })),
    ...s.cameraDetections.filter((d) => d.status === 'Confirmed' || d.status === 'Responding').map((d) => ({ id: d.id, title: d.status === 'Confirmed' ? `Send the officer for ${d.id}` : `Close ${d.id} with a finding`, detail: d.task?.action ?? d.kind, to: `/security?id=${d.id}`, urgent: !!d.task && isBefore(d.task.dueAt, s.clock) })),
    ...s.perimeterAlarms.filter((a) => a.status !== 'Closed').map((a) => ({ id: a.id, title: `${{ New: 'Check', Dispatched: 'Record the arrival for', Arrived: 'Close' }[a.status as 'New' | 'Dispatched' | 'Arrived']} the alarm at ${zoneName(a.zoneId)}`, detail: `${a.cause}, confidence ${a.confidence}%`, to: `/security/perimeter?id=${a.id}`, urgent: a.cause === 'Person' })),
    ...s.accessReads.filter((r) => r.status === 'Pending').map((r) => ({ id: r.id, title: `Decide access at ${s.accessDoors.find((d) => d.id === r.doorId)?.name}`, detail: r.reason, to: '/security/access?tab=exceptions' })),
    ...s.screenedBags.filter((b) => b.status === 'Waiting' || b.status === 'ManualCheck').map((b) => ({ id: b.id, title: `${b.status === 'Waiting' ? 'Read the X-ray of' : 'Record the check of'} ${b.id}`, detail: flagged(b)?.flag?.category ?? 'Nothing marked', to: `/security/screening?id=${b.id}` })),
    ...s.hazards.filter((h) => h.status === 'New').map((h) => ({ id: h.id, title: `Name an owner for ${h.id}`, detail: h.title, to: `/security/sms?id=${h.id}` })),
    ...s.hazards.flatMap((h) => h.actions.filter((a) => isOverdue(a, s.clock)).map((a) => ({ id: `${h.id}-${a.id}`, title: `Overdue on ${h.id}: ${a.label}`, detail: h.title, to: `/security/sms?id=${h.id}`, urgent: true }))),
  ]
}

/** One line on security for the control room. */
export function securityStatus(s: DemoState): Condition {
  const running = activeEmergency(s)
  if (running) return { label: running.mode === 'Drill' ? 'Drill running' : 'Emergency', detail: `${planOf(running.planId).name}, ${running.location}`, tone: running.mode === 'Drill' ? 'warning' : 'danger' }
  const detections = s.cameraDetections.filter(isOpenDetection)
  const alarms = s.perimeterAlarms.filter((a) => a.status !== 'Closed')
  const total = detections.length + alarms.length
  const detail = total ? `${total} open ${total > 1 ? 'cases' : 'case'}` : 'No open detections'
  if (detections.some((d) => d.severity === 'high') || alarms.some((a) => a.cause === 'Person')) return { label: 'Security alert', detail, tone: 'danger' }
  if (alarms.length || detections.some((d) => d.severity === 'medium')) return { label: 'Watch', detail, tone: 'warning' }
  return { label: 'Normal', detail: total ? `${detail}, low priority` : detail, tone: 'success' }
}
