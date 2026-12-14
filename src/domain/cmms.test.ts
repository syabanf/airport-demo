import { describe, expect, it } from 'vitest'
import { batteryAdvice, dispatch, energyNow, pvStrings, zoneAdvice, zoneKwh } from './bms'
import { cmmsKpis, cmmsWork, docStatus, docsOf, nextDue, planStatus, technicianProblem } from './cmms'
import { run, type Command } from './commands'
import { conditionAdvice, conditionClass, conditionOf } from './condition'
import type { Actor, DemoState } from './model'
import { RECORD_TYPES } from './records'
import { seed } from './seed'
import { at } from './time'

let n = 0
type Body = Command extends infer C ? (C extends { requestId: string } ? Omit<C, 'requestId'> : never) : never
const send = (s: DemoState, body: Body, actor: Actor = 'engineer', requestId = `m${++n}`) => run(s, actor, { requestId, ...body } as Command)
const ok = (s: DemoState, body: Body, actor?: Actor) => {
  const r = send(s, body, actor)
  if (!r.ok) throw new Error(`${body.type}: ${r.error.message}`)
  return r.state
}
const no = (s: DemoState, body: Body, actor?: Actor) => {
  const r = send(s, body, actor)
  expect(r.state).toBe(s)
  return r.ok ? '' : r.error.message
}
const order = (s: DemoState, id = 'WO-001') => s.workOrders.find((w) => w.id === id)!
const device = (s: DemoState, name: string) => s.devices.find((d) => d.name === name)!
const asset = (s: DemoState, id: string) => s.assets.find((a) => a.id === id)!
const step = (s: DemoState, inspectionResult?: 'pass' | 'fail') => ok(s, { type: 'workOrderStep', workOrderId: 'WO-001', inspectionResult })
/** MR-902 turned into WO-001 and started by the electrical engineer. */
const started = () => step(ok(seed(), { type: 'decideRequest', mrId: 'MR-902', decision: 'convert', ownerId: 'ST-019' }))
const finished = (s: DemoState) => {
  for (const index of [0, 1, 2, 3]) s = ok(s, { type: 'toggleWoItem', workOrderId: 'WO-001', index })
  s = ok(s, { type: 'logLabour', workOrderId: 'WO-001', minutes: 40 })
  return ok(s, { type: 'setWoFinding', workOrderId: 'WO-001', failureCode: 'ELEC', rootCause: 'Power supply failed', downtimeMin: 55 })
}

describe('maintenance requests', () => {
  it('the seeded requests point at the devices they describe', () => {
    const s = seed()
    for (const [id, name] of [['MR-901', 'Lounge A printer'], ['MR-902', 'Pay station 2']] as const) expect(s.requests.find((r) => r.id === id)?.deviceId).toBe(device(s, name).id)
    for (const p of s.pmPlans.filter((x) => x.deviceId)) expect(s.devices.some((d) => d.id === p.deviceId)).toBe(true)
  })

  it('a fault from any role becomes a work order and the reporter hears back', () => {
    let s = ok(seed(), { type: 'raiseRequest', title: 'Belt squeaks', detail: '', priority: 'High', module: 'M5', location: 'GSE yard', assetId: 'AST-BELT-001' }, 'staff')
    expect(no(s, { type: 'raiseRequest', title: 'Same belt', detail: '', priority: 'Low', module: 'M5', location: 'GSE yard', assetId: 'AST-BELT-001' }, 'supervisor')).toContain('MR-001')
    expect(no(s, { type: 'decideRequest', mrId: 'MR-001', decision: 'convert' }, 'staff')).toContain('Engineer')
    s = ok(s, { type: 'decideRequest', mrId: 'MR-001', decision: 'convert' })
    expect(order(s)).toMatchObject({ type: 'Corrective', status: 'Approved', priority: 'High', dueAt: at('13:00'), mrId: 'MR-001', assetId: 'AST-BELT-001' })
    expect(s.requests.find((r) => r.id === 'MR-001')).toMatchObject({ status: 'Converted', workOrderId: 'WO-001' })
    expect(s.notifications.at(-1)?.roles).toEqual(['staff'])
    expect(no(s, { type: 'decideRequest', mrId: 'MR-001', decision: 'convert' })).toContain('already converted')
  })

  it('a rejection needs a reason', () => {
    expect(no(seed(), { type: 'decideRequest', mrId: 'MR-901', decision: 'reject' })).toContain('reason')
    const s = ok(seed(), { type: 'decideRequest', mrId: 'MR-901', decision: 'reject', reason: 'Staff refill paper' })
    expect(s.requests[0]).toMatchObject({ status: 'Rejected', reason: 'Staff refill paper' })
  })
})

