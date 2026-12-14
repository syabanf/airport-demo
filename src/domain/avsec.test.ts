import { describe, expect, it } from 'vitest'
import { avsecWork, securityStatus } from './avsec'
import { activeEmergency, onDuty, passStatus } from './avsecModel'
import { run, type Command } from './commands'
import type { Actor, DemoState } from './model'
import { seed } from './seed'
import { addMin, at } from './time'

let n = 0
type Body = Command extends infer C ? (C extends { requestId: string } ? Omit<C, 'requestId'> : never) : never
const ok = (s: DemoState, body: Body, actor: Actor = 'avsec') => {
  const r = run(s, actor, { requestId: `sec-${++n}`, ...body } as Command)
  if (!r.ok) throw new Error(`${body.type}: ${r.error.message}`)
  return r.state
}
const no = (s: DemoState, body: Body, actor: Actor = 'avsec') => {
  const r = run(s, actor, { requestId: `sec-${++n}`, ...body } as Command)
  expect(r.state).toBe(s)
  return r.ok ? 'accepted' : r.error.message
}
const OFFICER = 'ST-025'
const RISK = { likelihood: 3, severity: 4 }

describe('seed', () => {
  it('starts calm', () => {
    const s = seed()
    expect(securityStatus(s)).toMatchObject({ label: 'Normal', tone: 'success' })
    expect(avsecWork(s, 'avsec').some((w) => w.urgent)).toBe(false)
    expect(avsecWork(s, 'duty')).toEqual([])
    expect(s.alerts.filter((a) => a.status === 'New')).toEqual([])
  })
  it('points every record at a device, person, zone or door that exists', () => {
    const s = seed()
    const ids = new Set([...s.devices, ...s.staff, ...s.perimeterZones, ...s.accessDoors, ...s.screeningLanes].map((x) => x.id))
    const refs = [...s.cameraDetections.flatMap((d) => [d.deviceId, d.task?.officerId]), ...s.perimeterZones.map((z) => z.deviceId), ...s.perimeterAlarms.flatMap((a) => [a.zoneId, a.officerId]), ...s.accessDoors.map((d) => d.deviceId), ...s.securityPasses.map((p) => p.staffId), ...s.accessReads.flatMap((r) => [r.staffId, r.doorId]), ...s.screeningLanes.map((l) => l.deviceId), ...s.screenedBags.map((b) => b.laneId), ...s.hazards.flatMap((h) => [h.ownerId, ...h.actions.map((a) => a.ownerId)])]
    expect(refs.filter((r) => r && !ids.has(r))).toEqual([])
    const kindOf = (id: string) => s.devices.find((d) => d.id === id)?.kind
    expect(new Set(s.perimeterZones.map((z) => kindOf(z.deviceId)))).toEqual(new Set(['Fence sensor']))
    expect(new Set(s.accessDoors.map((d) => kindOf(d.deviceId)))).toEqual(new Set(['Access reader']))
    expect(new Set(s.screeningLanes.map((l) => kindOf(l.deviceId)))).toEqual(new Set(['X-ray unit']))
    expect(new Set(s.cameraDetections.map((d) => kindOf(d.deviceId)))).toEqual(new Set(['CCTV camera']))
  })
})

