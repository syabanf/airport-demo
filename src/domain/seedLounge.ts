import { newBooking, ticketTotals, type LoungeState, type MenuCategory, type MenuItem, type PosTicket, type Station, type TicketStatus } from './lounge'
import type { DemoState, LoungePackageId, Reservation } from './model'
import type { PayMethod, Receipt } from './payments'
import { at } from './time'

const item = (n: number, name: string, category: MenuCategory, price: number, station: Station, tenantId: string, available = true): MenuItem => ({ id: `MNU-${String(n).padStart(3, '0')}`, name, category, price, station, tenantId, available })
const MENU: readonly MenuItem[] = [
  item(1, 'Nasi campur Bali', 'Food', 95_000, 'Kitchen', 'TEN-002'),
  item(2, 'Club sandwich', 'Food', 85_000, 'Kitchen', 'TEN-002'),
  item(3, 'Grilled mahi-mahi', 'Food', 165_000, 'Kitchen', 'TEN-002'),
  item(4, 'Vegetable soup', 'Food', 65_000, 'Kitchen', 'TEN-002'),
  item(5, 'Tropical fruit plate', 'Food', 70_000, 'Kitchen', 'TEN-002'),
  item(6, 'Cheese board', 'Food', 180_000, 'Kitchen', 'TEN-002', false),
  item(7, 'Kintamani coffee', 'Beverage', 45_000, 'Bar', 'TEN-002'),
  item(8, 'Cappuccino', 'Beverage', 50_000, 'Bar', 'TEN-002'),
  item(9, 'Jasmine tea', 'Beverage', 35_000, 'Bar', 'TEN-002'),
  item(10, 'Young coconut', 'Beverage', 40_000, 'Bar', 'TEN-002'),
  item(11, 'Still water', 'Beverage', 25_000, 'Bar', 'TEN-002'),
  item(12, 'Ginger mocktail', 'Bar', 75_000, 'Bar', 'TEN-002'),
  item(13, 'Non-alcoholic sparkling', 'Bar', 110_000, 'Bar', 'TEN-002'),
  item(14, 'Neck and shoulder massage', 'Wellness', 250_000, 'Spa', 'TEN-004'),
  item(15, 'Foot massage', 'Wellness', 220_000, 'Spa', 'TEN-004'),
  item(16, 'Balinese silver pendant', 'Retail', 850_000, 'Desk', 'TEN-001'),
  item(17, 'Coffee gift box', 'Retail', 275_000, 'Desk', 'TEN-001'),
  item(18, 'Travel adapter', 'Retail', 190_000, 'Desk', 'TEN-001'),
]

type More = Partial<Reservation>
const booking = (s: DemoState, n: number, guestName: string, loungeId: string, packageId: LoungePackageId, time: string, quantity: number, source: Reservation['source'], more: More) =>
  newBooking(s, `RES-${n}`, { guestName, loungeId, packageId, startAt: at(time), quantity, source }, more)
const bookings = (s: DemoState): Reservation[] => [
  booking(s, 901, 'Guest E', 'LNG-A', 'ACCESS', '08:00', 2, 'app', { guestId: 'PAX-005', accountId: 'ACC-003', status: 'CheckedIn', checkedInAt: at('08:05'), seats: ['A-01', 'A-02'], payment: 'Paid' }),
  booking(s, 902, 'Guest G', 'LNG-A', 'ACCESS', '08:15', 2, 'desk', { guestId: 'PAX-007', accountId: 'ACC-005', status: 'CheckedIn', checkedInAt: at('08:20'), seats: ['A-03', 'A-04'], payment: 'Account' }),
  booking(s, 903, 'Guest F', 'LNG-B', 'SUITE', '08:30', 3, 'app', { guestId: 'PAX-006', accountId: 'ACC-003', status: 'CheckedIn', checkedInAt: at('08:30'), seats: ['B-01', 'B-02', 'B-03'], payment: 'Paid' }),
  booking(s, 904, 'Guest O', 'LNG-A', 'REFRESH', '09:15', 2, 'desk', { guestId: 'PAX-015', accountId: 'ACC-009' }),
  booking(s, 905, 'Guest H', 'LNG-A', 'ACCESS', '11:15', 3, 'app', { guestId: 'PAX-008', accountId: 'ACC-006', payment: 'Paid' }),
  booking(s, 906, 'Guest C', 'LNG-A', 'ACCESS', '13:30', 1, 'app', { guestId: 'PAX-003', accountId: 'ACC-002', payment: 'Account' }),
  booking(s, 907, 'Guest K', 'LNG-B', 'SUITE', '14:20', 3, 'desk', { guestId: 'PAX-011', accountId: 'ACC-007', payment: 'Paid', note: 'Gluten-free snacks in the suite' }),
  booking(s, 908, 'Guest P', 'LNG-B', 'ACCESS', '07:30', 1, 'app', { guestId: 'PAX-016', accountId: 'ACC-010', status: 'NoShow', payment: 'Paid' }),
  booking(s, 909, 'Guest D', 'LNG-A', 'REFRESH', '06:50', 1, 'walk-in', { guestId: 'PAX-004', status: 'Completed', checkedInAt: at('06:50'), checkedOutAt: at('07:40'), seats: ['A-01'], payment: 'Paid' }),
  booking(s, 910, 'Guest J', 'LNG-B', 'ACCESS', '10:00', 2, 'app', { guestId: 'PAX-010', accountId: 'ACC-006', status: 'Cancelled', payment: 'Unpaid', note: 'Flight changed to the next day' }),
]

