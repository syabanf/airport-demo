import { useState } from 'react'
import { Link } from 'react-router'
import { Accessibility, CarFront, CircleHelp, CupSoda, HandHelping, LocateFixed, Luggage, SearchX, Star, type LucideIcon } from 'lucide-react'
import { PLACES, REQUEST_KINDS, REQUEST_TYPES, requestDue, requestOpen, type RequestKind, type ServiceRequest } from '@/domain/care'
import { diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { Stepper } from '../../business/LoungeParts'
import { ReasonDialog, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { areaClass, Select } from '../../ui/Field'
import { PhoneCard, Screen } from '../phone'
import { GUEST, useMyJourney } from './useMyJourney'

const ICON: Partial<Record<RequestKind, LucideIcon>> = { luggage: Luggage, wheelchair: Accessibility, buggy: CarFront, porter: HandHelping, refreshment: CupSoda, lost: SearchX }
const KINDS = REQUEST_KINDS.filter((k) => REQUEST_TYPES[k].audience === 'guest')

function NewRequest({ kind, onClose }: { kind: RequestKind; onClose: () => void }) {
  const { lounge, state } = useMyJourney()
  const { act } = useAct()
  const here = lounge?.status === 'CheckedIn' ? (state.lounges.find((l) => l.id === lounge.loungeId)?.name ?? PLACES[1]) : PLACES[0]
  const [place, setPlace] = useState<string>(here)
  const [qty, setQty] = useState(1)
  const [detail, setDetail] = useState('')
  const type = REQUEST_TYPES[kind]
  const counted = kind === 'luggage' || kind === 'buggy' || kind === 'wheelchair'
  return (
    <PhoneCard>
      <p className="font-semibold">{type.name}</p>
      <p className="text-xs text-muted">
        {type.hint}. An officer responds within {type.minutes} minutes.
      </p>
      <label className="mt-4 block text-xs font-medium text-muted">
        Where are you
        <Select className="mt-1.5 w-full" value={place} options={PLACES.map((p) => ({ value: p, label: p }))} onChange={(e) => setPlace(e.target.value)} />
      </label>
      {counted && (
        <div className="mt-3 flex items-center justify-between text-sm">
          {kind === 'luggage' ? 'Bags' : 'People'} <Stepper label={kind === 'luggage' ? 'bags' : 'people'} value={qty} max={12} onChange={setQty} />
        </div>
      )}
      <label className="mt-3 block text-xs font-medium text-muted">
        Details
        <textarea rows={2} className={cn(areaClass, 'mt-1.5')} value={detail} onChange={(e) => setDetail(e.target.value)} />
      </label>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button onClick={onClose}>Back</Button>
        <Button variant="accent" onClick={() => act({ type: 'requestService', kind, guestId: GUEST, place, qty, detail }, 'Request sent') && onClose()}>
          Send
        </Button>
      </div>
    </PhoneCard>
  )
}

function RequestCard({ request: r, highlight }: { request: ServiceRequest; highlight: boolean }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [cancelling, setCancelling] = useState(false)
  const left = diffMin(requestDue(r), state.clock)
  return (
    <PhoneCard className={cn(highlight && 'ring-2 ring-accent')}>
      <p className="flex items-center justify-between gap-2 font-semibold">
        {REQUEST_TYPES[r.kind].name} <Status status={r.status} />
      </p>
      <p className="text-xs text-muted">
        {r.id} · {r.place}
        {requestOpen(r) && (left >= 0 ? ` · by ${wita(requestDue(r))}` : ` · ${-left} min late`)}
      </p>
      {r.detail && <p className="mt-2 text-sm">{r.detail}</p>}
      <ol className="mt-3 space-y-2 border-l-2 border-line pl-4">
        {r.steps.map((step) => (
          <li key={step.at + step.text} className="relative text-sm">
            <span aria-hidden className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-accent" />
            <span className="mr-2 font-mono text-xs text-muted">{wita(step.at)}</span>
            {step.text}
          </li>
        ))}
      </ol>
      {requestOpen(r) && (
        <div className="mt-3 flex gap-2">
          <Link to={`/guest/track?id=${r.id}`} className={buttonStyles({ variant: 'solid', size: 'sm' })}>
            <LocateFixed aria-hidden className="size-4" /> Follow
          </Link>
          <Button size="sm" variant="ghost" onClick={() => setCancelling(true)}>
            Cancel request
          </Button>
        </div>
      )}
      {r.status === 'Done' && (
        <div className="mt-3 flex items-center gap-1" role="group" aria-label="Rate the service">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={`${n} stars`} aria-pressed={r.rating === n} onClick={() => act({ type: 'rateRequest', serviceRequestId: r.id, rating: n }, 'Thank you')} className="cursor-pointer p-1">
              <Star aria-hidden className={cn('size-5', n <= (r.rating ?? 0) ? 'fill-accent text-accent' : 'text-subtle')} />
            </button>
          ))}
        </div>
      )}
      <ReasonDialog open={cancelling} title={`Cancel ${r.id}?`} label="Reason" confirm="Cancel the request" initial="No longer needed" onClose={() => setCancelling(false)} onConfirm={(reason) => act({ type: 'cancelRequest', serviceRequestId: r.id, reason }, 'Request cancelled') && setCancelling(false)} />
    </PhoneCard>
  )
}

export function GuestRequests() {
  const { requests } = useMyJourney()
  const [kind, setKind] = useState<RequestKind>()
  const [id] = useParam('id')
  return (
    <Screen title="Ask for help" kicker="An officer comes to you" back="/guest">
      {kind ? (
        <NewRequest kind={kind} onClose={() => setKind(undefined)} />
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {KINDS.map((k) => {
            const Icon = ICON[k] ?? CircleHelp
            return (
              <button key={k} type="button" onClick={() => setKind(k)} className="flex min-h-24 cursor-pointer flex-col justify-between gap-2 rounded-[20px] bg-card p-3.5 text-left shadow-card active:scale-[0.97]">
                <Icon aria-hidden className="size-5" />
                <span>
                  <span className="block text-sm font-semibold">{REQUEST_TYPES[k].name}</span>
                  <span className="text-xs text-muted">within {REQUEST_TYPES[k].minutes} min</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
      {requests.toReversed().map((r) => (
        <RequestCard key={r.id} request={r} highlight={r.id === id} />
      ))}
    </Screen>
  )
}
