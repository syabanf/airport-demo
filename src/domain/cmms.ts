import { bmsHandlers, bmsPermissions, seedBms, type BmsCommand, type BmsState } from './bms'
import { addDays, dayOf, daysBetween, onDay, whenText } from './days'
import type { Device, ModuleId } from './devices'
import type { Asset, DemoState, RoleId, Staff, WorkOrder, WorkOrderStatus } from './model'
import { nameIn, sum } from './recordKit'
import { handoverDocs, seedCmmsRecords } from './seedCmms'
import { addMin, isBefore, wita } from './time'
import { fail, type Handlers, type Permissions, type Tx } from './tx'
import type { WorkItem } from './work'
import { idr } from '@/lib/format'

export type Priority = 'Low' | 'Medium' | 'High' | 'Urgent'
export const PRIORITIES: readonly Priority[] = ['Low', 'Medium', 'High', 'Urgent']
/** Minutes from now until a job of this priority is due. */
const DUE_IN: Record<Priority, number> = { Urgent: 120, High: 240, Medium: 480, Low: 1440 }

/** A fault somebody reported. An engineer turns it into a work order or sends it back with a reason. */
export interface MaintenanceRequest {
  id: string
  title: string
  detail: string
  priority: Priority
  module: ModuleId
  location: string
  assetId?: string
  deviceId?: string
  raisedBy: RoleId
  raisedAt: string
  status: 'New' | 'Converted' | 'Rejected'
  workOrderId?: string
  reason?: string
}
export interface SparePart {
  id: string
  name: string
  /** Asset types and device kinds it fits. */
  fits: string[]
  stock: number
  minimum: number
  price: number
  bin: string
  leadDays: number
  order?: { id: string; qty: number; orderedAt: string; dueOn: string }
  receipts: { at: string; qty: number; orderId: string }[]
}
export interface PmPlan {
  id: string
  title: string
  assetId?: string
  deviceId?: string
  intervalDays: number
  estMin: number
  checklist: string[]
  partId?: string
  /** Every finished run, oldest first. The next due day follows from the last one. */
  runs: { due: string; done: string }[]
}
export const DOC_KINDS = ['Manual', 'Certificate', 'Drawing', 'Inspection report'] as const
export type DocKind = (typeof DOC_KINDS)[number]
export interface AssetDoc {
  id: string
  assetId: string
  kind: DocKind
  title: string
  version: string
  issuedOn: string
  expiresOn?: string
  note: string
  workOrderId?: string
}
export interface CmmsState extends BmsState {
  requests: MaintenanceRequest[]
  spareParts: SparePart[]
  pmPlans: PmPlan[]
  /** Jobs closed before today, for repair times, cost and asset history. */
  pastJobs: WorkOrder[]
  assetDocs: AssetDoc[]
  rejectedAdvice: { id: string; reason: string; at: string }[]
}

type OnTarget = { assetId?: string; deviceId?: string }
interface NewOrder extends OnTarget {
  title: string
  priority: Priority
  ownerId?: string
  dueAt: string
  note?: string
  pointId?: string
}
export type CmmsCommand =
  | BmsCommand
  | { type: 'raiseRequest'; title: string; detail: string; priority: Priority; module: ModuleId; location: string; assetId?: string; deviceId?: string }
  | { type: 'decideRequest'; mrId: string; decision: 'convert' | 'reject'; reason?: string; ownerId?: string }
  | ({ type: 'createWorkOrder'; workType: WorkOrder['type'] } & NewOrder)
  | { type: 'assignWorkOrder'; workOrderId: string; staffId: string }
  | { type: 'toggleWoItem'; workOrderId: string; index: number }
  | { type: 'useWoPart'; workOrderId: string; partId: string; qty: number }
  | { type: 'logLabour'; workOrderId: string; minutes: number }
  | { type: 'addWoEvidence'; workOrderId: string; label: string }
  | { type: 'setWoFinding'; workOrderId: string; failureCode: string; rootCause: string; downtimeMin: number }
  | { type: 'reopenWorkOrder'; workOrderId: string; reason: string }
  | { type: 'generatePmOrders'; days: number }
  | { type: 'setPmInterval'; planId: string; intervalDays: number }
  | { type: 'reorderPart'; partId: string; qty: number }
  | { type: 'receivePart'; partId: string; qty: number }
  | { type: 'attachDocument'; assetId: string; kind: DocKind; title: string; expiresOn?: string; note: string }
  | { type: 'rejectAdvice'; adviceId: string; title: string; reason: string }

