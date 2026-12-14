import { describe, expect, it } from 'vitest'
import { run, type Command } from './commands'
import { ALERT_RULES, controlWork, crewFor, ladder, ruleOf, standardPlan, suggestPlaybook } from './control'
import { PLAYBOOKS } from './catalogue'
import type { Actor, Alert, DemoState } from './model'
import { seed } from './seed'
import { openFlights, whatIf, type WhatIfInput } from './simulate'
import { addMin, at } from './time'

let n = 0
type Body = Command extends infer C ? (C extends { requestId: string } ? Omit<C, 'requestId'> : never) : never
const ok = (s: DemoState, actor: Actor, body: Body, requestId = `c${++n}`) => {
  const r = run(s, actor, { requestId, ...body } as Command)
  if (!r.ok) throw new Error(`${body.type}: ${r.error.message}`)
  return r.state
}
const no = (s: DemoState, actor: Actor, body: Body) => {
  const r = run(s, actor, { requestId: `c${++n}`, ...body } as Command)
  expect(r.state).toBe(s)
  return r.ok ? '' : r.error.message
}
const REPORT = { type: 'reportIncident', playbookId: 'PB-WX', title: 'Storm over the apron', detail: 'Gusts at stand 2', location: 'Apron', severity: 'warning', refs: ['FLT-001'] } as const
const report = (s = seed()) => ok(s, 'airside', { ...REPORT, refs: [...REPORT.refs] })
const incident = (s: DemoState) => s.incidents.at(-1)!
/** Reports, verifies and closes the last incident. */
function closed(s = report()) {
  const { id, actions } = incident(s)
  for (const a of actions) {
    s = ok(s, a.owner, { type: 'reportIncidentAction', incidentId: id, actionId: a.id, text: 'Done on site' })
    s = ok(s, 'duty', { type: 'verifyAction', incidentId: id, actionId: a.id })
  }
  return ok(s, 'duty', { type: 'closeIncident', incidentId: id, reason: 'Wind dropped' })
}

describe('incidents without an alert', () => {
  it('opens INC-GEN with the playbook and a named person per action', () => {
    const inc = incident(report())
    expect(inc.id).toBe('INC-GEN-001')
    expect(inc).toMatchObject({ location: 'Apron', reportedBy: 'airside', alertIds: [], impactRefs: ['FLT-001'] })
    expect(inc.actions).toHaveLength(PLAYBOOKS['PB-WX']!.actions.length)
    expect(inc.actions.every((a) => a.staffId)).toBe(true)
  })

  it('refuses a report without a title, a place or a known playbook', () => {
    expect(no(seed(), 'airside', { ...REPORT, refs: [], title: ' ' })).toContain('what happened')
    expect(no(seed(), 'airside', { ...REPORT, refs: [], location: '' })).toContain('where')
    expect(no(seed(), 'airside', { ...REPORT, refs: [], playbookId: 'PB-X' })).toContain('PB-X')
  })

  it('does not open a second incident when the request is sent again', () => {
    const once = ok(seed(), 'duty', { ...REPORT, refs: [] }, 'again')
    expect(ok(once, 'duty', { ...REPORT, refs: [] }, 'again')).toBe(once)
  })

  it('moves an action only to a person who can act for the owner', () => {
    const s = report()
    const { id, actions } = incident(s)
    const action = actions[0]!
    const outsider = s.staff.find((x) => !crewFor(s, action.owner).includes(x))!
    expect(no(s, 'duty', { type: 'assignIncidentAction', incidentId: id, actionId: action.id, staffId: outsider.id })).toContain('cannot act')
    const next = crewFor(s, action.owner).at(-1)!
    expect(incident(ok(s, 'duty', { type: 'assignIncidentAction', incidentId: id, actionId: action.id, staffId: next.id })).actions[0]?.staffId).toBe(next.id)
  })

  it('lets only the owner or the duty manager report an action, once', () => {
    const s = report()
    const body = { type: 'reportIncidentAction', incidentId: incident(s).id, actionId: 'ACT-1', text: 'Told the crew' } as const
    expect(no(s, 'engineer', body)).toContain('belongs to')
    const done = ok(s, incident(s).actions[0]!.owner, body)
    expect(no(done, 'duty', body)).toContain('already')
  })

  it('logs and escalates while the incident is open', () => {
    let s = report()
    const { id } = incident(s)
    s = ok(s, 'concierge', { type: 'addIncidentLog', incidentId: id, text: 'Guests moved inside' })
    expect(incident(s).chronology.at(-1)).toMatchObject({ actor: 'concierge', text: 'Guests moved inside' })
    expect(no(s, 'concierge', { type: 'addIncidentLog', incidentId: id, text: '' })).toContain('log entry')
    s = ok(s, 'duty', { type: 'escalateIncident', incidentId: id, reason: 'Two flights wait' })
    expect(incident(s)).toMatchObject({ severity: 'critical', escalatedAt: s.clock })
    expect(no(s, 'duty', { type: 'escalateIncident', incidentId: id, reason: 'Again' })).toContain('already')
    expect(no(closed(), 'duty', { type: 'addIncidentLog', incidentId: id, text: 'Late note' })).toContain('closed')
  })

  it('takes the report after the response and puts it on the duty list until then', () => {
    const open = report()
    const review = { type: 'saveIncidentReview', incidentId: incident(open).id, cause: 'Sea breeze front', lessons: 'Tie down earlier', followUps: [{ text: 'Buy wheel chocks', staffId: 'ST-005' }, { text: ' ', staffId: 'ST-005' }] } as const
    const body = { ...review, followUps: [...review.followUps] }
    expect(no(open, 'duty', body)).toContain('Verify every action')
    const s = closed(open)
    expect(controlWork(s, 'duty')).toHaveLength(1)
    expect(no(s, 'duty', { ...body, lessons: '' })).toContain('lesson')
    const saved = ok(s, 'duty', body)
    expect(incident(saved).review).toMatchObject({ cause: 'Sea breeze front', followUps: [{ text: 'Buy wheel chocks' }] })
    expect(controlWork(saved, 'duty')).toEqual([])
  })
})