describe('video surveillance', () => {
  const detected = () => ok(seed(), { type: 'simulateDetection', kind: 'Intrusion' }, 'system')

  it('runs from detection to incident to close', () => {
    let s = detected()
    expect(s.cameraDetections.at(-1)).toMatchObject({ id: 'DET-001', deviceId: 'DEV-023', status: 'New' })
    expect(securityStatus(s).tone).toBe('danger')
    s = ok(s, { type: 'confirmDetection', detectionId: 'DET-001', officerId: OFFICER, reason: 'Person seen inside the fence' })
    expect(s.cameraDetections.at(-1)?.task).toMatchObject({ officerId: OFFICER, dueAt: addMin(s.clock, 5) })
    s = ok(s, { type: 'raiseSecurityAlert', refId: 'DET-001' })
    const alert = s.alerts.at(-1)!
    expect(alert).toMatchObject({ severity: 'critical', status: 'New', impactRefs: ['DET-001', 'DEV-023'] })
    expect(no(s, { type: 'raiseSecurityAlert', refId: 'DET-001' })).toContain(alert.id)
    s = ok(s, { type: 'startResponse', detectionId: 'DET-001' })
    s = ok(s, { type: 'closeDetection', detectionId: 'DET-001', finding: 'Fisherman, escorted out' })
    expect(s.cameraDetections.at(-1)?.status).toBe('Closed')
    expect(s.alerts.at(-1)?.status).toBe('Resolved')
  })

  it('leaves an alert alone once the duty manager opened an incident', () => {
    let s = ok(detected(), { type: 'confirmDetection', detectionId: 'DET-001', officerId: OFFICER, reason: 'Seen' })
    s = ok(s, { type: 'raiseSecurityAlert', refId: 'DET-001' })
    const alertId = s.alerts.at(-1)!.id
    s = ok(s, { type: 'acknowledgeAlert', alertId }, 'duty')
    s = ok(s, { type: 'createIncident', alertId, playbookId: 'PB-SEC' }, 'duty')
    s = ok(s, { type: 'startResponse', detectionId: 'DET-001' })
    s = ok(s, { type: 'closeDetection', detectionId: 'DET-001', finding: 'Escorted out' })
    expect(s.alerts.at(-1)?.status).toBe('Assigned')
  })

  it('refuses steps out of order, empty reasons and off-shift officers', () => {
    const s = detected()
    const confirm = { type: 'confirmDetection', detectionId: 'DET-001', officerId: OFFICER, reason: 'Seen' } as const
    expect(no(s, { ...confirm, reason: ' ' })).toContain('Say what you see')
    expect(no(s, { ...confirm, officerId: 'ST-026' })).toContain('not on a security shift')
    expect(no(s, { type: 'dismissDetection', detectionId: 'DET-001', reason: '' })).toContain('reason')
    expect(no(s, { type: 'startResponse', detectionId: 'DET-001' })).toContain('Confirm')
    expect(no(s, { type: 'raiseSecurityAlert', refId: 'DET-001' })).toContain('Confirm')
    expect(no(s, { type: 'closeDetection', detectionId: 'DET-001', finding: 'x' })).toContain('Send the officer')
    expect(no(s, { type: 'raiseSecurityAlert', refId: 'DET-404' })).toContain('does not exist')
    expect(no(s, confirm, 'duty')).toContain('Security supervisor')
    const gone = ok(s, { type: 'dismissDetection', detectionId: 'DET-001', reason: 'Bird' })
    expect(no(gone, confirm)).toContain('dismissed')
  })

  it('moves to another camera when the usual one is offline, and stops without any', () => {
    let s = ok(seed(), { type: 'setDeviceStatus', deviceId: 'DEV-023', status: 'offline' }, 'system')
    expect(ok(s, { type: 'simulateDetection', kind: 'Intrusion' }, 'system').cameraDetections.at(-1)?.deviceId).toBe('DEV-020')
    for (const deviceId of ['DEV-020', 'DEV-021', 'DEV-022']) s = ok(s, { type: 'setDeviceStatus', deviceId, status: 'offline' }, 'system')
    expect(no(s, { type: 'simulateDetection', kind: 'Intrusion' }, 'system')).toContain('No camera')
  })

  it('a replayed request adds nothing', () => {
    const command = { requestId: 'same', type: 'simulateDetection', kind: 'Loitering' } as Command
    const first = run(seed(), 'system', command)
    expect(run(first.state, 'system', command).state).toBe(first.state)
  })
})

