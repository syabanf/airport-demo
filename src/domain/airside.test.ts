import { describe, expect, it } from 'vitest'
import { airfieldStatus, airsidePermissions, airsideWork, flightInfo, weatherNow } from './airside'
import { birdRisk, metar, milestones, predict, slotProposal, stayConflict, stays, stayWith, suggestStand, taf, turnSteps, weatherImpacts } from './airsideRules'
import { run, type Command } from './commands'
import type { Actor, DemoState } from './model'
import { seed } from './seed'
import { at, wita } from './time'

let n = 0
type Body = Command extends infer C ? (C extends { requestId: string } ? Omit<C, 'requestId'> : never) : never
const send = (s: DemoState, actor: Actor, body: Body, requestId = `air-${++n}`) => run(s, actor, { requestId, ...body } as Command)
const ok = (s: DemoState, body: Body, actor: Actor = 'airside') => {
  const r = send(s, actor, body)
  if (!r.ok) throw new Error(`${body.type}: ${r.error.message}`)
  return r.state
}
const no = (s: DemoState, body: Body, actor: Actor = 'airside') => {
  const r = send(s, actor, body)
  expect(r.ok).toBe(false)
  expect(r.state).toBe(s)
  return r.ok ? '' : r.error.message
}
const clock = (s: DemoState, time: string) => ok(s, { type: 'setClock', to: at(time) }, 'system')
const flight = (s: DemoState, id: string) => s.flights.find((f) => f.id === id)!
const slot = (s: DemoState, id: string) => s.slots.find((r) => r.id === id)!
const stay = (s: DemoState, id: string) => stayWith(s, id)!
const storm = (s = seed()) => ok(s, { type: 'simulateWeather', level: 'storm' }, 'system')

describe('seeded airside day', () => {
  it('has no stand conflict and one proposal that the rule still makes', () => {
    const s = seed()
    const all = stays(s)
    expect(all.filter((x) => stayConflict(x, all))).toEqual([])
    const trial = { ...s, standProposals: [] }
    expect(suggestStand(stay(trial, 'FLT-013'), stays(trial))).toEqual({ stand: 'Stand 3', reason: s.standProposals[0]!.reason, confidence: s.standProposals[0]!.confidence })
  })
  it('joins an arrival with the departure of the same aircraft', () => {
    const s = seed()
    expect(stay(s, 'FLT-012').arrival?.id).toBe('FLT-009')
    expect(flightInfo(flight(s, 'FLT-012')).registration).toBe(flightInfo(flight(s, 'FLT-009')).registration)
    expect(stays(s)).toHaveLength(10)
  })
  it('keeps the calm weather and the open runway other modules show', () => {
    expect(weatherNow(seed())).toEqual({ label: 'Light crosswind', detail: '29 °C, visibility 10 km', tone: 'success' })
    expect(airfieldStatus(seed())).toMatchObject({ label: 'Runway open', tone: 'success' })
  })
  it('refuses every command to a role outside its list', () => {
    for (const type of Object.keys(airsidePermissions)) expect(send(seed(), 'executive', { type } as Body)).toMatchObject({ ok: false, error: { code: 'forbidden' } })
  })
})

