import { deviceDown } from './devices'
import type { DemoState, Guest, Lounge, LoungePackageId, Reservation, Tenant } from './model'
import type { Payable } from './payments'
import { count, pick, refs, sum, type Form, type RecordType } from './recordKit'
import { addMin, at, isBefore, overlaps, wita } from './time'
import { fail, type Handlers, type Permissions, type Tx } from './tx'

export interface LoungePackage {
  id: LoungePackageId
  name: string
  minutes: number
  maxGuests: number
  perGuest: boolean
  includes: readonly string[]
}
export const PACKAGES: readonly LoungePackage[] = [
  { id: 'ACCESS', name: 'Lounge access', minutes: 180, maxGuests: 6, perGuest: true, includes: ['Reserved seat', 'Soft drinks and snacks', 'Wi-Fi and luggage storage'] },
  { id: 'SUITE', name: 'Private suite', minutes: 180, maxGuests: 6, perGuest: false, includes: ['Private room', 'Own host', 'Welcome platter'] },
  { id: 'REFRESH', name: 'Arrival refresh', minutes: 60, maxGuests: 4, perGuest: true, includes: ['Shower room', 'Towel and amenity kit', 'Hot drink'] },
]
export const packageOf = (id: LoungePackageId) => PACKAGES.find((p) => p.id === id) as LoungePackage
/** Lounge access follows the active tariff, so a busy-day price set in finance applies to the next booking. */
function packagePrice(s: DemoState, id: LoungePackageId): number {
  if (id === 'SUITE') return 4_500_000
  return id === 'REFRESH' ? 350_000 : (s.tariffs.find((t) => t.status === 'Active')?.prices['SVC-LNG'] ?? 0)
}
export const bookingAmount = (s: DemoState, id: LoungePackageId, guests: number) => packagePrice(s, id) * (packageOf(id).perGuest ? guests : 1)

export type MenuCategory = 'Food' | 'Beverage' | 'Bar' | 'Wellness' | 'Retail'
export type Station = 'Kitchen' | 'Bar' | 'Spa' | 'Desk'
export interface MenuItem {
  id: string
  name: string
  category: MenuCategory
  price: number
  station: Station
  tenantId: string
  available: boolean
}
export interface TicketItem {
  menuId: string
  name: string
  qty: number
  price: number
  note: string
}
export type TicketStatus = 'Sent' | 'Preparing' | 'Ready' | 'Served' | 'Void'
export interface PosTicket {
  id: string
  loungeId: string
  reservationId?: string
  seat: string
  items: TicketItem[]
  subtotal: number
  service: number
  tax: number
  total: number
  status: TicketStatus
  source: 'pos' | 'guest'
  createdAt: string
  receiptId?: string
  voidReason?: string
}
export type ScanVia = 'scanner' | 'typed' | 'list'
export interface ScanResult {
  id: string
  at: string
  code: string
  via: ScanVia
  accepted: boolean
  reason: string
  reservationId?: string
}
export interface LoungeState {
  menu: MenuItem[]
  tickets: PosTicket[]
  scans: ScanResult[]
}

export interface BookingInput {
  loungeId: string
  packageId: LoungePackageId
  startAt: string
  quantity: number
  guestName: string
  guestId?: string
  accountId?: string
  note?: string
  source: Reservation['source']
}
export interface OrderInput {
  menuId: string
  qty: number
  note?: string
}
export type LoungeCommand =
  | ({ type: 'bookLounge' } & BookingInput)
  | { type: 'rescheduleLounge'; reservationId: string; startAt: string; loungeId: string }
  | { type: 'cancelLounge'; reservationId: string; reason: string }
  | { type: 'scanPass'; code: string; via: ScanVia }
  | { type: 'loungeCheckOut'; reservationId: string }
  | { type: 'markNoShow'; reservationId: string }
  | { type: 'posOrder'; loungeId: string; seat: string; reservationId?: string; items: OrderInput[] }
  | { type: 'posAdvance'; ticketId: string }
  | { type: 'posVoid'; ticketId: string; reason: string }
  | { type: 'toggleMenu'; menuId: string }