describe('perimeter', () => {
  const alarmed = (cause: 'Person' | 'Wave') => ok(seed(), { type: 'simulatePerimeterAlarm', cause }, 'system')

  it('sends a patrol to a person at the fence and logs each step', () => {
    let s = alarmed('Person')
    expect(no(s, { type: 'closePerimeterAlarm', alarmId: 'PIA-001', cause: 'Person', finding: 'x' })).toContain('patrol')
    expect(no(s, { type: 'arrivePatrol', alarmId: 'PIA-001' })).toContain('Send a patrol')
    s = ok(s, { type: 'dispatchPatrol', alarmId: 'PIA-001', officerId: OFFICER })
    expect(no(s, { type: 'closePerimeterAlarm', alarmId: 'PIA-001', cause: 'Person', finding: 'x' })).toContain('arrival')
    s = ok(s, { type: 'raiseSecurityAlert', refId: 'PIA-001' })
    s = ok(s, { type: 'arrivePatrol', alarmId: 'PIA-001' })
    expect(no(s, { type: 'closePerimeterAlarm', alarmId: 'PIA-001', cause: 'Animal', finding: ' ' })).toContain('Write down')
    s = ok(s, { type: 'closePerimeterAlarm', alarmId: 'PIA-001', cause: 'Animal', finding: 'A goat' })
    expect(s.perimeterAlarms.at(-1)).toMatchObject({ status: 'Closed', cause: 'Person', confirmedCause: 'Animal' })
    expect(s.patrolLog.filter((p) => p.alarmId === 'PIA-001')).toHaveLength(3)
    expect(s.alerts.at(-1)?.status).toBe('Resolved')
  })

  it('closes a wave from the desk', () => {
    const s = ok(alarmed('Wave'), { type: 'closePerimeterAlarm', alarmId: 'PIA-001', cause: 'Wave', finding: 'High tide' })
    expect(s.perimeterAlarms.at(-1)?.status).toBe('Closed')
    expect(no(s, { type: 'closePerimeterAlarm', alarmId: 'PIA-001', cause: 'Wave', finding: 'again' })).toContain('already closed')
  })

  it('a disarmed zone stays silent and the device page counts it', () => {
    expect(no(seed(), { type: 'setZoneArmed', zoneId: 'B2', armed: false, reason: '' })).toContain('reason')
    const s = ok(seed(), { type: 'setZoneArmed', zoneId: 'B2', armed: false, reason: 'Beach steps repair' })
    expect(s.devices.find((d) => d.id === 'DEV-025')?.metrics.find((m) => m.label === 'Zones armed')?.value).toBe(3)
    expect(no(s, { type: 'simulatePerimeterAlarm', zoneId: 'B2' }, 'system')).toContain('cannot report')
    expect(no(s, { type: 'setZoneArmed', zoneId: 'B2', armed: false, reason: 'again' })).toContain('already disarmed')
    const alarm = alarmed('Person')
    expect(no(alarm, { type: 'setZoneArmed', zoneId: alarm.perimeterAlarms.at(-1)!.zoneId, armed: false, reason: 'x' })).toContain('Close PIA-001')
  })

  it('logs a routine round', () => {
    const s = ok(seed(), { type: 'logPatrol', zoneId: 'W1', officerId: OFFICER, finding: 'Fence in order' })
    expect(s.patrolLog.at(-1)).toMatchObject({ zoneId: 'W1', text: 'Routine round: Fence in order' })
    expect(no(s, { type: 'logPatrol', zoneId: 'W1', officerId: 'ST-002', finding: 'x' })).toContain('not on a security shift')
  })
})