describe('schedule', () => {
  it('a new estimate marks a delay, tells the guests and moves the stand window', () => {
    const s = ok(seed(), { type: 'changeEstimate', flightId: 'FLT-003', time: at('14:10'), reason: 'Late crew' })
    expect(flight(s, 'FLT-003')).toMatchObject({ status: 'delayed', estimatedAt: at('14:10'), previousEstimate: at('13:30') })
    expect(stay(s, 'FLT-003').from).toBe(at('14:10'))
    expect(s.journeys.find((j) => j.flightId === 'FLT-003')?.notifications).toHaveLength(1)
  })
  it('a delay that clashes on the stand creates a proposal', () => {
    const s = ok(seed(), { type: 'saveRecord', record: 'flights', id: 'FLT-009', form: { displayNo: 'DEMO-109', direction: 'arrival', category: 'Business jet', scheduledAt: '11:30', accountId: 'ACC-006', stand: 'Stand 4' } }, 'duty')
    const late = ok(s, { type: 'changeEstimate', flightId: 'FLT-002', time: at('12:20'), reason: 'Guests late' })
    expect(late.standProposals.find((p) => p.status === 'Pending' && p.flightId === 'FLT-009')?.stand).toBe('Remote 2')
  })
  it('refuses the story flight, past times, late hours, moved flights and a departure before its own arrival', () => {
    const s = seed()
    const change = (flightId: string, time: string, reason = 'Test') => no(s, { type: 'changeEstimate', flightId, time: at(time), reason })
    expect(change('FLT-001', '10:30')).toContain('airport database')
    expect(change('FLT-003', '08:00')).toContain('has passed')
    expect(change('FLT-003', '22:30')).toContain('22:00')
    expect(change('FLT-005', '10:00')).toContain('landed')
    expect(change('FLT-003', '14:00', ' ')).toContain('reason')
    expect(change('FLT-012', '10:00')).toContain('DEMO-109')
    expect(change('FLT-009', '15:30')).toContain('DEMO-212')
  })
  it('sets the landing once, at a time that has passed', () => {
    const s = seed()
    expect(no(s, { type: 'setFlightActual', flightId: 'FLT-009', time: at('11:20') })).toContain('still to come')
    expect(no(s, { type: 'setFlightActual', flightId: 'FLT-009', time: at('09:00') })).toContain('more than an hour early')
    const landed = ok(clock(s, '11:30'), { type: 'setFlightActual', flightId: 'FLT-009', time: at('11:22') })
    expect(flight(landed, 'FLT-009')).toMatchObject({ status: 'landed', estimatedAt: at('11:22') })
    expect(milestones(landed, stay(landed, 'FLT-009'))[0]).toMatchObject({ targetAt: at('11:15'), actualAt: at('11:22') })
    expect(no(landed, { type: 'setFlightActual', flightId: 'FLT-009', time: at('11:23') })).toContain('already landed')
    expect(no(clock(s, '15:10'), { type: 'setFlightActual', flightId: 'FLT-012', time: at('15:10') })).toContain('DEMO-109')
  })
})

describe('slots', () => {
  const request = { type: 'requestSlot', accountId: 'ACC-003', size: 'Light', registration: 'pk-x55', direction: 'arrival', time: at('10:40'), groundMin: 60, pax: 3, place: 'Jakarta', purpose: 'Business', permitNo: 'LP-1' } as const

  it('proposes approve, waitlist and reject from the checks', () => {
    const s = seed()
    expect(['SLT-902', 'SLT-903', 'SLT-904', 'SLT-905'].map((id) => slotProposal(s, slot(s, id)).decision)).toEqual(['Approved', 'Waitlisted', 'Waitlisted', 'Rejected'])
    expect(wita(slotProposal(s, slot(s, 'SLT-903')).otherTime!)).toBe('19:00')
  })
  it('an approval creates one flight with a free id and a stand proposal', () => {
    const s = ok(seed(), { type: 'decideSlot', slotId: 'SLT-902', decision: 'Approved', reason: 'All checks pass' })
    expect(slot(s, 'SLT-902')).toMatchObject({ status: 'Approved', overrode: false, flightId: 'FLT-015' })
    expect(flight(s, 'FLT-015')).toMatchObject({ displayNo: 'DEMO-S902', registration: 'PK-X21' })
    expect(flight(s, 'FLT-015').stand).toBeUndefined()
    const proposal = s.standProposals.find((p) => p.flightId === 'FLT-015')!
    expect(proposal.stand).toBe('Stand 4')
    const placed = ok(s, { type: 'allocateStand', flightId: 'FLT-015', stand: 'Stand 4', reason: '' })
    expect(flight(placed, 'FLT-015').stand).toBe('Stand 4')
    expect(placed.standProposals.find((p) => p.id === proposal.id)?.status).toBe('Approved')
  })
  it('replaying an approval changes nothing', () => {
    const body = { type: 'decideSlot', slotId: 'SLT-902', decision: 'Approved', reason: 'OK' } as const
    const first = send(seed(), 'airside', body, 'same')
    expect(send(first.state, 'airside', body, 'same').state).toBe(first.state)
  })
  it('refuses an approval that fails a check, and allows it once the cause is gone', () => {
    const s = seed()
    const approve = (slotId: string) => ({ type: 'decideSlot', slotId, decision: 'Approved', reason: 'Agreed' }) as const
    expect(no(s, approve('SLT-903'))).toContain('Stand')
    expect(no(s, approve('SLT-904'))).toContain('permit')
    expect(no(s, approve('SLT-905'))).toContain('06:00 to 22:00')
    expect(no(s, approve('SLT-901'))).toContain('already approved')
    const moved = ok(s, { type: 'moveSlot', slotId: 'SLT-903', time: at('19:00') })
    expect(flight(ok(moved, approve('SLT-903')), 'FLT-015').estimatedAt).toBe(at('19:00'))
    const permit = ok(s, { type: 'setSlotPermit', slotId: 'SLT-904', permitNo: 'lp-9' })
    expect(ok(permit, approve('SLT-904')).flights).toHaveLength(15)
  })
  it('counts runway movements per ten minutes', () => {
    let s = seed()
    for (const registration of ['PK-AA1', 'PK-AA2']) {
      s = ok(s, { ...request, registration })
      s = ok(s, { type: 'decideSlot', slotId: s.slots.at(-1)!.id, decision: 'Approved', reason: 'OK' })
    }
    s = ok(s, { ...request, registration: 'PK-AA3' })
    expect(slotProposal(s, s.slots.at(-1)!)).toMatchObject({ decision: 'Waitlisted' })
    expect(no(s, { type: 'decideSlot', slotId: s.slots.at(-1)!.id, decision: 'Approved', reason: 'OK' })).toContain('2 of 2')
  })
  it('refuses an incomplete request', () => {
    const s = seed()
    expect(no(s, { ...request, registration: '?' })).toContain('registration')
    expect(no(s, { ...request, pax: 9 })).toContain('6 passengers')
    expect(no(s, { ...request, place: '' })).toContain('origin')
    expect(no(s, { ...request, time: at('08:00') })).toContain('has passed')
    expect(no(ok(s, request), request)).toContain('SLT-001')
  })
})

