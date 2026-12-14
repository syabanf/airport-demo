import { item, ROLES, TASK_TEMPLATES } from './catalogue'
import { freeAssetIfIdle, syncTaskLine } from './commands'
import { callToYard, insideYard, stray, unitFix, type GseMove } from './gse'
import type { Asset, Assignment, DemoState, Flight, Proposal, RoleId, Staff, Task } from './model'
import { planRoster, type ShiftChange } from './roster'
import { staffBlocker } from './rules'
import { breachesOf, type SlaBreach, type SlaCause } from './sla'
import { diffMin, isBefore, overlaps, wita } from './time'
import { fail, raiseAlert, type Handlers, type Permissions, type Tx } from './tx'
import { REQUEST_TYPES, requestDue, requestOpen, requestsFor } from './care'
import type { WorkItem } from './work'

/** M5 ground operations: hand-made tasks, evidence, problems, rosters, attendance, staff messages and equipment moves. */

export interface TaskEvidence {
  id: string
  taskId: string
  kind: 'photo' | 'note' | 'signature'
  /** The photo label, the note, or the name of the person who signed. */
  text: string
  /** SVG path of a drawn signature. */
  path?: string
  at: string
  by: string
  /** Saved without a network, not sent yet. */
  onDevice?: boolean
}

export type ProblemKind = 'equipment' | 'staff' | 'guest' | 'place' | 'safety'
export const PROBLEMS: Record<ProblemKind, string> = {
  equipment: 'Equipment does not work',
  staff: 'Need another person',
  guest: 'Guest or cargo not ready',
  place: 'Stand or door is blocked',
  safety: 'Safety concern',
}
export interface TaskProblem {
  id: string
  taskId: string
  kind: ProblemKind
  detail: string
  by: string
  at: string
  status: 'Open' | 'Resolved'
  resolution?: string
}

/** One thread per staff member. The desk side is the ground supervisor or the duty manager. */
export interface StaffMessage {
  id: string
  staffId: string
  from: 'staff' | 'desk'
  author: string
  text: string
  at: string
  read: boolean
  /** Length of a simulated voice note in seconds. The text is its transcript. */
  voice?: number
}
export interface Attendance {
  staffId: string
  inAt: string
  outAt?: string
}
export interface Absence {
  staffId: string
  kind: 'Sick' | 'Leave'
  note: string
  at: string
}
export interface RosterPlan {
  id: string
  status: 'Pending' | 'Approved' | 'Rejected'
  createdAt: string
  items: ShiftChange[]
  /** Staff hours short before and after the change. */
  before: number
  after: number
  reason?: string
}
export interface TagScan {
  id: string
  at: string
  code: string
  assetId?: string
  by: string
}

export interface WorkforceState {
  taskEvidence: TaskEvidence[]
  taskProblems: TaskProblem[]
  staffMessages: StaffMessage[]
  attendance: Attendance[]
  absences: Absence[]
  rosterPlans: RosterPlan[]
  gseMoves: GseMove[]
  tagScans: TagScan[]
  slaBreaches: SlaBreach[]
}

export interface NewTask {
  name: string
  flightId: string
  startAt: string
  endAt: string
  skill: 'ground' | 'concierge'
  assetType?: string
  checklist: string[]
}
export type WorkforceCommand =
  | ({ type: 'addTask' } & NewTask)
  | { type: 'cancelTask'; taskId: string; reason: string }
  | { type: 'assignTask'; taskId: string; staffId?: string; assetId?: string }
  | { type: 'addEvidence'; taskId: string; kind: TaskEvidence['kind']; text: string; path?: string }
  | { type: 'reportProblem'; taskId: string; kind: ProblemKind; detail: string }
  | { type: 'resolveProblem'; problemId: string; resolution: string }
  | { type: 'sendStaffMessage'; staffId?: string; text: string; voice?: number }
  | { type: 'readStaffMessages'; staffId: string }
  | { type: 'clockIn' }
  | { type: 'clockOut' }
  | { type: 'changeShift'; staffId: string; shiftStart: string; shiftEnd: string }
  | { type: 'markAbsent'; staffId: string; kind: Absence['kind']; note: string }
  | { type: 'endAbsence'; staffId: string }
  | { type: 'coverAbsence'; staffId: string }
  | { type: 'proposeRoster' }
  | { type: 'approveRoster'; planId: string }
  | { type: 'rejectRoster'; planId: string; reason: string }
  | { type: 'callToYard'; assetId: string }
  | { type: 'strayUnit'; assetId: string }
  | { type: 'scanTag'; code: string }
  | { type: 'explainBreach'; breachId: string; cause: SlaCause; reason: string }

