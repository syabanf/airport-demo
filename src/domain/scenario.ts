import type { Command } from './commands'
import type { Actor, DemoState, RoleId } from './model'
import { at } from './time'

/** One button in guided mode: a named batch of real commands, each with the role that is allowed to run it. */
export interface GuidedAction {
  id: string
  label: string
  plan: (s: DemoState) => Array<[Actor, Command]>
}
export interface ScenarioStep {
  n: number
  clock: string
  role: RoleId
  screen: string
  title: string
  does: string
  outcome: string
  done: (s: DemoState) => boolean
  actions: GuidedAction[]
}

type Body = Command extends infer C ? (C extends { requestId: string } ? Omit<C, 'requestId'> : never) : never
/** Deterministic request ids make every guided button idempotent: a second click changes nothing. */
const cmd = (key: string, body: Body): Command => ({ requestId: `guided:${key}`, ...body }) as Command

const order = (s: DemoState) => s.orders.find((o) => o.journeyId === 'JRN-001')
const pending = (s: DemoState, kind: string) => s.proposals.find((p) => p.kind === kind && p.status === 'Pending')
const etaAlert = (s: DemoState) => s.alerts.find((a) => a.title.startsWith('DEMO-101 ETA'))
const incident = (s: DemoState, playbook: string) => s.incidents.find((i) => i.playbookId === playbook)
const trip = (s: DemoState) => s.trips.find((t) => t.journeyId === 'JRN-001')
const lineIds = (s: DemoState) => s.lines.filter((l) => l.orderId === order(s)?.id).map((l) => l.id)

/** Start, tick all three checklist items and submit, as the role that does the work. */
function work(role: Actor, taskId: string, key: string): Array<[Actor, Command]> {
  return [
    [role, cmd(`${key}-start`, { type: 'startTask', taskId })],
    ...[0, 1, 2].map((index): [Actor, Command] => [role, cmd(`${key}-tick${index}`, { type: 'toggleChecklist', taskId, index })]),
  ]
}
const finish = (role: Actor, verifier: Actor, taskId: string, key: string): Array<[Actor, Command]> => [
  [role, cmd(`${key}-submit`, { type: 'submitTask', taskId })],
  [verifier, cmd(`${key}-verify`, { type: 'verifyTask', taskId })],
]
const clock = (key: string, hhmm: string): [Actor, Command] => ['system', cmd(`clock-${key}`, { type: 'setClock', to: at(hhmm) })]
const verifyAll = (s: DemoState, playbook: string, key: string): Array<[Actor, Command]> => {
  const inc = incident(s, playbook)
  if (!inc) return []
  return [
    ...inc.actions.map((a): [Actor, Command] => ['duty', cmd(`${key}-verify-${a.id}`, { type: 'verifyAction', incidentId: inc.id, actionId: a.id })]),
    ['duty', cmd(`${key}-close`, { type: 'closeIncident', incidentId: inc.id, reason: 'All response actions verified' })],
  ]
}