describe('alerts', () => {
  const alert: Alert = { ...seed().alerts[0]!, severity: 'critical', status: 'New', raisedAt: at('09:00') }
  it('moves an unanswered alert up, faster when it is critical', () => {
    expect(ladder(alert, at('09:02'))).toMatchObject({ level: 0, next: { who: 'Duty lead', minutes: 3 } })
    expect(ladder(alert, at('09:05'))).toMatchObject({ level: 1, next: { who: 'Airport GM', minutes: 5 } })
    expect(ladder(alert, at('09:30'))).toEqual({ level: 2, holder: 'Airport GM', next: undefined })
    expect(ladder({ ...alert, severity: 'warning' }, at('09:05'))).toMatchObject({ level: 0, next: { minutes: 5 } })
    expect(ladder({ ...alert, status: 'Acknowledged' }, at('09:30'))).toBeUndefined()
  })

  it('suggests the playbook of the record behind the alert and names its rule', () => {
    const off = ok(seed(), 'system', { type: 'setDeviceStatus', deviceId: 'DEV-012', status: 'offline' }).alerts.at(-1)!
    expect(suggestPlaybook(off)).toBe('PB-DEV')
    expect(ruleOf(off)).toBe('device')
    expect(seed().alerts.map(ruleOf)).toEqual(['weather'])
    expect(new Set(ALERT_RULES.map((r) => r.id)).size).toBe(ALERT_RULES.length)
  })
})

describe('standard plan', () => {
  it('gives every flight steps around its time', () => {
    for (const f of seed().flights) expect(standardPlan(f).every((p) => p.startAt < p.endAt)).toBe(true)
  })
})

describe('what-if scenarios', () => {
  const s = seed()
  const base: WhatIfInput = { kind: 'delay', flightId: openFlights(s)[0]!.id, assetId: 'AST-GPU-001', startAt: at('10:00'), durationMin: 60, delayMin: 45, extraFlights: 4 }
  const kpi = (i: WhatIfInput, label: string) => whatIf(s, i).kpis.find((k) => k.label.startsWith(label))!

  it('moves one late flight and everything that hangs on it', () => {
    const r = whatIf(s, base)
    expect(r.affected[0]).toMatchObject({ id: base.flightId, to: addMin(openFlights(s)[0]!.estimatedAt, 45) })
    expect(kpi(base, 'Minutes of delay')).toMatchObject({ after: kpi(base, 'Minutes of delay').before + 45 })
  })

  it('spaces flights after a runway closure', () => {
    const r = whatIf(s, { ...base, kind: 'runway' })
    const times = r.affected.filter((a) => a.id?.startsWith('FLT-')).map((a) => a.to!)
    expect(times.length).toBeGreaterThan(0)
    expect(times[0]).toBe(at('11:00'))
    expect(new Set(times).size).toBe(times.length)
  })

  it('loses a machine when equipment fails and runs short when many flights come', () => {
    const failed = { ...base, kind: 'equipment' } as const
    expect(kpi(failed, 'Assets in service').after).toBe(kpi(failed, 'Assets in service').before - 1)
    const surge = whatIf(s, { ...base, kind: 'surge', extraFlights: 8 })
    expect(surge.short).toBe(true)
    expect(surge.risks.every((x) => x.to.startsWith('/'))).toBe(true)
  })

  it('saves, refuses a second one with that name, and deletes', () => {
    const one = ok(s, 'duty', { type: 'saveScenario', name: 'Late jet', input: base })
    expect(one.scenarios[0]).toMatchObject({ id: 'SIM-001', name: 'Late jet', result: { title: whatIf(s, base).title } })
    expect(no(one, 'duty', { type: 'saveScenario', name: 'late jet ', input: base })).toContain('exists')
    expect(no(one, 'duty', { type: 'saveScenario', name: '', input: base })).toContain('name')
    expect(no(s, 'duty', { type: 'saveScenario', name: 'Bad', input: { ...base, delayMin: 0 } })).toContain('delay')
    expect(no(s, 'duty', { type: 'saveScenario', name: 'Bad', input: { ...base, kind: 'surge', startAt: at('06:00') } })).toContain('after')
    expect(ok(one, 'duty', { type: 'deleteScenario', scenarioId: 'SIM-001' }).scenarios).toEqual([])
  })

  it('sends a proposal to the duty manager once and moves nothing', () => {
    const sent = ok(s, 'supervisor', { type: 'sendScenario', input: base, note: 'Please check' })
    const alert = sent.alerts.at(-1)!
    expect(alert).toMatchObject({ origin: 'simulation', status: 'New' })
    expect(alert.detail).toContain('Please check')
    expect(sent.events.find((e) => e.id === alert.sourceEventId)?.type).toBe('ScenarioSent')
    expect(sent.flights).toEqual(s.flights)
    expect(no(sent, 'supervisor', { type: 'sendScenario', input: base, note: '' })).toContain(alert.id)
  })
})