const PHONE = ['staff', 'concierge'] as const
const DESK = ['supervisor', 'duty'] as const
export const workforcePermissions: Permissions<WorkforceCommand> = {
  addTask: ['supervisor'],
  cancelTask: ['supervisor'],
  assignTask: ['supervisor'],
  addEvidence: PHONE,
  reportProblem: PHONE,
  resolveProblem: ['supervisor'],
  sendStaffMessage: [...PHONE, ...DESK],
  readStaffMessages: [...PHONE, ...DESK],
  clockIn: PHONE,
  clockOut: PHONE,
  changeShift: ['supervisor'],
  markAbsent: ['supervisor'],
  endAbsence: ['supervisor'],
  coverAbsence: ['supervisor'],
  proposeRoster: ['supervisor'],
  approveRoster: ['supervisor'],
  rejectRoster: ['supervisor'],
  callToYard: ['supervisor'],
  strayUnit: ['system'],
  scanTag: PHONE,
  explainBreach: ['supervisor'],
}

// ---------------------------------------------------------------- reading

/** The staff record a demo role plays, such as ST-002 for ground staff. */
export const personId = (role: RoleId) => ROLES[role].person.split(' ')[0] ?? ''
export const networkDown = (s: DemoState) => s.feeds.find((f) => f.id === 'staffNetwork')?.status === 'offline'

/** The live (approved or at-risk) assignment of a task. */
export const liveAssignment = (s: DemoState, taskId: string) => s.assignments.find((a) => a.taskId === taskId && (a.state === 'Approved' || a.state === 'AtRisk'))
export const openProblem = (s: DemoState, taskId: string) => s.taskProblems.find((p) => p.taskId === taskId && p.status === 'Open')
export const evidenceOf = (s: DemoState, taskId: string) => s.taskEvidence.filter((e) => e.taskId === taskId)
export const attendanceOf = (s: DemoState, staffId: string) => s.attendance.findLast((a) => a.staffId === staffId)
export const threadOf = (s: DemoState, staffId: string) => s.staffMessages.filter((m) => m.staffId === staffId)
/** Messages the given side has not read yet. */
export const unreadFor = (s: DemoState, side: StaffMessage['from'], staffId?: string) => s.staffMessages.filter((m) => m.from !== side && !m.read && (!staffId || m.staffId === staffId))

export function flightOf(s: DemoState, task: Task): Flight | undefined {
  const order = s.orders.find((o) => o.id === s.lines.find((l) => l.id === task.lineId)?.orderId)
  const flightId = task.flightId ?? s.journeys.find((j) => j.id === order?.journeyId)?.flightId
  return s.flights.find((f) => f.id === flightId)
}
export function verifierFor(s: DemoState, task: Task): RoleId {
  const line = s.lines.find((l) => l.id === task.lineId)
  if (line) return item(line.serviceCode).verifierRole
  return task.requiredSkill === 'concierge' ? 'concierge' : 'supervisor'
}
/** Open tasks on one person's list. */
export const openTasksOf = (s: DemoState, staffId: string) =>
  s.tasks.filter((t) => (t.status === 'Scheduled' || t.status === 'Blocked' || t.status === 'InProgress') && liveAssignment(s, t.id)?.staffId === staffId)

/** Who takes a task when nobody is named: the first person without a blocker, supervisors last. */
export const suggestPerson = (s: DemoState, task: Task) =>
  s.staff.toSorted((a, b) => Number(a.role === 'Supervisor') - Number(b.role === 'Supervisor')).find((x) => !staffBlocker(s, x, task))
const inService = (a: Asset) => a.availability === 'Available' || a.availability === 'Assigned'

/** Proposes a person and a unit for one task, next to the items already planned. */
export function planItem(s: DemoState, task: Task, planned: Proposal['items']): Proposal['items'][number] {
  const busy = (key: 'staffId' | 'assetId', id: string) =>
    planned.some((i) => {
      const other = s.tasks.find((t) => t.id === i.targetId)
      return i[key] === id && !!other && overlaps(other.startAt, other.endAt, task.startAt, task.endAt)
    })
  const code = s.lines.find((l) => l.id === task.lineId)?.serviceCode
  const usual = s.staff.find((x) => x.id === TASK_TEMPLATES.find((t) => t.code === code)?.staffId)
  const free = (x: Staff) => !staffBlocker(s, x, task) && !busy('staffId', x.id)
  const staff = usual && free(usual) ? usual : (s.staff.find(free) ?? usual)
  const asset = task.assetType ? s.assets.find((a) => a.type === task.assetType && a.availability === 'Available' && a.health !== 'Critical' && !busy('assetId', a.id)) : undefined
  return { targetId: task.id, staffId: staff?.id, assetId: asset?.id, conflict: planConflict(s, task, staff, asset) }
}
function planConflict(s: DemoState, task: Task, staff?: Staff, asset?: Asset): string | undefined {
  const person = staff ? staffBlocker(s, staff, task) : `Nobody on shift has the ${task.requiredSkill} skill in this window`
  return person ?? (task.assetType && !asset ? `No ${task.assetType} is available` : undefined)
}

