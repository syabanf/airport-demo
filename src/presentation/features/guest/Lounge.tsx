import { useState } from 'react'
import { ShoppingBag } from 'lucide-react'
import { unpaid } from '@/domain/lounge'
import type { Reservation } from '@/domain/model'
import { payable, type Receipt } from '@/domain/payments'
import { diffMin, wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { BookingFields, cartItems, cartTotals, LoungePass, MenuPicker, newDraft, TicketProgress, type Cart } from '../../business/LoungeParts'
import { ReasonDialog, Status } from '../../business/parts'
import { PaymentPanel, ReceiptDialog } from '../../business/Payment'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Input } from '../../ui/Field'
import { Meter } from '../../ui/Meter'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { PhoneCard, Screen } from '../phone'
import { GUEST, useMyJourney } from './useMyJourney'

const GUEST_METHODS = ['qris', 'card', 'account'] as const

function Book() {
  const { state, guest } = useMyJourney()
  const { act } = useAct()
  const [draft, setDraft] = useState(() => newDraft(state))
  return (
    <PhoneCard>
      <BookingFields draft={draft} onChange={setDraft} />
      <Button variant="accent" className="mt-4 w-full" onClick={() => guest && act({ type: 'bookLounge', ...draft, guestName: guest.name, guestId: GUEST, accountId: guest.accountId, note: guest.preference, source: 'app' }, 'Lounge booked')}>
        Book for {wita(draft.startAt)}
      </Button>
    </PhoneCard>
  )
}

function Move({ booking, onDone }: { booking: Reservation; onDone: () => void }) {
  const { act } = useAct()
  const [draft, setDraft] = useState({ loungeId: booking.loungeId, packageId: booking.packageId, startAt: booking.startAt, quantity: booking.quantity })
  return (
    <PhoneCard>
      <p className="mb-3 text-sm font-semibold">Move your visit</p>
      <BookingFields draft={draft} except={booking.id} onChange={(d) => setDraft({ ...draft, startAt: d.startAt, loungeId: d.loungeId })} />
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={onDone}>Keep it</Button>
        <Button variant="accent" onClick={() => act({ type: 'rescheduleLounge', reservationId: booking.id, startAt: draft.startAt, loungeId: draft.loungeId }, 'Visit moved') && onDone()}>
          Move to {wita(draft.startAt)}
        </Button>
      </div>
    </PhoneCard>
  )
}

function Pass({ booking, onReceipt }: { booking: Reservation; onReceipt: (r: Receipt) => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [view, setView] = useState<'move' | 'cancel'>()
  if (view === 'move') return <Move booking={booking} onDone={() => setView(undefined)} />
  const left = diffMin(booking.endAt, state.clock)
  return (
    <>
      <LoungePass booking={booking} />
      {booking.status === 'CheckedIn' && (
        <PhoneCard>
          <p className="mb-2 flex justify-between text-sm">
            <span className="font-semibold">Time left</span>
            <span className="tabular">{left > 0 ? `${Math.floor(left / 60)} h ${left % 60} min` : 'Your window has ended'}</span>
          </p>
          <Meter label="Time left in the lounge" value={Math.max(0, left) / diffMin(booking.endAt, booking.startAt)} tone="accent" />
        </PhoneCard>
      )}
      {booking.payment === 'Unpaid' && (
        <PhoneCard>
          <p className="mb-3 text-sm font-semibold">Pay to activate the pass</p>
          <PaymentPanel target={booking.id} methods={GUEST_METHODS} onPaid={onReceipt} />
        </PhoneCard>
      )}
      {booking.status === 'Reserved' && (
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => setView('move')}>Move</Button>
          {booking.lineId ? (
            <p className="self-center text-center text-xs text-muted">Part of your service order. The concierge cancels it.</p>
          ) : (
            <Button variant="ghost" onClick={() => setView('cancel')}>
              Cancel
            </Button>
          )}
        </div>
      )}
      <ReasonDialog open={view === 'cancel'} title="Cancel your lounge visit?" label="Reason" confirm="Cancel the visit" initial="Plans changed" onClose={() => setView(undefined)} onConfirm={(reason) => act({ type: 'cancelLounge', reservationId: booking.id, reason }, 'Visit cancelled') && setView(undefined)} />
    </>
  )
}

