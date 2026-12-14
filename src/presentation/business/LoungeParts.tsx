import { useState } from 'react'
import { Clock, Minus, Plus, Search } from 'lucide-react'
import { bookingAmount, loungeAvailable, MENU_CATEGORIES, packageOf, PACKAGES, passProblem, passText, ticketTotals, type MenuCategory, type OrderInput, type TicketStatus } from '@/domain/lounge'
import type { DemoState, LoungePackageId, Reservation } from '@/domain/model'
import { addMin, at, isBefore, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { useDemo } from '../hooks/demo'
import { Button } from '../ui/Button'
import { Input } from '../ui/Field'
import { QrCode } from '../ui/QrCode'
import { Status } from './parts'

// ---------------------------------------------------------------- booking

export interface BookingDraft {
  loungeId: string
  packageId: LoungePackageId
  startAt: string
  quantity: number
}
const LAST_SLOT = '21:00'

/** Now, then every half hour until the last booking time. */
function slots(clock: string): string[] {
  const minutes = Number(wita(clock).slice(3))
  const out = [clock]
  for (let t = addMin(clock, 30 - (minutes % 30)); !isBefore(at(LAST_SLOT), t); t = addMin(t, 30)) out.push(t)
  return out
}
export const newDraft = (s: DemoState): BookingDraft => ({ loungeId: s.lounges[0]?.id ?? 'LNG-A', packageId: 'ACCESS', startAt: s.clock, quantity: 2 })

export function Stepper({ value, min = 1, max, label, onChange }: { value: number; min?: number; max: number; label: string; onChange: (n: number) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-raised p-1">
      <Button variant="ghost" size="icon-sm" aria-label={`Fewer: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus aria-hidden className="size-3.5" />
      </Button>
      <span aria-live="polite" className="w-6 text-center text-sm font-semibold tabular">
        {value}
      </span>
      <Button variant="ghost" size="icon-sm" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus aria-hidden className="size-3.5" />
      </Button>
    </div>
  )
}

const choice = (on: boolean) => cn('cursor-pointer rounded-panel border p-3 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-45', on ? 'border-accent bg-accent-soft' : 'border-line-strong bg-raised hover:bg-control')

/** Lounge, package, guests and time. A time slot shows the seats left and closes when the group does not fit. */
export function BookingFields({ draft, except, onChange }: { draft: BookingDraft; except?: string; onChange: (d: BookingDraft) => void }) {
  const { state } = useDemo()
  const pack = packageOf(draft.packageId)
  const set = (change: Partial<BookingDraft>) => onChange({ ...draft, ...change })
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-muted">Package</legend>
        <div className="space-y-2">
          {PACKAGES.map((p) => (
            <button key={p.id} type="button" aria-pressed={draft.packageId === p.id} onClick={() => set({ packageId: p.id, quantity: Math.min(draft.quantity, p.maxGuests) })} className={cn(choice(draft.packageId === p.id), 'block w-full')}>
              <span className="flex justify-between gap-3 font-semibold">
                {p.name}
                <span className="tabular">{idr(bookingAmount(state, p.id, 1))}</span>
              </span>
              <span className="mt-0.5 flex justify-between gap-3 text-xs text-muted">
                <span>{p.includes.join(', ')}</span>
                <span className="shrink-0">
                  {p.perGuest ? 'per guest' : `up to ${p.maxGuests} guests`} · {p.minutes / 60} h
                </span>
              </span>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <fieldset>
          <legend className="mb-2 text-xs font-medium text-muted">Lounge</legend>
          <div className="flex gap-2">
            {state.lounges.map((l) => (
              <button key={l.id} type="button" aria-pressed={draft.loungeId === l.id} onClick={() => set({ loungeId: l.id })} className={cn(choice(draft.loungeId === l.id), 'px-4 font-medium')}>
                {l.name}
              </button>
            ))}
          </div>
        </fieldset>
        <div>
          <p className="mb-2 text-xs font-medium text-muted">Guests</p>
          <Stepper label="guests" value={draft.quantity} max={pack.maxGuests} onChange={(quantity) => set({ quantity })} />
        </div>
      </div>
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-muted">Arrival time (WITA)</legend>
        <div className="grid max-h-52 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
          {slots(state.clock).map((t) => {
            const free = loungeAvailable(state, draft.loungeId, t, addMin(t, pack.minutes), except)
            return (
              <button key={t} type="button" aria-pressed={draft.startAt === t} disabled={free < draft.quantity} onClick={() => set({ startAt: t })} className={choice(draft.startAt === t)}>
                <span className="block font-semibold tabular">{t === state.clock ? 'Now' : wita(t)}</span>
                <span className="text-xs text-muted">{free > 0 ? `${free} seats` : 'Full'}</span>
              </button>
            )
          })}
        </div>
      </fieldset>
      <p className="flex items-baseline justify-between border-t border-line pt-3 text-sm font-semibold">
        Total <span className="text-xl tabular">{idr(bookingAmount(state, draft.packageId, draft.quantity))}</span>
      </p>
    </div>
  )
}

/** The pass a guest shows at the door: QR, code, place, window and seats. */
export function LoungePass({ booking }: { booking: Reservation }) {
  const { state } = useDemo()
  const lounge = state.lounges.find((l) => l.id === booking.loungeId)
  const problem = booking.status === 'Reserved' ? passProblem(state, booking) : undefined
  const over = booking.status !== 'Reserved' && booking.status !== 'CheckedIn'
  return (
    <div data-look="Lounge pass" className="overflow-hidden rounded-[22px] border border-line bg-raised text-center">
      <div className="bg-ink px-4 py-3 text-left text-on-ink">
        <p className="text-xs text-on-ink-muted">{packageOf(booking.packageId).name}</p>
        <p className="flex items-center justify-between gap-2 text-lg font-semibold">
          {lounge?.name}
          <span className="tabular">
            {wita(booking.startAt)} to {wita(booking.endAt)}
          </span>
        </p>
      </div>
      <div className="p-4">
        <QrCode text={passText(booking)} label={`Lounge pass ${booking.code} for ${booking.guestName}`} className={cn('mx-auto w-44', over && 'opacity-20')} />
        <p className="mt-2 font-mono text-xl font-semibold tracking-wider">{booking.code}</p>
        <p className="mt-1 text-sm">
          {booking.guestName} · {booking.quantity} guest{booking.quantity > 1 && 's'}
          {booking.seats.length > 0 && ` · seat ${booking.seats.join(', ')}`}
        </p>
        <Status status={booking.status} className="mt-2" />
        {problem && (
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted">
            <Clock aria-hidden className="size-3.5 shrink-0" /> {problem}
          </p>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- ordering

/** Quantity and kitchen note per menu item. */
export type Cart = Record<string, { qty: number; note: string }>
export const cartItems = (cart: Cart): OrderInput[] => Object.entries(cart).map(([menuId, line]) => ({ menuId, ...line }))

export function cartTotals(s: DemoState, cart: Cart) {
  return ticketTotals(Object.entries(cart).map(([id, { qty }]) => ({ qty, price: s.menu.find((m) => m.id === id)?.price ?? 0 })))
}
/** Sets the quantity of one item. Zero takes it out. */
export function withQty(cart: Cart, menuId: string, qty: number): Cart {
  const { [menuId]: line, ...rest } = cart
  return qty > 0 ? { ...rest, [menuId]: { note: line?.note ?? '', qty } } : rest
}

export function MenuPicker({ cart, columns, onChange }: { cart: Cart; columns: string; onChange: (cart: Cart) => void }) {
  const { state } = useDemo()
  const [category, setCategory] = useState<MenuCategory>()
  const [q, setQ] = useState('')
  const items = state.menu.filter((m) => (!category || m.category === category) && m.name.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="min-w-0 space-y-3">
      <Input type="search" aria-label="Search the menu" placeholder="Search the menu" icon={<Search aria-hidden className="size-4" />} className="h-10" value={q} onChange={(e) => setQ(e.target.value)} />
      <div role="group" aria-label="Category" className="no-scrollbar flex gap-1.5 overflow-x-auto">
        {[undefined, ...MENU_CATEGORIES].map((c) => (
          <Button key={c ?? 'All'} size="sm" variant={category === c ? 'solid' : 'soft'} aria-pressed={category === c} className="shrink-0" onClick={() => setCategory(c)}>
            {c ?? 'All'}
          </Button>
        ))}
      </div>
      <ul className={cn('grid gap-2', columns)}>
        {items.map((m) => {
          const qty = cart[m.id]?.qty ?? 0
          return (
            <li key={m.id} className={cn('flex min-h-24 flex-col justify-between gap-2 rounded-panel border bg-raised p-3', qty ? 'border-accent' : 'border-line')}>
              <div>
                <p className="text-sm leading-snug font-semibold">{m.name}</p>
                <p className="text-xs text-muted tabular">{idr(m.price)}</p>
              </div>
              {!m.available ? (
                <p className="text-xs font-medium text-muted">Sold out</p>
              ) : qty ? (
                <Stepper label={m.name} min={0} max={20} value={qty} onChange={(n) => onChange(withQty(cart, m.id, n))} />
              ) : (
                <Button size="sm" variant="card" aria-label={`Add ${m.name}`} onClick={() => onChange(withQty(cart, m.id, 1))}>
                  <Plus aria-hidden className="size-3.5" /> Add
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      {items.length === 0 && <p className="py-6 text-center text-sm text-muted">Nothing on the menu matches.</p>}
    </div>
  )
}

const TICKET_STEPS: readonly TicketStatus[] = ['Sent', 'Preparing', 'Ready', 'Served']

/** Four dashes that fill as the kitchen moves the order on. */
export function TicketProgress({ status }: { status: TicketStatus }) {
  const done = TICKET_STEPS.indexOf(status)
  return (
    <div role="img" aria-label={`Order step ${done + 1} of ${TICKET_STEPS.length}: ${status}`} className="flex gap-1">
      {TICKET_STEPS.map((step, i) => (
        <span key={step} className={cn('h-1.5 flex-1 rounded-full', i <= done ? 'bg-success' : 'bg-control')} />
      ))}
    </div>
  )
}