/** The 12–15 minute presenter script (blueprint §13.2). */
export const STEPS: readonly ScenarioStep[] = [
  {
    n: 1,
    clock: '09:00',
    role: 'executive',
    screen: '/overview',
    title: 'One operating picture',
    does: 'Open the overview. Four movements are planned and JRN-001 has no confirmed services yet.',
    outcome: 'Every domain sits on one platform.',
    done: () => true,
    actions: [],
  },
  {
    n: 2,
    clock: '09:00',
    role: 'concierge',
    screen: '/passengers/JRN-001',
    title: 'Quote and confirm five services',
    does: 'Select ground handling, lounge, catering, transfer and valet. Quote Rp14,250,000 and confirm as the account representative.',
    outcome: 'ORD-001 with 5 lines; lounge seats, valet slot, trip and tasks created once. Nothing is billable yet.',
    done: (s) => !!order(s)?.confirmedAt,
    actions: [
      { id: 'quote', label: 'Quote 5 services', plan: () => [['concierge', cmd('quote', { type: 'quoteOrder', journeyId: 'JRN-001', codes: ['SVC-GH', 'SVC-LNG', 'SVC-CAT', 'SVC-TRP', 'SVC-VLT'] })]] },
      { id: 'confirm', label: 'Confirm ORD-001', plan: (s) => (order(s) ? [['concierge', cmd('confirm', { type: 'confirmOrder', orderId: order(s)?.id ?? '', quoteVersion: order(s)?.quoteVersion ?? 0 })]] : []) },
    ],
  },
  {
    n: 3,
    clock: '09:00',
    role: 'supervisor',
    screen: '/ground',
    title: 'Plan people and equipment',
    does: 'Generate the assignment plan (GPU-001 included), approve it, then confirm the trip as dispatcher.',
    outcome: 'Readiness comes from real assignments. No conflicts.',
    done: (s) => s.tasks.length > 0 && s.tasks.every((t) => t.status !== 'Unassigned') && trip(s)?.status !== 'Confirmed',
    actions: [
      { id: 'plan', label: 'Generate plan', plan: () => [['supervisor', cmd('plan', { type: 'generatePlan' })]] },
      { id: 'approve', label: 'Approve plan', plan: (s) => { const p = pending(s, 'assignment'); return p ? [['supervisor', cmd('approve-plan', { type: 'approveProposal', proposalId: p.id })]] : [] } },
      { id: 'trip', label: 'Confirm trip', plan: (s) => { const t = trip(s); return t ? [['dispatcher', cmd('confirm-trip', { type: 'confirmTrip', tripId: t.id })]] : [] } },
    ],
  },
  {
    n: 4,
    clock: '09:05',
    role: 'duty',
    screen: '/operations',
    title: 'Arrival moves 30 minutes',
    does: 'Trigger the AODB update 10:00 → 10:30, acknowledge the alert, open INC-ETA-001 and approve the coordination plan.',
    outcome: 'Old and new ETA visible. Task and pickup changes wait for their owners. Nothing auto-approves.',
    done: (s) => !!incident(s, 'PB-ETA')?.coordinationApproved,
    actions: [
      { id: 'eta', label: 'Send ETA 10:30 from AODB mock', plan: () => [clock('0905', '09:05'), ['system', cmd('eta', { type: 'updateFlightMock', flightId: 'FLT-001', newEta: at('10:30'), sourceVersion: 2 })]] },
      {
        id: 'incident',
        label: 'Acknowledge and open incident',
        plan: (s) => { const a = etaAlert(s); return a ? [['duty', cmd('ack-eta', { type: 'acknowledgeAlert', alertId: a.id })], ['duty', cmd('inc-eta', { type: 'createIncident', alertId: a.id, playbookId: 'PB-ETA' })]] : [] },
      },
      { id: 'coord', label: 'Approve coordination plan', plan: (s) => { const i = incident(s, 'PB-ETA'); return i ? [['duty', cmd('coord-eta', { type: 'approveCoordination', incidentId: i.id })]] : [] } },
    ],
  },
  {
    n: 5,
    clock: '09:10',
    role: 'supervisor',
    screen: '/ground',
    title: 'Owners approve the new times',
    does: 'Supervisor approves the shifted task plan, dispatcher approves pickup 10:50, then the duty manager verifies and closes the incident.',
    outcome: 'Tasks +30 min, no vehicle overlap, guest itinerary updated, INC-ETA-001 closed.',
    done: (s) => incident(s, 'PB-ETA')?.status === 'Closed',
    actions: [
      { id: 'tasks', label: 'Approve task plan', plan: (s) => { const p = pending(s, 'task-reschedule'); return p ? [clock('0910', '09:10'), ['supervisor', cmd('approve-tasks', { type: 'approveProposal', proposalId: p.id })]] : [] } },
      { id: 'pickup', label: 'Approve pickup 10:50', plan: (s) => { const p = pending(s, 'trip-reschedule'); return p ? [['dispatcher', cmd('approve-pickup', { type: 'approveProposal', proposalId: p.id })]] : [] } },
      { id: 'close', label: 'Verify and close INC-ETA', plan: (s) => verifyAll(s, 'PB-ETA', 'eta') },
    ],
  },
  {
    n: 6,
    clock: '09:15',
    role: 'engineer',
    screen: '/assets/AST-GPU-001',
    title: 'GPU-001 shows a condition warning',
    does: 'Inject the 09:15 telemetry sample, review the trend and approve the maintenance hold with WO-001.',
    outcome: 'AOCC alert, GPU-001 unavailable, TSK-001 blocked, twin marker changes, INC-ASSET-001 opened.',
    done: (s) => s.assets.find((a) => a.id === 'AST-GPU-001')?.availability === 'MaintenanceHold' || s.workOrders.some((w) => w.assetId === 'AST-GPU-001' && w.type === 'Condition-based'),
    actions: [
      { id: 'sample', label: 'Inject 09:15 telemetry', plan: () => [['system', cmd('sample', { type: 'raiseConditionMock', assetId: 'AST-GPU-001' })]] },
      { id: 'hold', label: 'Approve maintenance hold', plan: () => [['engineer', cmd('hold', { type: 'approveHold', assetId: 'AST-GPU-001', reason: 'Temperature and vibration above demo threshold' })]] },
    ],
  },
  {
    n: 7,
    clock: '09:20–11:20',
    role: 'supervisor',
    screen: '/ground',
    title: 'Backup, then deliver every service',
    does: 'Assign GPU-002, close the asset incident, then run each service window: staff complete checklists and supervisors verify.',
    outcome: 'All 5 services verified, 5 eligible charges. GPU-001 stays on hold with WO-001 open.',
    done: (s) => lineIds(s).length === 5 && s.lines.filter((l) => lineIds(s).includes(l.id)).every((l) => l.status === 'Verified' || l.status === 'Billed'),
    actions: [
      { id: 'backup', label: 'Assign backup GPU-002', plan: () => [clock('0920', '09:20'), ['supervisor', cmd('backup', { type: 'assignBackup', taskId: 'TSK-001', assetId: 'AST-GPU-002' })]] },
      { id: 'close-asset', label: 'Verify and close INC-ASSET', plan: (s) => verifyAll(s, 'PB-ASSET', 'asset') },
      {
        id: 'window1',
        label: 'Run 10:15–10:45 window',
        plan: (s) => {
          const res = s.reservations.find((r) => r.status === 'Reserved')
          const t = trip(s)
          return [
            clock('1015', '10:15'),
            ...work('staff', 'TSK-001', 'tsk1'),
            clock('1020', '10:20'),
            ...work('staff', 'TSK-003', 'tsk3'),
            ...(t ? ([['dispatcher', cmd('trip-dispatch', { type: 'advanceTrip', tripId: t.id })]] as Array<[Actor, Command]>) : []),
            clock('1030', '10:30'),
            ...work('concierge', 'TSK-002', 'tsk2'),
            ...(res ? ([['concierge', cmd('lounge-in', { type: 'loungeStep', reservationId: res.id })]] as Array<[Actor, Command]>) : []),
            clock('1040', '10:40'),
            ...finish('staff', 'supervisor', 'TSK-003', 'tsk3'),
            clock('1045', '10:45'),
            ...finish('staff', 'supervisor', 'TSK-001', 'tsk1'),
          ]
        },
      },
      {
        id: 'window2',
        label: 'Run 10:50–11:20 window',
        plan: (s) => {
          const t = trip(s)
          const res = s.reservations.find((r) => r.status === 'CheckedIn')
          const prk = s.parkingReservations.find((p) => p.lineId && p.status === 'Reserved')
          const tripStep = (key: string): Array<[Actor, Command]> => (t ? [['dispatcher', cmd(`trip-${key}`, { type: 'advanceTrip', tripId: t.id })]] : [])
          return [
            ...tripStep('arrive'),
            clock('1050', '10:50'),
            ...tripStep('start'),
            clock('1100', '11:00'),
            ...finish('concierge', 'concierge', 'TSK-002', 'tsk2'),
            ...(res ? ([['concierge', cmd('lounge-out', { type: 'loungeStep', reservationId: res.id })]] as Array<[Actor, Command]>) : []),
            ...(prk ? ([['concierge', cmd('park-in', { type: 'parkingCheckIn', reservationId: prk.id, anprPlate: 'DEMO-001' })]] as Array<[Actor, Command]>) : []),
            ...work('concierge', 'TSK-005', 'tsk5'),
            clock('1110', '11:10'),
            ...finish('concierge', 'concierge', 'TSK-005', 'tsk5'),
            clock('1120', '11:20'),
            ...tripStep('complete'),
            ...(t ? ([['dispatcher', cmd('trip-verify', { type: 'verifyTrip', tripId: t.id })]] as Array<[Actor, Command]>) : []),
          ]
        },
      },
    ],
  },
  {
    n: 8,
    clock: '11:25',
    role: 'financeMaker',
    screen: '/finance/billing',
    title: 'Bill, approve, collect',
    does: 'Generate the draft, request approval, issue as checker, record the mock payment and post to the mock ERP.',
    outcome: 'One invoice Rp14,250,000, paid in simulation, 100% coverage for 5 lines, Rp6,450,000 contribution.',
    done: (s) => s.invoices.some((i) => i.accountId === 'ACC-001' && i.status === 'Paid' && i.erpStatus === 'Posted'),
    actions: [
      { id: 'draft', label: 'Generate draft invoice', plan: (s) => [clock('1125', '11:25'), ['financeMaker', cmd('draft', { type: 'generateDraft', accountId: 'ACC-001', lineIds: lineIds(s) })]] },
      {
        id: 'issue',
        label: 'Request approval and issue',
        plan: (s) => {
          const inv = s.invoices.find((i) => i.accountId === 'ACC-001' && i.status !== 'Voided')
          return inv ? [['financeMaker', cmd('request', { type: 'requestApproval', invoiceId: inv.id })], ['financeChecker', cmd('issue', { type: 'issueInvoice', invoiceId: inv.id })]] : []
        },
      },
      {
        id: 'collect',
        label: 'Record payment and post ERP',
        plan: (s) => {
          const inv = s.invoices.find((i) => i.accountId === 'ACC-001' && i.status !== 'Voided')
          return inv ? [['financeMaker', cmd('pay', { type: 'recordPayment', invoiceId: inv.id, reference: 'PAY-REF-DEMO-001', amount: inv.subtotal })], ['financeMaker', cmd('erp', { type: 'postErp', invoiceId: inv.id })]] : []
        },
      },
    ],
  },
]

/** The step the presenter is on: the first one whose checkpoint is not met. */
export const currentStep = (s: DemoState) => STEPS.find((step) => !step.done(s)) ?? null
