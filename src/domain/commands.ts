import { ALL_CODES, can, item, PERMISSIONS, PLAYBOOKS, ROLES, TASK_TEMPLATES } from './catalogue'
import type {
  Actor,
  Asset,
  Charge,
  DemoState,
  DomainEvent,
  FeedId,
  FeedStatus,
  Incident,
  Invoice,
  LineStatus,
  Proposal,
  RoleId,
  ServiceCode,
  ServiceLine,
  Task,
  TripStatus,
  WorkOrderStatus,
} from './model'
import { nextRecordId, RECORD_TYPES, validate, type Form, type RecordTypeId } from './records'
import { conditionWarning, loungeAvailable, sentimentOf, staffBlocker } from './rules'
import { freshChecklist, GPU_TRIGGER } from './seed'
import { addMin, at, diffMin, isBefore, overlaps, wita } from './time'
import { idr } from '@/lib/format'

/** Every write to the demo is one of these. Each carries a unique request id so a replay changes nothing. */
export type Command = { requestId: string } & (
  | { type: 'quoteOrder'; journeyId: string; codes: ServiceCode[] }
  | { type: 'confirmOrder'; orderId: string; quoteVersion: number; loungeId?: string }
  | { type: 'cancelLine'; lineId: string; reason: string }
  | { type: 'generatePlan' }
  | { type: 'approveProposal'; proposalId: string }
  | { type: 'rejectProposal'; proposalId: string; reason: string }
  | { type: 'reassignTask'; taskId: string; staffId: string }
  | { type: 'assignBackup'; taskId: string; assetId: string }
  | { type: 'startTask'; taskId: string }
  | { type: 'toggleChecklist'; taskId: string; index: number }
  | { type: 'submitTask'; taskId: string }
  | { type: 'syncOffline' }
  | { type: 'verifyTask'; taskId: string }
  | { type: 'returnTask'; taskId: string; reason: string }
  | { type: 'confirmTrip'; tripId: string }
  | { type: 'advanceTrip'; tripId: string }
  | { type: 'verifyTrip'; tripId: string }
  | { type: 'reserveParking'; plate: string }
  | { type: 'parkingCheckIn'; reservationId: string; anprPlate: string; manual?: boolean }
  | { type: 'parkingRelease'; reservationId: string }
  | { type: 'loungeStep'; reservationId: string }
  | { type: 'acknowledgeAlert'; alertId: string }
  | { type: 'createIncident'; alertId: string; playbookId: string }
  | { type: 'approveCoordination'; incidentId: string }
  | { type: 'verifyAction'; incidentId: string; actionId: string }
  | { type: 'closeIncident'; incidentId: string; reason: string }
  | { type: 'approveHold'; assetId: string; reason: string }
  | { type: 'workOrderStep'; workOrderId: string; inspectionResult?: 'pass' | 'fail' }
  | { type: 'releaseAsset'; assetId: string }
  | { type: 'acceptRecommendation'; recommendationId: string }
  | { type: 'rejectRecommendation'; recommendationId: string; reason: string }
  | { type: 'generateDraft'; accountId: string; lineIds?: string[]; chargeIds?: string[] }
  | { type: 'requestApproval'; invoiceId: string }
  | { type: 'issueInvoice'; invoiceId: string }
  | { type: 'rejectInvoice'; invoiceId: string; reason: string }
  | { type: 'recordPayment'; invoiceId: string; reference: string; amount: number }
  | { type: 'postErp'; invoiceId: string }
  | { type: 'proposeTariff'; code: ServiceCode; price: number }
  | { type: 'approveTariff'; tariffId: string }
  | { type: 'calculateConcession'; tenantId: string }
  | { type: 'verifyConcession'; tenantId: string }
  | { type: 'setConsent'; guestId: string; biometric: boolean }
  | { type: 'submitFeedback'; guestId: string; rating: number; text: string }
  | { type: 'followUpFeedback'; feedbackId: string }
  | { type: 'readNotification'; notificationId: string }
  | { type: 'updateFlightMock'; flightId: string; newEta: string; sourceVersion: number }
  | { type: 'raiseConditionMock'; assetId: string }
  | { type: 'setClock'; to: string }
  | { type: 'setFeed'; feed: FeedId; status: FeedStatus }
  | { type: 'setLoungeOccupancy'; loungeId: string; occupied: number }
  | { type: 'saveRecord'; record: RecordTypeId; id?: string; form: Form }
  | { type: 'deleteRecord'; record: RecordTypeId; id: string }
)

export interface DomainErrorInfo {
  code: 'forbidden' | 'not-found' | 'invalid' | 'conflict' | 'capacity'
  message: string
  /** For a role refusal: the role that may run it, so the UI can offer to switch. */
  needs?: RoleId
}
export type Result = { ok: true; state: DemoState; events: DomainEvent[]; message?: string } | { ok: false; state: DemoState; error: DomainErrorInfo }

class DomainError extends Error {
  readonly code: DomainErrorInfo['code']
  readonly needs?: RoleId
  constructor(code: DomainErrorInfo['code'], message: string, needs?: RoleId) {
    super(message)
    this.code = code
    this.needs = needs
  }
}
const fail = (code: DomainErrorInfo['code'], message: string, needs?: RoleId): never => {
  throw new DomainError(code, message, needs)
}

/** The guest persona (Guest A) only ever sees and changes JRN-001. */
const GUEST_JOURNEY = 'JRN-001'
const GUEST_ID = 'PAX-001'

/** Mutable context for one command. Failures throw and the caller keeps the original state. */
class Tx {
  events: DomainEvent[] = []
  message?: string
  readonly s: DemoState
  readonly actor: Actor
  constructor(s: DemoState, actor: Actor) {
    this.s = s
    this.actor = actor
  }

  id(prefix: string, pad = 3) {
    const n = (this.s.counters[prefix] ?? 0) + 1
    this.s.counters[prefix] = n
    return `${prefix}-${String(n).padStart(pad, '0')}`
  }

  emit(type: string, entityId: string, summary: string, notify?: { roles: RoleId[]; title: string; to: string }, correlationId?: string) {
    const event: DomainEvent = { id: this.id('EVT', 4), type, actor: this.actor, entityId, correlationId, occurredAt: this.s.clock, summary, simulation: true }
    this.s.events.push(event)
    this.events.push(event)
    if (notify) this.s.notifications.push({ id: this.id('NTF'), eventId: event.id, roles: notify.roles, title: notify.title, to: notify.to, at: this.s.clock, read: false })
    return event
  }

  get<T extends { id: string }>(list: T[], id: string, what: string): T {
    return list.find((x) => x.id === id) ?? fail('not-found', `${what} ${id} does not exist`)
  }
}

const RANK: Record<LineStatus, number> = { Requested: 0, Quoted: 1, Confirmed: 2, Scheduled: 3, InProgress: 4, Completed: 5, Verified: 6, Billed: 7, Rejected: 9, Cancelled: 9, Failed: 9, Disputed: 9 }

/** Recompute a line's status from its tasks, never moving it backwards past Verified. */
function syncLine(tx: Tx, line: ServiceLine) {
  if (RANK[line.status] >= RANK.Verified) return
  const tasks = tx.s.tasks.filter((t) => t.lineId === line.id && t.status !== 'Cancelled')
  if (tasks.length === 0) return
  if (tasks.every((t) => t.status === 'Verified')) {
    line.status = 'Verified'
    line.verifiedAt = tx.s.clock
    line.verifiedBy = tx.actor
    createCharge(tx, line)
    const order = tx.s.orders.find((o) => o.id === line.orderId)
    tx.emit('ServiceCompletionVerified', line.id, `${item(line.serviceCode).short} verified; one eligible charge created`, { roles: ['financeMaker', 'duty'], title: `${line.id} ${item(line.serviceCode).short} verified and billable`, to: '/finance/billing' }, order?.journeyId)
  } else if (tasks.every((t) => t.status === 'Submitted' || t.status === 'Verified')) line.status = 'Completed'
  else if (tasks.some((t) => t.status === 'InProgress' || t.status === 'Submitted' || t.status === 'Verified')) line.status = 'InProgress'
  else if (tasks.every((t) => t.status === 'Scheduled' || t.status === 'Blocked')) line.status = 'Scheduled'
}

/** One canonical charge per (source, code, tariff version). A replayed verification never adds a second. */
function createCharge(tx: Tx, line: ServiceLine) {
  const exists = tx.s.charges.some((c) => c.sourceType === 'serviceLine' && c.sourceId === line.id && c.code === line.serviceCode && c.tariffVersionId === line.tariffVersionId)
  if (exists) return
  const order = tx.get(tx.s.orders, line.orderId, 'Order')
  const charge: Charge = {
    id: tx.id('CHG'),
    sourceType: 'serviceLine',
    sourceId: line.id,
    accountId: order.accountId,
    code: line.serviceCode,
    label: item(line.serviceCode).name,
    quantity: line.qty,
    unitPrice: line.unitPrice,
    tariffVersionId: line.tariffVersionId,
    amount: line.qty * line.unitPrice,
    cost: item(line.serviceCode).cost,
    status: 'Eligible',
  }
  tx.s.charges.push(charge)
}