const ENGINEER: readonly RoleId[] = ['engineer']
export const cmmsPermissions: Permissions<CmmsCommand> = {
  ...bmsPermissions,
  raiseRequest: ['duty', 'concierge', 'supervisor', 'staff', 'engineer', 'dispatcher', 'financeMaker', 'airside', 'avsec', 'executive'],
  decideRequest: ENGINEER,
  createWorkOrder: ENGINEER,
  assignWorkOrder: ENGINEER,
  toggleWoItem: ENGINEER,
  useWoPart: ENGINEER,
  logLabour: ENGINEER,
  addWoEvidence: ENGINEER,
  setWoFinding: ENGINEER,
  reopenWorkOrder: ENGINEER,
  generatePmOrders: ENGINEER,
  setPmInterval: ENGINEER,
  reorderPart: ENGINEER,
  receivePart: ENGINEER,
  attachDocument: ENGINEER,
  rejectAdvice: ENGINEER,
}

// ---------------------------------------------------------------- reading the state

export const openRequests = (s: DemoState) => s.requests.filter((r) => r.status === 'New')
export const isOpen = (w: WorkOrder) => w.status !== 'Closed'
export const isLate = (w: WorkOrder, clock: string) => isOpen(w) && isBefore(w.dueAt, clock)
export const allOrders = (s: DemoState) => [...s.workOrders, ...s.pastJobs]
export const NO_ASSET = 'No asset'
const same = (a: OnTarget, b: OnTarget) => (a.deviceId ? a.deviceId === b.deviceId : !b.deviceId && a.assetId === b.assetId)
export const targetName = (s: DemoState, t: OnTarget) => (t.deviceId ? nameIn(s.devices, t.deviceId) : nameIn(s.assets, t.assetId))
export const engineers = (s: DemoState) => s.staff.filter((x) => x.skills.includes('engineer'))

export const CHECKLISTS: Record<WorkOrder['type'], readonly string[]> = {
  Corrective: ['Isolate and tag the unit', 'Find and repair the fault', 'Function test passed', 'Area clean, tools counted'],
  Preventive: ['Isolate and tag the unit', 'Do the planned service', 'Function test passed', 'Area clean, tools counted'],
  'Condition-based': ['Isolate and tag the unit', 'Measure and record the readings', 'Repair what is out of range', 'Function test passed'],
}
export const newChecklist = (labels: readonly string[]) => labels.map((label) => ({ label, done: false }))
/** Orders opened by a rule start without a checklist. The standard one shows until the first tick. */
export const checklistOf = (w: WorkOrder) => w.checklist ?? newChecklist(CHECKLISTS[w.type])

export const FAILURE_CODES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'WEAR', label: 'Wear' },
  { value: 'ELEC', label: 'Electrical fault' },
  { value: 'LEAK', label: 'Leak' },
  { value: 'DIRT', label: 'Dirt or blockage' },
  { value: 'CORR', label: 'Corrosion' },
  { value: 'COMM', label: 'Network or software' },
  { value: 'USED', label: 'Consumable used up' },
  { value: 'OPER', label: 'Damage in use' },
  { value: 'NONE', label: 'No fault found' },
]
export const LABOUR_RATE = 150_000
export const partsCost = (w: WorkOrder) => sum(w.parts ?? [], (p) => p.qty * p.price)
export const labourCost = (w: WorkOrder) => Math.round(((w.labourMin ?? 0) / 60) * LABOUR_RATE)
export const orderCost = (w: WorkOrder) => partsCost(w) + labourCost(w)