describe('access', () => {
  const swipe = (s: DemoState, staffId: string, doorId: string, faceMatches = true) => ok(s, { type: 'readBadge', staffId, doorId, via: 'reader', faceMatches }).accessReads.at(-1)!

  it('opens for a valid pass and sends every problem to the officer', () => {
    const s = seed()
    expect(swipe(s, 'ST-002', 'DOOR-1')).toMatchObject({ status: 'Granted' })
    expect(swipe(s, 'ST-002', 'DOOR-4').reason).toContain('not on PAS-902')
    expect(swipe(s, 'ST-017', 'DOOR-1').reason).toContain('has no pass')
    expect(swipe(s, 'ST-010', 'DOOR-1').reason).toContain('expired')
    expect(swipe(s, 'ST-014', 'DOOR-1').reason).toContain('suspended')
    expect(swipe(s, 'ST-002', 'DOOR-1', false)).toMatchObject({ status: 'Pending', faceScore: 43 })
  })

  it('lets the officer decide an exception once, with a reason', () => {
    let s = seed()
    expect(no(s, { type: 'decideAccess', readId: 'RD-910', grant: true, reason: '' })).toContain('reason')
    s = ok(s, { type: 'decideAccess', readId: 'RD-910', grant: true, reason: 'Collects guest bags with the concierge' })
    expect(s.accessReads.find((r) => r.id === 'RD-910')?.status).toBe('GrantedOnce')
    expect(no(s, { type: 'decideAccess', readId: 'RD-910', grant: false, reason: 'x' })).toContain('already decided')
    s = ok(s, { type: 'readBadge', staffId: 'ST-014', doorId: 'DOOR-1', via: 'reader', faceMatches: true })
    expect(no(s, { type: 'decideAccess', readId: s.accessReads.at(-1)!.id, grant: true, reason: 'x' })).toContain('suspended')
  })

  it('falls back to a manual check when the reader is offline', () => {
    const s = ok(seed(), { type: 'setDeviceStatus', deviceId: 'DEV-026', status: 'offline' }, 'system')
    const body = { type: 'readBadge', staffId: 'ST-002', doorId: 'DOOR-1', faceMatches: true } as const
    expect(no(s, { ...body, via: 'reader' })).toContain('by hand')
    expect(no(s, { ...body, via: 'manual' }, 'system')).toContain('officer')
    const read = ok(s, { ...body, via: 'manual' }).accessReads.at(-1)
    expect(read).toMatchObject({ status: 'Granted', via: 'manual' })
    expect(read?.faceScore).toBeUndefined()
  })

  it('issues, changes, suspends and renews passes within the staff certificate', () => {
    let s = seed()
    const issue = { type: 'issuePass' as const, areas: ['Apron' as const], months: 12 }
    expect(no(s, { ...issue, staffId: 'ST-002' })).toContain('already holds PAS-902')
    expect(no(s, { ...issue, staffId: 'ST-017', areas: [] })).toContain('area')
    s = ok(s, { ...issue, staffId: 'ST-017' })
    expect(s.securityPasses.at(-1)).toMatchObject({ id: 'PAS-001', validUntil: '2028-01-31' })
    expect(swipe(s, 'ST-017', 'DOOR-1').status).toBe('Granted')
    s = ok(s, { type: 'changePassAreas', passId: 'PAS-001', areas: ['Baggage hall'] })
    expect(swipe(s, 'ST-017', 'DOOR-1').status).toBe('Pending')
    s = ok(s, { type: 'setPassSuspended', passId: 'PAS-001', suspended: true, reason: 'Lost' })
    expect(passStatus(s.securityPasses.at(-1)!, s.clock)).toBe('Suspended')
    expect(no(s, { type: 'renewPass', passId: 'PAS-001', months: 12 })).toContain('suspended')
    s = ok(s, { type: 'setPassSuspended', passId: 'PAS-001', suspended: false, reason: 'Found' })
    expect(no(s, { type: 'setPassSuspended', passId: 'PAS-001', suspended: false, reason: 'x' })).toContain('not suspended')
    expect(no(s, { type: 'renewPass', passId: 'PAS-908', months: 12 })).toContain('certificate')
    expect(no(s, { type: 'renewPass', passId: 'PAS-902', months: 3 })).toContain('already runs')
    expect(ok(s, { type: 'renewPass', passId: 'PAS-914', months: 3 }).securityPasses.find((p) => p.id === 'PAS-914')?.validUntil).toBe('2027-10-15')
  })

  it('unlocks a door only with a reason', () => {
    expect(no(seed(), { type: 'setDoorLock', doorId: 'DOOR-1', locked: false, reason: '' })).toContain('reason')
    const s = ok(seed(), { type: 'setDoorLock', doorId: 'DOOR-1', locked: false, reason: 'Cargo move' })
    expect(ok(s, { type: 'setDoorLock', doorId: 'DOOR-1', locked: true, reason: '' }).accessDoors[0]).toMatchObject({ locked: true })
  })

  it('keeps a staff record while its pass exists', () => {
    expect(no(seed(), { type: 'deleteRecord', record: 'staff', id: 'ST-014' }, 'supervisor')).toContain('PAS-911')
  })
})

