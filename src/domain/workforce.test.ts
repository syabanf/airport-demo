import { describe, expect, it } from 'vitest'
import type { CommandBody } from '@/application/store'
import { run } from './commands'
import { batteryOf, positionAt, STANDS, unitFix } from './gse'
import type { Actor, DemoState } from './model'
import { workload } from './roster'
import { seed } from './seed'
import { breachesOf, vendorReport, vendorScore } from './sla'
import { addMin, at } from './time'
import { workFor } from './work'
import { attendanceOf, evidenceOf, liveAssignment, threadOf, unreadFor } from './workforce'

let n = 0
const exec = (s: DemoState, actor: Actor, body: CommandBody, requestId = `w-${++n}`) => run(s, actor, { requestId, ...body } as Parameters<typeof run>[2])
function ok(s: DemoState, actor: Actor, body: CommandBody) {
  const r = exec(s, actor, body)
  if (!r.ok) throw new Error(`${body.type}: ${r.error.message}`)
  return r.state
}
function no(s: DemoState, actor: Actor, body: CommandBody) {
  const r = exec(s, actor, body)
  if (r.ok) throw new Error(`${body.type} should be refused`)
  expect(r.state).toBe(s)
  return r.error.message
}
const clock = (s: DemoState, to: string) => ok(s, 'system', { type: 'setClock', to: at(to) })
const add = (over: Partial<Extract<CommandBody, { type: 'addTask' }>> = {}): CommandBody => ({ type: 'addTask', name: 'Water service', flightId: 'FLT-001', startAt: at('10:20'), endAt: at('10:40'), skill: 'ground', assetType: 'GPU', checklist: ['Connect', 'Disconnect'], ...over })
const ID = 'TSK-A-01'
const task = (s: DemoState, id = ID) => s.tasks.find((t) => t.id === id)!
const added = () => ok(seed(), 'supervisor', add())
const assigned = () => ok(added(), 'supervisor', { type: 'assignTask', taskId: ID, staffId: 'ST-002', assetId: 'AST-GPU-001' })
const started = () => ok(clock(assigned(), '10:20'), 'staff', { type: 'startTask', taskId: ID })
const tick = (s: DemoState) => [0, 1].reduce((x, index) => ok(x, 'staff', { type: 'toggleChecklist', taskId: ID, index }), s)

describe('tasks added by hand', () => {
  it('run from the plan to the verification without an order', () => {
    let s = added()
    expect(task(s)).toMatchObject({ status: 'Unassigned', lineId: '', flightId: 'FLT-001' })
    s = ok(s, 'supervisor', { type: 'generatePlan' })
    expect(s.proposals[0]?.items).toEqual([{ targetId: ID, staffId: 'ST-002', assetId: 'AST-GPU-001', conflict: undefined }])
    s = ok(s, 'supervisor', { type: 'approveProposal', proposalId: s.proposals[0]!.id })
    s = tick(ok(clock(s, '10:20'), 'staff', { type: 'startTask', taskId: ID }))
    s = ok(s, 'staff', { type: 'submitTask', taskId: ID })
    expect(workFor(s, 'supervisor').some((w) => w.id === ID)).toBe(true)
    s = ok(s, 'supervisor', { type: 'verifyTask', taskId: ID })
    expect(task(s).status).toBe('Verified')
    expect(s.charges).toEqual(seed().charges)
    expect(s.assets.find((a) => a.id === 'AST-GPU-001')?.availability).toBe('Available')
  })

  it('refuses incomplete input and a past window', () => {
    expect(no(seed(), 'supervisor', add({ name: ' ' }))).toContain('Name')
    expect(no(seed(), 'supervisor', add({ endAt: at('10:20') }))).toContain('end after')
    expect(no(seed(), 'supervisor', add({ startAt: at('08:00') }))).toContain('has passed')
    expect(no(seed(), 'supervisor', add({ checklist: [''] }))).toContain('checklist')
    expect(no(seed(), 'staff', add())).toBeTruthy()
  })

  it('assigns by hand, finds the missing half and refuses people who cannot do it', () => {
    const s = ok(added(), 'supervisor', { type: 'assignTask', taskId: ID, assetId: 'AST-GPU-002' })
    expect(liveAssignment(s, ID)).toMatchObject({ staffId: 'ST-002', assetId: 'AST-GPU-002' })
    const swapped = ok(s, 'supervisor', { type: 'assignTask', taskId: ID, assetId: 'AST-GPU-001' })
    expect(swapped.assets.find((a) => a.id === 'AST-GPU-002')?.availability).toBe('Available')
    expect(no(added(), 'supervisor', { type: 'assignTask', taskId: ID, staffId: 'ST-010' })).toContain('expired')
    expect(no(added(), 'supervisor', { type: 'assignTask', taskId: ID, assetId: 'AST-TUG-001' })).toContain('needs a GPU')
  })

  it('cancels before the start only, and leaves order tasks alone', () => {
    const s = ok(assigned(), 'supervisor', { type: 'cancelTask', taskId: ID, reason: 'Not needed' })
    expect(task(s).status).toBe('Cancelled')
    expect(s.assets.find((a) => a.id === 'AST-GPU-001')?.availability).toBe('Available')
    expect(no(started(), 'supervisor', { type: 'cancelTask', taskId: ID, reason: 'Late' })).toContain('cannot be cancelled')
    const stopped = ok(started(), 'staff', { type: 'reportProblem', taskId: ID, kind: 'guest', detail: 'Cargo is late' })
    expect(no(stopped, 'supervisor', { type: 'cancelTask', taskId: ID, reason: 'Late' })).toContain('cannot be cancelled')
  })

  it('changes nothing when a request is replayed', () => {
    const r = exec(seed(), 'supervisor', add(), 'same')
    if (!r.ok) throw new Error('refused')
    const again = exec(r.state, 'supervisor', add(), 'same')
    expect(again.ok && again.state.tasks).toHaveLength(1)
  })
})

