import { CHECKLIST, item, MAX_QTY, TASK_TEMPLATES } from './catalogue'
import { newBooking, packageOf, requireSeats } from './lounge'
import type { LineStatus, ServiceCode, ServiceLine, ServiceOrder } from './model'
import { addMin, isBefore, wita } from './time'
import { fail, type Tx } from './tx'
import { idr } from '@/lib/format'

/** The story journey keeps the task numbers of the templates. Every other order counts on after them. */
const STORY_JOURNEY = 'JRN-001'

/** The next number nobody uses. Seeded records already hold the first ones. */
export function nextId(tx: Tx, prefix: string, used: readonly { id: string }[]): string {
  let id = tx.id(prefix)
  while (used.some((x) => x.id === id)) id = tx.id(prefix)
  return id
}

export function checkQty(code: ServiceCode, qty: number) {
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY[code]) fail('invalid', `${item(code).name} takes ${MAX_QTY[code] === 1 ? 'one per order' : `1 to ${MAX_QTY[code]} per order`}`)
}

/** Confirms lines and creates what each one needs once: seats, a bay, a trip and the tasks. */
export function deliver(tx: Tx, order: ServiceOrder, lines: readonly ServiceLine[], loungeId = 'LNG-A') {
  const { s } = tx
  const journey = tx.get(s.journeys, order.journeyId, 'Journey')
  const eta = tx.get(s.flights, journey.flightId, 'Flight').estimatedAt
  const lounge = lines.find((l) => l.serviceCode === 'SVC-LNG')
  const valet = lines.find((l) => l.serviceCode === 'SVC-VLT')
  const transfer = lines.find((l) => l.serviceCode === 'SVC-TRP')
  if (lounge) requireSeats(s, loungeId, lounge.qty, eta, addMin(eta, packageOf('ACCESS').minutes))
  const slot = valet ? (s.parking.find((p) => p.status === 'available') ?? fail('capacity', 'Parking is full. Offer a later slot or the waitlist.')) : undefined
  for (const l of lines) l.status = 'Confirmed'
  if (lounge) {
    const guest = tx.get(s.guests, journey.guestIds[0] ?? '', 'Guest')
    s.reservations.push(newBooking(s, tx.id('RES'), { loungeId, packageId: 'ACCESS', startAt: eta, quantity: lounge.qty, guestName: guest.name, guestId: guest.id, accountId: order.accountId, source: 'order' }, { lineId: lounge.id, payment: 'Order', amount: lounge.qty * lounge.unitPrice }))
  }
  if (valet && slot) {
    const id = tx.id('PRK')
    s.parkingReservations.push({ id, lineId: valet.id, slotId: slot.id, plate: `DEMO-${journey.id.slice(4)}`, status: 'Reserved' })
    slot.status = 'reserved'
    slot.reservationId = id
  }
  let tripId: string | undefined
  if (transfer) {
    tripId = tx.id('TRP')
    s.trips.push({ id: tripId, lineId: transfer.id, journeyId: journey.id, label: `${journey.id} hotel transfer`, vehicleId: 'VH-001', driverId: 'ST-004', pickupAt: addMin(eta, 20), dropoffAt: addMin(eta, 50), status: 'Confirmed', destination: 'Partner hotel, Medewi (demo)', version: 1 })
  }
  for (const tpl of TASK_TEMPLATES) {
    const line = lines.find((l) => l.serviceCode === tpl.code)
    if (!line) continue
    const own = journey.id === STORY_JOURNEY && !s.tasks.some((t) => t.id === tpl.id)
    s.tasks.push({
      id: own ? tpl.id : nextId(tx, 'TSK', [...TASK_TEMPLATES, ...s.tasks]),
      lineId: line.id,
      name: tpl.name,
      startAt: addMin(eta, tpl.startOffset),
      endAt: addMin(eta, tpl.endOffset),
      status: 'Unassigned',
      requiredSkill: tpl.skill,
      assetType: tpl.assetType,
      checklist: CHECKLIST.map((label) => ({ label, done: false })),
      mirrorsTripId: tpl.code === 'SVC-TRP' ? tripId : undefined,
    })
  }
}