export const loungePermissions: Permissions<LoungeCommand> = {
  bookLounge: ['concierge', 'guest'],
  rescheduleLounge: ['concierge', 'guest'],
  cancelLounge: ['concierge', 'guest'],
  scanPass: ['concierge'],
  loungeCheckOut: ['concierge'],
  markNoShow: ['concierge'],
  posOrder: ['concierge', 'guest'],
  posAdvance: ['concierge', 'staff'],
  posVoid: ['concierge'],
  toggleMenu: ['concierge'],
}

/** The pass code printed under the QR. Derived from the booking id, so a replay gives the same code. */
export function passCode(reservationId: string): string {
  let h = 7
  for (const ch of reservationId) h = (h * 131 + ch.charCodeAt(0)) % 1_679_616
  return `LNG-${h.toString(36).toUpperCase().padStart(4, '0')}`
}
/** What the QR holds. The scanner takes this or the bare code. */
export const passText = (r: Reservation) => `BEA-AIMS/LOUNGE/${r.code}`
const codeFrom = (text: string) => text.trim().toUpperCase().split('/').at(-1) ?? ''

// ---------------------------------------------------------------- capacity and seats

const live = (r: Reservation) => r.status === 'Reserved' || r.status === 'CheckedIn'
export const seatedIn = (s: DemoState, loungeId: string) => sum(s.reservations.filter((r) => r.loungeId === loungeId && r.status === 'CheckedIn'), (r) => r.quantity)
export const occupiedIn = (s: DemoState, lounge: Lounge) => seatedIn(s, lounge.id) + lounge.blocked

/** Seats free during a window: capacity minus seats out of use minus the busiest moment of bookings that overlap it. */
export function loungeAvailable(s: DemoState, loungeId: string, from = s.clock, to = addMin(from, 1), except?: string): number {
  const lounge = s.lounges.find((l) => l.id === loungeId)
  if (!lounge) return 0
  // A guest who stays past the window still holds the seat.
  const held = s.reservations
    .filter((r) => r.loungeId === loungeId && r.id !== except && live(r))
    .map((r) => ({ ...r, startAt: r.checkedInAt ?? r.startAt, endAt: r.status === 'CheckedIn' && !isBefore(s.clock, r.endAt) ? addMin(s.clock, 1) : r.endAt }))
    .filter((r) => overlaps(r.startAt, r.endAt, from, to))
  const peak = Math.max(0, ...[from, ...held.map((r) => r.startAt)].map((t) => sum(held.filter((r) => !isBefore(t, r.startAt) && isBefore(t, r.endAt)), (r) => r.quantity)))
  return Math.max(0, lounge.capacity - lounge.blocked - peak)
}
export const seatNames = (lounge: Lounge) => Array.from({ length: lounge.capacity }, (_, i) => `${lounge.name.at(-1)}-${String(i + 1).padStart(2, '0')}`)

export interface Seat {
  name: string
  state: 'free' | 'taken' | 'blocked'
  booking?: Reservation
}
export function seatMap(s: DemoState, lounge: Lounge): Seat[] {
  const seats = seatNames(lounge).map((name): Seat => {
    const booking = s.reservations.find((r) => r.status === 'CheckedIn' && r.seats.includes(name))
    return { name, booking, state: booking ? 'taken' : 'free' }
  })
  let blocked = lounge.blocked
  for (const seat of seats.toReversed()) {
    if (blocked > 0 && seat.state === 'free') {
      seat.state = 'blocked'
      blocked--
    }
  }
  return seats
}