describe('work on the phone', () => {
  it('stores labelled evidence while the task runs', () => {
    expect(no(assigned(), 'staff', { type: 'addEvidence', taskId: ID, kind: 'photo', text: 'Cable' })).toContain('Start')
    let s = ok(started(), 'staff', { type: 'addEvidence', taskId: ID, kind: 'photo', text: 'Cable' })
    s = ok(s, 'staff', { type: 'addEvidence', taskId: ID, kind: 'signature', text: 'Guest A', path: 'M0 0L9 9' })
    expect(evidenceOf(s, ID).map((e) => [e.kind, e.text, e.by])).toEqual([['photo', 'Cable', 'Ground operator A'], ['signature', 'Guest A', 'Ground operator A']])
    expect(no(s, 'staff', { type: 'addEvidence', taskId: ID, kind: 'signature', text: 'Guest B' })).toContain('already')
  })

  it('keeps evidence on the device until the sync', () => {
    let s = ok(started(), 'system', { type: 'setFeed', feed: 'staffNetwork', status: 'offline' })
    s = ok(tick(s), 'staff', { type: 'addEvidence', taskId: ID, kind: 'photo', text: 'Cable' })
    s = ok(s, 'staff', { type: 'submitTask', taskId: ID })
    expect(evidenceOf(s, ID)[0]?.onDevice).toBe(true)
    expect(no(s, 'staff', { type: 'sendStaffMessage', text: 'Hello' })).toContain('network')
    s = ok(ok(s, 'system', { type: 'setFeed', feed: 'staffNetwork', status: 'live' }), 'staff', { type: 'syncOffline' })
    expect(evidenceOf(s, ID)[0]?.onDevice).toBeUndefined()
    expect(task(s).status).toBe('Submitted')
  })

  it('stops a task on a problem and goes on after the supervisor resolves it', () => {
    let s = ok(started(), 'staff', { type: 'reportProblem', taskId: ID, kind: 'place', detail: 'A car blocks the stand' })
    expect(task(s)).toMatchObject({ status: 'Blocked', blockedReason: 'Stand or door is blocked: A car blocks the stand' })
    expect(workFor(s, 'supervisor').find((w) => w.id === 'PRB-001')?.urgent).toBe(true)
    expect(no(s, 'staff', { type: 'reportProblem', taskId: ID, kind: 'place', detail: 'Again' })).toContain('already')
    expect(no(s, 'supervisor', { type: 'resolveProblem', problemId: 'PRB-001', resolution: ' ' })).toContain('what you did')
    s = ok(s, 'supervisor', { type: 'resolveProblem', problemId: 'PRB-001', resolution: 'Car moved' })
    expect(task(s).status).toBe('InProgress')
  })

  it('closes an equipment problem with a backup unit', () => {
    let s = ok(assigned(), 'staff', { type: 'reportProblem', taskId: ID, kind: 'equipment', detail: 'No power' })
    s = ok(s, 'supervisor', { type: 'assignBackup', taskId: ID, assetId: 'AST-GPU-002' })
    expect(task(s).status).toBe('Scheduled')
    expect(s.taskProblems[0]).toMatchObject({ status: 'Resolved', resolution: 'AST-GPU-002 assigned as backup' })
  })

  it('keeps one thread per person with read state', () => {
    let s = seed()
    expect(unreadFor(s, 'staff', 'ST-002')).toHaveLength(1)
    s = ok(s, 'staff', { type: 'sendStaffMessage', text: 'On my way', voice: 4 })
    expect(unreadFor(s, 'staff', 'ST-002')).toHaveLength(0)
    expect(threadOf(s, 'ST-002').at(-1)).toMatchObject({ from: 'staff', voice: 4, read: false })
    s = ok(s, 'supervisor', { type: 'sendStaffMessage', staffId: 'ST-002', text: 'Thanks' })
    expect(unreadFor(s, 'desk', 'ST-002')).toHaveLength(0)
    expect(s.notifications.at(-1)?.roles).toEqual(['staff'])
    expect(no(s, 'staff', { type: 'readStaffMessages', staffId: 'ST-001' })).toContain('their own')
    expect(no(s, 'supervisor', { type: 'sendStaffMessage', text: 'Who?' })).toContain('does not exist')
  })

  it('clocks out and in again, but never during a task', () => {
    expect(no(seed(), 'staff', { type: 'clockIn' })).toContain('05:54')
    expect(no(started(), 'staff', { type: 'clockOut' })).toContain('Submit')
    let s = ok(seed(), 'staff', { type: 'clockOut' })
    expect(attendanceOf(s, 'ST-002')?.outAt).toBe(at('09:00'))
    expect(no(s, 'staff', { type: 'clockOut' })).toContain('Clock in first')
    s = ok(s, 'staff', { type: 'clockIn' })
    expect(attendanceOf(s, 'ST-002')).toEqual({ staffId: 'ST-002', inAt: at('09:00') })
  })

  it('logs every tag scan and names the unit it finds', () => {
    const s = ok(seed(), 'staff', { type: 'scanTag', code: 'bea-aims/asset/ast-tug-001' })
    expect(s.tagScans.at(-1)?.assetId).toBe('AST-TUG-001')
    expect(ok(s, 'staff', { type: 'scanTag', code: 'XX-1' }).tagScans.at(-1)).toMatchObject({ code: 'XX-1', assetId: undefined })
    expect(no(s, 'staff', { type: 'scanTag', code: ' ' })).toContain('tag')
  })
})