describe('work orders', () => {
  it('refuses a job without a title, target, valid time or the right technician', () => {
    const s = seed()
    const base = { type: 'createWorkOrder', workType: 'Corrective', priority: 'Medium', title: 'Fix it', dueAt: at('12:00') } as const
    expect(no(s, { ...base })).toContain('Pick the asset')
    expect(no(s, { ...base, title: ' ', assetId: 'AST-TUG-001' })).toContain('title')
    expect(no(s, { ...base, dueAt: at('08:00'), assetId: 'AST-TUG-001' })).toContain('after 09:00')
    expect(no(s, { ...base, assetId: 'AST-TUG-001', ownerId: 'ST-002' })).toContain('not an engineer')
    expect(no(s, { ...base, assetId: 'AST-TUG-001', ownerId: 'ST-020' })).toContain('14:00–22:00')
    expect(no(s, { ...base, deviceId: 'DEV-999' })).toContain('does not exist')
    const made = ok(s, { ...base, assetId: 'AST-TUG-001' })
    expect(order(made)).toMatchObject({ status: 'Draft', ownerId: '' })
    expect(no(made, { ...base, assetId: 'AST-TUG-001' })).toContain('WO-001 is already open')
  })

  it('needs a technician, the checklist, labour and a finding before the inspection', () => {
    let s = ok(seed(), { type: 'createWorkOrder', workType: 'Corrective', priority: 'Medium', title: 'Fix it', dueAt: at('12:00'), assetId: 'AST-TUG-001' })
    s = step(s)
    expect(no(s, { type: 'workOrderStep', workOrderId: 'WO-001' })).toContain('Pick a technician')
    expect(no(s, { type: 'logLabour', workOrderId: 'WO-001', minutes: 30 })).toContain('Start WO-001 first')
    s = ok(s, { type: 'assignWorkOrder', workOrderId: 'WO-001', staffId: 'ST-005' })
    expect(order(s).status).toBe('Assigned')
    expect(no(s, { type: 'assignWorkOrder', workOrderId: 'WO-001', staffId: 'ST-005' })).toContain('already belongs')
    s = step(s)
    expect(no(s, { type: 'workOrderStep', workOrderId: 'WO-001', inspectionResult: 'pass' })).toMatch(/4 checklist items, log the labour time, record the failure code/)
    s = step(finished(s), 'pass')
    expect(no(s, { type: 'logLabour', workOrderId: 'WO-001', minutes: 5 })).toContain('waits for verification')
    s = step(s)
    expect(order(s)).toMatchObject({ status: 'Closed', labourMin: 40, downtimeMin: 55 })
    expect(asset(s, 'AST-TUG-001').healthScore).toBe(90)
    expect(docsOf(s, asset(s, 'AST-TUG-001'))).toContainEqual(expect.objectContaining({ id: 'RPT-WO-001', kind: 'Inspection report' }))
  })

  it('starting work on a device takes it offline and closing brings it back', () => {
    let s = started()
    expect(device(s, 'Pay station 2').status).toBe('maintenance')
    s = step(step(finished(s), 'pass'))
    expect(device(s, 'Pay station 2')).toMatchObject({ status: 'online', lastSeenAt: s.clock })
    expect(s.notifications.at(-1)).toMatchObject({ roles: ['dispatcher'], to: '/assets/work-orders/WO-001' })
  })

  it('a failed inspection goes back to the technician', () => {
    let s = step(finished(started()), 'fail')
    expect(no(s, { type: 'workOrderStep', workOrderId: 'WO-001' })).toContain('failed')
    expect(no(s, { type: 'reopenWorkOrder', workOrderId: 'WO-001', reason: '' })).toContain('correct')
    s = ok(s, { type: 'reopenWorkOrder', workOrderId: 'WO-001', reason: 'Screen still dark' })
    expect(order(s)).toMatchObject({ status: 'InProgress', inspectionResult: undefined })
    expect(no(s, { type: 'reopenWorkOrder', workOrderId: 'WO-001', reason: 'Again' })).toContain('InProgress')
  })

  it('a replayed command changes nothing', () => {
    const s = started()
    const body = { type: 'useWoPart', workOrderId: 'WO-001', partId: 'PRT-910', qty: 1 } as const
    const once = send(s, body, 'engineer', 'same')
    const twice = send(once.state, body, 'engineer', 'same')
    expect(twice.state).toBe(once.state)
    expect(once.state.spareParts.find((p) => p.id === 'PRT-910')?.stock).toBe(2)
  })

  it('photos need a label and are dated', () => {
    expect(no(started(), { type: 'addWoEvidence', workOrderId: 'WO-001', label: '' })).toContain('photo')
    expect(order(ok(started(), { type: 'addWoEvidence', workOrderId: 'WO-001', label: 'Before' })).evidence).toEqual([{ label: 'Before', at: at('09:00') }])
  })

  it('an order for a device without an asset keeps its target when somebody edits the list', () => {
    const s = started()
    const form = { ...RECORD_TYPES.workOrders.form(order(s)), title: 'Pay station power' }
    const saved = ok(s, { type: 'saveRecord', record: 'workOrders', id: 'WO-001', form })
    expect(order(saved)).toMatchObject({ title: 'Pay station power', assetId: undefined, deviceId: device(s, 'Pay station 2').id })
  })
})

