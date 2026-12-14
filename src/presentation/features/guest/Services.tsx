import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Car, CircleParking, ConciergeBell, HandHelping, Sofa, type LucideIcon } from 'lucide-react'
import { CATALOGUE, item } from '@/domain/catalogue'
import type { ServiceCode, ServiceLine } from '@/domain/model'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { Stepper } from '../../business/LoungeParts'
import { Status } from '../../business/parts'
import { useAct } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { areaClass } from '../../ui/Field'
import { PhoneCard, Screen } from '../phone'
import { JOURNEY, useMyJourney } from './useMyJourney'

const ICON: Partial<Record<ServiceCode, LucideIcon>> = { 'SVC-LNG': Sofa, 'SVC-TRP': Car, 'SVC-VLT': CircleParking }
/** Where a confirmed service lives in the app. */
const WHERE: Partial<Record<ServiceCode, string>> = { 'SVC-LNG': '/guest/lounge', 'SVC-TRP': '/guest/ride', 'SVC-VLT': '/guest/ride' }
const OFFERED = CATALOGUE.filter((c) => c.guestFacing)

function Order() {
  const { state, order, lines } = useMyJourney()
  const { act } = useAct()
  const navigate = useNavigate()
  const [change, setChange] = useState('')
  return (
    <>
      <PhoneCard>
        <p className="text-sm font-semibold">Your services · {order?.id}</p>
        <ul className="mt-3 divide-y divide-line">
          {lines.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
              <span className="min-w-0">
                {item(l.serviceCode).name}
                {l.qty > 1 && <span className="text-muted"> × {l.qty}</span>}
                {WHERE[l.serviceCode] && l.status !== 'Cancelled' && (
                  <Link to={WHERE[l.serviceCode]!} className="block text-xs font-medium text-accent-text">
                    Open
                  </Link>
                )}
              </span>
              <Status status={l.status} />
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">Billed to {state.accounts.find((a) => a.id === order?.accountId)?.name}.</p>
      </PhoneCard>
      <PhoneCard>
        <label className="text-sm font-semibold">
          Change something
          <textarea rows={2} className={cn(areaClass, 'mt-2 font-normal')} placeholder="One more guest in the lounge" value={change} onChange={(e) => setChange(e.target.value)} />
        </label>
        <Button
          variant="solid"
          className="mt-2 w-full"
          disabled={!change.trim()}
          onClick={() => {
            if (act({ type: 'requestService', kind: 'other', guestId: 'PAX-001', place: 'Arrival hall', qty: 1, detail: `Change ${order?.id}: ${change.trim()}` }, 'Sent to the concierge')) navigate('/guest/requests')
          }}
        >
          Send to the concierge
        </Button>
      </PhoneCard>
    </>
  )
}

function Quotation({ lines }: { lines: readonly ServiceLine[] }) {
  const { order, thread } = useMyJourney()
  const { act } = useAct()
  const navigate = useNavigate()
  if (!order) return null
  const total = lines.reduce((t, l) => t + l.qty * l.unitPrice, 0)
  // Ground handling and catering belong to the account, so the concierge confirms an order that holds them.
  const mine = lines.every((l) => item(l.serviceCode).guestFacing)
  function askToConfirm() {
    const sent = act({ type: 'askConcierge', text: `Please confirm quotation ${order?.id}, ${idr(total)}.` }, 'Sent to the concierge')
    if (sent && thread?.mode !== 'person') act({ type: 'callConcierge' }, 'A concierge takes over')
    navigate('/guest/concierge')
  }
  return (
    <PhoneCard>
      <p className="text-sm font-semibold">Your quotation · version {order.quoteVersion}</p>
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
      <p className="mt-1 text-xs text-muted">Demo prices, valid until {wita(order.quoteValidUntil)} WITA. Billed to your account.</p>
      {mine ? (
        <Button variant="accent" className="mt-4 w-full" onClick={() => act({ type: 'confirmOrder', orderId: order.id, quoteVersion: order.quoteVersion }, 'Services confirmed')}>
          Confirm {idr(total)}
        </Button>
      ) : (
        <>
          <p className="mt-3 rounded-xl bg-info-soft px-3 py-2 text-xs text-info-text">This quotation includes aircraft services. Your concierge confirms it for the account.</p>
          <Button variant="accent" className="mt-3 w-full" onClick={askToConfirm}>
            Ask the concierge to confirm
          </Button>
        </>
      )}
    </PhoneCard>
  )
}

function Picker() {
  const { state } = useMyJourney()
  const { act } = useAct()
  const prices = state.tariffs.find((t) => t.status === 'Active')?.prices
  const [qty, setQty] = useState<Partial<Record<ServiceCode, number>>>({ 'SVC-LNG': 2, 'SVC-TRP': 1 })
  const codes = OFFERED.map((c) => c.code).filter((c) => qty[c])
  const total = codes.reduce((n, c) => n + (prices?.[c] ?? 0) * (qty[c] ?? 0), 0)
  return (
    <>
      {OFFERED.map((c) => {
        const Icon = ICON[c.code] ?? ConciergeBell
        const n = qty[c.code] ?? 0
        return (
          <div key={c.code} className={cn('rounded-[22px] bg-card p-4 shadow-card', n > 0 && 'ring-2 ring-accent')}>
            <label className="flex cursor-pointer items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-raised">
                <Icon aria-hidden className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{c.name}</span>
                <span className="text-xs text-muted tabular">
                  {idr(prices?.[c.code] ?? 0)}
                  {c.defaultQty > 1 && ' per guest'}
                </span>
              </span>
              <input type="checkbox" className="size-5 accent-[var(--color-accent)]" checked={n > 0} onChange={() => setQty({ ...qty, [c.code]: n ? 0 : c.defaultQty })} />
            </label>
            {n > 0 && c.defaultQty > 1 && (
              <div className="mt-3 flex items-center justify-between text-sm">
                Guests <Stepper label="lounge guests" value={n} max={6} onChange={(v) => setQty({ ...qty, [c.code]: v })} />
              </div>
            )}
          </div>
        )
      })}
      <Button variant="accent" className="w-full" disabled={codes.length === 0} onClick={() => act({ type: 'quoteOrder', journeyId: JOURNEY, codes, qty }, 'Quotation ready')}>
        Get a quotation, {idr(total)}
      </Button>
      <p className="text-xs text-muted">Your account representative arranges ground handling and catering for the aircraft.</p>
    </>
  )
}

export function GuestServices() {
  const { lines } = useMyJourney()
  const quoted = lines.length > 0 && lines.every((l) => l.status === 'Quoted')
  return (
    <Screen title="Services" kicker="For your journey" back="/guest">
      {quoted ? <Quotation lines={lines} /> : lines.length > 0 ? <Order /> : <Picker />}
      <div className="grid grid-cols-2 gap-2.5">
        <Link to="/guest/lounge" className="rounded-[20px] bg-card p-4 text-sm font-semibold shadow-card">
          <Sofa aria-hidden className="mb-3 size-5" /> Book a lounge for later
        </Link>
        <Link to="/guest/requests" className="rounded-[20px] bg-card p-4 text-sm font-semibold shadow-card">
          <HandHelping aria-hidden className="mb-3 size-5" /> Luggage, wheelchair, help
        </Link>
      </div>
    </Screen>
  )
}
