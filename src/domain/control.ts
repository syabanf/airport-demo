import { PLAYBOOKS, ROLES, TASK_TEMPLATES } from './catalogue'
import type { Actor, Alert, DemoState, Flight, Incident, IncidentReview, RoleId, Staff } from './model'
import { DEMO_THRESHOLD, ESCALATE_AFTER, escalation } from './rules'
import { whatIf, whatIfProblem, type WhatIfInput, type WhatIfResult } from './simulate'
import { addMin, diffMin, isBefore } from './time'
import { fail, raiseAlert, type Handlers, type Permissions, type Tx } from './tx'
import type { WorkItem } from './work'

/** M1 control room: incident reports, log entries, action owners, reviews and saved scenarios. */
export interface SavedScenario {
  id: string
  name: string
  savedAt: string
  savedBy: Actor
  input: WhatIfInput
  /** The numbers on the day it was saved, so later changes to the plan do not move them. */
  result: WhatIfResult
}
export interface ControlState {
  scenarios: SavedScenario[]
}
export type ControlCommand =
  | { type: 'reportIncident'; playbookId: string; title: string; detail: string; location: string; severity: Incident['severity']; refs: string[] }
  | { type: 'addIncidentLog'; incidentId: string; text: string }
  | { type: 'assignIncidentAction'; incidentId: string; actionId: string; staffId: string }
  | { type: 'reportIncidentAction'; incidentId: string; actionId: string; text: string }
  | { type: 'escalateIncident'; incidentId: string; reason: string }
  | { type: 'saveIncidentReview'; incidentId: string; cause: string; lessons: string; followUps: IncidentReview['followUps'] }
  | { type: 'saveScenario'; name: string; input: WhatIfInput }
  | { type: 'deleteScenario'; scenarioId: string }
  | { type: 'sendScenario'; input: WhatIfInput; note: string }

const OPERATIONS: readonly Actor[] = ['duty', 'supervisor', 'engineer', 'dispatcher', 'concierge', 'airside', 'avsec']
export const controlPermissions: Permissions<ControlCommand> = {
  reportIncident: OPERATIONS,
  addIncidentLog: OPERATIONS,
  assignIncidentAction: ['duty'],
  reportIncidentAction: OPERATIONS,
  escalateIncident: ['duty'],
  saveIncidentReview: ['duty'],
  saveScenario: ['duty'],
  deleteScenario: ['duty'],
  sendScenario: [...OPERATIONS, 'executive'],
}

/** The skill that marks a person as able to act for a role. Roles without staff of their own are left out. */
const SKILL: Partial<Record<RoleId, string>> = { duty: 'aocc', concierge: 'concierge', supervisor: 'supervisor', staff: 'ground', engineer: 'engineer', dispatcher: 'driver', airside: 'airside', avsec: 'avsec' }
/** People who can take an action of this role, on shift first. */
export function crewFor(s: DemoState, role: RoleId): Staff[] {
  const skill = SKILL[role]
  return s.staff.filter((x) => skill && x.skills.includes(skill)).toSorted((a, b) => Number(onShift(s, b)) - Number(onShift(s, a)))
}
export const onShift = (s: DemoState, x: Staff) => !isBefore(s.clock, x.shiftStart) && isBefore(s.clock, x.shiftEnd)

export interface PlanStep {
  name: string
  startAt: string
  endAt: string
}
const DEPARTURE_STEPS: readonly (readonly [name: string, from: number, to: number])[] = [['Guests in the lounge', -90, -25], ['Catering loaded', -50, -35], ['Ground power and baggage', -45, -10], ['Boarding', -25, -10], ['Doors closed', -10, 0]]
/** The usual steps around a flight, before anybody books services for it. */
export function standardPlan(f: Flight): PlanStep[] {
  const steps = f.direction === 'departure' ? DEPARTURE_STEPS : TASK_TEMPLATES.map((t) => [t.name, t.startOffset, t.endOffset] as const)
  return steps.map(([name, from, to]) => ({ name, startAt: addMin(f.estimatedAt, from), endAt: addMin(f.estimatedAt, to) }))
}