/** What is still missing before the inspection, for orders that carry a checklist. */
export function missingWork(w: WorkOrder): string[] {
  if (!w.checklist) return []
  const open = w.checklist.filter((i) => !i.done).length
  return [...(open ? [`finish ${open} checklist item${open === 1 ? '' : 's'}`] : []), ...(w.labourMin ? [] : ['log the labour time']), ...(w.type === 'Corrective' && !w.failureCode ? ['record the failure code and root cause'] : [])]
}

/** Why a technician cannot take a job, or undefined when they can. */
export function technicianProblem(s: DemoState, staff: Staff, w: Pick<WorkOrder, 'dueAt'>): string | undefined {
  const shift = `${wita(staff.shiftStart)}–${wita(staff.shiftEnd)}`
  if (!staff.skills.includes('engineer')) return `${staff.name} is not an engineer`
  if (Date.parse(staff.certificationValidUntil) < Date.parse(s.clock)) return `${staff.name}'s certificate expired on ${staff.certificationValidUntil}`
  if (dayOf(w.dueAt) !== dayOf(s.clock)) return undefined
  if (!isBefore(s.clock, staff.shiftEnd)) return `${staff.name} worked ${shift} and has left`
  return !isBefore(w.dueAt, s.clock) && isBefore(w.dueAt, staff.shiftStart) ? `${staff.name} works ${shift}. The job is due ${wita(w.dueAt)}.` : undefined
}

export const isLow = (p: SparePart) => p.stock <= p.minimum
export const partStatus = (p: SparePart) => (p.order ? 'OnOrder' : isLow(p) ? 'LowStock' : 'InStock')
export const partFits = (s: DemoState, p: SparePart, t: OnTarget) => {
  const kinds = [s.assets.find((a) => a.id === t.assetId)?.type, s.devices.find((d) => d.id === t.deviceId)?.kind]
  return p.fits.some((f) => kinds.includes(f))
}

export const lastDone = (p: PmPlan) => p.runs.at(-1)?.done ?? ''
export const nextDue = (p: PmPlan) => addDays(lastDone(p), p.intervalDays)
export const planOrder = (s: DemoState, p: PmPlan) => s.workOrders.find((w) => w.planId === p.id && isOpen(w))
export function planStatus(s: DemoState, p: PmPlan): 'Overdue' | 'DueToday' | 'Planned' {
  const days = daysBetween(dayOf(s.clock), nextDue(p))
  return days < 0 ? 'Overdue' : days === 0 ? 'DueToday' : 'Planned'
}

export function docsOf(s: DemoState, a: Asset): AssetDoc[] {
  const reports = allOrders(s).filter((w) => w.assetId === a.id && w.closedAt && w.inspectionResult === 'pass')
  return [
    ...s.assetDocs.filter((d) => d.assetId === a.id).toReversed(),
    ...handoverDocs(a),
    ...reports.map((w): AssetDoc => ({ id: `RPT-${w.id}`, assetId: a.id, kind: 'Inspection report', title: w.title, version: '1.0', issuedOn: dayOf(w.closedAt ?? w.createdAt), note: w.rootCause ? `Cause: ${w.rootCause}.` : 'No fault left after the job.', workOrderId: w.id })),
  ]
}
const EXPIRY_NOTICE_DAYS = 30
export function docStatus(d: AssetDoc, clock: string): 'Valid' | 'Expiring' | 'Expired' {
  const days = d.expiresOn ? daysBetween(dayOf(clock), d.expiresOn) : Infinity
  return days < 0 ? 'Expired' : days <= EXPIRY_NOTICE_DAYS ? 'Expiring' : 'Valid'
}

