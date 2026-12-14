import { describe, expect, it } from 'vitest'
import { run, type Command } from './commands'
import { deviceDown, devicesWork, FALLBACK, MODULE_IDS, outOfLimits, uptimeStrip } from './devices'
import type { Actor, DemoState } from './model'
import { seed } from './seed'
import { at } from './time'

let n = 0
type Body = Command extends infer C ? (C extends { requestId: string } ? Omit<C, 'requestId'> : never) : never
const ok = (s: DemoState, actor: Actor, body: Body, requestId = `d${++n}`) => {
  const r = run(s, actor, { requestId, ...body } as Command)
  if (!r.ok) throw new Error(`${body.type}: ${r.error.message}`)
  return r.state
}
const no = (s: DemoState, actor: Actor, body: Body) => {
  const r = run(s, actor, { requestId: `d${++n}`, ...body } as Command)
  expect(r.state).toBe(s)
  return r.ok ? '' : r.error.message
}
const device = (s: DemoState, id: string) => s.devices.find((d) => d.id === id)!
const SCANNER = 'DEV-012'
const PRINTER = 'DEV-016'
const PAY_STATION_2 = 'DEV-052'

describe('devices', () => {
  it('covers every module, and every kind has a fallback', () => {
    const s = seed()
    expect(s.devices).toHaveLength(58)
    for (const m of MODULE_IDS) expect(s.devices.some((d) => d.module === m)).toBe(true)
    expect(s.devices.filter((d) => !FALLBACK[d.kind])).toEqual([])
  })

  it('raises an alert with the fallback when a device goes offline, and settles it when it returns', () => {
    const off = ok(seed(), 'system', { type: 'setDeviceStatus', deviceId: SCANNER, status: 'offline' })
    const alert = off.alerts.at(-1)!
    expect(alert).toMatchObject({ status: 'New', severity: 'warning' })
    expect(alert.impactRefs).toEqual([SCANNER])
    expect(alert.detail).toContain('Type the pass code')
    const back = ok(off, 'engineer', { type: 'restartDevice', deviceId: SCANNER })
    expect(device(back, SCANNER).status).toBe('online')
    expect(back.alerts.find((a) => a.id === alert.id)?.status).toBe('Resolved')
  })

  it('stays silent for a muted device', () => {
    const muted = ok(seed(), 'engineer', { type: 'muteDevice', deviceId: SCANNER })
    const off = ok(muted, 'system', { type: 'setDeviceStatus', deviceId: SCANNER, status: 'offline' })
    expect(off.alerts).toHaveLength(muted.alerts.length)
  })

  it('reports a ping without changing the status', () => {
    const r = run(seed(), 'engineer', { requestId: 'ping', type: 'pingDevice', deviceId: PAY_STATION_2 })
    expect(r.ok && r.message).toContain('does not answer')
    expect(device(r.state, PAY_STATION_2).status).toBe('offline')
  })

  it('keeps a worn device degraded after a restart and repairs it with maintenance', () => {
    let s = ok(seed(), 'engineer', { type: 'restartDevice', deviceId: PRINTER })
    expect(device(s, PRINTER).status).toBe('degraded')
    s = ok(s, 'engineer', { type: 'setDeviceMaintenance', deviceId: PRINTER, on: true, reason: 'Load new paper' })
    expect(no(s, 'engineer', { type: 'restartDevice', deviceId: PRINTER })).toContain('under maintenance')
    expect(no(s, 'engineer', { type: 'setDeviceMaintenance', deviceId: PRINTER, on: true, reason: 'Again' })).toContain('already')
    s = ok(s, 'engineer', { type: 'setDeviceMaintenance', deviceId: PRINTER, on: false, reason: '' })
    expect(device(s, PRINTER).status).toBe('online')
    expect(device(s, PRINTER).metrics.some(outOfLimits)).toBe(false)
  })

  it('pushes a reading past its limit when a device degrades, for every device with a limit', () => {
    for (const d of seed().devices.filter((x) => x.status === 'online' && x.metrics.some((m) => m.max || m.min))) {
      const bad = ok(seed(), 'system', { type: 'setDeviceStatus', deviceId: d.id, status: 'degraded' })
      expect(device(bad, d.id).metrics.some(outOfLimits), d.name).toBe(true)
      const good = ok(bad, 'system', { type: 'setDeviceStatus', deviceId: d.id, status: 'online' })
      expect(device(good, d.id).metrics.some(outOfLimits), d.name).toBe(false)
    }
  })

  it('refuses maintenance without a reason, ending what never started, and other roles', () => {
    const s = seed()
    expect(no(s, 'engineer', { type: 'setDeviceMaintenance', deviceId: SCANNER, on: true, reason: ' ' })).toContain('reason')
    expect(no(s, 'engineer', { type: 'setDeviceMaintenance', deviceId: SCANNER, on: false, reason: '' })).toContain('not under maintenance')
    expect(no(s, 'concierge', { type: 'restartDevice', deviceId: SCANNER })).not.toBe('')
    expect(no(s, 'engineer', { type: 'restartDevice', deviceId: 'DEV-999' })).not.toBe('')
  })

  it('does not apply the same request twice', () => {
    const once = ok(seed(), 'system', { type: 'setDeviceStatus', deviceId: SCANNER, status: 'offline' }, 'same')
    expect(ok(once, 'system', { type: 'setDeviceStatus', deviceId: SCANNER, status: 'offline' }, 'same')).toBe(once)
  })

  it('draws 24 hours in half-hour cells and shows the outage at the end', () => {
    const cells = uptimeStrip(device(seed(), PAY_STATION_2), at('09:00'))
    expect(cells).toHaveLength(48)
    expect(cells.at(-1)?.status).toBe('offline')
    expect(cells.at(-3)?.status).toBe('online')
  })

  it('lists offline devices for the engineer, urgent only when the whole kind is down', () => {
    const s = seed()
    expect(devicesWork(s, 'engineer')).toMatchObject([{ id: PAY_STATION_2, urgent: false }])
    expect(devicesWork(s, 'duty')).toEqual([])
    const both = ok(s, 'system', { type: 'setDeviceStatus', deviceId: 'DEV-051', status: 'offline' })
    expect(deviceDown(both, 'Pay station')).toBe(true)
    expect(devicesWork(both, 'engineer').every((w) => w.urgent)).toBe(true)
  })
})
