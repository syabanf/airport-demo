import { useState } from 'react'
import { ShoppingBag } from 'lucide-react'
import { seatNames } from '@/domain/lounge'
import { idr } from '@/lib/format'
import { cartItems, cartTotals, MenuPicker, Stepper, withQty, type Cart } from '../../business/LoungeParts'
import { PaymentDialog } from '../../business/Payment'
import { useAct, useDemo, useStore } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { EmptyState } from '../../ui/States'

export function Terminal() {
  const { state } = useDemo()
  const store = useStore()
  const { act } = useAct()
  const [bookingId, setBookingId] = useParam('booking')
  const inside = state.reservations.filter((r) => r.status === 'CheckedIn')
  const booking = inside.find((r) => r.id === bookingId)
  const [cart, setCart] = useState<Cart>({})
  const [loungeId, setLoungeId] = useState('LNG-A')
  const [picked, setPicked] = useState<string>()
  const [paying, setPaying] = useState<string>()
  const lounge = state.lounges.find((l) => l.id === (booking?.loungeId ?? loungeId))
  const seats = booking?.seats ?? (lounge ? seatNames(lounge) : [])
  const seat = picked && seats.includes(picked) ? picked : seats[0]
  const total = cartTotals(state, cart)
  const lines = Object.entries(cart)

  function send(pay: boolean) {
    if (!lounge || !seat) return
    if (!act({ type: 'posOrder', loungeId: lounge.id, seat, reservationId: booking?.id, items: cartItems(cart) }, 'Order sent')) return
    setCart({})
    if (pay) setPaying(store.get().state.tickets.at(-1)?.id)
  }
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Card>
        <CardHeader title="Menu" />
        <MenuPicker cart={cart} columns="grid-cols-2 md:grid-cols-3" onChange={setCart} />
      </Card>
      <Card className="lg:sticky lg:top-0">
        <CardHeader title="Order" />
        <div className="grid grid-cols-2 gap-2">
          <label className="col-span-2 block text-xs font-medium text-muted">
            Guest
            <Select className="mt-1.5 w-full" value={booking?.id ?? ''} options={[{ value: '', label: 'No booking, seat only' }, ...inside.map((r) => ({ value: r.id, label: `${r.guestName}, ${r.seats.join(', ')}` }))]} onChange={(e) => setBookingId(e.target.value)} />
          </label>
          <label className="block text-xs font-medium text-muted">
            Lounge
            <Select className="mt-1.5 w-full" disabled={!!booking} value={lounge?.id} options={state.lounges.map((l) => ({ value: l.id, label: l.name }))} onChange={(e) => setLoungeId(e.target.value)} />
          </label>
          <label className="block text-xs font-medium text-muted">
            Seat
            <Select className="mt-1.5 w-full" value={seat} options={seats.map((x) => ({ value: x, label: x }))} onChange={(e) => setPicked(e.target.value)} />
          </label>
        </div>
        <div className="my-4 border-t border-line" />
        {lines.length === 0 ? (
          <EmptyState title="The order is empty">Add items from the menu.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {lines.map(([id, line]) => {
              const item = state.menu.find((m) => m.id === id)!
              return (
                <li key={id} className="text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 font-medium">{item.name}</span>
                    <span className="tabular">{idr(item.price * line.qty)}</span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <Stepper label={`${item.name} in the order`} min={0} max={20} value={line.qty} onChange={(n) => setCart(withQty(cart, id, n))} />
                    <Input className="h-9 min-w-0 flex-1" aria-label={`Note for ${item.name}`} placeholder="Note" value={line.note} onChange={(e) => setCart({ ...cart, [id]: { ...line, note: e.target.value } })} />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <dl className="mt-4 space-y-1.5 border-t border-line pt-3 text-sm">
          {[
            ['Subtotal', total.subtotal],
            ['Service 5%', total.service],
            ['Restaurant tax 10%', total.tax],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between text-muted">
              <dt>{label}</dt>
              <dd className="tabular">{idr(Number(value))}</dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between pt-1 font-semibold">
            <dt>Total</dt>
            <dd className="text-2xl font-medium tabular">{idr(total.total)}</dd>
          </div>
        </dl>
        <div className="mt-4 grid gap-2">
          <Button variant="accent" disabled={lines.length === 0} onClick={() => send(true)}>
            <ShoppingBag aria-hidden className="size-4" /> Send and take payment
          </Button>
          <Button disabled={lines.length === 0} onClick={() => send(false)}>
            Send, pay later
          </Button>
        </div>
        <p className="mt-3 text-xs text-muted">Demo tax and service rates.</p>
      </Card>
      {paying && <PaymentDialog target={paying} onClose={() => setPaying(undefined)} />}
    </div>
  )
}