/** Who holds an alert nobody has answered, lowest step first. */
export const LADDER = ['Duty manager', 'Duty lead', 'Airport GM'] as const
/** Where an unanswered alert stands on the ladder, and how long until the next person gets it. */
export function ladder(alert: Alert, clock: string): { level: 0 | 1 | 2; holder: string; next?: { who: string; minutes: number } } | undefined {
  if (alert.status !== 'New' || alert.severity === 'info') return undefined
  const level = escalation(alert, clock)
  const who = LADDER[level + 1]
  const steps: readonly number[] = ESCALATE_AFTER[alert.severity]
  const after = steps[level]
  return { level, holder: LADDER[level], next: who && after !== undefined ? { who, minutes: after - diffMin(clock, alert.raisedAt) } : undefined }
}

export interface AlertRule {
  id: string
  name: string
  trigger: string
  severity: Alert['severity']
  matches: (a: Alert) => boolean
}
/** What raises an alert. The first rule that matches an alert owns it. */
export const ALERT_RULES: readonly AlertRule[] = [
  { id: 'what-if', name: 'Scenario sent', trigger: 'Someone sends a what-if result to the duty manager', severity: 'warning', matches: (a) => a.origin === 'simulation' },
  { id: 'eta', name: 'Flight time change', trigger: 'The flight feed sends a new time and booked work depends on it', severity: 'warning', matches: (a) => /\bETA\b/.test(a.title) },
  { id: 'condition', name: 'Machine condition', trigger: `${DEMO_THRESHOLD.temperature} °C or more together with vibration of ${DEMO_THRESHOLD.vibration} or more`, severity: 'critical', matches: (a) => a.title.includes('condition warning') },
  { id: 'hold', name: 'Equipment on hold', trigger: 'An engineer takes a machine out of service', severity: 'critical', matches: (a) => a.title.includes('maintenance hold') },
  { id: 'device', name: 'Device silent', trigger: 'A device that is not muted stops sending data', severity: 'warning', matches: (a) => a.impactRefs[0]?.startsWith('DEV-') ?? false },
  { id: 'weather', name: 'Weather notice', trigger: 'The weather feed sends an advisory', severity: 'info', matches: (a) => a.title.startsWith('Weather') },
  { id: 'module', name: 'Raised by another desk', trigger: 'Security, airside or the guest desk raises it from their own page', severity: 'warning', matches: () => true },
]
export const ruleOf = (a: Alert) => ALERT_RULES.find((r) => r.matches(a))?.id

/** The playbook that fits an alert. The duty manager can pick another one. */
export function suggestPlaybook(alert: Alert): string {
  const has = (prefix: string) => alert.impactRefs.some((r) => r.startsWith(prefix))
  if (/\bETA\b/.test(alert.title)) return 'PB-ETA'
  if (/runway|FOD/i.test(alert.title) || has('FOD-')) return 'PB-RWY'
  if (/weather|wind|storm|rain|visibility/i.test(alert.title)) return 'PB-WX'
  if (has('DET-') || has('PIA-') || has('BAG-') || has('EMG-')) return 'PB-SEC'
  return has('DEV-') ? 'PB-DEV' : 'PB-ASSET'
}

interface NewIncident {
  playbookId: string
  title: string
  severity: Incident['severity']
  impactRefs: string[]
  /** Records whose approval completes an action, in the order of the playbook. */
  links?: (string | undefined)[]
  alert?: Alert
  detail?: string
  location?: string
}
const PREFIX: Record<string, string> = { 'PB-ETA': 'INC-ETA', 'PB-ASSET': 'INC-ASSET' }

/** Opens one incident with its playbook, gives every action a person and tells the roles involved. */
export function newIncident(tx: Tx, n: NewIncident): Incident {
  const { s } = tx
  const playbook = PLAYBOOKS[n.playbookId] ?? fail('not-found', `Playbook ${n.playbookId} does not exist`)
  const prefix = (n.alert && PREFIX[n.playbookId]) ?? 'INC-GEN'
  const inc: Incident = {
    id: tx.id(prefix), title: n.title, severity: n.severity, status: 'ActionAssigned', ownerRole: 'duty', playbookId: n.playbookId, openedAt: s.clock,
    alertIds: n.alert ? [n.alert.id] : [], impactRefs: n.impactRefs, detail: n.detail, location: n.location, reportedBy: n.alert ? undefined : tx.actor,
    actions: playbook.actions.map((a, i) => ({ id: `ACT-${i + 1}`, label: a.label, owner: a.owner, linkedId: n.links?.[i], staffId: crewFor(s, a.owner)[0]?.id, done: false, verified: false })),
    chronology: [{ at: s.clock, actor: tx.actor, text: `Incident opened with playbook "${playbook.name}"` }],
  }
  s.incidents.push(inc)
  if (n.alert) Object.assign(n.alert, { status: 'Assigned', incidentId: inc.id })
  const owners = prefix === 'INC-GEN' ? playbook.actions.map((a) => a.owner) : []
  tx.emit('IncidentCreated', inc.id, `${inc.id} opened: ${n.title}`, { roles: [...new Set<RoleId>(['duty', 'executive', ...owners])], title: `${inc.id} opened`, to: `/operations/incidents?id=${inc.id}` })
  return inc
}