describe('spare parts', () => {
  it('a part leaves the store, runs low, is ordered once and received', () => {
    let s = started()
    expect(no(s, { type: 'useWoPart', workOrderId: 'WO-001', partId: 'PRT-910', qty: 9 })).toContain('3 left in bin D-02')
    s = ok(s, { type: 'useWoPart', workOrderId: 'WO-001', partId: 'PRT-910', qty: 1 })
    expect(order(s).parts).toEqual([{ partId: 'PRT-910', qty: 1, price: 950_000 }])
    expect(cmmsWork(s, 'engineer').map((w) => w.id)).toContain('PRT-910')
    expect(no(s, { type: 'receivePart', partId: 'PRT-910', qty: 1 })).toContain('Reorder it first')
    s = ok(s, { type: 'reorderPart', partId: 'PRT-910', qty: 4 })
    expect(no(s, { type: 'reorderPart', partId: 'PRT-910', qty: 4 })).toContain('PO-001')
    expect(no(s, { type: 'receivePart', partId: 'PRT-910', qty: 5 })).toContain('from 1 to 4')
    s = ok(s, { type: 'receivePart', partId: 'PRT-910', qty: 3 })
    expect(s.spareParts.find((p) => p.id === 'PRT-910')).toMatchObject({ stock: 5, order: { qty: 1 } })
    s = ok(s, { type: 'receivePart', partId: 'PRT-910', qty: 1 })
    expect(s.spareParts.find((p) => p.id === 'PRT-910')?.order).toBeUndefined()
    expect(no(s, { type: 'reorderPart', partId: 'PRT-910', qty: 0 })).toContain('whole number')
  })
})