function OrderFood({ booking, onSent }: { booking: Reservation; onSent: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [cart, setCart] = useState<Cart>({})
  const [note, setNote] = useState('')
  const items = cartItems(cart)
  const count = items.reduce((n, i) => n + i.qty, 0)
  return (
    <>
      <MenuPicker cart={cart} columns="grid-cols-2" onChange={setCart} />
      {count > 0 && (
        <PhoneCard className="sticky bottom-24 z-10 border border-line shadow-float">
          <Input className="mb-3 h-10" aria-label="Note for the kitchen" placeholder="Allergies or wishes" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button
            variant="accent"
            className="w-full"
            onClick={() => act({ type: 'posOrder', loungeId: booking.loungeId, seat: booking.seats[0] ?? '', reservationId: booking.id, items: items.map((i) => ({ ...i, note })) }, 'Order sent to the kitchen') && onSent()}
          >
            <ShoppingBag aria-hidden className="size-4" /> Order {count}, {idr(cartTotals(state, cart).total)}
          </Button>
          <p className="mt-2 text-center text-xs text-muted">Service and tax included. Brought to seat {booking.seats[0]}.</p>
        </PhoneCard>
      )}
    </>
  )
}

function Bill({ booking, onReceipt }: { booking: Reservation; onReceipt: (r: Receipt) => void }) {
  const { state } = useDemo()
  const tickets = state.tickets.filter((t) => t.reservationId === booking.id && t.status !== 'Void').toReversed()
  if (tickets.length === 0) return <EmptyState title="No orders yet">Choose something from the menu.</EmptyState>
  return (
    <>
      {tickets.map((t) => (
        <PhoneCard key={t.id}>
          <p className="mb-2 flex items-center justify-between text-sm font-semibold">
            {t.id} <Status status={t.status} />
          </p>
          <TicketProgress status={t.status} />
          <ul className="mt-3 space-y-1 text-sm">
            {t.items.map((i) => (
              <li key={i.menuId} className="flex justify-between gap-2">
                <span>
                  {i.qty} × {i.name}
                </span>
                <span className="tabular">{idr(i.qty * i.price)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">{unpaid(t) ? 'To pay' : 'Paid'}</p>
        </PhoneCard>
      ))}
      {(payable(state, `TAB-${booking.id}`)?.total ?? 0) > 0 && (
        <PhoneCard>
          <p className="mb-3 text-sm font-semibold">Pay all open orders</p>
          <PaymentPanel target={`TAB-${booking.id}`} methods={GUEST_METHODS} onPaid={onReceipt} />
        </PhoneCard>
      )}
    </>
  )
}

const TABS = [
  { value: 'pass', label: 'Pass' },
  { value: 'order', label: 'Menu' },
  { value: 'bill', label: 'My orders' },
] as const

export function GuestLounge() {
  const { lounge } = useMyJourney()
  const [param, setTab] = useParam('tab')
  const [receipt, setReceipt] = useState<Receipt>()
  const tab = TABS.find((t) => t.value === param)?.value ?? 'pass'
  return (
    <Screen title="Lounge" kicker={lounge ? `Booking ${lounge.id}` : 'Book your visit'} back="/guest">
      {!lounge ? (
        <Book />
      ) : (
        <>
          <Tabs label="Lounge" options={TABS} value={tab} onChange={setTab} />
          {tab === 'pass' && <Pass booking={lounge} onReceipt={setReceipt} />}
          {tab === 'order' &&
            (lounge.status === 'CheckedIn' ? (
              <OrderFood booking={lounge} onSent={() => setTab('bill')} />
            ) : (
              <EmptyState title="Order once you are seated" action={<Button size="sm" onClick={() => setTab('pass')}>Show my pass</Button>}>
                The host scans your pass at the door. Then the menu opens for your seat.
              </EmptyState>
            ))}
          {tab === 'bill' && <Bill booking={lounge} onReceipt={setReceipt} />}
        </>
      )}
      {receipt && <ReceiptDialog receipt={receipt} onClose={() => setReceipt(undefined)} />}
    </Screen>
  )
}
