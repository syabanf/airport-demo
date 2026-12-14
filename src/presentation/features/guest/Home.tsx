import { Link } from 'react-router'
import { Bell, Car, ChevronRight, ConciergeBell, HandHelping, LocateFixed, Plane, QrCode, ReceiptText, Sofa, UtensilsCrossed } from 'lucide-react'
import { REQUEST_TYPES, requestOpen } from '@/domain/care'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { guests, idr } from '@/lib/format'
import { Status } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { buttonStyles } from '../../ui/buttonStyles'
import { POP } from '../../ui/pop'
import { PhoneCard, Screen } from '../phone'
import { useMyJourney } from './useMyJourney'

const TILES = [
  { to: '/guest/lounge', label: 'Lounge', icon: Sofa, pop: 'blue' },
  { to: '/guest/requests', label: 'Ask for help', icon: HandHelping, pop: 'ink' },
  { to: '/guest/ride', label: 'Car & valet', icon: Car, pop: 'blush' },
  { to: '/guest/lounge?tab=order', label: 'Order food', icon: UtensilsCrossed, pop: 'mist' },
  { to: '/guest/track', label: 'Live tracking', icon: LocateFixed, pop: 'mist' },
  { to: '/guest/bills', label: 'Bills', icon: ReceiptText, pop: 'blush' },
] as const

function InboxButton() {
  const { state } = useDemo()
  const unread = state.notifications.filter((n) => n.roles.includes('guest') && !n.read).length
  return (
    <Link to="/guest/inbox" aria-label={unread ? `Inbox, ${unread} unread` : 'Inbox'} className={cn(buttonStyles({ variant: 'card', size: 'icon' }), 'relative')}>
      <Bell aria-hidden className="size-5" />
      {unread > 0 && <span aria-hidden className="absolute top-2 right-2 size-2.5 rounded-full bg-accent ring-2 ring-card" />}
    </Link>
  )
}

/** The one thing to do next, from the state of the order, the pass, the bills and the car. */
function nextStep({ order, lines, lounge, bills, trip }: ReturnType<typeof useMyJourney>) {
  if (!order && !lounge) return { to: '/guest/services', title: 'Choose your services', detail: 'Lounge, car and valet for your arrival' }
  if (order && lines.some((l) => l.status === 'Quoted')) return { to: '/guest/services', title: 'Confirm your quotation', detail: `Prices hold until ${wita(order.quoteValidUntil)} WITA` }
  if (bills[0]) return { to: '/guest/bills', title: `Pay ${idr(bills[0].total)}`, detail: bills[0].title }
  if (lounge?.status === 'Reserved') return { to: '/guest/lounge', title: 'Show your lounge pass', detail: `From ${wita(lounge.startAt)} WITA, ${guests(lounge.quantity)}` }
  if (lounge?.status === 'CheckedIn') return { to: '/guest/lounge?tab=order', title: 'Order to your seat', detail: `Seat ${lounge.seats.join(', ')}` }
  if (trip && trip.status !== 'Verified') return { to: `/guest/track?id=${trip.id}`, title: 'Follow your driver', detail: `Pickup at ${wita(trip.pickupAt)} WITA` }
  return { to: '/guest/profile', title: 'Rate your visit', detail: 'It takes ten seconds' }
}

export function GuestHome() {
  const mine = useMyJourney()
  const { flight, guest, lounge, requests } = mine
  const next = nextStep(mine)
  const open = requests.filter(requestOpen)
  return (
    <Screen title={`Welcome, ${guest?.name ?? 'guest'}`} kicker="BEA · Private experience" actions={<InboxButton />}>
      <Link to="/guest/itinerary" className={cn('block rounded-[22px] p-4 shadow-pop', POP.red)}>
        <p className="flex items-center gap-2 text-xs font-semibold tracking-wide uppercase opacity-80">
          <Plane aria-hidden className="size-4" /> {flight?.displayNo} · Arrival
        </p>
        <p className="mt-2 text-[34px] leading-none font-semibold tabular">
          {flight?.previousEstimate && <span className="mr-2 text-xl line-through opacity-60">{wita(flight.previousEstimate)}</span>}
          {flight ? wita(flight.estimatedAt) : ''} <span className="text-base font-medium">WITA</span>
        </p>
        <p className="mt-1 flex items-center justify-between text-sm opacity-85">
          {flight?.status === 'delayed' ? 'The airport changed your arrival time' : 'On schedule'} <ChevronRight aria-hidden className="size-4" />
        </p>
      </Link>

      <Link to={next.to} className="flex items-center gap-3 rounded-[22px] bg-card p-4 shadow-card ring-2 ring-accent">
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted">Next step</span>
          <span className="block font-semibold">{next.title}</span>
          <span className="block truncate text-xs text-muted">{next.detail}</span>
        </span>
        <ChevronRight aria-hidden className="size-5 text-accent-text" />
      </Link>

      {lounge && (
        <Link to="/guest/lounge" className="flex items-center gap-3 rounded-[22px] bg-card p-4 shadow-card">
          <span className="grid size-11 place-items-center rounded-xl bg-raised">
            <QrCode aria-hidden className="size-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">Lounge pass {lounge.code}</span>
            <span className="text-xs text-muted tabular">
              {mine.state.lounges.find((l) => l.id === lounge.loungeId)?.name} · {wita(lounge.startAt)} to {wita(lounge.endAt)}
            </span>
          </span>
          <Status status={lounge.status} />
        </Link>
      )}

      <div className="grid grid-cols-3 gap-2.5">
        {TILES.map((t) => (
          <Link key={t.label} to={t.to} className={cn('flex h-24 flex-col justify-between rounded-[20px] p-3.5 transition-transform active:scale-[0.97]', POP[t.pop])}>
            <t.icon aria-hidden className="size-5" />
            <span className="text-[13px] leading-tight font-semibold">{t.label}</span>
          </Link>
        ))}
      </div>

      {open.length > 0 && (
        <PhoneCard>
          <p className="mb-2 text-sm font-semibold">Help on the way</p>
          <ul className="space-y-2">
            {open.map((r) => (
              <li key={r.id}>
                <Link to={`/guest/requests?id=${r.id}`} className="flex items-center justify-between gap-2 text-sm">
                  <span>
                    {REQUEST_TYPES[r.kind].name}
                    <span className="block text-xs text-muted">{r.steps.at(-1)?.text}</span>
                  </span>
                  <Status status={r.status} />
                </Link>
              </li>
            ))}
          </ul>
        </PhoneCard>
      )}

      <Link to="/guest/concierge" className={buttonStyles({ variant: 'solid', className: 'w-full' })}>
        <ConciergeBell aria-hidden className="size-4" /> Ask the concierge
      </Link>
    </Screen>
  )
}