function openOne(tx: Tx, id: string): Incident {
  const inc = tx.get(tx.s.incidents, id, 'Incident')
  if (inc.status === 'Closed') fail('conflict', `${inc.id} is closed. Open a new incident if it happens again.`)
  return inc
}
const note = (tx: Tx, inc: Incident, text: string) => void inc.chronology.push({ at: tx.s.clock, actor: tx.actor, text })
const actionOf = (inc: Incident, id: string) => inc.actions.find((a) => a.id === id) ?? fail('not-found', `${inc.id} has no action ${id}`)

/** Scenario input that the form could not check, refused with its own sentence. */
function checked(tx: Tx, input: WhatIfInput): WhatIfResult {
  const problem = whatIfProblem(tx.s, input)
  if (problem) fail('invalid', problem)
  return whatIf(tx.s, input)
}

export const controlHandlers: Handlers<ControlCommand> = {
  reportIncident: (tx, c) => {
    if (!c.title.trim()) fail('invalid', 'Say what happened in one line')
    if (!c.location.trim()) fail('invalid', 'Say where it happened')
    const inc = newIncident(tx, { playbookId: c.playbookId, title: c.title.trim(), severity: c.severity, impactRefs: c.refs, detail: c.detail.trim(), location: c.location.trim() })
    tx.message = `${inc.id} opened with ${inc.actions.length} actions`
  },
  addIncidentLog: (tx, c) => {
    const inc = openOne(tx, c.incidentId)
    if (!c.text.trim()) fail('invalid', 'Write the log entry first')
    note(tx, inc, c.text.trim())
    tx.emit('IncidentLogged', inc.id, `${inc.id}: ${c.text.trim()}`)
  },
  assignIncidentAction: (tx, c) => {
    const inc = openOne(tx, c.incidentId)
    const action = actionOf(inc, c.actionId)
    const person = tx.get(tx.s.staff, c.staffId, 'Staff')
    if (action.verified) fail('conflict', 'This action is verified. It cannot move to another person.')
    if (!crewFor(tx.s, action.owner).includes(person)) fail('invalid', `${person.name} cannot act for the ${ROLES[action.owner].name.toLowerCase()}`)
    if (action.staffId === person.id) return
    action.staffId = person.id
    note(tx, inc, `${person.name} takes "${action.label}"`)
    tx.emit('IncidentActionAssigned', inc.id, `${person.name} takes "${action.label}"`, { roles: [action.owner], title: `${inc.id}: ${action.label}`, to: `/operations/incidents?id=${inc.id}&tab=playbook` })
  },
  reportIncidentAction: (tx, c) => {
    const inc = openOne(tx, c.incidentId)
    const action = actionOf(inc, c.actionId)
    if (tx.actor !== action.owner && tx.actor !== 'duty') fail('forbidden', `This action belongs to the ${ROLES[action.owner].name.toLowerCase()}`, action.owner)
    if (action.linkedId) fail('conflict', `${action.linkedId} completes this action. Decide it there.`)
    if (action.verified || action.report) fail('conflict', 'This action is already reported')
    if (!c.text.trim()) fail('invalid', 'Say what was done')
    action.report = { at: tx.s.clock, text: c.text.trim() }
    note(tx, inc, `Done: ${action.label}. ${action.report.text}`)
    if (inc.actions.every((a) => a.done || a.report)) inc.status = 'Monitoring'
    tx.emit('IncidentActionDone', inc.id, `"${action.label}" is done: ${action.report.text}`, { roles: ['duty'], title: `${inc.id}: verify "${action.label}"`, to: `/operations/incidents?id=${inc.id}&tab=playbook` })
  },
  escalateIncident: (tx, c) => {
    const inc = openOne(tx, c.incidentId)
    if (inc.escalatedAt) fail('conflict', `${inc.id} is already with the airport GM`)
    if (!c.reason.trim()) fail('invalid', 'Say why the airport GM must know')
    Object.assign(inc, { escalatedAt: tx.s.clock, severity: 'critical' })
    note(tx, inc, `Escalated to the airport GM: ${c.reason.trim()}`)
    tx.emit('IncidentEscalated', inc.id, `${inc.id} escalated to the airport GM: ${c.reason.trim()}`, { roles: ['executive'], title: `${inc.id} needs you: ${inc.title}`, to: `/operations/incidents?id=${inc.id}` })
  },
  saveIncidentReview: (tx, c) => {
    const inc = tx.get(tx.s.incidents, c.incidentId, 'Incident')
    if (inc.status !== 'Closed' && inc.status !== 'Resolved') fail('conflict', `Verify every action of ${inc.id} first. The report needs the full story.`)
    if (!c.cause.trim()) fail('invalid', 'Write the cause')
    if (!c.lessons.trim()) fail('invalid', 'Write at least one lesson')
    const followUps = c.followUps.filter((f) => f.text.trim())
    for (const f of followUps) tx.get(tx.s.staff, f.staffId, 'Staff')
    inc.review = { at: tx.s.clock, by: tx.actor, cause: c.cause.trim(), lessons: c.lessons.trim(), followUps }
    note(tx, inc, `Report saved with ${followUps.length} follow-up action${followUps.length === 1 ? '' : 's'}`)
    tx.emit('IncidentReviewed', inc.id, `Report for ${inc.id} saved`, { roles: ['executive'], title: `Report for ${inc.id} is ready`, to: `/operations/incidents?id=${inc.id}&tab=report` })
  },
  saveScenario: (tx, c) => {
    const { s } = tx
    const name = c.name.trim()
    if (!name) fail('invalid', 'Give the scenario a name')
    if (s.scenarios.some((x) => x.name.toLowerCase() === name.toLowerCase())) fail('conflict', `"${name}" exists already. Pick another name.`)
    const saved: SavedScenario = { id: tx.id('SIM'), name, savedAt: s.clock, savedBy: tx.actor, input: c.input, result: checked(tx, c.input) }
    s.scenarios.push(saved)
    tx.emit('ScenarioSaved', saved.id, `Scenario "${name}" saved: ${saved.result.title}`)
  },
  deleteScenario: (tx, c) => {
    const { s } = tx
    const gone = tx.get(s.scenarios, c.scenarioId, 'Scenario')
    s.scenarios = s.scenarios.filter((x) => x !== gone)
    tx.emit('ScenarioDeleted', gone.id, `Scenario "${gone.name}" deleted`)
  },
  sendScenario: (tx, c) => {
    const r = checked(tx, c.input)
    const refs = [...new Set(r.affected.flatMap((a) => a.id ?? []))]
    const twin = tx.s.alerts.find((a) => a.origin === 'simulation' && a.status !== 'Resolved' && a.title === `What if: ${r.title}`)
    if (twin) fail('conflict', `${twin.id} already carries this scenario. Open it in Alerts & incidents.`)
    const alert = raiseAlert(tx, { sourceEventId: '', title: `What if: ${r.title}`, detail: [c.note.trim(), ...r.risks.map((x) => x.text)].filter(Boolean).join(' '), severity: r.short ? 'warning' : 'info', origin: 'simulation', impactRefs: refs })
    alert.sourceEventId = tx.emit('ScenarioSent', alert.id, `${alert.title} sent to the duty manager`, { roles: ['duty'], title: alert.title, to: `/operations/incidents?alert=${alert.id}` }).id
    tx.message = `${alert.id} is on the duty manager's list`
  },
}

export const seedControl = (): ControlState => ({ scenarios: [] })

/** Open work of this module for one role. `work.ts` lists alerts and verification; this adds reports and playbook actions. */
export function controlWork(s: DemoState, role: RoleId): WorkItem[] {
  if (role === 'duty') return s.incidents.filter((i) => i.status === 'Closed' && !i.review).map((i) => ({ id: `${i.id}-report`, title: `Write the report for ${i.id}`, detail: i.title, to: `/operations/incidents?id=${i.id}&tab=report` }))
  return s.incidents
    .filter((i) => i.status !== 'Closed')
    .flatMap((i) => i.actions.filter((a) => a.owner === role && !a.linkedId && !a.report && !a.verified).map((a) => ({ id: `${i.id}-${a.id}`, title: a.label, detail: `${i.id}: ${i.title}`, to: `/operations/incidents?id=${i.id}&tab=playbook`, urgent: i.severity === 'critical' })))
}