/** Refuses a window that does not fit, and names the lounge that has room. */
export function requireSeats(s: DemoState, loungeId: string, quantity: number, from: string, to: string, except?: string) {
  const lounge = s.lounges.find((l) => l.id === loungeId) ?? fail('not-found', `Lounge ${loungeId} does not exist`)
  const free = loungeAvailable(s, loungeId, from, to, except)
  if (free >= quantity) return
  const alt = s.lounges.find((l) => l.id !== loungeId && loungeAvailable(s, l.id, from, to, except) >= quantity)
  fail('capacity', `${lounge.name} has ${free} seat${free === 1 ? '' : 's'} left for ${quantity} guests from ${wita(from)} to ${wita(to)}.${alt ? ` ${alt.name} has room.` : ' No lounge has room in this window.'}`)
}

// ---------------------------------------------------------------- bookings

/** One complete booking. The order, the app, the desk and the record form all build it here. */
export function newBooking(s: DemoState, id: string, b: BookingInput, more: Partial<Reservation> = {}): Reservation {
  return {
    id, code: passCode(id), loungeId: b.loungeId, packageId: b.packageId, guestName: b.guestName, guestId: b.guestId, accountId: b.accountId, quantity: b.quantity,
    startAt: b.startAt, endAt: addMin(b.startAt, packageOf(b.packageId).minutes), status: 'Reserved', source: b.source, seats: [], amount: bookingAmount(s, b.packageId, b.quantity), payment: 'Unpaid', note: b.note ?? '', ...more,
  }
}

const GUEST = 'PAX-001'
/** The guest persona only touches their own bookings. */
function own(tx: Tx, id: string): Reservation {
  const r = tx.get(tx.s.reservations, id, 'Lounge booking')
  if (tx.actor === 'guest' && r.guestId !== GUEST) fail('forbidden', 'Guests change only their own booking')
  return r
}

/** Why a pass does not open the door, or undefined when it does. */
export function passProblem(s: DemoState, r: Reservation): string | undefined {
  if (r.status === 'CheckedIn') return `This pass was already used at ${wita(r.checkedInAt ?? r.startAt)}`
  if (r.status === 'Completed') return `This visit ended at ${wita(r.checkedOutAt ?? r.endAt)}`
  if (r.status === 'Cancelled') return 'This booking was cancelled'
  if (r.status === 'NoShow') return 'This booking was closed as a no-show. Make a new booking.'
  if (isBefore(s.clock, addMin(r.startAt, -60))) return `Too early. The door opens at ${wita(addMin(r.startAt, -60))}, one hour before the booking.`
  if (!isBefore(s.clock, r.endAt)) return `The window ended at ${wita(r.endAt)}. Reschedule the booking.`
  if (r.payment === 'Unpaid') return 'This booking is not paid yet'
  const free = loungeAvailable(s, r.loungeId, s.clock, r.endAt, r.id)
  return free < r.quantity ? `Only ${free} seats are free. Move the booking to the other lounge.` : undefined
}

function checkIn(tx: Tx, r: Reservation) {
  const lounge = tx.get(tx.s.lounges, r.loungeId, 'Lounge')
  Object.assign(r, { status: 'CheckedIn', checkedInAt: tx.s.clock, seats: seatMap(tx.s, lounge).filter((x) => x.state === 'free').slice(0, r.quantity).map((x) => x.name) })
  tx.emit('LoungeCheckedIn', r.id, `${r.guestName}, ${r.quantity} guest${r.quantity === 1 ? '' : 's'}, checked in to ${lounge.name}, seats ${r.seats.join(', ')}`)
}

// ---------------------------------------------------------------- point of sale