function lineOfTask(tx: Tx, task: Task) {
  return tx.get(tx.s.lines, task.lineId, 'Service line')
}

function verifierOf(tx: Tx, task: Task): RoleId {
  return item(lineOfTask(tx, task).serviceCode).verifierRole
}

/** Marks incident actions done when the record they wait on has reached its state, and moves the incident on. */
function syncIncidents(tx: Tx) {
  for (const inc of tx.s.incidents) {
    if (inc.status === 'Closed') continue
    for (const action of inc.actions) {
      if (action.done) continue
      const proposal = action.linkedId ? tx.s.proposals.find((p) => p.id === action.linkedId) : undefined
      if (proposal) action.done = proposal.status === 'Approved'
      else if (action.linkedId?.startsWith('AST-')) {
        const asset = tx.s.assets.find((a) => a.id === action.linkedId)
        action.done = !!asset && (asset.availability === 'MaintenanceHold' || asset.availability === 'UnderMaintenance')
      } else if (action.linkedId?.startsWith('TSK-')) {
        const live = tx.s.assignments.find((a) => a.taskId === action.linkedId && a.state === 'Approved' && a.assetId)
        action.done = !!live && tx.s.assets.find((a) => a.id === live.assetId)?.availability !== 'MaintenanceHold'
      } else if (action.linkedId?.startsWith('JRN-')) {
        const trip = tx.s.trips.find((t) => t.journeyId === action.linkedId)
        action.done = !!trip && !trip.proposedPickupAt && trip.version > 1
      }
      if (action.done) inc.chronology.push({ at: tx.s.clock, actor: 'system', text: `Action done: ${action.label}` })
    }
    if (inc.actions.every((a) => a.done) && (inc.status === 'ActionAssigned' || inc.status === 'Assessing')) {
      inc.status = 'Monitoring'
      inc.chronology.push({ at: tx.s.clock, actor: 'system', text: 'All response actions done. Monitoring until verified.' })
    }
  }
}

function openIncident(tx: Tx, alertId: string, playbookId: string, title: string): Incident {
  const playbook = PLAYBOOKS[playbookId] ?? fail('not-found', `Playbook ${playbookId} does not exist`)
  const alert = tx.get(tx.s.alerts, alertId, 'Alert')
  const prefix = playbookId === 'PB-ETA' ? 'INC-ETA' : 'INC-ASSET'
  const pendingTask = tx.s.proposals.find((p) => p.kind === 'task-reschedule' && p.status === 'Pending')
  const pendingTrip = tx.s.proposals.find((p) => p.kind === 'trip-reschedule' && p.status === 'Pending')
  const heldAsset = alert.impactRefs.find((r) => r.startsWith('AST-'))
  const blockedTask = alert.impactRefs.find((r) => r.startsWith('TSK-'))
  const links: (string | undefined)[] = playbookId === 'PB-ETA' ? [pendingTask?.id, pendingTrip?.id, pendingTrip?.id && GUEST_JOURNEY] : [heldAsset, blockedTask, undefined]
  const inc: Incident = {
    id: tx.id(prefix),
    title,
    severity: alert.severity === 'critical' ? 'critical' : 'warning',
    status: 'ActionAssigned',
    ownerRole: 'duty',
    playbookId,
    openedAt: tx.s.clock,
    alertIds: [alert.id],
    impactRefs: alert.impactRefs,
    actions: playbook.actions.map((a, i) => ({ id: `ACT-${i + 1}`, label: a.label, owner: a.owner, linkedId: links[i], done: false, verified: false })),
    chronology: [{ at: tx.s.clock, actor: tx.actor, text: `Incident opened with playbook "${playbook.name}"` }],
  }
  tx.s.incidents.push(inc)
  alert.status = 'Assigned'
  alert.incidentId = inc.id
  tx.emit('IncidentCreated', inc.id, `${inc.id} opened: ${title}`, { roles: ['duty', 'executive'], title: `${inc.id} opened`, to: `/operations/incidents?id=${inc.id}` })
  return inc
}

const TRIP_FLOW: Partial<Record<TripStatus, TripStatus>> = { Scheduled: 'Dispatched', Dispatched: 'Arrived', Arrived: 'InProgress', InProgress: 'Completed' }
const WO_FLOW: Partial<Record<WorkOrderStatus, WorkOrderStatus>> = { Draft: 'Approved', Approved: 'Assigned', Assigned: 'InProgress', InProgress: 'PendingVerification', PendingVerification: 'Closed' }

/** Rolls the asset state forward for the twin and the GSE board once an assignment ends. */
function freeAssetIfIdle(tx: Tx, asset: Asset) {
  if (asset.availability !== 'Assigned') return
  const busy = tx.s.assignments.some((a) => a.assetId === asset.id && a.state === 'Approved' && tx.s.tasks.find((t) => t.id === a.taskId)?.status !== 'Verified')
  if (!busy) asset.availability = 'Available'
}