describe('screening', () => {
  const lane = (s: DemoState, id: string) => s.screeningLanes.find((l) => l.id === id)!

  it('takes a marked bag through the manual check and records the item', () => {
    let s = ok(seed(), { type: 'simulateBag', laneId: 'LANE-1' }, 'system')
    const bag = s.screenedBags.at(-1)!
    expect(bag.items.find((i) => i.flag)?.flag?.category).toBe('Sharp object')
    const { queue, checks, screened } = lane(s, 'LANE-1')
    expect(no(s, { type: 'decideBag', bagId: bag.id, decision: 'clear', reason: '' })).toContain('Say why')
    expect(no(s, { type: 'recordBagCheck', bagId: bag.id, note: 'x' })).toContain('manual check first')
    s = ok(s, { type: 'decideBag', bagId: bag.id, decision: 'check', reason: '' })
    expect(no(s, { type: 'recordBagCheck', bagId: bag.id, note: 'Found', seized: { item: '', category: 'Sharp object', action: 'Kept by security' } })).toContain('Name the item')
    s = ok(s, { type: 'recordBagCheck', bagId: bag.id, note: 'Found', seized: { item: 'Scissors', category: 'Sharp object', action: 'Kept by security' } })
    expect(s.screenedBags.at(-1)).toMatchObject({ status: 'Seized', seized: { item: 'Scissors' } })
    expect(lane(s, 'LANE-1')).toMatchObject({ queue: queue - 1, checks: checks + 1, screened: screened + 1, falseAlarms: 3 })
  })

  it('counts a marked bag without a find as a false alarm', () => {
    const s = ok(seed(), { type: 'decideBag', bagId: 'BAG-904', decision: 'clear', reason: 'Empty bottle' })
    expect(lane(s, 'LANE-2').falseAlarms).toBe(3)
    expect(lane(ok(s, { type: 'decideBag', bagId: 'BAG-903', decision: 'clear', reason: '' }), 'LANE-1').falseAlarms).toBe(3)
  })

  it('closes a lane only when no bag waits and another lane is open', () => {
    let s = seed()
    expect(no(s, { type: 'setLaneOpen', laneId: 'LANE-1', open: false })).toContain('Decide BAG-903')
    s = ok(s, { type: 'decideBag', bagId: 'BAG-903', decision: 'clear', reason: '' })
    s = ok(s, { type: 'setLaneOpen', laneId: 'LANE-1', open: false })
    expect([lane(s, 'LANE-1').queue, lane(s, 'LANE-2').queue]).toEqual([0, 7])
    s = ok(s, { type: 'decideBag', bagId: 'BAG-904', decision: 'clear', reason: 'Empty bottle' })
    expect(no(s, { type: 'setLaneOpen', laneId: 'LANE-2', open: false })).toContain('only open lane')
    expect(no(s, { type: 'simulateBag', laneId: 'LANE-1' }, 'system')).toContain('open lane')
    s = ok(s, { type: 'setDeviceStatus', deviceId: 'DEV-028', status: 'offline' }, 'system')
    expect(no(s, { type: 'setLaneOpen', laneId: 'LANE-1', open: true })).toContain('offline')
  })
})

describe('emergency', () => {
  it('a drill stays inside security, a real activation alerts the control room', () => {
    const drill = ok(seed(), { type: 'activateEmergency', planId: 'fire', mode: 'Drill', location: 'Terminal' })
    expect(drill.alerts).toHaveLength(seed().alerts.length)
    expect(activeEmergency(drill)?.notices.every((x) => x.text.startsWith('DRILL'))).toBe(true)
    expect(no(drill, { type: 'activateEmergency', planId: 'bomb', mode: 'Real', location: 'Hall' })).toContain('still active')
    const real = ok(seed(), { type: 'activateEmergency', planId: 'tsunami', mode: 'Real', location: 'Whole airport' })
    expect(real.alerts.at(-1)).toMatchObject({ severity: 'critical', impactRefs: ['EMG-001'] })
    expect(securityStatus(real).label).toBe('Emergency')
  })

  it('runs the checklist, units and headcount, then stands down with a reason', () => {
    let s = seed()
    expect(no(s, { type: 'moveRescueUnit', unitId: 'RU-1' })).toContain('No plan is active')
    s = ok(s, { type: 'activateEmergency', planId: 'fire', mode: 'Real', location: 'Terminal' })
    const emergencyId = 'EMG-001'
    s = ok(s, { type: 'completeEmergencyStep', emergencyId, index: 0 })
    expect(no(s, { type: 'completeEmergencyStep', emergencyId, index: 0 })).toContain('already done')
    s = ok(ok(s, { type: 'moveRescueUnit', unitId: 'RU-1' }), { type: 'moveRescueUnit', unitId: 'RU-1' })
    expect(s.rescueUnits[0]?.status).toBe('OnScene')
    s = ok(s, { type: 'sendEmergencyNotice', emergencyId, to: 'All staff', text: 'Keep the road free' })
    expect(no(s, { type: 'standDown', emergencyId, reason: 'Safe' })).toContain('AP-1')
    expect(no(s, { type: 'setHeadcount', emergencyId, pointId: 'AP-1', counted: -1 })).toContain('whole number')
    for (const { pointId, expected } of activeEmergency(s)!.headcount) s = ok(s, { type: 'setHeadcount', emergencyId, pointId, counted: expected })
    expect(no(s, { type: 'standDown', emergencyId, reason: ' ' })).toContain('Say why')
    s = ok(s, { type: 'standDown', emergencyId, reason: 'Fire out' })
    expect(s.rescueUnits.every((u) => u.status === 'Ready')).toBe(true)
    expect(s.alerts.at(-1)?.status).toBe('Resolved')
    expect(no(s, { type: 'completeEmergencyStep', emergencyId, index: 1 })).toContain('ended')
  })
})

