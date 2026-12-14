import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Bell, Car, CircleParking, ConciergeBell, MapPin, Mic, Plane, Send, Sofa, Star, UtensilsCrossed } from 'lucide-react'
import { CATALOGUE, item } from '@/domain/catalogue'
import { conciergeReply, type ConciergeReply } from '@/domain/concierge'
import type { ServiceCode } from '@/domain/model'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { SimTag, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { areaClass, Input } from '../../ui/Field'
import { POP } from '../../ui/pop'
import { Switch } from '../../ui/Switch'
import { useToast } from '../../ui/useToast'
import { PhoneCard, Screen } from '../phone'

const JOURNEY = 'JRN-001'
const GUEST = 'PAX-001'

/** Guest A's own journey, order and lines. Nothing about other accounts, staff or internal cost. */
function useMyJourney() {
  const { state } = useDemo()
  const journey = state.journeys.find((j) => j.id === JOURNEY)
  const flight = state.flights.find((f) => f.id === journey?.flightId)
  const order = state.orders.find((o) => o.journeyId === JOURNEY)
  const lines = order ? state.lines.filter((l) => l.orderId === order.id) : []
  const trip = state.trips.find((t) => t.journeyId === JOURNEY)
  const lounge = state.reservations.find((r) => lines.some((l) => l.id === r.lineId))
  const invoice = state.invoices.find((i) => i.accountId === journey?.accountId && (i.status === 'Issued' || i.status === 'Paid' || i.status === 'PartiallyPaid'))
  const guest = state.guests.find((g) => g.id === GUEST)
  return { state, journey, flight, order, lines, trip, lounge, invoice, guest }
}

export function GuestHome() {
  const { flight, journey, lines, guest, trip } = useMyJourney()
  const latest = journey?.notifications.at(-1)
  const tiles = [
    { to: '/guest/services', label: 'Lounge', icon: Sofa, pop: 'blue' as const },
    { to: '/guest/itinerary', label: 'Transfer', icon: Car, pop: 'ink' as const },
    { to: '/guest/services', label: 'Valet', icon: CircleParking, pop: 'blush' as const },
    { to: '/guest/concierge', label: 'Concierge', icon: ConciergeBell, pop: 'mist' as const },
  ]
  return (
    <Screen title={`Welcome, ${guest?.name ?? 'guest'}`} kicker="BEA · Private experience">
      <PhoneCard className={cn(POP.red, 'shadow-pop')}>
        <p className="flex items-center gap-2 text-xs font-semibold tracking-wide uppercase opacity-80">
          <Plane aria-hidden className="size-4" /> {flight?.displayNo} · Arrival
        </p>
        <p className="mt-2 text-[34px] leading-none font-semibold tabular">
          {flight?.previousEstimate && <span className="mr-2 text-xl line-through opacity-60">{wita(flight.previousEstimate)}</span>}
          {flight ? wita(flight.estimatedAt) : '—'} <span className="text-base font-medium">WITA</span>
        </p>
        <p className="mt-1 text-sm opacity-85">{flight?.status === 'delayed' ? 'Arrival time updated by the airport' : 'On schedule'}</p>
      </PhoneCard>

      <PhoneCard>
        <p className="text-sm font-semibold">Your journey</p>
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-body">
          Arrival <ArrowRight aria-hidden className="size-3.5" /> Lounge <ArrowRight aria-hidden className="size-3.5" /> Transfer
        </p>
        <p className="mt-1 text-xs text-muted">{lines.length ? `${lines.length} services on your order${trip ? ` · pickup ${wita(trip.pickupAt)} WITA` : ''}` : 'No services booked yet'}</p>
        <Link to="/guest/itinerary" className={buttonStyles({ variant: 'soft', size: 'sm', className: 'mt-3' })}>
          View itinerary
        </Link>
      </PhoneCard>

      <div className="grid grid-cols-2 gap-3">
        {tiles.map((t) => (
          <Link key={t.label} to={t.to} className={cn('flex h-24 flex-col justify-between rounded-[22px] p-4 transition-transform active:scale-[0.97]', POP[t.pop])}>
            <t.icon aria-hidden className="size-5" />
            <span className="text-sm font-semibold">{t.label}</span>
          </Link>
        ))}
      </div>

      {latest && (
        <PhoneCard>
          <p className="flex items-center gap-2 text-xs font-semibold text-muted">
            <Bell aria-hidden className="size-3.5" /> {wita(latest.at)} WITA
          </p>
          <p className="mt-1 text-sm">{latest.text}</p>
        </PhoneCard>
      )}

      <PhoneCard>
        <p className="flex items-center gap-2 text-sm font-semibold">
          <MapPin aria-hidden className="size-4" /> Finding your way
        </p>
        <p className="mt-1 text-xs text-muted">From the aircraft, your concierge meets you at the stand and walks you to Lounge A. Generic demo wayfinding, not a real terminal map.</p>
      </PhoneCard>

      <Link to="/guest/services" className={buttonStyles({ variant: 'accent', className: 'w-full' })}>
        Request a service
      </Link>
    </Screen>
  )
}

export function GuestItinerary() {
  const { state, journey, flight, trip, lounge, lines, invoice } = useMyJourney()
  const pendingPickup = trip?.proposedPickupAt
  const valet = state.parkingReservations.find((p) => lines.some((l) => l.id === p.lineId))
  const steps = [
    { label: `${flight?.displayNo ?? 'Flight'} arrives`, time: flight ? wita(flight.estimatedAt) : '—', detail: flight?.previousEstimate ? `Was ${wita(flight.previousEstimate)}` : 'On schedule' },
    lounge && { label: 'Lounge A welcome', time: `${wita(lounge.startAt)}–${wita(lounge.endAt)}`, detail: `${lounge.quantity} guests · ${lounge.status === 'Reserved' ? 'reserved' : lounge.status === 'CheckedIn' ? 'checked in' : 'done'}` },
    trip && { label: 'Executive transfer', time: wita(trip.pickupAt), detail: pendingPickup ? 'Your pickup time is being updated. We will confirm it here.' : `${trip.destination} · ${trip.status === 'Verified' ? 'completed' : 'planned'}` },
    valet && { label: 'Valet', time: '', detail: `Plate ${valet.plate} · ${valet.status.toLowerCase()}` },
  ].filter(Boolean) as { label: string; time: string; detail: string }[]
  return (
    <Screen title="Your journey" kicker={journey?.id} band="blue" back="/guest">
      <ol className="space-y-2">
        {steps.map((s, i) => (
          <li key={s.label} className="flex gap-3 rounded-[22px] bg-card p-4 shadow-card">
            <span className={cn('grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold', i === 0 ? 'bg-accent-strong text-white' : 'bg-raised')}>{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="flex justify-between gap-2 text-sm font-semibold">
                {s.label}
                <span className="tabular">{s.time}</span>
              </span>
              <span className="mt-0.5 block text-xs text-muted">{s.detail}</span>
            </span>
          </li>
        ))}
      </ol>
      <PhoneCard>
        <p className="text-sm font-semibold">Arrival clearance</p>
        <p className="mt-1 text-xs text-muted">{journey?.clearance}. Handled by the authorised agencies, not by this app.</p>
      </PhoneCard>
      {invoice && (
        <PhoneCard>
          <p className="text-sm font-semibold">Invoice {invoice.id}</p>
          <p className="mt-1 text-[28px] font-medium tabular">{idr(invoice.subtotal)}</p>
          <p className="text-xs text-muted">{invoice.status === 'Paid' ? 'Paid (simulated)' : 'Issued to your account'} · read-only summary</p>
        </PhoneCard>
      )}
      <PhoneCard>
        <p className="mb-2 text-sm font-semibold">Updates</p>
        {journey?.notifications.length ? (
          <ul className="space-y-2">
            {[...journey.notifications].reverse().map((n) => (
              <li key={n.at + n.text} className="text-sm">
                <span className="mr-2 font-mono text-xs text-muted">{wita(n.at)}</span>
                {n.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted">Updates about your flight and services appear here.</p>
        )}
      </PhoneCard>
    </Screen>
  )
}

const ICON: Partial<Record<ServiceCode, typeof Sofa>> = { 'SVC-LNG': Sofa, 'SVC-TRP': Car, 'SVC-VLT': CircleParking, 'SVC-CAT': UtensilsCrossed }

export function GuestServices() {
  const { state, order, lines } = useMyJourney()
  const { act } = useAct()
  const tariff = state.tariffs.find((t) => t.status === 'Active')
  const guestFacing = CATALOGUE.filter((c) => c.guestFacing)
  const [picked, setPicked] = useState<ServiceCode[]>(['SVC-LNG', 'SVC-TRP'])
  const quoted = lines.length > 0 && lines.every((l) => l.status === 'Quoted')
  const confirmed = lines.some((l) => l.status !== 'Quoted' && l.status !== 'Cancelled')
  const total = lines.reduce((t, l) => t + l.qty * l.unitPrice, 0)

  return (
    <Screen title="Services" kicker="Book for your journey" back="/guest">
      {confirmed ? (
        <PhoneCard>
          <p className="text-sm font-semibold">Your services · {order?.id}</p>
          <ul className="mt-3 space-y-2">
            {lines.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  {item(l.serviceCode).name}
                  {l.qty > 1 && <span className="text-muted"> × {l.qty}</span>}
                </span>
                <Status status={l.status} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Your concierge arranged these on behalf of {state.accounts.find((a) => a.id === order?.accountId)?.name}. Changes go through the concierge.</p>
        </PhoneCard>
      ) : quoted ? (
        <PhoneCard>
          <p className="text-sm font-semibold">Review your quotation · v{order?.quoteVersion}</p>
          <ul className="mt-3 space-y-2">
            {lines.map((l) => (
              <li key={l.id} className="flex justify-between gap-2 text-sm">
                <span>
                  {item(l.serviceCode).name} × {l.qty}
                </span>
                <span className="tabular">{idr(l.qty * l.unitPrice)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex justify-between border-t border-line pt-3 text-sm font-semibold">
            Total <span className="tabular">{idr(total)}</span>
          </p>
          <p className="mt-1 text-xs text-muted">Demo prices. Taxes and regulated charges not modelled. Valid until {order ? wita(order.quoteValidUntil) : '—'} WITA.</p>
          <Button variant="accent" className="mt-4 w-full" onClick={() => order && act({ type: 'confirmOrder', orderId: order.id, quoteVersion: order.quoteVersion }, 'Services confirmed')}>
            Confirm {idr(total)}
          </Button>
        </PhoneCard>
      ) : (
        <>
          {guestFacing.map((c) => {
            const Icon = ICON[c.code] ?? ConciergeBell
            const on = picked.includes(c.code)
            return (
              <label key={c.code} className={cn('flex cursor-pointer items-center gap-3 rounded-[22px] bg-card p-4 shadow-card', on && 'ring-2 ring-accent')}>
                <span className="grid size-10 place-items-center rounded-xl bg-raised">
                  <Icon aria-hidden className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{c.name}</span>
                  <span className="text-xs text-muted">
                    {tariff ? idr(tariff.prices[c.code]) : '—'}
                    {c.defaultQty > 1 ? ` per guest × ${c.defaultQty}` : ''}
                  </span>
                </span>
                <input type="checkbox" className="size-5 accent-[var(--color-accent)]" checked={on} onChange={() => setPicked(on ? picked.filter((x) => x !== c.code) : [...picked, c.code])} />
              </label>
            )
          })}
          <p className="text-xs text-muted">Ground handling and catering for the aircraft are arranged by your account representative.</p>
          <Button variant="accent" className="w-full" disabled={picked.length === 0} onClick={() => act({ type: 'quoteOrder', journeyId: JOURNEY, codes: picked }, 'Quotation ready')}>
            Get a quotation
          </Button>
        </>
      )}
    </Screen>
  )
}

const SUGGESTIONS = ['Bisa siapkan mobil ke hotel setelah saya tiba?', 'When does my flight land?', 'Is the lounge quiet?', 'Can you clear my immigration?']

interface Message {
  from: 'guest' | 'ai'
  text: string
  reply?: ConciergeReply
}

export function GuestConcierge() {
  const { state } = useDemo()
  const toast = useToast()
  const [messages, setMessages] = useState<Message[]>([{ from: 'ai', text: 'Hello, I am the BEA concierge assistant. Ask in Bahasa Indonesia or English.' }])
  const [draft, setDraft] = useState('')
  const end = useRef<HTMLDivElement>(null)

  function ask(text: string) {
    const q = text.trim()
    if (!q) return
    const reply = conciergeReply(q, state)
    setMessages((m) => [...m, { from: 'guest', text: q }, { from: 'ai', text: reply.text, reply }])
    setDraft('')
    requestAnimationFrame(() => {
      end.current?.scrollIntoView({ behavior: 'smooth' })
    })
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    ask(draft)
  }

  return (
    <Screen title="Concierge" kicker={<span className="inline-flex items-center gap-2">AI assistant <SimTag /></span>} back="/guest">
      <div className="space-y-3 pb-24">
        {messages.map((m, i) => (
          <div key={i} className={cn('max-w-[85%] rounded-[20px] px-4 py-3 text-sm', m.from === 'guest' ? 'ml-auto bg-invert text-on-invert' : 'bg-card shadow-card')}>
            {m.text}
            {m.reply?.sources.length ? <p className="mt-2 text-[11px] text-muted">Sources: {m.reply.sources.join(', ')}</p> : null}
            {m.reply?.offer && (
              <Link to="/guest/services" className={buttonStyles({ variant: 'soft', size: 'sm', className: 'mt-2' })}>
                View quotation
              </Link>
            )}
            {m.reply && (m.reply.handover || m.reply.offer) && (
              <Button size="sm" variant="ghost" className="mt-2" onClick={() => toast({ title: 'Concierge notified', description: 'A person takes over this conversation (simulated handover).' })}>
                Talk to concierge
              </Button>
            )}
          </div>
        ))}
        <div data-look="Questions to tap" className="flex flex-wrap gap-2 rounded-[20px]">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border border-line-strong bg-raised px-3 py-1.5 text-left text-xs">
              {s}
            </button>
          ))}
        </div>
        <div ref={end} />
      </div>
      <form onSubmit={onSubmit} className="absolute inset-x-5 bottom-24 z-20 flex items-center gap-2 rounded-full bg-card p-1.5 shadow-float">
        <Button variant="ghost" size="icon-sm" aria-label="Voice input (simulated)" onClick={() => toast({ title: 'Voice is simulated', description: 'The demo uses a typed transcript. Nothing is recorded or uploaded.' })}>
          <Mic aria-hidden className="size-4" />
        </Button>
        <Input tone="card" className="h-9 flex-1 border-0 shadow-none" aria-label="Message" placeholder="Ask about your journey" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <Button type="submit" variant="accent" size="icon-sm" aria-label="Send" disabled={!draft.trim()}>
          <Send aria-hidden className="size-4" />
        </Button>
      </form>
    </Screen>
  )
}

export function GuestProfile() {
  const { guest } = useMyJourney()
  const { act } = useAct()
  const [rating, setRating] = useState(5)
  const [text, setText] = useState('')
  return (
    <Screen title="Profile" kicker={guest?.name} band="ink" back="/guest">
      <PhoneCard>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Biometric One ID</p>
            <p className="mt-0.5 text-xs text-muted">{guest?.biometricConsent ? 'Enabled. Simulated: no face is captured or matched in this demo.' : 'Off. You use the manual document check at the authorised desk.'}</p>
          </div>
          <Switch label="Biometric One ID consent" checked={!!guest?.biometricConsent} onChange={(on) => act({ type: 'setConsent', guestId: GUEST, biometric: on }, on ? 'Consent given' : 'Consent withdrawn')} />
        </div>
        <p className="mt-3 text-xs text-muted">You can withdraw consent at any time. The non-biometric path stays open.</p>
      </PhoneCard>
      <PhoneCard>
        <p className="text-sm font-semibold">Preferences</p>
        <p className="mt-1 text-sm text-body">{guest?.preference}</p>
        <p className="mt-1 text-xs text-muted">Language {guest?.language}</p>
      </PhoneCard>
      <PhoneCard>
        <p className="text-sm font-semibold">How was your service?</p>
        <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} stars`} onClick={() => setRating(n)} className="p-1">
              <Star aria-hidden className={cn('size-6', n <= rating ? 'fill-accent text-accent' : 'text-subtle')} />
            </button>
          ))}
        </div>
        <textarea aria-label="Comment" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Tell us more (optional)" className={cn(areaClass, 'mt-2')} />
        <Button
          variant="solid"
          className="mt-3 w-full"
          onClick={() => {
            if (act({ type: 'submitFeedback', guestId: GUEST, rating, text }, 'Thank you for your feedback')) setText('')
          }}
        >
          Send feedback
        </Button>
      </PhoneCard>
    </Screen>
  )
}