const WINDOW_DAYS = 90
/** The numbers on the asset overview, over the last 90 days. */
export function cmmsKpis(s: DemoState) {
  const today = dayOf(s.clock)
  const open = s.workOrders.filter(isOpen)
  const failures = allOrders(s).filter((w) => w.type === 'Corrective' && w.downtimeMin && !isOpen(w))
  const runs = s.pmPlans.flatMap((p) => p.runs).filter((r) => daysBetween(r.due, today) <= WINDOW_DAYS)
  const overduePlans = s.pmPlans.filter((p) => planStatus(s, p) === 'Overdue')
  const thisMonth = allOrders(s).filter((w) => dayOf(w.closedAt ?? w.createdAt).slice(0, 7) === today.slice(0, 7))
  return {
    backlog: open.length,
    late: open.filter((w) => isLate(w, s.clock)).length,
    failures: failures.length,
    mttrMin: failures.length ? Math.round(sum(failures, (w) => w.downtimeMin ?? 0) / failures.length) : 0,
    mtbfHours: failures.length ? Math.round((s.assets.length * WINDOW_DAYS * 24) / failures.length) : 0,
    compliance: { num: runs.filter((r) => r.done <= r.due).length, den: runs.length + overduePlans.length },
    cost: sum(thisMonth, orderCost),
  }
}

// ---------------------------------------------------------------- work order steps

/** Refuses a step that skips the work. Orders without a checklist keep the short flow. */
export function guardWorkOrder(w: WorkOrder, next: WorkOrderStatus) {
  if (next === 'Assigned' && !w.ownerId) fail('invalid', `Pick a technician for ${w.id} first`)
  const missing = next === 'PendingVerification' ? missingWork(w) : []
  if (missing.length) fail('conflict', `Before the inspection of ${w.id}: ${missing.join(', ')}.`)
}

function setDevice(tx: Tx, d: Device, status: 'online' | 'maintenance', text: string) {
  Object.assign(d, { status, lastSeenAt: tx.s.clock })
  d.log.push({ at: tx.s.clock, text })
}
/** A repaired device reads inside its range again. */
function repair(tx: Tx, d: Device, w: WorkOrder) {
  setDevice(tx, d, 'online', `${w.id} closed, device online`)
  for (const m of d.metrics) {
    if (m.min !== undefined && m.value < m.min) m.value = m.unit === '%' ? 100 : m.unit.startsWith('of') ? m.min : Math.round(m.min * 1.2)
    if (m.max !== undefined && m.value > m.max) m.value = Math.round(m.max * 7) / 10
  }
  for (const a of tx.s.alerts) if (a.status !== 'Resolved' && a.impactRefs.includes(d.id)) a.status = 'Resolved'
}
/** Carries a step over to the device, the plan, the asset and the person who reported the fault. */
export function afterWorkOrder(tx: Tx, w: WorkOrder, next: WorkOrderStatus) {
  const { s } = tx
  const device = s.devices.find((d) => d.id === w.deviceId)
  if (next === 'InProgress' && device) setDevice(tx, device, 'maintenance', `Work started on ${w.id}`)
  if (next !== 'Closed') return
  if (device) repair(tx, device, w)
  const asset = w.deviceId ? undefined : s.assets.find((a) => a.id === w.assetId)
  if (asset && w.type !== 'Preventive') {
    asset.healthScore = Math.max(asset.healthScore, 90)
    const last = s.telemetry.filter((t) => t.assetId === asset.id).at(-1)
    if (last) s.telemetry.push({ assetId: asset.id, at: isBefore(last.at, s.clock) ? s.clock : addMin(last.at, 1), temperature: 56, vibration: 1.2 })
  }
  const plan = s.pmPlans.find((p) => p.id === w.planId)
  plan?.runs.push({ due: nextDue(plan), done: dayOf(s.clock) })
  const request = s.requests.find((r) => r.id === w.mrId)
  if (request) tx.emit('MaintenanceRequestDone', request.id, `${request.title}: repaired under ${w.id}`, { roles: [request.raisedBy], title: `${request.title}: repaired`, to: `/assets/work-orders/${w.id}` })
}