type Sale = [n: number, time: string, loungeId: string, reservationId: string, seat: string, items: [menu: number, qty: number][], status: TicketStatus, method?: PayMethod, source?: PosTicket['source']]
const SALES: readonly Sale[] = [
  [901, '06:58', 'LNG-A', 'RES-909', 'A-01', [[7, 1], [5, 1]], 'Served', 'qris'],
  [902, '07:20', 'LNG-A', 'RES-909', 'A-01', [[17, 1]], 'Served', 'card'],
  [903, '08:12', 'LNG-A', 'RES-901', 'A-01', [[1, 2], [10, 2]], 'Served', 'qris', 'guest'],
  [904, '08:25', 'LNG-A', 'RES-902', 'A-03', [[2, 1], [8, 2]], 'Served', 'cash'],
  [905, '08:36', 'LNG-B', 'RES-903', 'B-01', [[3, 2], [13, 1], [11, 3]], 'Served', 'card'],
  [906, '08:40', 'LNG-B', 'RES-903', 'B-02', [[14, 1]], 'Served', 'qris'],
  [907, '08:50', 'LNG-A', 'RES-901', 'A-02', [[8, 1], [4, 1]], 'Ready', undefined, 'guest'],
  [908, '08:57', 'LNG-B', 'RES-903', 'B-03', [[12, 2], [5, 1]], 'Sent', undefined, 'guest'],
]
const menu = (n: number) => MENU[n - 1]!
const tickets = SALES.map(([n, time, loungeId, reservationId, seat, lines, status, method, source = 'pos']): PosTicket => {
  const items = lines.map(([m, qty]) => ({ menuId: menu(m).id, name: menu(m).name, qty, price: menu(m).price, note: '' }))
  return { id: `POS-${n}`, loungeId, reservationId, seat, items, ...ticketTotals(items), status, source, createdAt: at(time), receiptId: method && `RCP-${n}` }
})
/** Receipts of the tickets sold before 09:00. */
const MORNING_RECEIPTS: readonly Receipt[] = SALES.flatMap(([n, , , , , , , method], i) => {
  const t = tickets[i]!
  return method ? [{ id: `RCP-${n}`, target: t.id, title: `Lounge order ${t.id}, seat ${t.seat}`, lines: [...t.items.map((x) => ({ label: x.name, qty: x.qty, amount: x.qty * x.price })), { label: 'Service 5%', qty: 1, amount: t.service }], tax: t.tax, amount: t.total, method, reference: `${method.toUpperCase()}-${n}`, at: t.createdAt, by: 'concierge' as const }] : []
})

export const seedLounge = (): LoungeState => ({ menu: MENU.map((m) => ({ ...m })), tickets: structuredClone(tickets), scans: [] })
/** The bookings price themselves from the tariff, so they need the rest of the seed first. */
export const withBookings = (s: DemoState): DemoState => ({ ...s, reservations: bookings(s), receipts: [...structuredClone(MORNING_RECEIPTS), ...s.receipts] })