describe('preventive plans', () => {
  it('opens one order per due plan and moves the plan on when it closes', () => {
    let s = seed()
    const due = s.pmPlans.filter((p) => planStatus(s, p) !== 'Planned').map((p) => p.id)
    expect(due).toEqual(['PM-901', 'PM-903', 'PM-907'])
    s = ok(s, { type: 'generatePmOrders', days: 0 })
    expect(s.workOrders.filter((w) => w.planId).map((w) => [w.planId, w.priority])).toEqual([['PM-901', 'High'], ['PM-903', 'Medium'], ['PM-907', 'High']])
    expect(no(s, { type: 'generatePmOrders', days: 0 })).toContain('already')
    s = step(ok(s, { type: 'assignWorkOrder', workOrderId: 'WO-001', staffId: 'ST-019' }))
    for (const index of [0, 1, 2, 3]) s = ok(s, { type: 'toggleWoItem', workOrderId: 'WO-001', index })
    s = step(step(ok(s, { type: 'logLabour', workOrderId: 'WO-001', minutes: 90 }), 'pass'))
    const plan = s.pmPlans[0]!
    expect(plan.runs.at(-1)).toEqual({ due: '2027-07-14', done: '2027-07-15' })
    expect(nextDue(plan)).toBe('2027-08-14')
  })

  it('a new interval moves the next day', () => {
    const s = ok(seed(), { type: 'setPmInterval', planId: 'PM-902', intervalDays: 21 })
    expect(nextDue(s.pmPlans[1]!)).toBe('2027-07-24')
    expect(no(s, { type: 'setPmInterval', planId: 'PM-902', intervalDays: 21 })).toContain('already')
    expect(no(s, { type: 'setPmInterval', planId: 'PM-902', intervalDays: 0 })).toContain('1 to 365')
  })
})

describe('documents and key figures', () => {
  it('a new certificate replaces the version count and needs an expiry date', () => {
    const s = seed()
    const doc = { type: 'attachDocument', assetId: 'AST-WATER-001', kind: 'Certificate', title: 'Equipment safety certificate', note: '' } as const
    expect(docsOf(s, asset(s, 'AST-WATER-001')).map((d) => docStatus(d, s.clock))).toContain('Expired')
    expect(no(s, doc)).toContain('expiry')
    expect(no(s, { ...doc, expiresOn: '2027-07-01' })).toContain('after today')
    const next = ok(s, { ...doc, expiresOn: '2028-07-01' })
    expect(docsOf(next, asset(next, 'AST-WATER-001'))[0]).toMatchObject({ id: 'DOC-001', version: '2.0', expiresOn: '2028-07-01' })
  })

  it('counts late work, repair time and compliance from the records', () => {
    const k = cmmsKpis(seed())
    expect(k).toMatchObject({ late: 0, failures: 8, mttrMin: 131 })
    expect(k.compliance.num).toBeLessThan(k.compliance.den)
    expect(cmmsKpis(ok(seed(), { type: 'setClock', to: at('12:30') }, 'system')).late).toBe(2)
  })

  it('a technician who left cannot take new work', () => {
    const s = ok(seed(), { type: 'setClock', to: at('14:30') }, 'system')
    expect(technicianProblem(s, s.staff.find((x) => x.id === 'ST-019')!, { dueAt: at('17:00') })).toContain('has left')
  })
})