function openOrder(tx: Tx, type: WorkOrder['type'], status: WorkOrderStatus, o: NewOrder, from: string, more: Partial<WorkOrder> = {}): WorkOrder {
  const { s } = tx
  if (!o.title.trim()) fail('invalid', 'Give the job a title')
  if (o.assetId) tx.get(s.assets, o.assetId, 'Asset')
  const device = o.deviceId ? tx.get(s.devices, o.deviceId, 'Device') : undefined
  if (!o.assetId && !device) fail('invalid', 'Pick the asset or device')
  const twin = s.workOrders.find((w) => isOpen(w) && same(w, o) && (o.pointId ? w.pointId === o.pointId : w.title === o.title))
  if (twin) fail('conflict', `${twin.id} is already open for this job`)
  if (o.ownerId) requireTechnician(tx, o.ownerId, o)
  const w: WorkOrder = {
    id: tx.id('WO'), assetId: o.assetId ?? device?.assetId, deviceId: o.deviceId, type, title: o.title.trim(), note: o.note?.trim() || undefined, status, priority: o.priority, ownerId: o.ownerId ?? '', pointId: o.pointId, dueAt: o.dueAt, createdAt: s.clock,
    checklist: newChecklist(CHECKLISTS[type]), history: [{ at: s.clock, text: from }], ...more,
  }
  s.workOrders.push(w)
  tx.emit('WorkOrderCreated', w.id, `${w.id}: ${w.title}, ${targetName(s, w)}, due ${whenText(w.dueAt, s.clock)}`)
  return w
}
function requireTechnician(tx: Tx, staffId: string, w: Pick<WorkOrder, 'dueAt'>): Staff {
  const staff = tx.get(tx.s.staff, staffId, 'Technician')
  const problem = technicianProblem(tx.s, staff, w)
  if (problem) fail('conflict', problem)
  return staff
}
/** The order, once its work has started and is not yet handed over for verification. */
function inWork(tx: Tx, id: string): WorkOrder {
  const w = tx.get(tx.s.workOrders, id, 'Work order')
  if (w.status === 'Closed') fail('conflict', `${w.id} is closed. Closed work stays as evidence.`)
  if (w.status === 'PendingVerification') fail('conflict', `${w.id} waits for verification. Send it back to change it.`)
  if (w.status !== 'InProgress') fail('conflict', `Start ${w.id} first. It is ${w.status}.`)
  return w
}
const note = (tx: Tx, w: WorkOrder, text: string) => w.history.push({ at: tx.s.clock, text })
const whole = (n: number, min: number, max: number, what: string) => {
  if (!Number.isInteger(n) || n < min || n > max) fail('invalid', `${what} must be a whole number from ${min} to ${max}`)
}

// ---------------------------------------------------------------- commands

