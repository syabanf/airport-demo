import { lazy, useState } from 'react'
import { Link } from 'react-router'
import { CalendarPlus, QrCode } from 'lucide-react'
import { arrivals, loungeAvailable, occupiedIn, packageOf, preferenceOf, seatedIn, seatMap, unpaid, type Seat } from '@/domain/lounge'
import type { Lounge, Reservation } from '@/domain/model'
import { at, diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { guests, idr, idrShort } from '@/lib/format'
import { DeviceStrip } from '../../business/DeviceStrip'
import { Kpi, KpiRow, LinkButton, PageIntro, RecLink, Status } from '../../business/parts'
import { PaymentDialog } from '../../business/Payment'
import { ReportFault } from '../../business/ReportFault'
import { useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Meter } from '../../ui/Meter'
import { EmptyState } from '../../ui/States'
import { View3D } from '../../three/View3D'
import { BookingDialog } from './BookingDialog'
import { BookingForm } from './BookingForm'

const SeatScene = lazy(() => import('./SeatScene'))

const SEAT: Record<Seat['state'], string> = {
  free: 'border-line-strong bg-card text-muted hover:border-accent',
  taken: 'border-transparent bg-invert text-on-invert',
  blocked: 'border-dashed border-line-strong bg-control text-subtle',
}

function SeatMap({ lounge, onBooking, onFree }: { lounge: Lounge; onBooking: (r: Reservation) => void; onFree: () => void }) {
  const { state } = useDemo()
  const used = occupiedIn(state, lounge)
  const seats = seatMap(state, lounge)
  const plan = (
    <ul className="grid grid-cols-4 gap-2">
      {seats.map((seat) => (
        <li key={seat.name}>
          <button
            type="button"
            disabled={seat.state === 'blocked'}
            onClick={() => (seat.booking ? onBooking(seat.booking) : onFree())}
            aria-label={`Seat ${seat.name}, ${seat.booking ? `${seat.booking.guestName} until ${wita(seat.booking.endAt)}` : seat.state === 'blocked' ? 'out of use' : 'free, book it'}`}
            className={cn('flex h-16 w-full cursor-pointer flex-col items-center justify-center rounded-xl border text-xs transition-colors disabled:cursor-not-allowed', SEAT[seat.state])}
          >
            <span className="font-mono font-semibold">{seat.name}</span>
            <span className="max-w-full truncate px-1 text-[11px] opacity-80">{seat.booking ? seat.booking.guestName.replace('Guest ', 'G. ') : seat.state === 'blocked' ? 'Closed' : 'Free'}</span>
          </button>
        </li>
      ))}
    </ul>
  )
  return (
    <Card>
      <CardHeader
        title={lounge.name}
        action={
          <span className="text-sm text-muted tabular">
            {used} of {lounge.capacity} seats taken
          </span>
        }
      />
      <Meter value={used / lounge.capacity} label={`${lounge.name} occupancy`} tone={used / lounge.capacity >= 0.85 ? 'accent' : 'fg'} />
      <div className="mt-4">
        <View3D className="aspect-[4/3]" plan={plan} scene={(full) => <SeatScene lounge={lounge} seats={seats} full={full} onBooking={onBooking} onFree={onFree} />} />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>Select a taken seat for its guest, a free one to book it.</span>
        <ReportFault module="M3" location={lounge.name} subject={lounge.name} />
      </div>
    </Card>
  )
}

const FROM = at('06:00')
const SPAN = 17 * 60
const pos = (iso: string) => `${Math.min(100, Math.max(0, (diffMin(iso, FROM) / SPAN) * 100))}%`
const HOURS = ['06:00', '09:00', '12:00', '15:00', '18:00', '21:00']
const BAR: Partial<Record<Reservation['status'], string>> = { CheckedIn: 'bg-invert text-on-invert', Reserved: 'bg-info-soft text-info-text', Completed: 'bg-control text-muted' }

function Timeline({ lounge, onBooking }: { lounge: Lounge; onBooking: (r: Reservation) => void }) {
  const { state } = useDemo()
  const rows = state.reservations.filter((r) => r.loungeId === lounge.id && BAR[r.status]).toSorted((a, b) => a.startAt.localeCompare(b.startAt))
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">{lounge.name}</h3>
      <div className="relative">
        {HOURS.map((h) => (
          <span key={h} aria-hidden className="absolute inset-y-0 border-l border-line" style={{ left: pos(at(h)) }} />
        ))}
        <span aria-hidden className="absolute inset-y-0 z-10 border-l-2 border-accent" style={{ left: pos(state.clock) }} />
        <ul className="relative space-y-1.5 py-1">
          {rows.map((r) => (
            <li key={r.id} className="h-8">
              <button
                type="button"
                onClick={() => onBooking(r)}
                title={`${r.guestName}, ${wita(r.startAt)} to ${wita(r.endAt)}, ${guests(r.quantity)}`}
                className={cn('absolute flex h-8 cursor-pointer items-center rounded-lg px-2 text-xs font-medium whitespace-nowrap hover:opacity-85', BAR[r.status])}
                style={{ left: pos(r.startAt), width: `calc(${pos(r.endAt)} - ${pos(r.startAt)})` }}
              >
                {r.guestName} · {r.quantity}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {rows.length === 0 && <p className="text-sm text-muted">No bookings today.</p>}
    </div>
  )
}

function Arrivals({ onBooking }: { onBooking: (r: Reservation) => void }) {
  const { state } = useDemo()
  const next = arrivals(state, 360)
  return (
    <Card>
      <CardHeader title="Next arrivals" action={<LinkButton to="/passengers/lounge/check-in">Open check-in</LinkButton>} />
      {next.length === 0 ? (
        <EmptyState title="Nobody is due in the next six hours" />
      ) : (
        <ul className="space-y-2">
          {next.slice(0, 5).map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => onBooking(r)} className="flex w-full cursor-pointer items-center gap-3 rounded-panel bg-raised p-3 text-left text-sm hover:bg-control">
                <span className="w-12 shrink-0 font-semibold tabular">{wita(r.startAt)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">
                    {r.guestName} · {packageOf(r.packageId).name}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {guests(r.quantity)} · {preferenceOf(state, r)}
                  </span>
                </span>
                {r.payment === 'Unpaid' && <Status status="Pending" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function Transfers() {
  const { state } = useDemo()
  const trips = state.trips.filter((t) => t.status !== 'Verified' && t.status !== 'Cancelled').toSorted((a, b) => a.pickupAt.localeCompare(b.pickupAt))
  return (
    <Card>
      <CardHeader title="Cars from the lounge" action={<LinkButton to="/mobility">Open dispatch</LinkButton>} />
      <ul className="space-y-2">
        {trips.slice(0, 5).map((t) => (
          <li key={t.id} className="flex items-center gap-3 rounded-panel bg-raised p-3 text-sm">
            <span className="w-12 shrink-0 font-semibold tabular">{wita(t.pickupAt)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{t.label}</span>
              <span className="block truncate text-xs text-muted">
                {t.destination} · <RecLink id={t.id} />
              </span>
            </span>
            <Status status={t.status} />
          </li>
        ))}
      </ul>
    </Card>
  )
}

export function LoungeOverview() {
  const { state } = useDemo()
  const [booking, setBooking] = useState<string>()
  const [adding, setAdding] = useState(false)
  const [paying, setPaying] = useState<string>()
  const shown = state.reservations.find((r) => r.id === booking)
  const inside = state.lounges.reduce((n, l) => n + seatedIn(state, l.id), 0)
  const free = state.lounges.reduce((n, l) => n + loungeAvailable(state, l.id), 0)
  const soon = arrivals(state, 120)
  const paid = state.tickets.filter((t) => t.receiptId)
  const sales = paid.reduce((n, t) => n + t.total, 0)
  const open = state.tickets.filter(unpaid)
  const visits = state.reservations.filter((r) => r.status === 'CheckedIn' || r.status === 'Completed').reduce((n, r) => n + r.quantity, 0)
  const openBooking = (r: Reservation) => setBooking(r.id)
  return (
    <>
      <PageIntro
        action={
          <>
            <Button variant="accent" onClick={() => setAdding(true)}>
              <CalendarPlus aria-hidden className="size-4" /> New booking
            </Button>
            <Link to="/passengers/lounge/check-in" className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm font-medium shadow-card hover:bg-raised">
              <QrCode aria-hidden className="size-4" /> Check in
            </Link>
          </>
        }
      >
        See who is in each lounge, who arrives next and what guests order.
      </PageIntro>
      <DeviceStrip module="M3" />
      <KpiRow>
        <Kpi label="Guests inside" value={inside} sub={`${free} seats free now`} basis="Guests checked in and not checked out" to="/passengers/lounge/bookings?status=CheckedIn" />
        <Kpi label="Arriving in 2 hours" value={soon.reduce((n, r) => n + r.quantity, 0)} sub={`${soon.length} bookings`} basis="Guests on reserved bookings that start within two hours" to="/passengers/lounge/bookings?status=Reserved" />
        <Kpi label="Sales today" value={idrShort(sales)} sub={`${paid.length} paid orders`} basis="Paid lounge orders, service and tax included" to="/passengers/lounge/pos?tab=sales" />
        <Kpi label="Spend per guest" value={idrShort(visits ? sales / visits : 0)} sub={`${visits} guests so far`} basis="Paid orders divided by guests who entered today" to="/passengers/lounge/pos?tab=sales" />
      </KpiRow>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        {state.lounges.map((l) => (
          <SeatMap key={l.id} lounge={l} onBooking={openBooking} onFree={() => setAdding(true)} />
        ))}
      </div>
      <Card className="mb-4">
        <CardHeader title="Bookings today" action={<LinkButton to="/passengers/lounge/bookings">All bookings</LinkButton>} />
        <div className="-mx-5 overflow-x-auto px-5">
          <div className="min-w-[640px] space-y-4">
            <div aria-hidden className="relative h-4 text-[11px] text-muted tabular">
              {HOURS.map((h) => (
                <span key={h} className="absolute" style={{ left: pos(at(h)) }}>
                  {h}
                </span>
              ))}
            </div>
            {state.lounges.map((l) => (
              <Timeline key={l.id} lounge={l} onBooking={openBooking} />
            ))}
          </div>
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Arrivals onBooking={openBooking} />
        <Card>
          <CardHeader title="Open bills" action={<LinkButton to="/passengers/lounge/pos?tab=tickets&pay=open">All orders</LinkButton>} />
          {open.length === 0 ? (
            <EmptyState title="Every order is paid" />
          ) : (
            <ul className="space-y-2">
              {open.map((t) => (
                <li key={t.id} className="flex items-center gap-3 rounded-panel bg-raised p-3 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      Seat {t.seat} · {idr(t.total)}
                    </span>
                    <RecLink id={t.id} />
                  </span>
                  <Button size="sm" variant="solid" onClick={() => setPaying(t.id)}>
                    Take payment
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Transfers />
      </div>
      {shown && <BookingDialog booking={shown} onClose={() => setBooking(undefined)} />}
      {adding && (
        <BookingForm
          onClose={() => setAdding(false)}
          onBooked={(id) => {
            setAdding(false)
            setPaying(id)
          }}
        />
      )}
      {paying && (
        <PaymentDialog
          target={paying}
          onClose={() => {
            setPaying(undefined)
            if (paying.startsWith('RES')) setBooking(paying)
          }}
        />
      )}
    </>
  )
}