/** Demo rates. The restaurant tax applies to the food and the service charge. */
const POS_RATES = { service: 0.05, tax: 0.1 } as const
export function ticketTotals(items: readonly Pick<TicketItem, 'qty' | 'price'>[]) {
  const subtotal = sum(items, (i) => i.qty * i.price)
  const service = Math.round(subtotal * POS_RATES.service)
  const tax = Math.round((subtotal + service) * POS_RATES.tax)
  return { subtotal, service, tax, total: subtotal + service + tax }
}
const NEXT: Partial<Record<TicketStatus, TicketStatus>> = { Sent: 'Preparing', Preparing: 'Ready', Ready: 'Served' }
export const nextTicketStep = (t: PosTicket) => NEXT[t.status]
export const unpaid = (t: PosTicket) => t.status !== 'Void' && !t.receiptId
/** Stations a ticket goes to, from its items. */
export const stationsOf = (s: DemoState, t: PosTicket) => [...new Set(t.items.map((i) => s.menu.find((m) => m.id === i.menuId)?.station ?? 'Desk'))]
/** Net sales of a tenant's items on paid tickets. */
export const tenantSales = (s: DemoState, tenant: Tenant) =>
  sum(s.tickets.filter((t) => t.receiptId), (t) => sum(t.items.filter((i) => s.menu.find((m) => m.id === i.menuId)?.tenantId === tenant.id), (i) => i.qty * i.price))

const ticketLines = (t: PosTicket) => [...t.items.map((i) => ({ label: i.name, qty: i.qty, amount: i.qty * i.price })), { label: 'Service 5%', qty: 1, amount: t.service }]
const accountOf = (s: DemoState, reservationId?: string) => s.reservations.find((r) => r.id === reservationId)?.accountId

export function ticketPayable(s: DemoState, id: string): Payable | undefined {
  const t = s.tickets.find((x) => x.id === id)
  if (!t) return undefined
  return { title: `Lounge order ${t.id}, seat ${t.seat}`, lines: ticketLines(t), tax: t.tax, total: unpaid(t) ? t.total : 0, accountId: accountOf(s, t.reservationId), settle: (_, receipt) => void (t.receiptId = receipt.id) }
}
/** Every open order of one booking on one bill. Its id is `TAB-` plus the booking id. */
export function tabPayable(s: DemoState, id: string): Payable | undefined {
  const reservationId = id.slice(4)
  const booking = s.reservations.find((r) => r.id === reservationId)
  if (!booking) return undefined
  const open = s.tickets.filter((t) => t.reservationId === reservationId && unpaid(t))
  return { title: `Lounge bill for ${booking.guestName}`, lines: open.flatMap(ticketLines), tax: sum(open, (t) => t.tax), total: sum(open, (t) => t.total), accountId: booking.accountId, settle: (_, receipt) => open.forEach((t) => (t.receiptId = receipt.id)) }
}
export function reservationPayable(s: DemoState, id: string): Payable | undefined {
  const r = s.reservations.find((x) => x.id === id)
  if (!r) return undefined
  const { name } = packageOf(r.packageId)
  return { title: `${name}, ${s.lounges.find((l) => l.id === r.loungeId)?.name}`, lines: [{ label: name, qty: packageOf(r.packageId).perGuest ? r.quantity : 1, amount: r.amount }], tax: 0, total: r.payment === 'Unpaid' ? r.amount : 0, accountId: r.accountId, settle: (_, receipt) => void (r.payment = receipt.method === 'account' ? 'Account' : 'Paid') }
}

// ---------------------------------------------------------------- commands