export const cmmsHandlers: Handlers<CmmsCommand> = {
  ...bmsHandlers,
  raiseRequest: (tx, c) => {
    const { s } = tx
    if (!c.title.trim()) fail('invalid', 'Say what is wrong')
    const twin = openRequests(s).find((r) => (c.assetId && r.assetId === c.assetId) || (c.deviceId && r.deviceId === c.deviceId))
    if (twin) fail('conflict', `${twin.id} already reports this. An engineer is looking at it.`)
    const { type: _, requestId: __, ...input } = c as typeof c & { requestId?: string }
    const r: MaintenanceRequest = { ...input, id: tx.id('MR'), raisedBy: tx.actor as RoleId, raisedAt: s.clock, status: 'New' }
    s.requests.push(r)
    tx.emit('MaintenanceRequested', r.id, `${r.title} at ${r.location}`, { roles: ['engineer'], title: `${r.id}: ${r.title}`, to: `/assets/requests?id=${r.id}` })
    tx.message = `${r.id} sent to the engineers`
  },
  decideRequest: (tx, c) => {
    const { s } = tx
    const r = tx.get(s.requests, c.mrId, 'Maintenance request')
    if (r.status !== 'New') fail('conflict', `${r.id} was already ${r.status.toLowerCase()}`)
    if (c.decision === 'reject') {
      const reason = c.reason?.trim()
      if (!reason) fail('invalid', 'Give a reason. The person who reported it will read it.')
      Object.assign(r, { status: 'Rejected', reason })
      tx.emit('MaintenanceRequestRejected', r.id, `${r.id} rejected: ${reason}`, { roles: [r.raisedBy], title: `${r.id} was not accepted: ${reason}`, to: `/assets/requests?id=${r.id}` })
      tx.message = `${r.id} rejected`
      return
    }
    const order: NewOrder = { title: r.title, priority: r.priority, assetId: r.assetId, deviceId: r.deviceId, ownerId: c.ownerId, dueAt: addMin(s.clock, DUE_IN[r.priority]), note: r.detail }
    const w = openOrder(tx, 'Corrective', c.ownerId ? 'Assigned' : 'Approved', order, `Opened from ${r.id}, reported at ${r.location}`, { mrId: r.id })
    Object.assign(r, { status: 'Converted', workOrderId: w.id })
    tx.emit('MaintenanceRequestConverted', r.id, `${r.id} became ${w.id}`, { roles: [r.raisedBy], title: `${r.id} accepted, ${w.id} opened`, to: `/assets/work-orders/${w.id}` })
    tx.message = `${w.id} opened, due ${whenText(w.dueAt, s.clock)}`
  },
  createWorkOrder: (tx, c) => {
    if (isBefore(c.dueAt, tx.s.clock)) fail('invalid', `The due time must be after ${wita(tx.s.clock)}`)
    const w = openOrder(tx, c.workType, 'Draft', c, 'Draft opened by the engineer')
    tx.message = `${w.id} opened as a draft. Approve it to plan the work.`
  },
  assignWorkOrder: (tx, c) => {
    const w = tx.get(tx.s.workOrders, c.workOrderId, 'Work order')
    if (w.status === 'Closed' || w.status === 'PendingVerification') fail('conflict', `${w.id} is ${w.status === 'Closed' ? 'closed' : 'waiting for verification'}. The technician stays on record.`)
    const staff = requireTechnician(tx, c.staffId, w)
    if (w.ownerId === staff.id && w.status !== 'Approved') fail('conflict', `${w.id} already belongs to ${staff.name}`)
    w.ownerId = staff.id
    if (w.status === 'Approved') w.status = 'Assigned'
    note(tx, w, `Assigned to ${staff.name}`)
    tx.emit('WorkOrderAssigned', w.id, `${w.id} assigned to ${staff.name}`)
    tx.message = `${staff.name} has ${w.id}`
  },
  toggleWoItem: (tx, c) => {
    const w = inWork(tx, c.workOrderId)
    const list = checklistOf(w)
    const item = list[c.index] ?? fail('not-found', 'No such checklist item')
    item.done = !item.done
    w.checklist = list
  },
  useWoPart: (tx, c) => {
    const w = inWork(tx, c.workOrderId)
    const p = tx.get(tx.s.spareParts, c.partId, 'Spare part')
    whole(c.qty, 1, 99, 'Quantity')
    if (p.stock < c.qty) fail('capacity', `${p.name}: ${p.stock} left in bin ${p.bin}. ${p.order ? `${p.order.id} brings ${p.order.qty} more.` : 'Reorder it on the parts page.'}`)
    p.stock -= c.qty
    const used = (w.parts ??= []).find((x) => x.partId === p.id && x.price === p.price)
    if (used) used.qty += c.qty
    else w.parts.push({ partId: p.id, qty: c.qty, price: p.price })
    note(tx, w, `Used ${c.qty} × ${p.name} from bin ${p.bin}`)
    tx.emit('PartUsed', p.id, `${c.qty} × ${p.name} used on ${w.id}, ${p.stock} left`, isLow(p) && !p.order ? { roles: ['engineer'], title: `${p.name} is low: ${p.stock} left`, to: `/assets/parts?q=${p.id}` } : undefined)
    tx.message = `${p.stock} × ${p.name} left in stock`
  },
  logLabour: (tx, c) => {
    const w = inWork(tx, c.workOrderId)
    whole(c.minutes, 5, 600, 'Minutes')
    w.labourMin = (w.labourMin ?? 0) + c.minutes
    note(tx, w, `${c.minutes} minutes logged by ${nameIn(tx.s.staff, w.ownerId)}`)
    tx.message = `${w.labourMin} minutes on ${w.id} in total`
  },
  addWoEvidence: (tx, c) => {
    const w = inWork(tx, c.workOrderId)
    const label = c.label.trim()
    if (!label) fail('invalid', 'Say what the photo shows')
    ;(w.evidence ??= []).push({ label, at: tx.s.clock })
    note(tx, w, `Photo added: ${label}`)
  },
  setWoFinding: (tx, c) => {
    const w = inWork(tx, c.workOrderId)
    const code = FAILURE_CODES.find((f) => f.value === c.failureCode) ?? fail('invalid', 'Pick a failure code')
    if (!c.rootCause.trim()) fail('invalid', 'Write the root cause in one sentence')
    whole(c.downtimeMin, 0, 10_000, 'Downtime')
    Object.assign(w, { failureCode: code.value, rootCause: c.rootCause.trim(), downtimeMin: c.downtimeMin })
    note(tx, w, `Finding: ${code.label}. ${w.rootCause}`)
  },
  reopenWorkOrder: (tx, c) => {
    const w = tx.get(tx.s.workOrders, c.workOrderId, 'Work order')
    if (w.status !== 'PendingVerification') fail('conflict', `Only work that waits for verification can go back. ${w.id} is ${w.status}.`)
    if (!c.reason.trim()) fail('invalid', 'Say what the technician must correct')
    Object.assign(w, { status: 'InProgress', inspectionResult: undefined })
    note(tx, w, `Sent back: ${c.reason.trim()}`)
    tx.emit('WorkOrderReturned', w.id, `${w.id} sent back: ${c.reason.trim()}`)
  },
  generatePmOrders: (tx, c) => {
    const { s } = tx
    whole(c.days, 0, 14, 'Days ahead')
    const today = dayOf(s.clock)
    const due = s.pmPlans.filter((p) => daysBetween(today, nextDue(p)) <= c.days && !planOrder(s, p))
    if (!due.length) fail('conflict', 'Every plan in this window already has an open work order')
    const ids = due.map((p) => {
      const day = nextDue(p) < today ? today : nextDue(p)
      const target = p.deviceId ? { deviceId: p.deviceId } : { assetId: p.assetId }
      return openOrder(tx, 'Preventive', 'Approved', { title: p.title, priority: planStatus(s, p) === 'Overdue' ? 'High' : 'Medium', dueAt: onDay(day, '16:00'), ...target }, `Opened from plan ${p.id}`, { planId: p.id, checklist: newChecklist(p.checklist) }).id
    })
    tx.message = `${ids.length} work order${ids.length === 1 ? '' : 's'} opened: ${ids.join(', ')}`
  },
  setPmInterval: (tx, c) => {
    const p = tx.get(tx.s.pmPlans, c.planId, 'Plan')
    whole(c.intervalDays, 1, 365, 'Interval')
    if (c.intervalDays === p.intervalDays) fail('conflict', `${p.id} already runs every ${p.intervalDays} days`)
    const before = p.intervalDays
    p.intervalDays = c.intervalDays
    tx.emit('PlanChanged', p.id, `${p.title}: every ${before} → ${p.intervalDays} days, next on ${nextDue(p)}`)
    tx.message = `Next run on ${nextDue(p)}`
  },
  reorderPart: (tx, c) => {
    const p = tx.get(tx.s.spareParts, c.partId, 'Spare part')
    if (p.order) fail('conflict', `${p.order.id} for ${p.order.qty} × ${p.name} is already on the way`)
    whole(c.qty, 1, 500, 'Quantity')
    p.order = { id: tx.id('PO'), qty: c.qty, orderedAt: tx.s.clock, dueOn: addDays(dayOf(tx.s.clock), p.leadDays) }
    tx.emit('PartOrdered', p.id, `${p.order.id}: ${c.qty} × ${p.name}, ${idr(c.qty * p.price)}, expected ${p.order.dueOn}`)
    tx.message = `${p.order.id} sent to the supplier (simulated), expected ${p.order.dueOn}`
  },
  receivePart: (tx, c) => {
    const p = tx.get(tx.s.spareParts, c.partId, 'Spare part')
    const order = p.order ?? fail('conflict', `No order is open for ${p.name}. Reorder it first.`)
    whole(c.qty, 1, order.qty, 'Received quantity')
    p.stock += c.qty
    p.receipts.push({ at: tx.s.clock, qty: c.qty, orderId: order.id })
    order.qty -= c.qty
    if (!order.qty) delete p.order
    tx.emit('PartReceived', p.id, `${c.qty} × ${p.name} received on ${order.id}, ${p.stock} in bin ${p.bin}`)
    tx.message = order.qty ? `${p.stock} in stock, ${order.qty} still to come` : `${p.stock} in stock, ${order.id} complete`
  },
  attachDocument: (tx, c) => {
    const { s } = tx
    const a = tx.get(s.assets, c.assetId, 'Asset')
    const title = c.title.trim()
    if (!title) fail('invalid', 'Give the document a title')
    if (c.kind === 'Certificate' && !c.expiresOn) fail('invalid', 'A certificate needs an expiry date')
    if (c.expiresOn && c.expiresOn <= dayOf(s.clock)) fail('invalid', 'The expiry date must be after today')
    const older = docsOf(s, a).filter((d) => d.kind === c.kind && d.title.toLowerCase() === title.toLowerCase()).length
    const d: AssetDoc = { id: tx.id('DOC'), assetId: a.id, kind: c.kind, title, version: `${older + 1}.0`, issuedOn: dayOf(s.clock), expiresOn: c.expiresOn || undefined, note: c.note.trim() || `Filed for ${a.name}.` }
    s.assetDocs.push(d)
    tx.emit('DocumentAttached', a.id, `${d.id} ${d.kind} "${d.title}" version ${d.version} attached to ${a.id}`)
    tx.message = `${d.title}, version ${d.version}, filed`
  },
  rejectAdvice: (tx, c) => {
    if (!c.reason.trim()) fail('invalid', 'Give a reason')
    if (tx.s.rejectedAdvice.some((r) => r.id === c.adviceId)) fail('conflict', 'This proposal was already rejected')
    tx.s.rejectedAdvice.push({ id: c.adviceId, reason: c.reason.trim(), at: tx.s.clock })
    tx.emit('RecommendationRejected', 'M6', `${c.title}: rejected. ${c.reason.trim()}`)
  },
}

export const seedCmms = (): CmmsState => ({ ...seedCmmsRecords(), ...seedBms() })

/** Open work of this module for one role. `work.ts` adds it to "Your work". */
export const cmmsWork = (s: DemoState, role: RoleId): WorkItem[] =>
  role !== 'engineer'
    ? []
    : [
        ...openRequests(s).map((r) => ({ id: r.id, title: `Decide ${r.id}: ${r.title}`, detail: `${r.location} · ${r.priority} priority`, to: `/assets/requests?id=${r.id}`, urgent: r.priority === 'High' || r.priority === 'Urgent' })),
        ...s.pmPlans.filter((p) => planStatus(s, p) === 'Overdue' && !planOrder(s, p)).map((p) => ({ id: p.id, title: `Overdue service: ${p.title}`, detail: `${targetName(s, p)} · due ${nextDue(p)}`, to: `/assets/pm?id=${p.id}`, urgent: true })),
        ...s.spareParts.filter((p) => isLow(p) && !p.order).map((p) => ({ id: p.id, title: `Reorder ${p.name}`, detail: `${p.stock} left, minimum ${p.minimum}`, to: `/assets/parts?q=${p.id}` })),
      ]