describe('stands', () => {
  it('refuses overlap, a small stand, the wrong type and a change without a reason', () => {
    const s = seed()
    const move = (flightId: string, stand: string, reason = 'Closer') => no(s, { type: 'allocateStand', flightId, stand, reason })
    expect(move('FLT-009', 'Stand 2')).toContain('DEMO-101 holds Stand 2')
    expect(move('FLT-011', 'Stand 4')).toContain('up to Midsize')
    expect(move('FLT-009', 'Helipad')).toContain('helipad')
    expect(move('FLT-013', 'Stand 4', '')).toContain('reason')
    expect(move('FLT-006', 'Remote 1')).toContain('departed')
  })
  it('an override moves both flights of the aircraft and closes the proposal', () => {
    const s = ok(seed(), { type: 'allocateStand', flightId: 'FLT-013', stand: 'Stand 4', reason: 'Ambulance access' })
    expect(s.standProposals[0]).toMatchObject({ status: 'Overridden', note: 'Ambulance access' })
    const late = ok(s, { type: 'changeEstimate', flightId: 'FLT-009', time: at('12:30'), reason: 'Delay' })
    const pair = ok(ok(late, { type: 'allocateStand', flightId: 'FLT-013', stand: 'Remote 1', reason: 'Back' }), { type: 'allocateStand', flightId: 'FLT-009', stand: 'Stand 4', reason: 'Closer' })
    expect([flight(pair, 'FLT-009').stand, flight(pair, 'FLT-012').stand]).toEqual(['Stand 4', 'Stand 4'])
  })
  it('a rejected proposal keeps the stand', () => {
    const s = ok(seed(), { type: 'rejectStandProposal', proposalId: 'STP-901', reason: 'Quiet stand asked for' })
    expect(flight(s, 'FLT-013').stand).toBe('Remote 1')
    expect(no(s, { type: 'rejectStandProposal', proposalId: 'STP-901', reason: 'Again' })).toContain('already rejected')
    expect(ok(s, { type: 'proposeStands' }).standProposals).toHaveLength(2)
  })
})