const GONE: readonly LineStatus[] = ['Cancelled', 'Rejected', 'Failed']
/** Lines that still count for the order. */
export const liveLine = (l: ServiceLine) => !GONE.includes(l.status)
const OPEN: readonly LineStatus[] = ['Confirmed', 'Scheduled']
export const orderTotal = (lines: readonly ServiceLine[]) => lines.filter(liveLine).reduce((t, l) => t + l.qty * l.unitPrice, 0)

export interface Amendment {
  orderId: string
  code: ServiceCode
  qty: number
  reason: string
  loungeId?: string
}
/** Changes one service of a confirmed order before it starts: a new quantity, or a service that was not on the order. */
export function amendOrder(tx: Tx, c: Amendment) {
  const { s } = tx
  const order = tx.get(s.orders, c.orderId, 'Order')
  const journey = tx.get(s.journeys, order.journeyId, 'Journey')
  const flight = tx.get(s.flights, journey.flightId, 'Flight')
  const { name, short, ownerRole } = item(c.code)
  if (!order.confirmedAt) fail('conflict', `${order.id} is still a quotation. Update the quotation on ${journey.id}.`)
  if (!c.reason.trim()) fail('invalid', 'Give a reason for the amendment')
  checkQty(c.code, c.qty)
  const line = s.lines.find((l) => l.orderId === order.id && l.serviceCode === c.code && liveLine(l))
  if (line && !OPEN.includes(line.status)) fail('conflict', `Work on ${line.id} ${short} has started. It cannot change any more.`)
  const opens = s.tasks.find((t) => t.lineId === line?.id)?.startAt ?? addMin(flight.estimatedAt, TASK_TEMPLATES.find((t) => t.code === c.code)?.startOffset ?? 0)
  if (!isBefore(s.clock, opens)) fail('conflict', `${short} for ${flight.displayNo} was due to start at ${wita(opens)}. Send a guest request instead.`)

  let change: string
  if (line) {
    if (line.qty === c.qty) fail('invalid', `${short} is already set to ${c.qty}`)
    const booking = s.reservations.find((r) => r.lineId === line.id && r.status !== 'Cancelled')
    if (booking) {
      if (booking.status !== 'Reserved') fail('conflict', `${booking.id} is in use. Book the extra guests at the lounge desk.`)
      requireSeats(s, booking.loungeId, c.qty, booking.startAt, booking.endAt, booking.id)
      Object.assign(booking, { quantity: c.qty, amount: c.qty * line.unitPrice })
    }
    change = `${name} changed from ${line.qty} to ${c.qty}`
    line.qty = c.qty
  } else {
    const tariff = s.tariffs.find((t) => t.status === 'Active') ?? fail('invalid', 'No active tariff version')
    const added: ServiceLine = { id: tx.id('LINE'), orderId: order.id, serviceCode: c.code, qty: c.qty, unitPrice: tariff.prices[c.code], tariffVersionId: tariff.id, status: 'Quoted', ownerRole }
    s.lines.push(added)
    deliver(tx, order, [added], c.loungeId)
    change = `${name} × ${c.qty} added`
  }
  journey.notifications.push({ at: s.clock, text: `${change} on your order.` })
  tx.emit('ServiceOrderAmended', order.id, `${order.id} amended: ${change}. Reason: ${c.reason.trim()}`, { roles: ['supervisor', 'dispatcher', 'duty'], title: `${order.id}: ${change}`, to: `/orders/${order.id}` }, journey.id)
  tx.message = `${change}. New total ${idr(orderTotal(s.lines.filter((l) => l.orderId === order.id)))}.`
}
