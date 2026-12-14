import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { CalendarPlus, Search } from 'lucide-react'
import { packageOf } from '@/domain/lounge'
import type { Reservation } from '@/domain/model'
import { wita } from '@/domain/time'
import { guests, idr } from '@/lib/format'
import { LinkButton, PageIntro, RoleHint, Status, TableWrap, td, th } from '../../business/parts'
import { PaymentDialog } from '../../business/Payment'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { statusLabel } from '../../links'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { BookingDialog } from './BookingDialog'
import { BookingForm } from './BookingForm'
import { PAYMENT_LABEL, SOURCE_LABEL } from './labels'

const STATUSES = (['Reserved', 'CheckedIn', 'Completed', 'NoShow', 'Cancelled'] as const).map((value) => ({ value, label: statusLabel(value) }))

export function LoungeBookings() {
  const { state } = useDemo()
  const [, setParams] = useSearchParams()
  const [status, setStatus] = useParam('status')
  const [lounge, setLounge] = useParam('lounge')
  const [q = '', setQ] = useParam('q')
  const [id, setId] = useParam('id')
  const [adding, setAdding] = useState(false)
  const [paying, setPaying] = useState<string>()
  const searched = state.reservations.filter((r) => (!lounge || r.loungeId === lounge) && `${r.id} ${r.guestName} ${r.code}`.toLowerCase().includes(q.toLowerCase()))
  const counts = Object.fromEntries(STATUSES.map(({ value }) => [value, searched.filter((r) => r.status === value).length]))
  const rows = searched.filter((r) => !status || r.status === status).toSorted((a, b) => a.startAt.localeCompare(b.startAt))
  const shown = state.reservations.find((r) => r.id === id)
  const loungeName = (r: Reservation) => state.lounges.find((l) => l.id === r.loungeId)?.name
  return (
    <>
      <PageIntro
        action={
          <>
            <RoleHint role="concierge" />
            <LinkButton to="/data/loungeBookings" size="md">
              Edit as a table
            </LinkButton>
            <Button variant="accent" onClick={() => setAdding(true)}>
              <CalendarPlus aria-hidden className="size-4" /> New booking
            </Button>
          </>
        }
      >
        Book a lounge, send the pass, move or cancel a visit. Select a booking to open its pass.
      </PageIntro>
      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Input type="search" aria-label="Search bookings" placeholder="Guest, booking or pass code" icon={<Search aria-hidden className="size-4" />} className="h-10 w-full sm:w-64" value={q} onChange={(e) => setQ(e.target.value)} />
          <Select aria-label="Lounge" value={lounge ?? ''} options={[{ value: '', label: 'Both lounges' }, ...state.lounges.map((l) => ({ value: l.id, label: l.name }))]} onChange={(e) => setLounge(e.target.value)} />
          <FilterChips
            label="Status"
            options={STATUSES}
            value={status as Reservation['status'] | undefined}
            counts={counts}
            total={searched.length}
            onChange={setStatus}
          />
        </div>
        {rows.length === 0 ? (
          <EmptyState title="No booking matches" action={<Button size="sm" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>} />
        ) : (
          <>
            <ul className="space-y-2 md:hidden">
              {rows.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setId(r.id)} className="w-full cursor-pointer rounded-panel bg-raised p-3 text-left text-sm">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{r.guestName}</span>
                      <Status status={r.status} />
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      {loungeName(r)} · {wita(r.startAt)} to {wita(r.endAt)} · {guests(r.quantity)} · {r.code}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="hidden md:block">
              <TableWrap label="Lounge bookings">
                <thead>
                  <tr>
                    {['Booking', 'Guest', 'Lounge', 'Time', 'Guests', 'Package', 'Booked by', 'Payment', 'Status'].map((h) => (
                      <th key={h} className={th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="cursor-pointer hover:bg-raised" onClick={() => setId(r.id)}>
                      <td className={td}>
                        <button type="button" className="cursor-pointer font-mono text-xs font-medium text-accent-text hover:underline">
                          {r.id}
                        </button>
                        <span className="block font-mono text-[11px] text-muted">{r.code}</span>
                      </td>
                      <td className={`${td} font-medium`}>{r.guestName}</td>
                      <td className={td}>{loungeName(r)}</td>
                      <td className={`${td} tabular`}>
                        {wita(r.startAt)} to {wita(r.endAt)}
                      </td>
                      <td className={`${td} tabular`}>{r.quantity}</td>
                      <td className={td}>{packageOf(r.packageId).name}</td>
                      <td className={td}>{SOURCE_LABEL[r.source]}</td>
                      <td className={td}>
                        <span className="tabular">{idr(r.amount)}</span>
                        <span className="block text-xs text-muted">{PAYMENT_LABEL[r.payment]}</span>
                      </td>
                      <td className={td}>
                        <Status status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
          </>
        )}
      </Card>
      {shown && <BookingDialog key={shown.id} booking={shown} onClose={() => setId()} />}
      {adding && (
        <BookingForm
          onClose={() => setAdding(false)}
          onBooked={(next) => {
            setAdding(false)
            setPaying(next)
          }}
        />
      )}
      {paying && (
        <PaymentDialog
          target={paying}
          onClose={() => {
            setPaying(undefined)
            setId(paying)
          }}
        />
      )}
    </>
  )
}