describe('roster', () => {
  it('proposes shift changes with reasons and applies them after approval', () => {
    let s = ok(seed(), 'supervisor', { type: 'proposeRoster' })
    const plan = s.rosterPlans[0]!
    expect(plan.after).toBeLessThan(plan.before)
    expect(plan.items.every((i) => i.reason.includes('Adds a person at'))).toBe(true)
    expect(s.staff).toEqual(seed().staff)
    expect(no(s, 'supervisor', { type: 'proposeRoster' })).toContain('waits')
    expect(no(s, 'supervisor', { type: 'rejectRoster', planId: plan.id, reason: '' })).toContain('reason')
    s = ok(s, 'supervisor', { type: 'approveRoster', planId: plan.id })
    const first = plan.items[0]!
    expect(s.staff.find((x) => x.id === first.staffId)).toMatchObject({ shiftStart: first.shiftStart, shiftEnd: first.shiftEnd })
    const short = workload(s).filter((h) => h.start >= s.clock).reduce((sum, h) => sum + Math.max(0, h.need - h.have), 0)
    expect(short).toBe(plan.after)
    expect(no(s, 'supervisor', { type: 'approveRoster', planId: plan.id })).toContain('already approved')
  })

  it('keeps assigned tasks inside a changed shift', () => {
    expect(no(assigned(), 'supervisor', { type: 'changeShift', staffId: 'ST-002', shiftStart: at('06:00'), shiftEnd: at('10:30') })).toContain(ID)
    expect(no(seed(), 'supervisor', { type: 'changeShift', staffId: 'ST-002', shiftStart: at('14:00'), shiftEnd: at('06:00') })).toContain('end after')
    expect(ok(seed(), 'supervisor', { type: 'changeShift', staffId: 'ST-002', shiftStart: at('06:00'), shiftEnd: at('16:00') }).staff.find((x) => x.id === 'ST-002')?.shiftEnd).toBe(at('16:00'))
  })

  it('finds cover for a sick person', () => {
    let s = ok(assigned(), 'supervisor', { type: 'markAbsent', staffId: 'ST-002', kind: 'Sick', note: 'Called at 09:00' })
    expect(task(s)).toMatchObject({ status: 'Blocked', blockedReason: 'Ground operator A is sick' })
    expect(no(s, 'supervisor', { type: 'markAbsent', staffId: 'ST-002', kind: 'Sick', note: 'Again' })).toContain('already')
    s = ok(s, 'supervisor', { type: 'coverAbsence', staffId: 'ST-002' })
    expect(liveAssignment(s, ID)?.staffId).toBe('ST-003')
    expect(task(s).status).toBe('Scheduled')
    s = ok(s, 'supervisor', { type: 'endAbsence', staffId: 'ST-002' })
    expect(s.absences).toEqual([])
  })
})

