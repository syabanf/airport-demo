import { describe, expect, it } from 'vitest'
import { run, type Command } from './commands'
import type { Actor, DemoState } from './model'
import { emptyForm, RECORD_TYPE_IDS, RECORD_TYPES, validate, type Form, type RecordTypeId } from './records'
import { seed } from './seed'

let seq = 0
const send = (s: DemoState, actor: Actor, body: Record<string, unknown>) => run(s, actor, { requestId: `rec-${seq++}`, ...body } as Command)
const save = (s: DemoState, record: RecordTypeId, form: Form, id?: string, actor: Actor = RECORD_TYPES[record].owner) => send(s, actor, { type: 'saveRecord', record, id, form })
const remove = (s: DemoState, record: RecordTypeId, id: string, actor: Actor = RECORD_TYPES[record].owner) => send(s, actor, { type: 'deleteRecord', record, id })

/** Fills the text fields a new record needs; selects already start on their first option. */
const NEW: Record<RecordTypeId, Form> = {
  flights: { displayNo: 'DEMO-999', scheduledAt: '15:00' },
  guests: { name: 'Guest Z' },
  staff: { name: 'Ground operator Z' },
  assets: { name: 'Spare pump', type: 'Pump' },
  workOrders: { title: 'Check the spare pump' },
  vehicles: { name: 'Van 9' },
  trips: { label: 'Extra run', destination: 'Negara', vehicleId: 'VH-006', driverId: 'ST-016' },
  parking: { plate: 'demo-777' },
  customers: { name: 'New Charter' },
  loungeBookings: { guestName: 'Guest Z', startAt: '16:00' },
  loungeMenu: { name: 'Iced latte', price: '48000' },
  tenants: { name: 'New Shop' },
  spareParts: { name: 'Spare belt' },
  pmPlans: { title: 'Monthly pump check' },
}

describe('records', () => {
  it.each(RECORD_TYPE_IDS)('%s: adds, changes and deletes a record, and audits each step', (type) => {
    const def = RECORD_TYPES[type]
    const start = seed()
    const before = def.list(start).length
    const added = save(start, type, { ...emptyForm(type, start), ...NEW[type] })
    if (!added.ok) throw new Error(added.error.message)
    expect(def.list(added.state)).toHaveLength(before + 1)
    const row = def.list(added.state).at(-1)!
    expect(new Set(def.list(added.state).map((r) => r.id)).size).toBe(before + 1)

    const key = def.fields.find((f) => f.kind === 'text')!.key
    const changed = save(added.state, type, { ...def.form(row), [key]: 'CHANGED-1' }, row.id)
    if (!changed.ok) throw new Error(changed.error.message)
    expect(def.form(def.list(changed.state).at(-1)!)[key]).toBe('CHANGED-1')

    const gone = remove(changed.state, type, row.id)
    if (!gone.ok) throw new Error(gone.error.message)
    expect(def.list(gone.state)).toHaveLength(before)
    expect(gone.state.events.slice(-3).map((e) => e.type)).toEqual(['RecordAdded', 'RecordChanged', 'RecordDeleted'])

    const again = save(gone.state, type, { ...emptyForm(type, gone.state), ...NEW[type] })
    expect(again.ok && def.list(again.state).at(-1)!.id).not.toBe(row.id)
  })

  it.each(RECORD_TYPE_IDS)('%s: every seeded record passes its own rules or is locked', (type) => {
    const s = seed()
    const def = RECORD_TYPES[type]
    for (const row of def.list(s)) if (!def.locked?.(row, s)) expect({ id: row.id, errors: validate(type, def.form(row), s, row.id) }).toEqual({ id: row.id, errors: {} })
  })

  it('saving a record without a change keeps every other field', () => {
    const s = seed()
    const gpu = s.assets[0]!
    const r = save(s, 'assets', RECORD_TYPES.assets.form(gpu), gpu.id)
    expect(r.ok && r.state.assets[0]).toEqual(gpu)
  })

  it('refuses a role that does not own the list and names the one that does', () => {
    const r = save(seed(), 'tenants', { ...emptyForm('tenants', seed()), name: 'Shop' }, undefined, 'engineer')
    expect(r).toMatchObject({ ok: false, error: { code: 'forbidden', needs: 'financeMaker' } })
    expect(remove(seed(), 'guests', 'PAX-016', 'guest')).toMatchObject({ ok: false, error: { needs: 'concierge' } })
  })

  it('refuses to delete records that others point to', () => {
    const s = seed()
    for (const [type, id] of [['flights', 'FLT-001'], ['customers', 'ACC-001'], ['guests', 'PAX-001'], ['staff', 'ST-002'], ['staff', 'ST-016'], ['assets', 'AST-GPU-002'], ['assets', 'AST-PUMP-002'], ['workOrders', 'WO-903'], ['vehicles', 'VH-004'], ['trips', 'TRP-901'], ['parking', 'PRK-903']] as const)
      expect({ id, ok: remove(s, type, id).ok }).toEqual({ id, ok: false })
  })

  it('names the field that is wrong', () => {
    const s = seed()
    const trip = { ...emptyForm('trips', s), ...NEW.trips }
    expect(validate('trips', { ...trip, vehicleId: 'VH-004', pickupAt: '11:50', dropoffAt: '12:30' }, s)).toHaveProperty('vehicleId')
    expect(validate('trips', { ...trip, driverId: 'ST-018' }, s).driverId).toContain('expired')
    expect(validate('trips', { ...trip, pickupAt: '15:00', dropoffAt: '15:30' }, s).driverId).toContain('Works')
    expect(validate('trips', { ...trip, dropoffAt: '12:00' }, s)).toHaveProperty('dropoffAt')
    expect(validate('flights', { ...emptyForm('flights', s), displayNo: 'demo-101', scheduledAt: '15:00' }, s)).toHaveProperty('displayNo')
    expect(validate('tenants', { ...emptyForm('tenants', s), name: 'Shop', sharePct: '80' }, s)).toHaveProperty('sharePct')
    expect(validate('guests', { ...emptyForm('guests', s), name: ' ' }, s)).toHaveProperty('name')
  })

  it('a parking booking moves with its bay and gives it back', () => {
    const s = seed()
    const moved = save(s, 'parking', { plate: 'DEMO-219', slotId: 'P3-30' }, 'PRK-901')
    if (!moved.ok) throw new Error(moved.error.message)
    expect(moved.state.parking.find((p) => p.id === 'P2-19')?.status).toBe('available')
    expect(moved.state.parking.find((p) => p.id === 'P3-30')).toMatchObject({ status: 'reserved', reservationId: 'PRK-901' })
    const gone = remove(moved.state, 'parking', 'PRK-901')
    expect(gone.ok && gone.state.parking.filter((p) => p.status === 'available')).toHaveLength(11)
    expect(save(s, 'parking', { plate: 'DEMO-5', slotId: 'P1-01' }).ok).toBe(false)
  })

  it('the guided flow names the real number of flights and machines', () => {
    expect([seed().flights.length, seed().assets.length]).toEqual([14, 24])
  })

  it('moving a planned time moves the estimate until the AODB sends one', () => {
    const s = seed()
    const form = { ...RECORD_TYPES.flights.form(s.flights[1]!), scheduledAt: '12:30' }
    const r = save(s, 'flights', form, 'FLT-002')
    expect(r.ok && r.state.flights[1]).toMatchObject({ estimatedAt: r.ok && r.state.flights[1]!.scheduledAt })
  })
})