export const loungeHandlers: Handlers<LoungeCommand> = {
  bookLounge: (tx, c) => {
    const { s } = tx
    if (!c.guestName.trim()) fail('invalid', 'Enter the guest name')
    if (!Number.isInteger(c.quantity) || c.quantity < 1) fail('invalid', 'Book for at least one guest')
    const pack = packageOf(c.packageId)
    if (c.quantity > pack.maxGuests) fail('invalid', `${pack.name} takes up to ${pack.maxGuests} guests`)
    if (isBefore(c.startAt, s.clock)) fail('invalid', `${wita(c.startAt)} has passed. Pick a later time.`)
    if (tx.actor === 'guest' && c.guestId !== GUEST) fail('forbidden', 'Guests book for their own journey')
    requireSeats(s, c.loungeId, c.quantity, c.startAt, addMin(c.startAt, pack.minutes))
    const r = newBooking(s, tx.id('RES'), c)
    s.reservations.push(r)
    tx.emit('LoungeBooked', r.id, `${r.guestName} booked ${pack.name} for ${r.quantity} at ${wita(r.startAt)}, pass ${r.code}`, { roles: ['concierge'], title: `${r.id}: ${r.guestName}, ${wita(r.startAt)}`, to: `/passengers/lounge/bookings?id=${r.id}` })
    tx.message = `${r.id} booked. Pass ${r.code}.`
  },
  rescheduleLounge: (tx, c) => {
    const r = own(tx, c.reservationId)
    if (r.status !== 'Reserved') fail('conflict', `${r.id} cannot move any more: ${passProblem(tx.s, r)}`)
    if (isBefore(c.startAt, tx.s.clock)) fail('invalid', `${wita(c.startAt)} has passed. Pick a later time.`)
    const endAt = addMin(c.startAt, packageOf(r.packageId).minutes)
    requireSeats(tx.s, c.loungeId, r.quantity, c.startAt, endAt, r.id)
    Object.assign(r, { startAt: c.startAt, endAt, loungeId: c.loungeId })
    tx.emit('LoungeRescheduled', r.id, `${r.id} moved to ${wita(r.startAt)}, ${tx.s.lounges.find((l) => l.id === r.loungeId)?.name}`)
  },
  cancelLounge: (tx, c) => {
    const r = own(tx, c.reservationId)
    if (r.lineId) fail('conflict', `${r.id} belongs to a service order. Cancel the lounge line on the order.`)
    if (r.status !== 'Reserved') fail('conflict', `${r.id} is ${r.status}`)
    if (!c.reason.trim()) fail('invalid', 'Give a reason for the cancellation')
    r.status = 'Cancelled'
    r.note = c.reason
    tx.emit('LoungeCancelled', r.id, `${r.id} cancelled: ${c.reason}${r.payment === 'Paid' ? '. Refund goes to finance.' : ''}`, r.payment === 'Paid' ? { roles: ['financeMaker'], title: `${r.id} needs a refund`, to: '/passengers/lounge/bookings' } : undefined)
  },
  /** A refused pass is a result worth keeping, so it lands in the log and does not fail the command. */
  scanPass: (tx, c) => {
    const { s } = tx
    if (c.via === 'scanner' && deviceDown(s, 'Lounge QR scanner')) fail('conflict', 'The QR scanner is offline. Type the code or pick the guest from the list.')
    const code = codeFrom(c.code)
    if (!code) fail('invalid', 'Scan or type a pass code')
    const r = s.reservations.find((x) => x.code === code)
    const problem = r ? passProblem(s, r) : 'No booking has this code'
    if (r && !problem) checkIn(tx, r)
    s.scans.push({ id: tx.id('SCN'), at: s.clock, code, via: c.via, accepted: !problem, reason: problem ?? 'Welcome', reservationId: r?.id })
    tx.refused = Boolean(problem)
    tx.message = problem ? `${code} refused. ${problem}` : `Welcome, ${r?.guestName}`
  },
  loungeCheckOut: (tx, c) => {
    const r = own(tx, c.reservationId)
    if (r.status !== 'CheckedIn') fail('conflict', `${r.id} is ${r.status}`)
    const open = tx.s.tickets.filter((t) => t.reservationId === r.id && unpaid(t))
    if (open.length) fail('conflict', `Settle ${open.map((t) => t.id).join(', ')} before check-out`)
    Object.assign(r, { status: 'Completed', checkedOutAt: tx.s.clock })
    tx.emit('LoungeCompleted', r.id, `${r.guestName} left, seats ${r.seats.join(', ')} free`)
  },
  markNoShow: (tx, c) => {
    const r = own(tx, c.reservationId)
    if (r.status !== 'Reserved') fail('conflict', `${r.id} is ${r.status}`)
    if (isBefore(tx.s.clock, addMin(r.startAt, 30))) fail('conflict', `Wait until ${wita(addMin(r.startAt, 30))}, 30 minutes after the booked time`)
    r.status = 'NoShow'
    tx.emit('LoungeNoShow', r.id, `${r.guestName} did not arrive. ${r.quantity} seats released.`)
  },
  posOrder: (tx, c) => {
    const { s } = tx
    if (c.items.length === 0) fail('invalid', 'Add at least one item')
    const booking = c.reservationId ? own(tx, c.reservationId) : undefined
    if (tx.actor === 'guest' && !booking) fail('forbidden', 'Open your lounge pass first')
    if (booking && booking.status !== 'CheckedIn') fail('conflict', `${booking.guestName} has not checked in yet`)
    if (!c.seat) fail('invalid', 'Pick a seat')
    const items = c.items.map((i): TicketItem => {
      const m = tx.get(s.menu, i.menuId, 'Menu item')
      if (!m.available) fail('conflict', `${m.name} is sold out`)
      if (!Number.isInteger(i.qty) || i.qty < 1) fail('invalid', `Set a quantity for ${m.name}`)
      return { menuId: m.id, name: m.name, qty: i.qty, price: m.price, note: i.note ?? '' }
    })
    const t: PosTicket = { id: tx.id('POS'), loungeId: c.loungeId, reservationId: booking?.id, seat: c.seat, items, ...ticketTotals(items), status: 'Sent', source: tx.actor === 'guest' ? 'guest' : 'pos', createdAt: s.clock }
    s.tickets.push(t)
    tx.emit('LoungeOrderSent', t.id, `${t.id} for seat ${t.seat}: ${items.map((i) => `${i.qty} × ${i.name}`).join(', ')}`, t.source === 'guest' ? { roles: ['concierge'], title: `Seat ${t.seat} ordered from the app`, to: '/passengers/lounge/pos?tab=kitchen' } : undefined)
    tx.message = `${t.id} sent to ${stationsOf(s, t).join(' and ')}`
  },
  posAdvance: (tx, c) => {
    const t = tx.get(tx.s.tickets, c.ticketId, 'Ticket')
    t.status = NEXT[t.status] ?? fail('conflict', `${t.id} is ${t.status}`)
    tx.emit('LoungeOrderMoved', t.id, `${t.id} is ${t.status.toLowerCase()}`)
  },
  posVoid: (tx, c) => {
    const t = tx.get(tx.s.tickets, c.ticketId, 'Ticket')
    if (t.receiptId) fail('conflict', `${t.id} is paid. Finance handles the refund.`)
    if (t.status === 'Void') return
    if (!c.reason.trim()) fail('invalid', 'Give a reason for the void')
    Object.assign(t, { status: 'Void', voidReason: c.reason })
    tx.emit('LoungeOrderVoided', t.id, `${t.id} voided: ${c.reason}`)
  },
  toggleMenu: (tx, c) => {
    const m = tx.get(tx.s.menu, c.menuId, 'Menu item')
    m.available = !m.available
    tx.emit('MenuChanged', m.id, `${m.name} is ${m.available ? 'back on the menu' : 'sold out'}`)
  },
}