describe('safety reports', () => {
  const report = { type: 'reportHazard', title: 'Oil on the service road', detail: '', category: 'Vehicles', location: 'Service road', risk: RISK, anonymous: false } as const

  it('keeps an anonymous reporter out of the report and the audit log', () => {
    const named = ok(seed(), report, 'staff')
    expect(named.hazards.at(-1)?.reporter).toBe('Ground staff')
    const hidden = ok(seed(), { ...report, anonymous: true }, 'staff')
    expect(hidden.hazards.at(-1)?.reporter).toBe('Anonymous')
    expect(hidden.events.at(-1)?.actor).toBe('system')
    expect(no(seed(), report, 'guest')).toContain('role')
    expect(no(seed(), { ...report, title: '' })).toContain('hazard')
    expect(no(seed(), { ...report, risk: { likelihood: 6, severity: 1 } })).toContain('1 to 5')
  })

  it('needs an owner, finished actions, evidence and a lower residual risk', () => {
    const hazardId = 'HZD-001'
    let s = ok(seed(), report)
    const action = { type: 'addHazardAction', hazardId, label: 'Clean the road', ownerId: 'ST-006', dueAt: addMin(at('09:00'), 60) } as const
    const close = { type: 'closeHazard', hazardId, residual: { likelihood: 1, severity: 4 }, evidence: 'Road dry, photo taken' } as const
    expect(no(s, action)).toContain('risk owner')
    expect(no(s, close)).toContain('at least one action')
    s = ok(s, { type: 'assignHazard', hazardId, ownerId: 'ST-006', risk: RISK })
    expect(no(s, { ...action, dueAt: at('08:00') })).toContain('passed')
    s = ok(s, action)
    expect(no(s, close)).toContain('still open')
    const late = ok(s, { type: 'setClock', to: at('10:30') }, 'system')
    expect(avsecWork(late, 'avsec').find((w) => w.id === 'HZD-001-A1')?.urgent).toBe(true)
    s = ok(s, { type: 'completeHazardAction', hazardId, actionId: 'A1' })
    expect(no(s, { ...close, evidence: '' })).toContain('evidence')
    expect(no(s, { ...close, residual: { likelihood: 4, severity: 4 } })).toContain('still high')
    expect(no(s, { ...close, residual: { likelihood: 4, severity: 3.5 } })).toContain('1 to 5')
    const small = ok(s, { type: 'assignHazard', hazardId, ownerId: 'ST-006', risk: { likelihood: 1, severity: 2 } })
    expect(no(small, { ...close, residual: { likelihood: 2, severity: 2 } })).toContain('above the first score')
    s = ok(s, close)
    expect(no(s, action)).toContain('closed')
  })
})

it('finds the officers whose shift covers the clock', () => {
  expect(onDuty(seed(), 'avsec').map((x) => x.id)).toEqual(['ST-024', 'ST-025'])
})