function execute(tx: Tx, c: Command) {
  const s = tx.s
  switch (c.type) {
    case 'quoteOrder': {
      const journey = tx.get(s.journeys, c.journeyId, 'Journey')
      if (tx.actor === 'guest') {
        if (journey.id !== GUEST_JOURNEY) fail('forbidden', 'Guests can only request services on their own journey')
        if (c.codes.some((code) => !item(code).guestFacing)) fail('forbidden', 'Ground handling and catering are requested by the account representative')
      }
      if (c.codes.length === 0) fail('invalid', 'Pick at least one service')
      const tariff = s.tariffs.find((t) => t.status === 'Active') ?? fail('invalid', 'No active tariff version')
      let order = s.orders.find((o) => o.journeyId === journey.id)
      if (order && s.lines.some((l) => l.orderId === order?.id && RANK[l.status] >= RANK.Confirmed && RANK[l.status] < 9)) fail('conflict', `${order.id} is already confirmed. Changes need an authorised amendment.`)
      if (!order) {
        order = { id: tx.id('ORD'), journeyId: journey.id, accountId: journey.accountId, quoteVersion: 0, createdAt: s.clock, quoteValidUntil: addMin(s.clock, 120) }
        s.orders.push(order)
      }
      order.quoteVersion += 1
      order.quoteValidUntil = addMin(s.clock, 120)
      const orderId = order.id
      s.lines = s.lines.filter((l) => l.orderId !== orderId)
      for (const code of ALL_CODES.filter((x) => c.codes.includes(x))) {
        const cat = item(code)
        s.lines.push({ id: tx.id('LINE'), orderId, serviceCode: code, qty: cat.defaultQty, unitPrice: tariff.prices[code], tariffVersionId: tariff.id, status: 'Quoted', ownerRole: cat.ownerRole })
      }
      const total = s.lines.filter((l) => l.orderId === orderId).reduce((sum, l) => sum + l.qty * l.unitPrice, 0)
      tx.emit('ServiceOrderQuoted', orderId, `Quotation v${order.quoteVersion}: ${c.codes.length} lines, total ${idr(total)}`, undefined, journey.id)
      tx.message = `${orderId} quoted, version ${order.quoteVersion}`
      return
    }
    case 'confirmOrder': {
      const order = tx.get(s.orders, c.orderId, 'Order')
      const lines = s.lines.filter((l) => l.orderId === order.id)
      if (lines.every((l) => RANK[l.status] >= RANK.Confirmed)) {
        tx.message = `${order.id} was already confirmed. Nothing was created twice.`
        return
      }
      if (c.quoteVersion !== order.quoteVersion) fail('conflict', `The quotation changed (now version ${order.quoteVersion}). Refresh and review it again.`)
      if (tx.actor === 'guest' && (order.journeyId !== GUEST_JOURNEY || lines.some((l) => !item(l.serviceCode).guestFacing))) fail('forbidden', 'This order includes services only the account representative can confirm', 'concierge')
      if (isBefore(order.quoteValidUntil, s.clock)) fail('conflict', 'The quotation expired. Create a new quotation.')
      const journey = tx.get(s.journeys, order.journeyId, 'Journey')
      const flight = tx.get(s.flights, journey.flightId, 'Flight')
      const eta = flight.estimatedAt
      const lounge = lines.find((l) => l.serviceCode === 'SVC-LNG')
      const valet = lines.find((l) => l.serviceCode === 'SVC-VLT')
      const transfer = lines.find((l) => l.serviceCode === 'SVC-TRP')
      const loungeId = c.loungeId ?? 'LNG-A'
      if (lounge) {
        const free = loungeAvailable(s, loungeId)
        if (free < lounge.qty) {
          const alt = s.lounges.find((l) => l.id !== loungeId && loungeAvailable(s, l.id) >= lounge.qty)
          fail('capacity', `${tx.get(s.lounges, loungeId, 'Lounge').name} has ${free} seat${free === 1 ? '' : 's'} left for ${lounge.qty} guests.${alt ? ` ${alt.name} has room.` : ' No lounge has room in this window.'}`)
        }
      }
      const slot = valet ? (s.parking.find((p) => p.status === 'available') ?? fail('capacity', 'Parking is full. Offer a later slot or the waitlist.')) : undefined
      for (const l of lines) l.status = 'Confirmed'
      order.confirmedAt = s.clock
      journey.status = 'planned'
      if (lounge) s.reservations.push({ id: tx.id('RES'), lineId: lounge.id, loungeId, quantity: lounge.qty, startAt: eta, endAt: addMin(eta, 30), status: 'Reserved' })
      if (valet && slot) {
        const id = tx.id('PRK')
        s.parkingReservations.push({ id, lineId: valet.id, slotId: slot.id, plate: 'DEMO-001', status: 'Reserved' })
        slot.status = 'reserved'
        slot.reservationId = id
      }
      let tripId: string | undefined
      if (transfer) {
        tripId = tx.id('TRP')
        s.trips.push({ id: tripId, lineId: transfer.id, journeyId: journey.id, label: `${journey.id} hotel transfer`, vehicleId: 'VH-001', driverId: 'ST-004', pickupAt: addMin(eta, 20), dropoffAt: addMin(eta, 50), status: 'Confirmed', destination: 'Partner hotel, Medewi (demo)', version: 1 })
      }
      for (const tpl of TASK_TEMPLATES) {
        const line = lines.find((l) => l.serviceCode === tpl.code)
        if (!line) continue
        s.tasks.push({
          id: tpl.id,
          lineId: line.id,
          name: tpl.name,
          startAt: addMin(eta, tpl.startOffset),
          endAt: addMin(eta, tpl.endOffset),
          status: 'Unassigned',
          requiredSkill: tpl.skill,
          assetType: tpl.assetType,
          checklist: freshChecklist(),
          mirrorsTripId: tpl.code === 'SVC-TRP' ? tripId : undefined,
        })
      }
      journey.notifications.push({ at: s.clock, text: `Your ${lines.length} services are confirmed for ${flight.displayNo}.` })
      tx.emit('ServiceOrderConfirmed', order.id, `${order.id} confirmed: ${lines.length} lines, tasks and reservations created once`, { roles: ['supervisor', 'dispatcher', 'duty'], title: `${order.id} confirmed for ${flight.displayNo}`, to: '/ground' }, journey.id)
      tx.message = `${order.id} confirmed. ${lines.length} lines, tasks, reservation and trip created.`
      return
    }
    case 'cancelLine': {
      const line = tx.get(s.lines, c.lineId, 'Service line')
      if (!c.reason.trim()) fail('invalid', 'Give a reason for the cancellation')
      if (RANK[line.status] >= RANK.InProgress) fail('conflict', 'Work has started on this line. Cancellation needs the exception workflow.')
      line.status = 'Cancelled'
      for (const t of s.tasks.filter((x) => x.lineId === line.id)) t.status = 'Cancelled'
      for (const r of s.reservations.filter((x) => x.lineId === line.id)) r.status = 'Released'
      for (const p of s.parkingReservations.filter((x) => x.lineId === line.id && x.status === 'Reserved')) {
        p.status = 'Released'
        const slot = s.parking.find((x) => x.id === p.slotId)
        if (slot) Object.assign(slot, { status: 'available', reservationId: undefined })
      }
      for (const t of s.trips.filter((x) => x.lineId === line.id)) t.status = 'Cancelled'
      tx.emit('ServiceLineCancelled', line.id, `${line.id} cancelled: ${c.reason}`)
      return
    }
    case 'generatePlan': {
      const pending = s.proposals.find((p) => p.kind === 'assignment' && p.status === 'Pending')
      if (pending) {
        tx.message = `${pending.id} is already waiting for review`
        return
      }
      const open = s.tasks.filter((t) => t.status === 'Unassigned' && !t.mirrorsTripId)
      if (open.length === 0) fail('invalid', 'No unassigned tasks. Confirm a service order first.')
      const items: Proposal['items'] = open.map((task) => {
        const tpl = TASK_TEMPLATES.find((x) => x.id === task.id)
        const staff = s.staff.find((x) => x.id === tpl?.staffId)
        const conflict = staff ? (staffBlocker(s, staff, task) ?? undefined) : 'No template owner'
        const asset = task.assetType ? s.assets.find((a) => a.type === task.assetType && a.availability === 'Available' && a.health !== 'Critical') : undefined
        return { targetId: task.id, staffId: staff?.id, assetId: asset?.id, conflict: conflict ?? (task.assetType && !asset ? 'No eligible equipment available' : undefined) }
      })
      const id = tx.id('PRP')
      s.proposals.push({ id, kind: 'assignment', status: 'Pending', createdAt: s.clock, items, reason: 'Deterministic constraint check: skill, certification, shift, overlap, equipment availability' })
      tx.emit('AssignmentPlanProposed', id, `Assignment plan for ${items.length} tasks proposed`, { roles: ['supervisor'], title: `${id} assignment plan ready for review`, to: '/ground' })
      tx.message = `${id} proposed for ${items.length} tasks`
      return
    }
    case 'approveProposal':
    case 'rejectProposal': {
      const p = tx.get(s.proposals, c.proposalId, 'Proposal')
      const owner: RoleId = p.kind === 'trip-reschedule' ? 'dispatcher' : 'supervisor'
      if (tx.actor !== owner) fail('forbidden', `Only the ${ROLES[owner].name.toLowerCase()} can decide ${p.id}`, owner)
      if (p.status !== 'Pending') {
        tx.message = `${p.id} is already ${p.status.toLowerCase()}`
        return
      }
      if (c.type === 'rejectProposal') {
        if (!c.reason.trim()) fail('invalid', 'Give a reason for the rejection')
        p.status = 'Rejected'
        tx.emit('ProposalRejected', p.id, `${p.id} rejected: ${c.reason}`)
        return
      }
      const conflicts = p.items.filter((i) => i.conflict)
      if (conflicts.length) fail('conflict', `Resolve first: ${conflicts.map((i) => `${i.targetId} (${i.conflict})`).join('; ')}`)
      if (p.kind === 'assignment') {
        for (const i of p.items) {
          const task = tx.get(s.tasks, i.targetId, 'Task')
          s.assignments.push({ id: tx.id('ASG'), taskId: task.id, staffId: i.staffId, assetId: i.assetId, approvedBy: tx.actor, state: 'Approved', effectiveFrom: s.clock })
          task.status = 'Scheduled'
          const asset = i.assetId ? s.assets.find((a) => a.id === i.assetId) : undefined
          if (asset) asset.availability = 'Assigned'
          syncLine(tx, lineOfTask(tx, task))
        }
        tx.emit('ResourceAssignmentApproved', p.id, `${p.items.length} assignments approved`, { roles: ['staff', 'duty', 'concierge'], title: 'New tasks assigned to you', to: '/staff' })
      } else if (p.kind === 'task-reschedule') {
        for (const i of p.items) {
          const task = tx.get(s.tasks, i.targetId, 'Task')
          if (task.status === 'InProgress' || task.status === 'Submitted' || task.status === 'Verified') continue
          if (i.newStart && i.newEnd) Object.assign(task, { startAt: i.newStart, endAt: i.newEnd })
        }
        for (const r of s.reservations.filter((x) => x.status === 'Reserved' && p.items.some((i) => s.tasks.find((t) => t.id === i.targetId)?.lineId === x.lineId))) {
          const task = s.tasks.find((t) => t.lineId === r.lineId)
          if (task) Object.assign(r, { startAt: task.startAt, endAt: task.endAt })
        }
        tx.emit('TaskPlanRescheduled', p.id, `${p.items.length} tasks moved to follow the new ETA`, { roles: ['staff', 'duty'], title: 'Your task times changed', to: '/staff' }, GUEST_JOURNEY)
      } else if (p.kind === 'trip-reschedule') {
        const i = p.items[0] ?? fail('invalid', 'Empty proposal')
        const trip = tx.get(s.trips, i.targetId, 'Trip')
        if (!i.newStart || !i.newEnd) fail('invalid', 'Proposal has no new time')
        trip.pickupAt = i.newStart as string
        trip.dropoffAt = i.newEnd as string
        trip.proposedPickupAt = undefined
        trip.version += 1
        const task = s.tasks.find((t) => t.mirrorsTripId === trip.id)
        if (task) Object.assign(task, { startAt: trip.pickupAt, endAt: trip.dropoffAt })
        const journey = trip.journeyId ? s.journeys.find((j) => j.id === trip.journeyId) : undefined
        journey?.notifications.push({ at: s.clock, text: `Your pickup now starts at ${wita(trip.pickupAt)} WITA to match the new arrival time.` })
        tx.emit('TransportScheduleApproved', trip.id, `Pickup moved to ${wita(trip.pickupAt)} WITA`, { roles: ['guest', 'concierge', 'duty'], title: `Pickup moved to ${wita(trip.pickupAt)} WITA`, to: '/guest/itinerary' }, trip.journeyId)
      }
      p.status = 'Approved'
      tx.message = `${p.id} approved`
      return
    }
    case 'reassignTask': {
      const task = tx.get(s.tasks, c.taskId, 'Task')
      const staff = tx.get(s.staff, c.staffId, 'Staff')
      if (task.status === 'InProgress' || task.status === 'Submitted' || task.status === 'Verified') fail('conflict', `${task.id} has started. It cannot move to another person.`)
      const blocker = staffBlocker(s, staff, task)
      if (blocker) fail('conflict', blocker)
      const pending = s.proposals.find((p) => p.status === 'Pending' && p.kind === 'assignment' && p.items.some((i) => i.targetId === task.id))
      const pendingItem = pending?.items.find((i) => i.targetId === task.id)
      if (pendingItem) {
        pendingItem.staffId = staff.id
        pendingItem.conflict = pendingItem.assetId || !task.assetType ? undefined : pendingItem.conflict
      } else {
        const live = s.assignments.find((a) => a.taskId === task.id && (a.state === 'Approved' || a.state === 'AtRisk'))
        if (!live) fail('invalid', `${task.id} has no assignment yet. Generate a plan first.`)
        if (live) live.staffId = staff.id
      }
      tx.emit('TaskReassigned', task.id, `${task.id} assigned to ${staff.name} after conflict check`)
      return
    }
    case 'assignBackup': {
      const task = tx.get(s.tasks, c.taskId, 'Task')
      const asset = tx.get(s.assets, c.assetId, 'Asset')
      if (asset.availability !== 'Available') fail('conflict', `${asset.id} is ${asset.availability}. Only available equipment can be assigned.`)
      if (task.assetType && asset.type !== task.assetType) fail('invalid', `${task.id} needs a ${task.assetType}`)
      const old = s.assignments.find((a) => a.taskId === task.id && (a.state === 'AtRisk' || a.state === 'Approved'))
      const id = tx.id('ASG')
      s.assignments.push({ id, taskId: task.id, staffId: old?.staffId, assetId: asset.id, approvedBy: tx.actor, state: 'Approved', effectiveFrom: s.clock })
      if (old) Object.assign(old, { state: 'Replaced', replacedBy: id })
      asset.availability = 'Assigned'
      if (task.status === 'Blocked') {
        task.status = 'Scheduled'
        task.blockedReason = undefined
      }
      tx.emit('ResourceAssignmentApproved', task.id, `${asset.id} assigned to ${task.id} as backup; previous assignment kept in history`, { roles: ['duty', 'staff'], title: `${task.id} now uses ${asset.id}`, to: '/ground/gse' })
      tx.message = `${asset.id} assigned to ${task.id}`
      return
    }
    case 'startTask': {
      const task = tx.get(s.tasks, c.taskId, 'Task')
      if (task.mirrorsTripId) fail('invalid', 'Trip progress is recorded in Mobility. This task follows the trip.')
      if (tx.actor === 'concierge' && task.requiredSkill !== 'concierge') fail('forbidden', 'Concierge staff start concierge tasks only', 'staff')
      if (task.status === 'Blocked') fail('conflict', `${task.id} is blocked: ${task.blockedReason ?? 'waiting for a resource'}`)
      if (task.status !== 'Scheduled') fail('conflict', `${task.id} is ${task.status}, not Scheduled`)
      if (isBefore(s.clock, task.startAt)) fail('conflict', `${task.id} starts at ${wita(task.startAt)} WITA. Move the demo clock forward in Demo Studio.`)
      task.status = 'InProgress'
      task.actualStart = s.clock
      syncLine(tx, lineOfTask(tx, task))
      tx.emit('TaskStarted', task.id, `${task.id} started at ${wita(s.clock)} WITA`)
      return
    }
    case 'toggleChecklist': {
      const task = tx.get(s.tasks, c.taskId, 'Task')
      if (task.status !== 'InProgress') fail('conflict', 'Start the task before ticking its checklist')
      const entry = task.checklist[c.index] ?? fail('invalid', 'No such checklist item')
      entry.done = !entry.done
      return
    }
    case 'submitTask': {
      const task = tx.get(s.tasks, c.taskId, 'Task')
      if (task.status === 'Submitted' || task.status === 'Verified') {
        tx.message = `${task.id} was already submitted`
        return
      }
      if (task.status !== 'InProgress') fail('conflict', `${task.id} is ${task.status}. Start it first.`)
      const open = task.checklist.filter((i) => !i.done)
      if (open.length) fail('invalid', `Tick every checklist item first: ${open.map((i) => i.label).join(', ')}`)
      const network = s.feeds.find((f) => f.id === 'staffNetwork')
      if (network?.status === 'offline') {
        if (!s.offlineQueue.some((q) => q.taskId === task.id)) s.offlineQueue.push({ requestId: c.requestId, taskId: task.id })
        task.notes = 'Completion saved on device. Pending sync.'
        tx.message = `${task.id} saved offline. It will submit once the network returns.`
        return
      }
      submit(tx, task)
      return
    }
    case 'syncOffline': {
      if (s.feeds.find((f) => f.id === 'staffNetwork')?.status === 'offline') fail('conflict', 'Still offline. Restore the network in Demo Studio first.')
      const queue = s.offlineQueue.splice(0)
      for (const q of queue) {
        const task = s.tasks.find((t) => t.id === q.taskId)
        if (task && task.status === 'InProgress') submit(tx, task)
      }
      tx.message = queue.length ? `${queue.length} queued completion synced once` : 'Nothing waiting to sync'
      return
    }
    case 'verifyTask':
    case 'returnTask': {
      const task = tx.get(s.tasks, c.taskId, 'Task')
      if (task.mirrorsTripId) fail('invalid', 'Verify the trip in Mobility. This task follows it.')
      if (tx.actor !== verifierOf(tx, task)) fail('forbidden', `Only the ${ROLES[verifierOf(tx, task)].name.toLowerCase()} verifies ${task.id}`, verifierOf(tx, task))
      if (task.status !== 'Submitted') fail('conflict', `${task.id} is ${task.status}. Only submitted work can be ${c.type === 'verifyTask' ? 'verified' : 'returned'}.`)
      if (c.type === 'returnTask') {
        if (!c.reason.trim()) fail('invalid', 'Say what is missing')
        task.status = 'InProgress'
        task.returnReason = c.reason
        const last = task.checklist[task.checklist.length - 1]
        if (last) last.done = false
        syncLine(tx, lineOfTask(tx, task))
        tx.emit('TaskReturned', task.id, `${task.id} returned: ${c.reason}`, { roles: ['staff'], title: `${task.id} returned for correction`, to: `/staff/tasks/${task.id}` })
        return
      }
      task.status = 'Verified'
      for (const a of s.assignments.filter((x) => x.taskId === task.id && x.state === 'Approved')) {
        const asset = a.assetId ? s.assets.find((x) => x.id === a.assetId) : undefined
        if (asset) freeAssetIfIdle(tx, asset)
      }
      tx.emit('TaskVerified', task.id, `${task.id} verified`)
      syncLine(tx, lineOfTask(tx, task))
      return
    }
    case 'confirmTrip': {
      const trip = tx.get(s.trips, c.tripId, 'Trip')
      if (trip.status !== 'Confirmed') {
        tx.message = `${trip.id} is already ${trip.status}`
        return
      }
      const clash = s.trips.find((t) => t.id !== trip.id && t.vehicleId === trip.vehicleId && t.status !== 'Cancelled' && t.status !== 'Verified' && t.status !== 'Completed' && overlaps(t.pickupAt, t.dropoffAt, trip.pickupAt, trip.dropoffAt))
      if (clash) fail('conflict', `${trip.vehicleId} is on ${clash.id} in the same window`)
      trip.status = 'Scheduled'
      const task = s.tasks.find((t) => t.mirrorsTripId === trip.id)
      if (task) {
        s.assignments.push({ id: tx.id('ASG'), taskId: task.id, staffId: trip.driverId, approvedBy: tx.actor, state: 'Approved', effectiveFrom: s.clock })
        task.status = 'Scheduled'
        syncLine(tx, lineOfTask(tx, task))
      }
      tx.emit('TransportScheduled', trip.id, `${trip.id} scheduled with ${trip.vehicleId}, pickup ${wita(trip.pickupAt)} WITA`, { roles: ['duty', 'concierge'], title: `${trip.id} scheduled`, to: '/mobility' }, trip.journeyId)
      return
    }
    case 'advanceTrip': {
      const trip = tx.get(s.trips, c.tripId, 'Trip')
      if (trip.proposedPickupAt) fail('conflict', 'A pickup change is waiting for approval. Decide it first.')
      const next = TRIP_FLOW[trip.status] ?? fail('conflict', `${trip.id} is ${trip.status}`)
      if (next === 'Dispatched' && isBefore(s.clock, addMin(trip.pickupAt, -30))) fail('conflict', `Dispatch opens 30 minutes before pickup (${wita(addMin(trip.pickupAt, -30))} WITA)`)
      if (next === 'InProgress' && isBefore(s.clock, trip.pickupAt)) fail('conflict', `Pickup is at ${wita(trip.pickupAt)} WITA. Move the demo clock forward.`)
      if (next === 'Completed' && isBefore(s.clock, addMin(trip.pickupAt, 10))) fail('conflict', 'The drive is still under way. Move the demo clock forward.')
      trip.status = next
      const task = s.tasks.find((t) => t.mirrorsTripId === trip.id)
      if (task) {
        if (next === 'InProgress') Object.assign(task, { status: 'InProgress', actualStart: s.clock })
        if (next === 'Completed') {
          Object.assign(task, { status: 'Submitted', actualEnd: s.clock })
          task.checklist.forEach((i) => (i.done = true))
        }
        syncLine(tx, lineOfTask(tx, task))
      }
      const vehicle = s.vehicles.find((v) => v.id === trip.vehicleId)
      if (vehicle) vehicle.status = next === 'Completed' ? 'available' : 'in-service'
      tx.emit(`Trip${next}`, trip.id, `${trip.id} ${next.toLowerCase()} at ${wita(s.clock)} WITA`, undefined, trip.journeyId)
      return
    }
    case 'verifyTrip': {
      const trip = tx.get(s.trips, c.tripId, 'Trip')
      if (trip.status === 'Verified') {
        tx.message = `${trip.id} was already verified. No second charge.`
        return
      }
      if (trip.status !== 'Completed') fail('conflict', `${trip.id} is ${trip.status}. Complete the trip first.`)
      trip.status = 'Verified'
      const task = s.tasks.find((t) => t.mirrorsTripId === trip.id)
      if (task) {
        task.status = 'Verified'
        syncLine(tx, lineOfTask(tx, task))
      }
      const journey = trip.journeyId ? s.journeys.find((j) => j.id === trip.journeyId) : undefined
      journey?.notifications.push({ at: s.clock, text: 'Your transfer is complete. Thank you for travelling with us.' })
      return
    }
    case 'reserveParking': {
      if (!c.plate.trim()) fail('invalid', 'Enter a plate')
      const slot = s.parking.find((p) => p.status === 'available') ?? fail('capacity', 'Parking is full. Offer a later slot or the waitlist.')
      const id = tx.id('PRK')
      s.parkingReservations.push({ id, slotId: slot.id, plate: c.plate.toUpperCase(), status: 'Reserved' })
      Object.assign(slot, { status: 'reserved', reservationId: id })
      tx.emit('ParkingReserved', id, `${slot.id} reserved for ${c.plate}`)
      return
    }
    case 'parkingCheckIn': {
      const r = tx.get(s.parkingReservations, c.reservationId, 'Parking reservation')
      if (r.status !== 'Reserved') fail('conflict', `${r.id} is ${r.status}`)
      const match = c.anprPlate.toUpperCase() === r.plate
      if (!match && !c.manual) fail('conflict', `ANPR read ${c.anprPlate}, reservation is ${r.plate}. Verify the plate by hand to continue.`)
      const slot = tx.get(s.parking, r.slotId, 'Slot')
      Object.assign(slot, { status: 'occupied', plate: r.plate })
      r.status = 'Occupied'
      r.anpr = match ? 'matched' : 'manual'
      tx.emit('ParkingCheckedIn', r.id, `${r.plate} checked in to ${slot.id} (${r.anpr === 'matched' ? 'ANPR match, simulated' : 'manual verification'})`)
      return
    }
    case 'parkingRelease': {
      const r = tx.get(s.parkingReservations, c.reservationId, 'Parking reservation')
      if (r.status === 'Released') return
      const slot = tx.get(s.parking, r.slotId, 'Slot')
      Object.assign(slot, { status: 'available', reservationId: undefined, plate: undefined })
      r.status = 'Released'
      tx.emit('ParkingReleased', r.id, `${slot.id} released`)
      return
    }
    case 'loungeStep': {
      const r = tx.get(s.reservations, c.reservationId, 'Reservation')
      const lounge = tx.get(s.lounges, r.loungeId, 'Lounge')
      if (r.status === 'Reserved') {
        if (lounge.occupied + r.quantity > lounge.capacity) fail('capacity', `${lounge.name} is full`)
        r.status = 'CheckedIn'
        lounge.occupied += r.quantity
      } else if (r.status === 'CheckedIn') {
        r.status = 'Completed'
        lounge.occupied -= r.quantity
      } else fail('conflict', `${r.id} is ${r.status}`)
      tx.emit(`Lounge${r.status}`, r.id, `${r.id} ${r.status === 'CheckedIn' ? 'checked in' : 'completed'} in ${lounge.name}`)
      return
    }
    case 'acknowledgeAlert': {
      const alert = tx.get(s.alerts, c.alertId, 'Alert')
      if (alert.status !== 'New') return
      alert.status = 'Acknowledged'
      alert.acknowledgedAt = s.clock
      tx.emit('AlertAcknowledged', alert.id, `${alert.id} acknowledged after ${diffMin(s.clock, alert.raisedAt)} min`)
      return
    }
    case 'createIncident': {
      const alert = tx.get(s.alerts, c.alertId, 'Alert')
      if (alert.incidentId) {
        tx.message = `${alert.incidentId} already covers this alert`
        return
      }
      if (alert.status === 'New') fail('conflict', 'Acknowledge the alert first')
      const inc = openIncident(tx, alert.id, c.playbookId, alert.title)
      tx.message = `${inc.id} opened`
      return
    }
    case 'approveCoordination': {
      const inc = tx.get(s.incidents, c.incidentId, 'Incident')
      if (inc.coordinationApproved) return
      inc.coordinationApproved = true
      inc.chronology.push({ at: s.clock, actor: tx.actor, text: 'Coordination plan approved. Each domain owner still approves its own change.' })
      tx.emit('CoordinationPlanApproved', inc.id, `Coordination plan for ${inc.id} approved`, { roles: ['supervisor', 'dispatcher', 'engineer'], title: `${inc.id}: your approval is needed`, to: `/operations/incidents?id=${inc.id}` })
      return
    }
    case 'verifyAction': {
      const inc = tx.get(s.incidents, c.incidentId, 'Incident')
      const action = inc.actions.find((a) => a.id === c.actionId) ?? fail('not-found', 'No such action')
      if (action.linkedId && !action.done) fail('conflict', `"${action.label}" is not done yet. ${action.owner} must approve it first.`)
      action.done = true
      action.verified = true
      inc.chronology.push({ at: s.clock, actor: tx.actor, text: `Verified: ${action.label}` })
      if (inc.actions.every((a) => a.verified)) inc.status = 'Resolved'
      return
    }
    case 'closeIncident': {
      const inc = tx.get(s.incidents, c.incidentId, 'Incident')
      if (inc.status === 'Closed') return
      if (!c.reason.trim()) fail('invalid', 'Give a closing note')
      const open = inc.actions.filter((a) => !a.verified)
      if (open.length) fail('conflict', `Verify every action first: ${open.map((a) => a.label).join('; ')}`)
      inc.status = 'Closed'
      inc.closeReason = c.reason
      inc.chronology.push({ at: s.clock, actor: tx.actor, text: `Closed: ${c.reason}` })
      for (const id of inc.alertIds) {
        const alert = s.alerts.find((a) => a.id === id)
        if (alert) alert.status = 'Resolved'
      }
      tx.emit('IncidentClosed', inc.id, `${inc.id} closed`)
      return
    }
    case 'approveHold': {
      const asset = tx.get(s.assets, c.assetId, 'Asset')
      if (asset.readOnly) fail('forbidden', `${asset.id} is monitored read-only. Control stays with the OEM system.`)
      if (asset.availability === 'MaintenanceHold' || asset.availability === 'UnderMaintenance') {
        tx.message = `${asset.id} is already on hold`
        return
      }
      if (!c.reason.trim()) fail('invalid', 'Give a reason for the hold')
      asset.availability = 'MaintenanceHold'
      asset.holdReason = c.reason
      const wo = tx.id('WO')
      s.workOrders.push({ id: wo, assetId: asset.id, type: 'Condition-based', title: `Inspect ${asset.name}: ${c.reason}`, status: 'Approved', ownerId: 'ST-005', dueAt: addMin(s.clock, 120), createdAt: s.clock, history: [{ at: s.clock, text: 'Created from condition warning and approved by engineer' }] })
      const rec = s.recommendations.find((r) => r.targetId === asset.id && r.state === 'Pending')
      if (rec) Object.assign(rec, { state: 'Accepted', reviewer: tx.actor })
      const blocked: string[] = []
      for (const a of s.assignments.filter((x) => x.assetId === asset.id && x.state === 'Approved')) {
        const task = s.tasks.find((t) => t.id === a.taskId)
        if (!task || task.status === 'Verified' || task.status === 'Submitted') continue
        a.state = 'AtRisk'
        task.status = 'Blocked'
        task.blockedReason = `${asset.id} on maintenance hold`
        blocked.push(task.id)
        syncLine(tx, lineOfTask(tx, task))
      }
      const ev = tx.emit('AssetUnavailable', asset.id, `${asset.id} on maintenance hold. ${wo} opened.${blocked.length ? ` Blocked: ${blocked.join(', ')}` : ''}`, { roles: ['supervisor', 'duty'], title: `${asset.id} unavailable${blocked.length ? `: ${blocked.join(', ')} blocked` : ''}`, to: '/ground/gse' })
      const alertId = tx.id('ALR')
      s.alerts.push({ id: alertId, sourceEventId: ev.id, title: `${asset.id} on maintenance hold`, detail: blocked.length ? `${blocked.join(', ')} need backup equipment` : 'No active assignment affected', severity: 'critical', origin: 'rule', status: 'Acknowledged', raisedAt: s.clock, acknowledgedAt: s.clock, impactRefs: [asset.id, ...blocked] })
      if (!s.incidents.some((i) => i.playbookId === 'PB-ASSET' && i.status !== 'Closed')) openIncident(tx, alertId, 'PB-ASSET', `${asset.name} unavailable`)
      tx.message = `${asset.id} on hold, ${wo} opened`
      return
    }
    case 'workOrderStep': {
      const wo = tx.get(s.workOrders, c.workOrderId, 'Work order')
      const next = WO_FLOW[wo.status] ?? fail('conflict', `${wo.id} is closed`)
      if (next === 'PendingVerification') {
        if (!c.inspectionResult) fail('invalid', 'Record the inspection result')
        wo.inspectionResult = c.inspectionResult
      }
      if (next === 'Closed') {
        if (wo.inspectionResult !== 'pass') fail('conflict', 'The inspection failed. Repair and inspect again before closing.')
        wo.verifiedBy = tx.actor
        wo.closedAt = s.clock
      }
      wo.status = next
      const asset = s.assets.find((a) => a.id === wo.assetId)
      if (asset && next === 'InProgress' && asset.availability === 'MaintenanceHold') asset.availability = 'UnderMaintenance'
      if (asset && next === 'Closed' && asset.availability === 'UnderMaintenance') asset.availability = 'MaintenanceHold'
      wo.history.push({ at: s.clock, text: `${next}${c.inspectionResult ? ` (inspection ${c.inspectionResult})` : ''}` })
      tx.emit('WorkOrderUpdated', wo.id, `${wo.id} ${next}`)
      return
    }
    case 'releaseAsset': {
      const asset = tx.get(s.assets, c.assetId, 'Asset')
      if (asset.availability === 'Available' || asset.availability === 'Assigned') return
      const wo = [...s.workOrders].reverse().find((w) => w.assetId === asset.id)
      if (!wo || wo.status !== 'Closed' || wo.inspectionResult !== 'pass') fail('conflict', `Close ${wo?.id ?? 'the work order'} with a passed inspection before release`)
      Object.assign(asset, { availability: 'Available', health: 'Normal', healthScore: 90, holdReason: undefined })
      tx.emit('AssetReturnedToService', asset.id, `${asset.id} returned to service after verified ${wo?.id}`, { roles: ['supervisor', 'duty'], title: `${asset.id} available again`, to: '/ground/gse' })
      return
    }
    case 'acceptRecommendation':
    case 'rejectRecommendation': {
      const rec = tx.get(s.recommendations, c.recommendationId, 'Recommendation')
      if (rec.state !== 'Pending') return
      if (rec.targetId.startsWith('AST-GPU') && c.type === 'acceptRecommendation') fail('invalid', 'Use "Approve maintenance hold" on the asset page. It records the reason.')
      if (c.type === 'rejectRecommendation' && !c.reason.trim()) fail('invalid', 'Give a reason')
      rec.state = c.type === 'acceptRecommendation' ? 'Accepted' : 'Rejected'
      rec.reviewer = tx.actor
      if (c.type === 'rejectRecommendation') rec.reason = c.reason
      tx.emit(`Recommendation${rec.state}`, rec.id, `${rec.title}: ${rec.state.toLowerCase()} (proposal record only, no equipment or price changed)`)
      return
    }
    case 'generateDraft': {
      const candidates: Charge[] = []
      for (const lineId of c.lineIds ?? []) {
        const line = tx.get(s.lines, lineId, 'Service line')
        if (line.status !== 'Verified') fail('invalid', `${line.id} (${item(line.serviceCode).short}) is ${line.status}. Only verified services can be invoiced.`)
        const charge = s.charges.find((x) => x.sourceId === line.id) ?? fail('invalid', `${line.id} has no eligible charge`)
        candidates.push(charge)
      }
      for (const id of c.chargeIds ?? []) candidates.push(tx.get(s.charges, id, 'Charge'))
      if (candidates.length === 0) fail('invalid', 'Select at least one verified service')
      if (candidates.some((x) => x.accountId !== c.accountId)) fail('invalid', 'All lines must belong to one account')
      const covering = s.invoices.find((inv) => inv.status !== 'Voided' && candidates.every((x) => inv.chargeIds.includes(x.id)))
      if (covering) {
        tx.message = `${covering.id} already covers these lines. No duplicate draft.`
        return
      }
      const taken = candidates.find((x) => x.status !== 'Eligible')
      if (taken) fail('conflict', `${taken.id} is already on ${taken.invoiceId}`)
      const inv: Invoice = { id: tx.id('INV'), accountId: c.accountId, status: 'Draft', chargeIds: candidates.map((x) => x.id), subtotal: candidates.reduce((sum, x) => sum + x.amount, 0), makerRole: 'financeMaker', createdAt: s.clock, erpStatus: 'NotReady', erpAttempts: 0, history: [{ at: s.clock, actor: tx.actor, text: 'Draft generated from verified charges' }] }
      for (const x of candidates) Object.assign(x, { status: 'Reserved', invoiceId: inv.id })
      s.invoices.push(inv)
      tx.emit('InvoiceDrafted', inv.id, `${inv.id} drafted: ${candidates.length} lines, ${idr(inv.subtotal)}`)
      tx.message = `${inv.id} drafted`
      return
    }
    case 'requestApproval': {
      const inv = tx.get(s.invoices, c.invoiceId, 'Invoice')
      if (inv.status !== 'Draft') return
      inv.status = 'PendingApproval'
      inv.history.push({ at: s.clock, actor: tx.actor, text: 'Approval requested' })
      tx.emit('InvoiceApprovalRequested', inv.id, `${inv.id} sent for approval`, { roles: ['financeChecker'], title: `${inv.id} waiting for your approval`, to: `/finance/invoices?id=${inv.id}` })
      return
    }
    case 'issueInvoice':
    case 'rejectInvoice': {
      const inv = tx.get(s.invoices, c.invoiceId, 'Invoice')
      if (inv.status === 'Issued' || inv.status === 'Paid' || inv.status === 'PartiallyPaid') return
      if (inv.status !== 'PendingApproval') fail('conflict', `${inv.id} is ${inv.status}. The maker must request approval first.`)
      if (inv.makerRole === tx.actor) fail('forbidden', 'The maker cannot approve their own invoice', 'financeChecker')
      if (c.type === 'rejectInvoice') {
        if (!c.reason.trim()) fail('invalid', 'Give a reason so the maker can correct it')
        inv.status = 'Draft'
        inv.rejectReason = c.reason
        inv.history.push({ at: s.clock, actor: tx.actor, text: `Rejected: ${c.reason}` })
        tx.emit('InvoiceRejected', inv.id, `${inv.id} returned to draft`, { roles: ['financeMaker'], title: `${inv.id} returned: ${c.reason}`, to: `/finance/invoices?id=${inv.id}` })
        return
      }
      inv.status = 'Issued'
      inv.checkerRole = tx.actor as RoleId
      inv.issuedAt = s.clock
      inv.erpStatus = 'Pending'
      inv.history.push({ at: s.clock, actor: tx.actor, text: 'Approved and issued. Prices and evidence snapshotted.' })
      for (const id of inv.chargeIds) {
        const charge = tx.get(s.charges, id, 'Charge')
        charge.status = 'Billed'
        const line = s.lines.find((l) => l.id === charge.sourceId)
        if (line) line.status = 'Billed'
      }
      tx.emit('InvoiceIssued', inv.id, `${inv.id} issued for ${idr(inv.subtotal)}`, { roles: ['financeMaker', 'executive', 'guest'], title: `${inv.id} issued`, to: `/finance/invoices?id=${inv.id}` })
      return
    }
    case 'recordPayment': {
      const inv = tx.get(s.invoices, c.invoiceId, 'Invoice')
      if (!c.reference.trim()) fail('invalid', 'Enter the payment reference')
      if (s.payments.some((p) => p.reference === c.reference)) {
        tx.emit('DuplicatePaymentIgnored', inv.id, `Reference ${c.reference} was already recorded. Paid amount unchanged.`)
        tx.message = `Reference ${c.reference} already recorded. Nothing changed.`
        return
      }
      if (inv.status !== 'Issued' && inv.status !== 'PartiallyPaid') fail('conflict', `${inv.id} is ${inv.status}. Only issued invoices take payments.`)
      if (c.amount <= 0) fail('invalid', 'Amount must be above zero')
      const paid = s.payments.filter((p) => p.invoiceId === inv.id && p.status !== 'Exception').reduce((sum, p) => sum + p.amount, 0)
      const outstanding = inv.subtotal - paid
      const id = tx.id('PAY')
      if (c.amount > outstanding) {
        s.payments.push({ id, invoiceId: inv.id, reference: c.reference, amount: c.amount, recordedAt: s.clock, status: 'Exception' })
        tx.emit('PaymentException', inv.id, `${id} exceeds the outstanding amount. Sent to reconciliation.`, { roles: ['financeMaker', 'financeChecker'], title: `${id} needs reconciliation`, to: '/finance/invoices' })
        tx.message = `${id} is more than the outstanding amount. It went to the reconciliation queue.`
        return
      }
      const full = c.amount === outstanding
      s.payments.push({ id, invoiceId: inv.id, reference: c.reference, amount: c.amount, recordedAt: s.clock, status: full ? 'Matched' : 'Partial' })
      inv.status = full ? 'Paid' : 'PartiallyPaid'
      inv.history.push({ at: s.clock, actor: tx.actor, text: `${id} ${idr(c.amount)} recorded (${full ? 'paid in full' : 'partial'}, simulated)` })
      tx.emit('PaymentReconciled', inv.id, `${id} matched to ${inv.id}: ${inv.status}`, { roles: ['financeMaker', 'executive'], title: `${inv.id} ${inv.status === 'Paid' ? 'paid' : 'partially paid'}`, to: `/finance/invoices?id=${inv.id}` })
      return
    }
    case 'postErp': {
      const inv = tx.get(s.invoices, c.invoiceId, 'Invoice')
      if (inv.erpStatus === 'Posted') {
        tx.message = `${inv.id} was already posted. Retry changed nothing.`
        return
      }
      if (inv.status !== 'Paid') fail('conflict', 'Post to ERP once the payment is reconciled')
      inv.erpAttempts += 1
      if (s.feeds.find((f) => f.id === 'erp')?.status === 'offline') {
        inv.erpStatus = 'Error'
        inv.history.push({ at: s.clock, actor: tx.actor, text: `ERP posting failed (attempt ${inv.erpAttempts}): mock ERP offline` })
        tx.emit('ERPPostingFailed', inv.id, `${inv.id} posting failed; retry is safe`)
        tx.message = 'ERP mock is offline. The invoice stays in the retry queue.'
        return
      }
      inv.erpStatus = 'Posted'
      inv.history.push({ at: s.clock, actor: tx.actor, text: `Posted to ERP (mock), journal JRN-ERP-${inv.id.slice(4)}` })
      tx.emit('ERPPostingCompleted', inv.id, `${inv.id} posted to mock ERP`)
      return
    }
    case 'proposeTariff': {
      if (c.price <= 0 || !Number.isInteger(c.price)) fail('invalid', 'Price must be a whole rupiah amount above zero')
      const active = s.tariffs.find((t) => t.status === 'Active') ?? fail('invalid', 'No active tariff')
      if (s.tariffs.some((t) => t.status === 'Draft')) fail('conflict', 'A draft tariff is already waiting for approval')
      const id = `TRF-V${s.tariffs.length + 1}`
      s.tariffs.push({ id, validFrom: s.clock, status: 'Draft', prices: { ...active.prices, [c.code]: c.price }, note: `${item(c.code).short} ${idr(active.prices[c.code])} → ${idr(c.price)}` })
      tx.emit('TariffProposed', id, `${id} proposed`, { roles: ['financeChecker'], title: `${id} waiting for approval`, to: '/finance/tariffs' })
      return
    }
    case 'approveTariff': {
      const draft = tx.get(s.tariffs, c.tariffId, 'Tariff')
      if (draft.status !== 'Draft') return
      for (const t of s.tariffs) if (t.status === 'Active') t.status = 'Superseded'
      draft.status = 'Active'
      draft.validFrom = s.clock
      tx.emit('TariffApproved', draft.id, `${draft.id} active for new quotations. Confirmed orders and invoices keep their version.`)
      return
    }
    case 'calculateConcession':
    case 'verifyConcession': {
      const tenant = tx.get(s.tenants, c.tenantId, 'Tenant')
      if (c.type === 'calculateConcession') {
        if (tenant.settlement) return
        tenant.settlement = { id: tx.id('CON'), amount: Math.round((tenant.reportedSales * tenant.sharePct) / 100), status: 'Calculated' }
        tx.emit('ConcessionCalculated', tenant.id, `${tenant.settlement.id}: ${tenant.sharePct}% of ${idr(tenant.reportedSales)} = ${idr(tenant.settlement.amount)} (separate ledger)`)
        return
      }
      if (!tenant.settlement) fail('conflict', 'Calculate the concession first')
      if (tenant.settlement) tenant.settlement.status = 'Verified'
      tx.emit('ConcessionVerified', tenant.id, `${tenant.id} concession verified`)
      return
    }
    case 'setConsent': {
      const guest = tx.get(s.guests, c.guestId, 'Guest')
      if (tx.actor === 'guest' && guest.id !== GUEST_ID) fail('forbidden', 'Guests manage only their own consent')
      guest.biometricConsent = c.biometric
      guest.consentUpdatedAt = s.clock
      tx.emit(c.biometric ? 'ConsentGranted' : 'ConsentWithdrawn', guest.id, c.biometric ? 'Biometric demo path enabled' : 'Biometric demo path disabled; manual verification remains')
      return
    }
    case 'submitFeedback': {
      if (c.rating < 1 || c.rating > 5) fail('invalid', 'Rating is 1 to 5')
      const sentiment = sentimentOf(c.rating, c.text)
      const id = tx.id('FB')
      s.feedback.push({ id, guestId: c.guestId, rating: c.rating, text: c.text, sentiment, at: s.clock, followUp: sentiment === 'negative' ? 'open' : undefined })
      tx.emit('FeedbackSubmitted', id, `Feedback ${c.rating}/5 (${sentiment}, simulated analysis)`, sentiment === 'negative' ? { roles: ['concierge'], title: `${id}: service recovery needed`, to: '/passengers/experience' } : undefined)
      return
    }
    case 'followUpFeedback': {
      const fb = tx.get(s.feedback, c.feedbackId, 'Feedback')
      fb.followUp = 'done'
      tx.emit('ServiceRecoveryDone', fb.id, `Recovery follow-up for ${fb.id} done`)
      return
    }
    case 'readNotification': {
      const n = tx.get(s.notifications, c.notificationId, 'Notification')
      n.read = true
      return
    }
    case 'updateFlightMock': {
      const flight = tx.get(s.flights, c.flightId, 'Flight')
      if (c.sourceVersion <= flight.sourceVersion) {
        tx.message = `Feed version ${c.sourceVersion} already processed. Ignored.`
        return
      }
      const delta = diffMin(c.newEta, flight.estimatedAt)
      flight.previousEstimate = flight.estimatedAt
      flight.estimatedAt = c.newEta
      flight.sourceVersion = c.sourceVersion
      flight.updatedAt = s.clock
      flight.status = diffMin(c.newEta, flight.scheduledAt) > 15 ? 'delayed' : 'scheduled'
      const aodb = s.feeds.find((f) => f.id === 'aodb')
      if (aodb) aodb.updatedAt = s.clock
      const ev = tx.emit('FlightScheduleUpdated', flight.id, `${flight.displayNo} ETA ${wita(flight.previousEstimate)} → ${wita(c.newEta)} (source v${c.sourceVersion})`, { roles: ['duty', 'supervisor', 'dispatcher', 'concierge'], title: `${flight.displayNo} ETA ${delta > 0 ? '+' : ''}${delta} min`, to: '/operations' }, GUEST_JOURNEY)
      const journey = s.journeys.find((j) => j.flightId === flight.id)
      const lineIds = journey ? s.lines.filter((l) => s.orders.find((o) => o.id === l.orderId)?.journeyId === journey.id).map((l) => l.id) : []
      const tasks = s.tasks.filter((t) => lineIds.includes(t.lineId) && !t.mirrorsTripId && (t.status === 'Unassigned' || t.status === 'Scheduled' || t.status === 'Blocked'))
      const impact: string[] = []
      if (tasks.length) {
        const id = tx.id('PRP')
        const items = tasks.map((t) => {
          const moved = { ...t, startAt: addMin(t.startAt, delta), endAt: addMin(t.endAt, delta) }
          const staffId = s.assignments.find((a) => a.taskId === t.id && a.state === 'Approved')?.staffId
          const staff = staffId ? s.staff.find((x) => x.id === staffId) : undefined
          const conflict = staff ? (staffBlocker({ ...s, tasks: s.tasks.map((x) => (tasks.some((y) => y.id === x.id) ? { ...x, startAt: addMin(x.startAt, delta), endAt: addMin(x.endAt, delta) } : x)) }, staff, moved) ?? undefined) : undefined
          return { targetId: t.id, newStart: moved.startAt, newEnd: moved.endAt, conflict }
        })
        s.proposals.push({ id, kind: 'task-reschedule', status: 'Pending', createdAt: s.clock, items, reason: `${flight.displayNo} ETA ${delta > 0 ? '+' : ''}${delta} min; windows relative to ETA move with it`, flightId: flight.id })
        impact.push(...tasks.map((t) => t.id))
      }
      const trip = s.trips.find((t) => t.journeyId === journey?.id && (t.status === 'Confirmed' || t.status === 'Scheduled'))
      if (trip) {
        const newStart = addMin(trip.pickupAt, delta)
        const newEnd = addMin(trip.dropoffAt, delta)
        const clash = s.trips.find((t) => t.id !== trip.id && t.vehicleId === trip.vehicleId && t.status !== 'Cancelled' && t.status !== 'Verified' && overlaps(t.pickupAt, t.dropoffAt, newStart, newEnd))
        trip.proposedPickupAt = newStart
        const id = tx.id('PRP')
        s.proposals.push({ id, kind: 'trip-reschedule', status: 'Pending', createdAt: s.clock, items: [{ targetId: trip.id, newStart, newEnd, conflict: clash ? `${trip.vehicleId} is on ${clash.id}` : undefined }], reason: `Pickup follows ${flight.displayNo} ETA`, flightId: flight.id })
        impact.push(trip.id)
      }
      if (journey) {
        impact.push(journey.id)
        journey.notifications.push({ at: s.clock, text: `${flight.displayNo} now arrives at ${wita(c.newEta)} WITA. We are updating your service plan.` })
      }
      s.alerts.push({ id: tx.id('ALR'), sourceEventId: ev.id, title: `${flight.displayNo} ETA ${delta > 0 ? '+' : ''}${delta} min`, detail: `Old ETA ${wita(flight.previousEstimate)}, new ETA ${wita(c.newEta)}. ${impact.length} linked records need a decision.`, severity: 'warning', origin: 'rule', status: 'New', raisedAt: s.clock, impactRefs: impact })
      tx.message = `${flight.displayNo} ETA now ${wita(c.newEta)} WITA`
      return
    }
    case 'raiseConditionMock': {
      const asset = tx.get(s.assets, c.assetId, 'Asset')
      const point = { assetId: asset.id, at: at(GPU_TRIGGER.time), temperature: GPU_TRIGGER.temperature, vibration: GPU_TRIGGER.vibration }
      if (s.telemetry.some((t) => t.assetId === asset.id && t.at === point.at)) {
        tx.message = 'This telemetry sample was already received'
        return
      }
      if (isBefore(s.clock, point.at)) s.clock = point.at
      s.telemetry.push(point)
      asset.lastTelemetryAt = point.at
      if (!conditionWarning(s.telemetry.filter((t) => t.assetId === asset.id))) return
      asset.health = 'Warning'
      asset.healthScore = 64
      const impacted = s.assignments.filter((a) => a.assetId === asset.id && a.state === 'Approved').map((a) => a.taskId)
      const ev = tx.emit('ConditionWarningRaised', asset.id, `${asset.id} ${point.temperature} °C, vibration ${point.vibration}: above demo threshold`, { roles: ['engineer', 'duty'], title: `${asset.id} condition warning`, to: `/assets/${asset.id}` })
      s.alerts.push({ id: tx.id('ALR'), sourceEventId: ev.id, title: `${asset.id} condition warning`, detail: `Temperature ${point.temperature} °C and vibration ${point.vibration} crossed the demo threshold. Availability unchanged until an engineer decides.`, severity: 'critical', origin: 'AI-assisted rule', status: 'New', raisedAt: s.clock, impactRefs: [asset.id, ...impacted] })
      s.recommendations.push({
        id: tx.id('REC'),
        domain: 'M6',
        targetId: asset.id,
        title: `Place ${asset.id} on maintenance hold and inspect`,
        why: `Temperature rose 55 → ${point.temperature} °C and vibration 1.2 → ${point.vibration} over 75 minutes.`,
        evidence: ['6 telemetry samples 08:00–09:15', 'Demo rule: temperature ≥ 70 AND vibration ≥ 3', impacted.length ? `Assigned to ${impacted.join(', ')}` : 'No active assignment'],
        limitations: 'Synthetic trend and demo threshold, not an OEM limit or a trained-model prediction.',
        impact: impacted.length ? `${impacted.join(', ')} would need backup equipment (${s.assets.find((a) => a.id === 'AST-GPU-002')?.availability === 'Available' ? 'AST-GPU-002 available' : 'no backup free'})` : 'No service impact',
        state: 'Pending',
      })
      tx.message = `${asset.id} condition warning raised`
      return
    }
    case 'setClock': {
      if (isBefore(c.to, s.clock)) fail('invalid', 'The demo clock only moves forward. Reset the demo to go back.')
      s.clock = c.to
      for (const f of s.feeds) if (f.status === 'simulated' || f.status === 'live') f.updatedAt = c.to
      tx.emit('ClockAdvanced', 'CLOCK', `Demo clock set to ${wita(c.to)} WITA`)
      return
    }
    case 'setFeed': {
      const feed = s.feeds.find((f) => f.id === c.feed) ?? fail('not-found', 'No such feed')
      feed.status = c.status
      if (c.status !== 'stale') feed.updatedAt = s.clock
      tx.emit('FeedStatusChanged', feed.id, `${feed.name} is now ${c.status}`)
      return
    }
    case 'setLoungeOccupancy': {
      const lounge = tx.get(s.lounges, c.loungeId, 'Lounge')
      if (c.occupied < 0 || c.occupied > lounge.capacity) fail('invalid', `Occupancy must be 0 to ${lounge.capacity}`)
      lounge.occupied = c.occupied
      tx.emit('SandboxChanged', lounge.id, `${lounge.name} occupancy set to ${c.occupied} (sandbox)`)
      return
    }
    case 'saveRecord': {
      const def = ownedType(tx, c.record)
      const rows = def.list(s)
      const form = Object.fromEntries(Object.entries(c.form).map(([key, value]) => [key, value.trim()]))
      const index = rows.findIndex((r) => r.id === c.id)
      const prev = rows[index]
      if (c.id && !prev) fail('not-found', `${c.id} does not exist`)
      const locked = prev && def.locked?.(prev, s)
      if (locked) fail('conflict', locked)
      const error = Object.values(validate(c.record, form, s, c.id))[0]
      if (error) fail('invalid', error)
      const next = def.build(form, s, prev?.id ?? nextRecordId(def.prefix(form), rows, s.counters), prev)
      if (prev) rows[index] = next
      else rows.push(next)
      def.sync?.(s, prev, next)
      tx.emit(prev ? 'RecordChanged' : 'RecordAdded', next.id, `${next.id} ${prev ? 'changed' : 'added'} in ${def.many}`)
      return
    }
    case 'deleteRecord': {
      const def = ownedType(tx, c.record)
      const rows = def.list(s)
      const gone = tx.get(rows, c.id, 'Record')
      const inUse = def.inUse(gone, s)
      if (inUse) fail('conflict', inUse)
      rows.splice(rows.indexOf(gone), 1)
      def.sync?.(s, gone)
      tx.emit('RecordDeleted', gone.id, `${gone.id} deleted from ${def.many}`)
      return
    }
  }
}