// ---------------------------------------------------------------- keeping tasks in step

/** What still stops a blocked task: an open problem, an absent person or held equipment. */
function holdOf(s: DemoState, task: Task): string | undefined {
  const problem = openProblem(s, task.id)
  if (problem) return `${PROBLEMS[problem.kind]}: ${problem.detail}`
  const live = liveAssignment(s, task.id)
  const absence = s.absences.find((a) => a.staffId === live?.staffId)
  if (absence) return `${nameOf(s, absence.staffId)} is ${absence.kind === 'Sick' ? 'sick' : 'on leave'}`
  const unit = s.assets.find((a) => a.id === live?.assetId)
  return unit && !inService(unit) ? `${unit.id} on maintenance hold` : undefined
}
/** Puts a blocked task back on the plan once nothing holds it. Work that had started goes on where it stopped. */
export function settleTask(tx: Tx, task: Task) {
  if (task.status !== 'Blocked') return
  task.blockedReason = holdOf(tx.s, task)
  if (task.blockedReason) return
  task.status = task.actualStart ? 'InProgress' : 'Scheduled'
  const live = liveAssignment(tx.s, task.id)
  if (live) live.state = 'Approved'
  syncTaskLine(tx, task)
}
function block(tx: Tx, task: Task) {
  task.status = 'Blocked'
  task.blockedReason = holdOf(tx.s, task)
  syncTaskLine(tx, task)
}
/** A backup unit answers an open equipment problem. */
export function closeEquipmentProblem(tx: Tx, task: Task, assetId: string) {
  const problem = openProblem(tx.s, task.id)
  if (problem?.kind === 'equipment') Object.assign(problem, { status: 'Resolved', resolution: `${assetId} assigned as backup` })
}

const nameOf = (s: DemoState, staffId?: string) => s.staff.find((x) => x.id === staffId)?.name ?? staffId ?? ''
const actorId = (tx: Tx) => personId(tx.actor as RoleId)
const actorName = (tx: Tx) => nameOf(tx.s, actorId(tx))
const STARTED: readonly Task['status'][] = ['InProgress', 'Submitted', 'Verified', 'Cancelled']

function requireShift(s: DemoState, staff: Staff, shiftStart: string, shiftEnd: string) {
  if (!isBefore(shiftStart, shiftEnd)) fail('invalid', 'The shift must end after it starts')
  if (diffMin(shiftEnd, shiftStart) > 12 * 60) fail('invalid', 'A shift lasts 12 hours at most')
  const outside = openTasksOf(s, staff.id).find((t) => isBefore(t.startAt, shiftStart) || isBefore(shiftEnd, t.endAt))
  if (outside) fail('conflict', `${outside.id} (${wita(outside.startAt)} to ${wita(outside.endAt)}) falls outside the new shift. Reassign it first.`)
}

// ---------------------------------------------------------------- commands

