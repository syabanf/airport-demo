import { useState } from 'react'
import { Link } from 'react-router'
import { passProblem, preferenceOf, unpaid } from '@/domain/lounge'
import type { Reservation } from '@/domain/model'
import { payable, type PayMethod } from '@/domain/payments'
import { addMin, isBefore, wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { DocumentDialog, Paper } from '../../business/Document'
import { BookingFields, LoungePass, type BookingDraft } from '../../business/LoungeParts'
import { EventList, ReasonDialog, RecLink, Status } from '../../business/parts'
import { PaymentDialog } from '../../business/Payment'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Modal } from '../../ui/Modal'
import { PAYMENT_LABEL, SOURCE_LABEL } from './labels'

const ORDER_METHODS: readonly PayMethod[] = ['qris', 'card', 'cash', 'account']

function Reschedule({ booking, onClose }: { booking: Reservation; onClose: () => void }) {
  const { act } = useAct()
  const { state } = useDemo()
  const [draft, setDraft] = useState<BookingDraft>({ ...booking, startAt: isBefore(booking.startAt, state.clock) ? state.clock : booking.startAt })
  return (
    <Modal
      title="Move the booking"
      kicker={`${booking.id}, ${booking.guestName}`}
      size="lg"
      onClose={onClose}
      footer={
        <Button variant="accent" onClick={() => act({ type: 'rescheduleLounge', reservationId: booking.id, startAt: draft.startAt, loungeId: draft.loungeId }, 'Booking moved') && onClose()}>
          Move to {wita(draft.startAt)}
        </Button>
      }
    >
      <BookingFields draft={draft} except={booking.id} onChange={(d) => setDraft({ ...draft, startAt: d.startAt, loungeId: d.loungeId })} />
    </Modal>
  )
}

/** One booking: its pass, facts, orders and every step the desk can take. */
export function BookingDialog({ booking, onClose }: { booking: Reservation; onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [view, setView] = useState<'pay' | 'bill' | 'move' | 'cancel' | 'print'>()
  const back = () => setView(undefined)
  const lounge = state.lounges.find((l) => l.id === booking.loungeId)
  const tickets = state.tickets.filter((t) => t.reservationId === booking.id)
  const open = tickets.filter(unpaid)
  const bill = payable(state, `TAB-${booking.id}`)?.total ?? 0
  const reserved = booking.status === 'Reserved'
  const problem = passProblem(state, booking)
  const late = reserved && !isBefore(state.clock, addMin(booking.startAt, 30))

  if (view === 'pay') return <PaymentDialog target={booking.id} onClose={back} />
  if (view === 'bill') return <PaymentDialog target={`TAB-${booking.id}`} methods={ORDER_METHODS} onClose={back} />
  if (view === 'move') return <Reschedule booking={booking} onClose={back} />
  if (view === 'print')
    return (
      <DocumentDialog title={`Pass ${booking.code}`} onClose={back}>
        <Paper
          kind="Lounge pass"
          number={booking.code}
          facts={[
            { label: 'Guest', value: booking.guestName },
            { label: 'Lounge', value: lounge?.name },
            { label: 'Time', value: `${wita(booking.startAt)} to ${wita(booking.endAt)} WITA` },
            { label: 'Guests', value: booking.quantity },
          ]}
          qr={{ text: `BEA-AIMS/LOUNGE/${booking.code}`, label: `Pass ${booking.code}` }}
          note="Show this code at the lounge door. It works once."
        />
      </DocumentDialog>
    )
  return (
    <Modal title={booking.guestName} kicker={booking.id} size="lg" onClose={onClose}>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
        <LoungePass booking={booking} />
        <div className="min-w-0 space-y-4">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            {[
              ['Amount', idr(booking.amount)],
              ['Payment', PAYMENT_LABEL[booking.payment]],
              ['Booked by', SOURCE_LABEL[booking.source]],
              ['Preference', preferenceOf(state, booking)],
              ['Account', state.accounts.find((a) => a.id === booking.accountId)?.name ?? 'None'],
              ['Open orders', bill > 0 ? idr(bill) : 'None'],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="font-medium [overflow-wrap:anywhere]">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2">
            {reserved && !problem && (
              <Button size="sm" variant="accent" onClick={() => act({ type: 'scanPass', code: booking.code, via: 'list' })}>
                Check in
              </Button>
            )}
            {reserved && booking.payment === 'Unpaid' && (
              <Button size="sm" variant="accent" onClick={() => setView('pay')}>
                Take payment
              </Button>
            )}
            {booking.status === 'CheckedIn' && (
              <>
                {open.length > 0 ? (
                  <Button size="sm" variant="accent" onClick={() => setView('bill')}>
                    Settle {idr(bill)}
                  </Button>
                ) : (
                  <Button size="sm" variant="accent" onClick={() => act({ type: 'loungeCheckOut', reservationId: booking.id }, 'Guest checked out')}>
                    Check out
                  </Button>
                )}
                <Link to={`/passengers/lounge/pos?booking=${booking.id}`} className={buttonStyles({ variant: 'soft', size: 'sm' })}>
                  New order
                </Link>
              </>
            )}
            {reserved && (
              <Button size="sm" onClick={() => setView('move')}>
                Move
              </Button>
            )}
            <Button size="sm" onClick={() => setView('print')}>
              Print pass
            </Button>
            {late && (
              <Button size="sm" onClick={() => act({ type: 'markNoShow', reservationId: booking.id }, 'Marked as no-show')}>
                No-show
              </Button>
            )}
            {reserved &&
              (booking.lineId ? (
                <RecLink id={booking.lineId} className="self-center">
                  Change it on the order
                </RecLink>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setView('cancel')}>
                  Cancel booking
                </Button>
              ))}
          </div>
          {tickets.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold">Orders</h3>
              <ul className="space-y-1.5">
                {tickets.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised px-3 py-2 text-sm">
                    <RecLink id={t.id} />
                    <span className="min-w-0 flex-1 truncate text-xs text-muted">{t.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}</span>
                    <span className="tabular">{idr(t.total)}</span>
                    <Status status={t.receiptId ? 'Paid' : t.status} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <h3 className="mb-2 text-sm font-semibold">History</h3>
            <EventList events={state.events.filter((e) => e.entityId === booking.id).toReversed()} empty="No changes since the booking." />
          </div>
        </div>
      </div>
      <ReasonDialog
        open={view === 'cancel'}
        title={`Cancel ${booking.id}?`}
        label="Reason"
        confirm="Cancel the booking"
        onClose={back}
        onConfirm={(reason) => act({ type: 'cancelLounge', reservationId: booking.id, reason }, 'Booking cancelled') && back()}
      />
    </Modal>
  )
}