describe('condition monitoring', () => {
  it('covers five asset classes and proposes work only outside the normal band', () => {
    const s = seed()
    const ids = ['AST-GPU-001', 'AST-HVAC-001', 'AST-GEN-001', 'AST-AFL-001', 'AST-BELT-001']
    expect(new Set(ids.map((id) => conditionClass(asset(s, id)))).size).toBe(5)
    for (const a of s.assets) {
      const c = conditionOf(s, a)
      expect(c.signals.every((x) => x.values.length === c.labels.length)).toBe(true)
      expect(!!conditionAdvice(s, a)).toBe(c.state !== 'Normal')
    }
    expect(conditionAdvice(s, asset(s, 'AST-HVAC-001'))).toBeDefined()
    expect(conditionAdvice(s, asset(s, 'AST-GEN-001'))).toBeUndefined()
  })

  it('follows the live readings of GPU-001 into the warning', () => {
    const s = seed()
    expect(conditionOf(s, asset(s, 'AST-GPU-001'))).toMatchObject({ state: 'Watch', life: 'About 40 minutes' })
    const hot = ok(s, { type: 'raiseConditionMock', assetId: 'AST-GPU-001' }, 'system')
    expect(conditionOf(hot, asset(hot, 'AST-GPU-001'))).toMatchObject({ score: 100, state: 'Warning', life: 'At the limit now' })
  })
})

describe('energy and battery', () => {
  it('starts at the 1,000 kWh baseline and drops to 880 with the accepted plan', () => {
    const s = seed()
    expect(energyNow(s)).toMatchObject({ day: 1000, accepted: false })
    const next = ok(s, { type: 'acceptRecommendation', recommendationId: 'REC-E01' })
    const e = energyNow(next)
    expect(e.day).toBe(880)
    expect(next.bmsZones.reduce((t, z) => t + zoneKwh(z), 0)).toBe(880)
    expect(Math.round(e.hourly.reduce((t, v) => t + v, 0))).toBe(880)
    expect(next.bmsZones.find((z) => z.loungeId === 'LNG-A')?.coolFrom).toBe('10:00')
  })

  it('a setpoint change lowers the plan and bad values are refused', () => {
    const s = seed()
    const advice = zoneAdvice(s, s.bmsZones[1]!)!
    const next = ok(s, { type: 'setZone', zoneId: 'BMS-902', setpointC: advice.setpointC, mode: 'Comfort' })
    expect(energyNow(next).day).toBeLessThan(1000)
    expect(no(s, { type: 'setZone', zoneId: 'BMS-906', setpointC: 25, mode: 'Comfort' })).toContain('20 to 22')
    expect(no(s, { type: 'setZone', zoneId: 'BMS-906', setpointC: 21, mode: 'Standby' })).toContain('Standby')
    expect(no(s, { type: 'setZone', zoneId: 'BMS-902', setpointC: 22.5, mode: 'Comfort' })).toContain('already')
    expect(no(s, { type: 'rejectAdvice', adviceId: advice.id, title: advice.title, reason: '' })).toContain('reason')
    const rejected = ok(s, { type: 'rejectAdvice', adviceId: advice.id, title: advice.title, reason: 'Event tonight' })
    expect(no(rejected, { type: 'rejectAdvice', adviceId: advice.id, title: advice.title, reason: 'Again' })).toContain('already')
  })

  it('peak shaving lowers the highest grid import', () => {
    expect(Math.max(...dispatch('Peak shaving').gridKw)).toBeLessThan(Math.max(...dispatch('Self-use').gridKw))
    expect(batteryAdvice(seed())).toBeDefined()
    const s = ok(seed(), { type: 'setDispatch', mode: 'Peak shaving' })
    expect(batteryAdvice(s)).toBeUndefined()
    expect(no(s, { type: 'setDispatch', mode: 'Peak shaving' })).toContain('already')
  })

  it('one string is degraded until its inverter is repaired', () => {
    let s = seed()
    expect(pvStrings(s).filter((x) => x.status === 'degraded').map((x) => x.id)).toEqual(['PV-2C'])
    s = ok(s, { type: 'createWorkOrder', workType: 'Corrective', priority: 'High', title: 'String 2C low', dueAt: at('13:00'), deviceId: device(s, 'PV inverter 2').id, ownerId: 'ST-019' })
    s = step(step(finished(step(step(step(s)))), 'pass'))
    expect(pvStrings(s).every((x) => x.status === 'online')).toBe(true)
  })
})