export const workforceHandlers: Handlers<WorkforceCommand> = {
  addTask: (tx, c) => {
    const { s } = tx
    const name = c.name.trim()
    const flight = tx.get(s.flights, c.flightId, 'Flight')
    const checklist = c.checklist.map((x) => x.trim()).filter(Boolean)
    if (!name) fail('invalid', 'Name the task')
    if (!isBefore(c.startAt, c.endAt)) fail('invalid', 'The task must end after it starts')
    if (isBefore(c.startAt, s.clock)) fail('invalid', `${wita(c.startAt)} has passed. Pick a later start.`)
    if (!checklist.length) fail('invalid', 'Add at least one checklist step')
    if (c.assetType && !s.assets.some((a) => a.category === 'GSE' && a.type === c.assetType)) fail('invalid', `The fleet has no ${c.assetType}`)
    const task: Task = {
      id: tx.id('TSK-A', 2), lineId: '', flightId: flight.id, name, startAt: c.startAt, endAt: c.endAt, status: 'Unassigned', requiredSkill: c.skill, assetType: c.assetType,
      checklist: checklist.map((label) => ({ label, done: false })),
    }
    s.tasks.push(task)
    tx.emit('TaskAdded', task.id, `${task.id} ${name} added for ${flight.displayNo}, ${wita(task.startAt)} to ${wita(task.endAt)}`)
    tx.message = `${task.id} added. Assign a person or generate the plan.`
  },
  cancelTask: (tx, c) => {
    const { s } = tx
    const task = tx.get(s.tasks, c.taskId, 'Task')
    if (task.lineId) fail('conflict', `${task.id} belongs to a service order. Cancel the service on the order.`)
    if (task.actualStart || STARTED.includes(task.status)) fail('conflict', `Work on ${task.id} has started or ended. It cannot be cancelled any more.`)
    if (!c.reason.trim()) fail('invalid', 'Give a reason for the cancellation')
    for (const p of s.proposals.filter((x) => x.status === 'Pending')) p.items = p.items.filter((i) => i.targetId !== task.id)
    s.proposals = s.proposals.filter((p) => p.status !== 'Pending' || p.items.length > 0)
    for (const p of s.taskProblems.filter((x) => x.taskId === task.id && x.status === 'Open')) Object.assign(p, { status: 'Resolved', resolution: `Task cancelled: ${c.reason}` })
    Object.assign(task, { status: 'Cancelled', blockedReason: undefined })
    release(tx, liveAssignment(s, task.id))
    tx.emit('TaskCancelled', task.id, `${task.id} cancelled: ${c.reason}`)
  },
  /** Fills the gaps itself: naming only a unit also finds a person, and the other way round. */
  assignTask: (tx, c) => {
    const { s } = tx
    const task = tx.get(s.tasks, c.taskId, 'Task')
    if (task.mirrorsTripId) fail('invalid', 'The dispatcher assigns this trip in Mobility')
    if (STARTED.includes(task.status)) fail('conflict', `${task.id} is ${task.status}. Its people and equipment stay as they are.`)
    const named = c.staffId ? tx.get(s.staff, c.staffId, 'Staff') : undefined
    const blocker = named && staffBlocker(s, named, task)
    if (blocker) fail('conflict', blocker)
    const unit = c.assetId ? tx.get(s.assets, c.assetId, 'Asset') : undefined
    if (unit && unit.category !== 'GSE') fail('invalid', `${unit.id} is not ground support equipment`)
    if (unit && task.assetType && unit.type !== task.assetType) fail('invalid', `${task.id} needs a ${task.assetType}`)
    if (unit && unit.availability !== 'Available') fail('conflict', `${unit.id} is ${unit.availability}. Only available equipment can be assigned.`)

    const planned = s.proposals.filter((p) => p.status === 'Pending' && p.kind === 'assignment').flatMap((p) => p.items).find((i) => i.targetId === task.id)
    if (planned) {
      if (named) planned.staffId = named.id
      if (unit) planned.assetId = unit.id
      planned.conflict = planConflict(s, task, s.staff.find((x) => x.id === planned.staffId), s.assets.find((a) => a.id === planned.assetId))
      tx.message = `The waiting plan now uses this for ${task.id}. Approve the plan to confirm it.`
      return
    }

    const old = liveAssignment(s, task.id)
    const suggestion = planItem(s, task, [])
    const person = named ?? s.staff.find((x) => x.id === (old?.staffId ?? suggestion.staffId))
    const assetId = unit?.id ?? old?.assetId ?? suggestion.assetId
    const gap = person ? !old && staffBlocker(s, person, task) : suggestion.conflict
    if (gap) fail('capacity', `${gap}. Change the window or the roster.`)
    if (task.assetType && !assetId) fail('capacity', `No ${task.assetType} is available. Ask engineering to release one.`)
    const next: Assignment = { id: tx.id('ASG'), taskId: task.id, staffId: person?.id, assetId, approvedBy: tx.actor, state: 'Approved', effectiveFrom: s.clock }
    s.assignments.push(next)
    if (old) Object.assign(old, { state: 'Replaced', replacedBy: next.id })
    const asset = s.assets.find((a) => a.id === assetId)
    if (asset?.availability === 'Available') asset.availability = 'Assigned'
    const freed = old?.assetId !== assetId ? s.assets.find((a) => a.id === old?.assetId) : undefined
    if (freed) releaseUnit(tx, freed)
    if (unit) closeEquipmentProblem(tx, task, unit.id)
    if (task.status === 'Unassigned') task.status = 'Scheduled'
    settleTask(tx, task)
    syncTaskLine(tx, task)
    const who = [person?.name, assetId].filter(Boolean).join(' with ')
    tx.emit('ResourceAssignmentApproved', task.id, `${task.id} assigned to ${who}`, { roles: [task.requiredSkill === 'concierge' ? 'concierge' : 'staff'], title: `${task.id} ${task.name}: ${wita(task.startAt)}`, to: `/staff/tasks/${task.id}` })
    tx.message = `${task.id} assigned to ${who}`
  },
  addEvidence: (tx, c) => {
    const { s } = tx
    const task = tx.get(s.tasks, c.taskId, 'Task')
    const text = c.text.trim()
    if (!text) fail('invalid', { photo: 'Label the photo', note: 'Type a note', signature: 'Enter the name of the person who signs' }[c.kind])
    if (c.kind === 'note' ? task.status === 'Verified' || task.status === 'Cancelled' : task.status !== 'InProgress')
      fail('conflict', c.kind === 'note' ? `${task.id} is ${task.status}. Its record is closed.` : `Start ${task.id} before you add a ${c.kind}`)
    if (c.kind === 'signature' && evidenceOf(s, task.id).some((e) => e.kind === 'signature')) fail('conflict', `${task.id} already has a signature`)
    s.taskEvidence.push({ id: tx.id('EVD'), taskId: task.id, kind: c.kind, text, path: c.path, at: s.clock, by: actorName(tx), onDevice: networkDown(s) || undefined })
    tx.emit('TaskEvidenceAdded', task.id, `${task.id}: ${c.kind === 'photo' ? `photo "${text}"` : c.kind === 'note' ? `note "${text}"` : `signed by ${text}`}`)
  },
  reportProblem: (tx, c) => {
    const { s } = tx
    const task = tx.get(s.tasks, c.taskId, 'Task')
    const detail = c.detail.trim()
    if (!detail) fail('invalid', 'Say what is wrong')
    if (networkDown(s)) fail('conflict', 'No network. Call the supervisor by radio, then report it here when you are back online.')
    if (task.mirrorsTripId) fail('invalid', 'The driver reports trip problems to the dispatcher')
    const open = openProblem(s, task.id)
    if (open) fail('conflict', `${open.id} already reports a problem on ${task.id}`)
    if (task.status !== 'Scheduled' && task.status !== 'InProgress') fail('conflict', `${task.id} is ${task.status}. Send the supervisor a message instead.`)
    const p: TaskProblem = { id: tx.id('PRB'), taskId: task.id, kind: c.kind, detail, by: actorName(tx), at: s.clock, status: 'Open' }
    s.taskProblems.push(p)
    block(tx, task)
    tx.emit('TaskProblemReported', task.id, `${p.by} stopped ${task.id}. ${PROBLEMS[c.kind]}: ${detail}`, { roles: ['supervisor', 'duty'], title: `${task.id} stopped: ${PROBLEMS[c.kind].toLowerCase()}`, to: `/ground?task=${task.id}` })
    tx.message = `${task.id} is stopped. The supervisor has your report.`
  },
  resolveProblem: (tx, c) => {
    const { s } = tx
    const p = tx.get(s.taskProblems, c.problemId, 'Problem')
    if (p.status === 'Resolved') fail('conflict', `${p.id} is already resolved`)
    if (!c.resolution.trim()) fail('invalid', 'Say what you did about it')
    Object.assign(p, { status: 'Resolved', resolution: c.resolution.trim() })
    const task = tx.get(s.tasks, p.taskId, 'Task')
    settleTask(tx, task)
    tx.emit('TaskProblemResolved', task.id, `${p.id} resolved: ${p.resolution}`, { roles: [task.requiredSkill === 'concierge' ? 'concierge' : 'staff'], title: `${task.id} can go on: ${p.resolution}`, to: `/staff/tasks/${task.id}` })
    tx.message = task.status === 'Blocked' ? `${p.id} resolved. ${task.id} still waits: ${task.blockedReason}.` : `${p.id} resolved. ${task.id} can go on.`
  },

  sendStaffMessage: (tx, c) => {
    const { s } = tx
    const text = c.text.trim()
    const fromStaff = tx.actor === 'staff' || tx.actor === 'concierge'
    const staff = tx.get(s.staff, fromStaff ? actorId(tx) : (c.staffId ?? ''), 'Staff')
    if (!text) fail('invalid', 'Type a message')
    if (networkDown(s)) fail('conflict', 'The staff network is down. Use the radio, or send it again when the network is back.')
    for (const m of threadOf(s, staff.id)) if ((m.from === 'desk') === fromStaff) m.read = true
    s.staffMessages.push({ id: tx.id('MSG'), staffId: staff.id, from: fromStaff ? 'staff' : 'desk', author: actorName(tx), text, at: s.clock, read: false, voice: c.voice })
    const phone = PHONE.find((role) => personId(role) === staff.id)
    const notify = fromStaff ? { roles: [...DESK], title: `${staff.name}: ${text}`, to: `/ground?chat=${staff.id}#messages` } : phone && { roles: [phone], title: `${actorName(tx)}: ${text}`, to: '/staff/messages' }
    tx.emit('StaffMessageSent', staff.id, `${actorName(tx)} to ${fromStaff ? 'the operations desk' : staff.name}: ${text}`, notify)
  },
  readStaffMessages: (tx, c) => {
    const fromStaff = tx.actor === 'staff' || tx.actor === 'concierge'
    if (fromStaff && c.staffId !== actorId(tx)) fail('forbidden', 'Staff read their own messages only')
    for (const m of threadOf(tx.s, c.staffId)) if ((m.from === 'desk') === fromStaff) m.read = true
  },

  clockIn: (tx) => {
    const { s } = tx
    const staffId = actorId(tx)
    const last = attendanceOf(s, staffId)
    if (last && !last.outAt) fail('conflict', `You clocked in at ${wita(last.inAt)}`)
    s.attendance.push({ staffId, inAt: s.clock })
    tx.emit('StaffClockedIn', staffId, `${actorName(tx)} clocked in at ${wita(s.clock)} WITA`)
  },
  clockOut: (tx) => {
    const { s } = tx
    const staffId = actorId(tx)
    const last = attendanceOf(s, staffId)
    if (!last || last.outAt) return fail('conflict', 'Clock in first')
    const running = openTasksOf(s, staffId).find((t) => t.status === 'InProgress')
    if (running) fail('conflict', `Submit ${running.id} before you clock out`)
    last.outAt = s.clock
    const minutes = diffMin(s.clock, last.inAt)
    tx.emit('StaffClockedOut', staffId, `${actorName(tx)} clocked out at ${wita(s.clock)} WITA after ${Math.floor(minutes / 60)} h ${minutes % 60} min`)
  },

  changeShift: (tx, c) => {
    const staff = tx.get(tx.s.staff, c.staffId, 'Staff')
    requireShift(tx.s, staff, c.shiftStart, c.shiftEnd)
    Object.assign(staff, { shiftStart: c.shiftStart, shiftEnd: c.shiftEnd })
    tx.emit('ShiftChanged', staff.id, `${staff.name} now works ${wita(staff.shiftStart)} to ${wita(staff.shiftEnd)}`)
  },
  markAbsent: (tx, c) => {
    const { s } = tx
    const staff = tx.get(s.staff, c.staffId, 'Staff')
    if (s.absences.some((a) => a.staffId === staff.id)) fail('conflict', `${staff.name} is already marked absent`)
    if (!c.note.trim()) fail('invalid', 'Add a short note for the record')
    const tasks = openTasksOf(s, staff.id).filter((t) => !t.mirrorsTripId)
    s.absences.push({ staffId: staff.id, kind: c.kind, note: c.note.trim(), at: s.clock })
    for (const t of tasks) {
      const live = liveAssignment(s, t.id)
      if (live) live.state = 'AtRisk'
      block(tx, t)
    }
    tx.emit('StaffAbsent', staff.id, `${staff.name} is ${c.kind === 'Sick' ? 'sick' : 'on leave'}: ${c.note.trim()}${tasks.length ? `. Needs cover: ${tasks.map((t) => t.id).join(', ')}` : ''}`)
    tx.message = tasks.length ? `${tasks.map((t) => t.id).join(', ')} need another person. Review the suggestion.` : `${staff.name} had no open tasks`
  },
  endAbsence: (tx, c) => {
    const { s } = tx
    const staff = tx.get(s.staff, c.staffId, 'Staff')
    if (!s.absences.some((a) => a.staffId === staff.id)) fail('conflict', `${staff.name} is not marked absent`)
    s.absences = s.absences.filter((a) => a.staffId !== staff.id)
    for (const t of openTasksOf(s, staff.id)) settleTask(tx, t)
    tx.emit('StaffReturned', staff.id, `${staff.name} is back at work`)
  },
  coverAbsence: (tx, c) => {
    const { s } = tx
    const staff = tx.get(s.staff, c.staffId, 'Staff')
    const tasks = openTasksOf(s, staff.id).filter((t) => !t.mirrorsTripId)
    if (!tasks.length) fail('conflict', `${staff.name} has no open tasks to cover`)
    const moved = tasks.map((task) => {
      const cover = suggestPerson(s, task) ?? fail('capacity', `Nobody can take ${task.id}. Change its window or generate a roster.`)
      const live = liveAssignment(s, task.id)
      if (live) live.staffId = cover.id
      settleTask(tx, task)
      return `${task.id} to ${cover.name}`
    })
    tx.emit('AbsenceCovered', staff.id, `Cover for ${staff.name}: ${moved.join(', ')}`, { roles: ['staff'], title: `Cover for ${staff.name}: ${moved.join(', ')}`, to: '/staff' })
  },
  proposeRoster: (tx) => {
    const { s } = tx
    const waiting = s.rosterPlans.find((p) => p.status === 'Pending')
    if (waiting) fail('conflict', `${waiting.id} already waits for your decision`)
    const plan = planRoster(s)
    if (!plan.items.length) fail('invalid', plan.before ? 'No shift change closes the open hours. Ask the ground partner for extra staff.' : 'Every coming hour has enough people')
    const id = tx.id('RST')
    s.rosterPlans.push({ id, status: 'Pending', createdAt: s.clock, ...plan })
    tx.emit('RosterProposed', id, `${id} changes ${plan.items.length} shifts and cuts the open staff hours from ${plan.before} to ${plan.after}`)
    tx.message = `${id} proposes ${plan.items.length} shift changes`
  },
  approveRoster: (tx, c) => {
    const { s } = tx
    const plan = pendingRoster(tx, c.planId)
    for (const i of plan.items) {
      const staff = tx.get(s.staff, i.staffId, 'Staff')
      requireShift(s, staff, i.shiftStart, i.shiftEnd)
      Object.assign(staff, { shiftStart: i.shiftStart, shiftEnd: i.shiftEnd })
    }
    plan.status = 'Approved'
    tx.emit('RosterApproved', plan.id, `${plan.id} approved: ${plan.items.length} shifts changed`, { roles: ['staff'], title: 'The roster changed. Check your shift.', to: '/staff' })
  },
  rejectRoster: (tx, c) => {
    const plan = pendingRoster(tx, c.planId)
    if (!c.reason.trim()) fail('invalid', 'Give a reason for the rejection')
    Object.assign(plan, { status: 'Rejected', reason: c.reason.trim() })
    tx.emit('RosterRejected', plan.id, `${plan.id} rejected: ${plan.reason}`)
  },

  callToYard: (tx, c) => {
    const { s } = tx
    const unit = tx.get(s.assets, c.assetId, 'Asset')
    const { pos } = unitFix(s, unit)
    if (insideYard(pos)) fail('conflict', `${unit.id} is already in the GSE yard`)
    const using = s.tasks.find((t) => t.status === 'InProgress' && liveAssignment(s, t.id)?.assetId === unit.id)
    if (using) fail('conflict', `${unit.id} works on ${using.id}. Call it back when the task is submitted.`)
    const move = callToYard(s, unit)
    s.gseMoves.push(move)
    for (const a of s.alerts) if (a.status !== 'Resolved' && a.title === strayTitle(unit.id)) a.status = 'Resolved'
    tx.emit('GseCalledBack', unit.id, `${unit.id} called back to the yard`, { roles: ['staff'], title: `Bring ${unit.id} back to the GSE yard`, to: '/staff/scan' })
    tx.message = `${unit.id} arrives in the yard at ${wita(move.arriveAt)}`
  },
  strayUnit: (tx, c) => {
    const { s } = tx
    const unit = tx.get(s.assets, c.assetId, 'Asset')
    if (unit.category !== 'GSE') fail('invalid', `${unit.id} is not ground support equipment`)
    if (unitFix(s, unit).zone === 'outside') fail('conflict', `${unit.id} is already outside its geofence`)
    s.gseMoves.push(stray(s, unit))
    const ev = tx.emit('GeofenceLeft', unit.id, `${unit.id} left the apron geofence`, { roles: ['supervisor', 'duty'], title: strayTitle(unit.id), to: `/ground/gse?asset=${unit.id}` })
    raiseAlert(tx, { sourceEventId: ev.id, title: strayTitle(unit.id), detail: 'The tracker reports a position on the landside road. Call the unit back to the yard.', severity: 'warning', origin: 'rule', impactRefs: [unit.id] })
  },
  /** An unknown tag is a result worth keeping, so it lands in the log and does not fail the command. */
  scanTag: (tx, c) => {
    const { s } = tx
    const code = c.code.trim().toUpperCase().split('/').at(-1) ?? ''
    if (!code) fail('invalid', 'Scan or type an equipment tag')
    const asset = s.assets.find((a) => a.id === code || a.id === `AST-${code}`)
    s.tagScans.push({ id: tx.id('TAG'), at: s.clock, code, assetId: asset?.id, by: actorName(tx) })
    tx.message = asset ? `${asset.name} found` : `No equipment has the tag ${code}`
  },
  explainBreach: (tx, c) => {
    const { s } = tx
    const breach = breachesOf(s).find((b) => b.id === c.breachId) ?? fail('not-found', `Breach ${c.breachId} does not exist`)
    if (!c.reason.trim()) fail('invalid', 'Write the reason')
    const next: SlaBreach = { ...breach, cause: c.cause, reason: c.reason.trim() }
    const index = s.slaBreaches.findIndex((b) => b.id === breach.id)
    if (index < 0) s.slaBreaches.push(next)
    else s.slaBreaches[index] = next
    tx.emit('SlaBreachExplained', breach.taskId ?? breach.id, `${breach.id}: ${next.reason}`)
  },
}