describe('turnaround', () => {
  it('flags the late step and confirms or corrects a camera time', () => {
    const s = seed()
    expect(turnSteps(s, stay(s, 'FLT-007')).find((x) => x.id === 'unloading')?.late).toBe(8)
    expect(ok(s, { type: 'confirmTurnStep', detectionId: 'CAM-917' }).detections.at(-1)?.status).toBe('Confirmed')
    const fixed = ok(s, { type: 'correctTurnStep', detectionId: 'CAM-917', time: at('08:52'), reason: 'Hose connected earlier' })
    expect(fixed.detections.at(-1)).toMatchObject({ at: at('08:52'), seenAt: at('08:58'), status: 'Corrected' })
    expect(no(s, { type: 'correctTurnStep', detectionId: 'CAM-917', time: at('09:40'), reason: 'Typo' })).toContain('still to come')
  })
  it('the camera sees the next step, and only where it can', () => {
    const s = seed()
    const camera = (from: DemoState, flightId: string) => no(from, { type: 'simulateApronCamera', flightId }, 'system')
    const cleaned = ok(s, { type: 'simulateApronCamera', flightId: 'FLT-002' }, 'system')
    expect(cleaned.detections.at(-1)).toMatchObject({ step: 'cleaning', status: 'Detected' })
    expect(camera(cleaned, 'FLT-002')).toContain('11:15')
    expect(camera(s, 'FLT-001')).toContain('has not landed')
    expect(camera(s, 'FLT-007')).toContain('no camera')
    const dark = s.devices.filter((d) => d.kind === 'Apron camera').reduce((x, d) => ok(x, { type: 'setDeviceStatus', deviceId: d.id, status: 'offline' }, 'system'), s)
    expect(camera(dark, 'FLT-002')).toContain('offline')
  })
  it('a step logged late moves the prediction and names the cause', () => {
    let s = clock(seed(), '11:20')
    const before = predict(s, stay(s, 'FLT-010')).at
    s = ok(s, { type: 'logTurnStep', flightId: 'FLT-010', step: 'fueling', time: at('11:05') })
    const after = predict(s, stay(s, 'FLT-010'))
    expect([wita(before), wita(after.at)]).toEqual(['12:20', '12:05'])
    expect(after.drivers[0]).toEqual({ label: 'Fueling started 20 min behind plan', minutes: 20 })
    expect(no(s, { type: 'logTurnStep', flightId: 'FLT-010', step: 'fueling', time: at('11:06') })).toContain('already logged')
  })
})

describe('runway, FOD and wildlife', () => {
  it('a finding goes from detection to verification and closes its alert', () => {
    let s = ok(seed(), { type: 'simulateFod' }, 'system')
    const { id } = s.findings.at(-1)!
    expect(airfieldStatus(s).tone).toBe('warning')
    expect(no(s, { type: 'removeFod', findingId: id, note: '' })).toContain('Dispatched')
    s = ok(s, { type: 'dispatchFod', findingId: id, officerId: 'ST-027' })
    expect(no(ok(s, { type: 'simulateFod' }, 'system'), { type: 'dispatchFod', findingId: 'FOD-002', officerId: 'ST-027' })).toContain('still on the way')
    s = ok(s, { type: 'removeFod', findingId: id, note: 'Tyre piece' })
    s = ok(s, { type: 'verifyFod', findingId: id })
    expect(s.findings.at(-1)).toMatchObject({ status: 'Verified', officerId: 'ST-027' })
    expect(s.alerts.find((a) => a.impactRefs.includes(id))?.status).toBe('Resolved')
  })
  it('a hold blocks landings and ends only when every finding is closed', () => {
    let s = ok(clock(seed(), '10:05'), { type: 'holdRunway', reason: 'Object on the centre line' })
    expect(airfieldStatus(s)).toMatchObject({ label: 'Runway on hold', tone: 'danger' })
    expect(no(s, { type: 'setFlightActual', flightId: 'FLT-001', time: at('10:05') })).toContain('on hold')
    expect(no(s, { type: 'reopenRunway', reason: 'Clear' })).toContain('FOD-902')
    s = ok(ok(s, { type: 'verifyFod', findingId: 'FOD-902' }), { type: 'reopenRunway', reason: 'Clear' })
    expect(s.runway.status).toBe('open')
    expect(s.alerts.at(-1)).toMatchObject({ title: 'Runway on hold', status: 'Resolved' })
  })
  it('an inspection logs a clear round or opens a finding on the runway', () => {
    const s = ok(seed(), { type: 'logInspection', surface: 'Wet', note: '' })
    expect(s.inspections.at(-1)).toMatchObject({ result: 'Clear', surface: 'Wet' })
    const found = ok(s, { type: 'logInspection', surface: 'Dry', note: 'Near exit', finding: { kind: 'tool', distanceM: 900, offsetM: -6 } })
    expect(found.inspections.at(-1)?.findingId).toBe(found.findings.at(-1)?.id)
    expect(no(s, { type: 'logInspection', surface: 'Dry', note: '', finding: { kind: 'tool', distanceM: 2600, offsetM: 0 } })).toContain('2000 m long')
  })
  it('a flock near the runway needs a dispersal task and raises the risk of its hour', () => {
    let s = ok(seed(), { type: 'simulateBirdStrikeRisk' }, 'system')
    const { id, risk } = s.sightings.at(-1)!
    expect(risk).toBe('High')
    expect(birdRisk(s, 'Dry season')[3]!.value).toBeGreaterThan(birdRisk(seed(), 'Dry season')[3]!.value)
    expect(no(s, { type: 'completeDispersal', sightingId: id, result: 'Gone' })).toContain('Assign')
    expect(no(s, { type: 'assignDispersal', sightingId: id, officerId: 'ST-002', method: 'Sound cannon' })).toContain('airside team')
    s = ok(s, { type: 'assignDispersal', sightingId: id, officerId: 'ST-023', method: 'Sound cannon' })
    s = ok(s, { type: 'completeDispersal', sightingId: id, result: 'Flock left' })
    expect(s.alerts.at(-1)?.status).toBe('Resolved')
  })
})