// ---------------------------------------------------------------- lists

const NONE = { value: 'none', label: 'No account' }
const optional = (id?: string) => (id && id !== NONE.value ? id : undefined)
const loungeName = (s: DemoState, id: string) => s.lounges.find((l) => l.id === id)?.name ?? id
const PAYMENT = { Order: 'On the order', Unpaid: 'Unpaid', Paid: 'Paid', Account: 'On account' } as const
const SOURCE = { order: 'Service order', app: 'Guest app', desk: 'Desk', 'walk-in': 'Walk-in' } as const
const closed = (r: Reservation) => (r.lineId ? 'A service order made this booking. Change it on the order.' : r.status === 'Reserved' ? undefined : 'The visit has started or ended. Its record stays as it was.')

const inputOf = (f: Form): BookingInput => ({ loungeId: f.loungeId!, packageId: f.packageId as LoungePackageId, startAt: at(f.startAt!), quantity: Number(f.quantity), guestName: f.guestName!, accountId: optional(f.accountId), note: f.note, source: f.source as Reservation['source'] })

export const loungeBookings: RecordType<Reservation> = {
  one: 'lounge booking', many: 'Lounge bookings', module: 'M3', owner: 'concierge',
  about: 'Every lounge booking of the day. Each one has a pass that opens the door once.',
  list: (s) => s.reservations,
  columns: [
    { label: 'Guest', of: (r) => r.guestName },
    { label: 'Lounge', of: (r, s) => loungeName(s, r.loungeId) },
    { label: 'Time', of: (r) => `${wita(r.startAt)}–${wita(r.endAt)}` },
    { label: 'Guests', of: (r) => r.quantity },
    { label: 'Package', of: (r) => packageOf(r.packageId).name },
    { label: 'Amount', of: (r) => r.amount, kind: 'money' },
    { label: 'Payment', of: (r) => PAYMENT[r.payment] },
    { label: 'Pass', of: (r) => r.code },
    { label: 'Status', of: (r) => r.status, kind: 'status' },
  ],
  status: (r) => r.status,
  group: { label: 'Source', of: (r) => SOURCE[r.source] },
  summary: (rows) => [
    { label: 'Bookings', value: rows.length, basis: 'All lounge bookings today' },
    { label: 'Still to arrive', value: count(rows, (r) => r.status === 'Reserved'), status: 'Reserved', basis: 'Reserved, pass not used yet' },
    { label: 'In the lounge', value: count(rows, (r) => r.status === 'CheckedIn'), status: 'CheckedIn', basis: 'Checked in, not left yet' },
    { label: 'No-shows', value: count(rows, (r) => r.status === 'NoShow'), status: 'NoShow', basis: 'Closed after 30 minutes without arrival' },
  ],
  fields: [
    { key: 'guestName', label: 'Guest name or alias', kind: 'text', hint: 'Use an alias. This demo holds no real names.' },
    { key: 'loungeId', label: 'Lounge', kind: 'select', options: (s) => refs(s.lounges) },
    { key: 'packageId', label: 'Package', kind: 'select', options: () => PACKAGES.map((p) => ({ value: p.id, label: p.name })) },
    { key: 'startAt', label: 'Arrival time (WITA)', kind: 'time', initial: '14:00' },
    { key: 'quantity', label: 'Guests', kind: 'number', min: 1, max: 6, initial: '2' },
    { key: 'source', label: 'Booked by', kind: 'select', options: () => [{ value: 'desk', label: 'Desk' }, { value: 'walk-in', label: 'Walk-in' }, { value: 'app', label: 'Guest app' }] },
    { key: 'accountId', label: 'Account to bill', kind: 'select', options: (s) => [NONE, ...refs(s.accounts)] },
    { key: 'note', label: 'Preference or note', kind: 'text', initial: 'No preference recorded' },
  ],
  form: (r) => ({ guestName: r.guestName, loungeId: r.loungeId, packageId: r.packageId, startAt: wita(r.startAt), quantity: String(r.quantity), source: r.source, accountId: r.accountId ?? NONE.value, note: r.note || 'No preference recorded' }),
  check: (f, s, id) => {
    const b = inputOf(f)
    const pack = packageOf(b.packageId)
    if (b.quantity > pack.maxGuests) return { quantity: `${pack.name} takes up to ${pack.maxGuests} guests` }
    if (isBefore(b.startAt, s.clock)) return { startAt: `Pick a time after ${wita(s.clock)}` }
    const free = loungeAvailable(s, b.loungeId, b.startAt, addMin(b.startAt, pack.minutes), id)
    return free < b.quantity ? { loungeId: `${loungeName(s, b.loungeId)} has ${free} seats left in this window` } : ({} as Form)
  },
  prefix: () => 'RES',
  build: (f, s, id, prev) => newBooking(s, id, inputOf(f), prev && { guestId: prev.guestId, payment: prev.payment }),
  locked: closed,
  inUse: (r) => closed(r) ?? (r.payment === 'Unpaid' ? undefined : 'The booking is paid. Cancel it on the bookings page.'),
}

