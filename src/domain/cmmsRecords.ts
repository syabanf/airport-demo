import { isOpen, lastDone, nextDue, NO_ASSET, partStatus, planStatus, targetName, type PmPlan, type SparePart } from './cmms'
import type { DemoState } from './model'
import { count, refs, sum, users, type Option, type RecordType } from './recordKit'

const kinds = (s: DemoState): readonly Option[] => [...new Set([...s.assets.map((a) => a.type), ...s.devices.map((d) => d.kind)])].sort().map((value) => ({ value, label: value }))

export const spareParts: RecordType<SparePart> = {
  one: 'spare part', many: 'Spare parts', module: 'M6', owner: 'engineer',
  about: 'Parts in the maintenance store. Work orders take them out and deliveries put them back.',
  list: (s) => s.spareParts,
  columns: [
    { label: 'Part', of: (p) => p.name },
    { label: 'Fits', of: (p) => p.fits.join(', ') },
    { label: 'Bin', of: (p) => p.bin },
    { label: 'Stock', of: (p) => p.stock },
    { label: 'Minimum', of: (p) => p.minimum },
    { label: 'Price', of: (p) => p.price, kind: 'money' },
    { label: 'Status', of: partStatus, kind: 'status' },
  ],
  status: partStatus,
  group: { label: 'Fits', of: (p) => p.fits[0] ?? '–' },
  summary: (rows) => [
    { label: 'Parts', value: rows.length, basis: 'All parts in the store' },
    { label: 'Low stock', value: count(rows, (p) => partStatus(p) === 'LowStock'), status: 'LowStock', basis: 'Stock at or below the minimum, nothing on order' },
    { label: 'On order', value: count(rows, (p) => !!p.order), status: 'OnOrder', basis: 'A purchase order is open' },
    { label: 'Stock value', value: sum(rows, (p) => p.stock * p.price), kind: 'money', basis: 'Stock × price' },
  ],
  fields: [
    { key: 'name', label: 'Name', kind: 'text' },
    { key: 'fits', label: 'Fits', kind: 'select', options: kinds, hint: 'Asset type or device kind' },
    { key: 'bin', label: 'Bin', kind: 'text', initial: 'G-01' },
    { key: 'stock', label: 'Stock', kind: 'number', min: 0, max: 999, initial: '1' },
    { key: 'minimum', label: 'Minimum', kind: 'number', min: 0, max: 999, initial: '1' },
    { key: 'price', label: 'Price', kind: 'money', min: 1000, max: 100_000_000, initial: '500000' },
    { key: 'leadDays', label: 'Delivery time in days', kind: 'number', min: 1, max: 120, initial: '7' },
  ],
  form: (p) => ({ name: p.name, fits: p.fits[0] ?? '', bin: p.bin, stock: String(p.stock), minimum: String(p.minimum), price: String(p.price), leadDays: String(p.leadDays) }),
  prefix: () => 'PRT',
  build: (f, _s, id, prev) => ({ id, receipts: [], ...prev, name: f.name!, fits: [f.fits!, ...(prev?.fits.slice(1) ?? []).filter((x) => x !== f.fits)], bin: f.bin!, stock: Number(f.stock), minimum: Number(f.minimum), price: Number(f.price), leadDays: Number(f.leadDays) }),
  inUse: (p, s) => (p.order ? `${p.order.id} is on the way. Receive it first.` : users('those plans', s.pmPlans.filter((x) => x.partId === p.id).map((x) => x.id)) ?? ([...s.workOrders, ...s.pastJobs].some((w) => w.parts?.some((x) => x.partId === p.id)) ? 'Work orders used this part. It stays on record.' : undefined)),
}

export const pmPlans: RecordType<PmPlan> = {
  one: 'preventive plan', many: 'Preventive plans', module: 'M6', owner: 'engineer',
  about: 'Service that repeats. The next day follows from the last run and the interval.',
  list: (s) => s.pmPlans,
  columns: [
    { label: 'Service', of: (p) => p.title },
    { label: 'Asset or device', of: (p, s) => targetName(s, p) },
    { label: 'Every (days)', of: (p) => p.intervalDays },
    { label: 'Last done', of: lastDone },
    { label: 'Next due', of: nextDue },
    { label: 'Status', of: (p, s) => planStatus(s, p), kind: 'status' },
  ],
  status: (p, s) => planStatus(s, p),
  group: { label: 'Interval', of: (p) => `${p.intervalDays} days` },
  summary: (rows, s) => [
    { label: 'Plans', value: rows.length, basis: 'All preventive plans' },
    { label: 'Overdue', value: count(rows, (p) => planStatus(s, p) === 'Overdue'), status: 'Overdue', basis: 'Next due day is before today' },
    { label: 'Due today', value: count(rows, (p) => planStatus(s, p) === 'DueToday'), status: 'DueToday', basis: 'Next due day is today' },
    { label: 'Open orders', value: count(s.workOrders, (w) => !!w.planId && isOpen(w)), basis: 'Work orders opened from a plan and not closed' },
  ],
  fields: [
    { key: 'title', label: 'Service', kind: 'text' },
    { key: 'assetId', label: 'Asset', kind: 'select', options: (s) => refs(s.assets) },
    { key: 'intervalDays', label: 'Every (days)', kind: 'number', min: 1, max: 365, initial: '30' },
    { key: 'lastDone', label: 'Last done', kind: 'date', initial: '2027-07-15' },
    { key: 'estMin', label: 'Planned minutes', kind: 'number', min: 5, max: 600, initial: '60' },
  ],
  form: (p) => ({ title: p.title, assetId: p.assetId ?? NO_ASSET, intervalDays: String(p.intervalDays), lastDone: lastDone(p), estMin: String(p.estMin) }),
  prefix: () => 'PM',
  build: (f, _s, id, prev) => ({
    id, checklist: ['Isolate and tag the unit', 'Do the planned service', 'Function test passed'], ...prev,
    title: f.title!, assetId: f.assetId === NO_ASSET ? undefined : f.assetId, intervalDays: Number(f.intervalDays), estMin: Number(f.estMin),
    runs: prev && lastDone(prev) === f.lastDone ? prev.runs : [...(prev?.runs.slice(0, -1) ?? []), { due: f.lastDone!, done: f.lastDone! }],
  }),
  inUse: (p, s) => users('that work order', s.workOrders.filter((w) => w.planId === p.id).map((w) => w.id)),
}