describe('weather', () => {
  it('writes the report in aviation code', () => {
    expect(metar(seed())).toBe('METAR XBEA 150100Z 14009G12KT 9999 FEW020 29/24 Q1011')
    expect(taf(seed())).toEqual(['TAF XBEA 150100Z 1501/1514 14009G12KT 9999 FEW020', 'FM150800 17019G24KT 9999 SCT018', 'FM151100 12006G09KT 9999 FEW020'])
  })
  it('checks every flight against the limit of its aircraft', () => {
    const state = (s: DemoState, id: string) => weatherImpacts(s).find((x) => x.flight.id === id)?.state
    const s = seed()
    expect(weatherImpacts(s).filter((x) => x.state !== 'ok').map((x) => x.flight.id)).toEqual(['FLT-013'])
    expect([state(storm(), 'FLT-001'), state(storm(), 'FLT-002'), state(storm(), 'FLT-003')]).toEqual(['above', 'close', 'ok'])
    const windy = ok(s, { type: 'simulateWeather', level: 'strong-wind' }, 'system')
    expect(weatherNow(windy)).toMatchObject({ label: 'Strong crosswind', tone: 'warning' })
    expect(state(windy, 'FLT-001')).toBe('close')
  })
  it('a raised impact reaches the control room once per report', () => {
    const s = ok(storm(), { type: 'decideWeatherImpact', flightId: 'FLT-001', decision: 'Raised', reason: 'Hold until the cell passes' })
    expect(s.alerts.at(-1)).toMatchObject({ severity: 'critical', impactRefs: ['FLT-001'], status: 'New' })
    expect(no(s, { type: 'decideWeatherImpact', flightId: 'FLT-001', decision: 'Dismissed', reason: 'x' })).toContain('You decided')
    expect(no(seed(), { type: 'decideWeatherImpact', flightId: 'FLT-001', decision: 'Raised', reason: 'x' })).toContain('under the limit')
    const next = ok(s, { type: 'simulateWeather', level: 'strong-wind' }, 'system')
    expect(weatherImpacts(next).find((x) => x.flight.id === 'FLT-001')?.decision).toBeUndefined()
  })
  it('two reports at the same minute keep one history point', () => {
    expect(storm(storm()).weather.history).toHaveLength(7)
  })
})

it('the work list holds each open decision, for the airside role only', () => {
  expect(airsideWork(seed(), 'airside').map((w) => w.id)).toEqual(['FOD-902', 'SLT-902', 'SLT-903', 'SLT-904', 'SLT-905', 'STP-901', 'FLT-013-wx', 'detections'])
  expect(airsideWork(seed(), 'duty')).toEqual([])
})