const strayTitle = (assetId: string) => `${assetId} left its geofence`
const pendingRoster = (tx: Tx, id: string): RosterPlan => {
  const plan = tx.get(tx.s.rosterPlans, id, 'Roster')
  return plan.status === 'Pending' ? plan : fail('conflict', `${plan.id} is already ${plan.status.toLowerCase()}`)
}
function release(tx: Tx, assignment?: Assignment) {
  if (!assignment) return
  assignment.state = 'Replaced'
  const unit = tx.s.assets.find((a) => a.id === assignment.assetId)
  if (unit) releaseUnit(tx, unit)
}
/** Frees a unit once no live assignment needs it. */
function releaseUnit(tx: Tx, unit: Asset) {
  if (!tx.s.assignments.some((a) => a.assetId === unit.id && a.state === 'Approved')) freeAssetIfIdle(tx, unit)
}

export { seedWorkforce } from './seedWorkforce'

/** Open work of this module for one role. `work.ts` adds it to "Your work". */
export function workforceWork(s: DemoState, role: RoleId): WorkItem[] {
  if (role === 'staff') {
    const requests = requestsFor(s, 'staff').filter(requestOpen).map((r) => ({
      id: r.id, title: `${r.status === 'New' ? 'Accept' : 'Finish'} ${REQUEST_TYPES[r.kind].name.toLowerCase()} at ${r.place}`, detail: `Due ${wita(requestDue(r))}`, to: `/staff/requests?id=${r.id}`, urgent: isBefore(requestDue(r), s.clock),
    }))
    const unread = unreadFor(s, 'staff', personId('staff'))
    return unread.length ? [...requests, { id: 'desk-messages', title: `Read ${unread.length} message${unread.length > 1 ? 's' : ''} from the desk`, detail: unread.at(-1)!.text, to: '/staff/messages' }] : requests
  }
  if (role !== 'supervisor') return []
  const added = s.tasks.filter((t) => !t.lineId && t.status === 'Submitted' && verifierFor(s, t) === 'supervisor').map((t) => ({ id: t.id, title: `Verify ${t.id} ${t.name}`, detail: 'Submitted by staff', to: `/ground?task=${t.id}` }))
  const problems = s.taskProblems.filter((p) => p.status === 'Open').map((p) => ({ id: p.id, title: `Resolve ${p.id} on ${p.taskId}`, detail: `${PROBLEMS[p.kind]}: ${p.detail}`, to: `/ground?task=${p.taskId}`, urgent: true }))
  const rosters = s.rosterPlans.filter((p) => p.status === 'Pending').map((p) => ({ id: p.id, title: `Decide roster ${p.id}`, detail: `${p.items.length} shift changes`, to: '/ground/roster' }))
  const senders = [...new Set(unreadFor(s, 'desk').map((m) => m.staffId))].map((id) => ({ id: `chat-${id}`, title: `Answer ${nameOf(s, id)}`, detail: unreadFor(s, 'desk', id).at(-1)!.text, to: `/ground?chat=${id}#messages` }))
  return [...problems, ...added, ...rosters, ...senders]
}