describe('ground fleet', () => {
  const unit = (s: DemoState, id: string) => s.assets.find((a) => a.id === id)!
  it('starts at the registered positions and drives to the stand of its task', () => {
    const s = assigned()
    for (const a of s.assets.filter((x) => x.category === 'GSE')) expect(unitFix(seed(), a).pos).toEqual(a.pos)
    const stand = STANDS[s.flights[0]!.stand ?? '']
    expect(positionAt(s, unit(s, 'AST-GPU-001'), at('10:25'))).toEqual(stand)
    expect(batteryOf(clock(s, '10:00'), unit(s, 'AST-GPU-001'))).toBeLessThan(84)
  })

  it('raises an alert when a unit leaves the geofence and brings it back to the yard', () => {
    let s = ok(seed(), 'system', { type: 'strayUnit', assetId: 'AST-TUG-001' })
    expect(unitFix(s, unit(s, 'AST-TUG-001')).zone).toBe('outside')
    const title = 'AST-TUG-001 left its geofence'
    expect(s.alerts.at(-1)).toMatchObject({ title, status: 'New' })
    s = ok(s, 'supervisor', { type: 'callToYard', assetId: 'AST-TUG-001' })
    expect(s.alerts.find((a) => a.title === title)?.status).toBe('Resolved')
    s = ok(s, 'system', { type: 'setClock', to: addMin(s.clock, 10) })
    expect(unitFix(s, unit(s, 'AST-TUG-001')).zone).toBe('yard')
    expect(no(s, 'supervisor', { type: 'callToYard', assetId: 'AST-TUG-001' })).toContain('already')
  })
})

describe('partner performance', () => {
  it('counts a late start of today until someone explains it', () => {
    let s = ok(clock(assigned(), '10:35'), 'staff', { type: 'startTask', taskId: ID })
    const breach = breachesOf(s)[0]!
    expect(breach).toMatchObject({ taskId: ID, vendorId: 'VEN-001', minutes: 10, cause: 'partner' })
    expect(vendorScore(s, 'VEN-001').today).toEqual({ num: 0, den: 1 })
    const before = vendorReport(s, 'VEN-001').penalty
    s = ok(s, 'supervisor', { type: 'explainBreach', breachId: breach.id, cause: 'flight', reason: 'Landed late' })
    expect(breachesOf(s).filter((b) => b.taskId === ID)).toEqual([{ ...breach, cause: 'flight', reason: 'Landed late' }])
    expect(before - vendorReport(s, 'VEN-001').penalty).toBe(500_000)
    expect(no(s, 'supervisor', { type: 'explainBreach', breachId: 'SLA-000', cause: 'flight', reason: 'x' })).toContain('does not exist')
  })
})