/** The record type, once the actor is known to be its owner. */
function ownedType(tx: Tx, id: RecordTypeId) {
  const def = RECORD_TYPES[id]
  if (tx.actor !== def.owner) fail('forbidden', `${def.many} belong to the ${ROLES[def.owner].name} role.`, def.owner)
  return def
}

function submit(tx: Tx, task: Task) {
  task.status = 'Submitted'
  task.actualEnd = tx.s.clock
  task.notes = undefined
  task.returnReason = undefined
  syncLine(tx, lineOfTask(tx, task))
  tx.emit('TaskSubmitted', task.id, `${task.id} submitted at ${wita(tx.s.clock)} WITA`, { roles: [verifierOf(tx, task)], title: `${task.id} waiting for verification`, to: '/ground' })
}

/**
 * Runs one command against a copy of the state. Success returns the new state and its events;
 * a failed guard returns the original state untouched, so nothing half-applies.
 */
export function run(state: DemoState, actor: Actor, command: Command): Result {
  if (state.processedRequests.includes(command.requestId)) return { ok: true, state, events: [], message: 'Already processed. Nothing changed.' }
  if (!can(actor, command.type)) {
    const needs = (PERMISSIONS[command.type] ?? []).find((r): r is RoleId => r !== 'system')
    const as = actor === 'system' ? 'Demo Studio' : ROLES[actor].name
    return { ok: false, state, error: { code: 'forbidden', message: needs ? `This needs the ${ROLES[needs].name} role. You are acting as ${as}.` : `${as} cannot do this in the demo.`, needs } }
  }
  const draft = structuredClone(state)
  const tx = new Tx(draft, actor)
  try {
    execute(tx, command)
  } catch (e) {
    if (e instanceof DomainError) return { ok: false, state, error: { code: e.code, message: e.message, needs: e.needs } }
    throw e
  }
  syncIncidents(tx)
  draft.processedRequests = [...draft.processedRequests.slice(-299), command.requestId]
  return { ok: true, state: draft, events: tx.events, message: tx.message }
}