const CATEGORY_STATION: Record<MenuCategory, Station> = { Food: 'Kitchen', Beverage: 'Bar', Bar: 'Bar', Wellness: 'Spa', Retail: 'Desk' }
export const MENU_CATEGORIES = Object.keys(CATEGORY_STATION) as MenuCategory[]
export const loungeMenu: RecordType<MenuItem> = {
  one: 'menu item', many: 'Lounge menu', module: 'M3', owner: 'concierge',
  about: 'What the lounge sells, who sells it and where it is prepared. A sold-out item disappears from the guest app.',
  list: (s) => s.menu,
  columns: [
    { label: 'Item', of: (m) => m.name },
    { label: 'Category', of: (m) => m.category },
    { label: 'Price', of: (m) => m.price, kind: 'money' },
    { label: 'Station', of: (m) => m.station },
    { label: 'Tenant', of: (m, s) => s.tenants.find((t) => t.id === m.tenantId)?.name ?? '–' },
    { label: 'Sold today', of: (m, s) => sum(s.tickets.filter((t) => t.status !== 'Void'), (t) => sum(t.items.filter((i) => i.menuId === m.id), (i) => i.qty)) },
    { label: 'Status', of: (m) => (m.available ? 'Available' : 'Sold out'), kind: 'status' },
  ],
  status: (m) => (m.available ? 'Available' : 'Sold out'),
  group: { label: 'Category', of: (m) => m.category },
  summary: (rows) => [
    { label: 'Items', value: rows.length, basis: 'Everything on the menu' },
    { label: 'On sale', value: count(rows, (m) => m.available), status: 'Available', basis: 'Guests can order these now' },
    { label: 'Sold out', value: count(rows, (m) => !m.available), status: 'Sold out', basis: 'Hidden in the guest app' },
    { label: 'Average price', value: rows.length ? Math.round(sum(rows, (m) => m.price) / rows.length) : 0, kind: 'money', basis: 'Sum of prices / items' },
  ],
  fields: [
    { key: 'name', label: 'Name', kind: 'text' },
    { key: 'category', label: 'Category', kind: 'select', options: pick(...MENU_CATEGORIES) },
    { key: 'price', label: 'Price', kind: 'money', min: 1000, max: 10_000_000 },
    { key: 'tenantId', label: 'Sold by', kind: 'select', options: (s) => refs(s.tenants) },
    { key: 'available', label: 'On sale', kind: 'select', options: pick('yes', 'no') },
  ],
  form: (m) => ({ name: m.name, category: m.category, price: String(m.price), tenantId: m.tenantId, available: m.available ? 'yes' : 'no' }),
  prefix: () => 'MNU',
  build: (f, _s, id) => ({ id, name: f.name!, category: f.category as MenuCategory, price: Number(f.price), station: CATEGORY_STATION[f.category as MenuCategory], tenantId: f.tenantId!, available: f.available === 'yes' }),
  inUse: (m, s) => {
    const t = s.tickets.find((x) => x.items.some((i) => i.menuId === m.id))
    return t ? `${t.id} sold it. Mark it as sold out to take it off the menu.` : undefined
  },
}

/** Guests still to arrive in the next `minutes`, soonest first. */
export const arrivals = (s: DemoState, minutes = 120) =>
  s.reservations.filter((r) => r.status === 'Reserved' && isBefore(r.startAt, addMin(s.clock, minutes))).toSorted((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))
export const preferenceOf = (s: DemoState, r: Reservation) => s.guests.find((g: Guest) => g.id === r.guestId)?.preference ?? (r.note || 'No preference recorded')
