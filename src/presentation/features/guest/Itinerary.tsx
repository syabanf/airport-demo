import { Link } from 'react-router'
import { Check, ScanFace } from 'lucide-react'
import { TOUCHPOINTS, type TouchpointId } from '@/domain/care'
import { wita } from '@/domain/time'
import { guests } from '@/lib/format'
import { cn } from '@/lib/cn'
import { SimTag } from '../../business/parts'
import { useAct } from '../../hooks/demo'
import { statusLabel } from '../../links'
import { Button } from '../../ui/Button'
import { PhoneCard, Screen } from '../phone'
import { GUEST, useMyJourney } from './useMyJourney'

interface Step {
  label: string
  time: string
  detail: string
  to?: string
  action?: string
}

function OneId() {
  const { state, guest } = useMyJourney()
  const { act } = useAct()
  const points = Object.entries(TOUCHPOINTS) as [TouchpointId, string][]
  const passed = (p: TouchpointId) => state.touchpoints.find((t) => t.guestId === GUEST && t.point === p)
  const next = points.find(([p]) => !passed(p))
  const method = guest?.biometricConsent ? 'face' : 'document'
  return (
    <PhoneCard>
      <p className="flex items-center justify-between text-sm font-semibold">
        One ID <SimTag />
      </p>
      <ol className="my-3 grid grid-cols-4 gap-2 text-center text-[11px]">
        {points.map(([p, label]) => {
          const pass = passed(p)
          return (
            <li key={p}>
              <span className={cn('mx-auto mb-1 grid size-9 place-items-center rounded-full', pass ? 'bg-success text-white' : 'bg-raised text-muted')}>{pass ? <Check aria-hidden className="size-4" /> : <ScanFace aria-hidden className="size-4" />}</span>
              {label}
              <span className="block text-muted tabular">{pass ? wita(pass.at) : 'Next'}</span>
            </li>
          )
        })}
      </ol>
      {next ? (
        <Button className="w-full" onClick={() => act({ type: 'passTouchpoint', guestId: GUEST, point: next[0], method }, `${next[1]} passed`)}>
          {method === 'face' ? 'Match my face' : 'Show my document'} at {next[1].toLowerCase()}
        </Button>
      ) : (
        <p className="text-center text-sm text-success">All checkpoints passed</p>
      )}
      <p className="mt-2 text-xs text-muted">{method === 'face' ? 'You gave consent. This demo captures no face.' : 'Face match is off in your profile, so an officer checks your document.'}</p>
    </PhoneCard>
  )
}

export function GuestItinerary() {
  const { state, journey, flight, trip, lounge, valet } = useMyJourney()
  const steps: (Step | false | undefined)[] = [
    { label: `${flight?.displayNo} lands`, time: flight ? wita(flight.estimatedAt) : '', detail: flight?.previousEstimate ? `Moved from ${wita(flight.previousEstimate)}. ${flight.stand}` : `On schedule. ${flight?.stand}`, to: '/guest/map', action: 'Find the way' },
    lounge
      ? { label: `${state.lounges.find((l) => l.id === lounge.loungeId)?.name}`, time: wita(lounge.startAt), detail: `${guests(lounge.quantity)} until ${wita(lounge.endAt)}, ${statusLabel(lounge.status).toLowerCase()}`, to: '/guest/lounge', action: 'Show pass' }
      : { label: 'Lounge', time: '', detail: 'Not booked yet', to: '/guest/lounge', action: 'Book' },
    trip && { label: 'Your car', time: wita(trip.pickupAt), detail: trip.proposedPickupAt ? 'The dispatcher is confirming a new pickup time' : `To ${trip.destination}, ${statusLabel(trip.status).toLowerCase()}`, to: `/guest/track?id=${trip.id}`, action: 'Follow the car' },
    valet && { label: 'Valet', time: '', detail: `${valet.plate}, bay ${valet.slotId}`, to: '/guest/ride', action: 'Bring my car' },
  ]
  return (
    <Screen title="Your journey" kicker={journey?.id} band="blue" back="/guest">
      <ol className="space-y-2">
        {steps
          .filter((x) => !!x)
          .map((s, i) => (
            <li key={s.label} className="flex gap-3 rounded-[22px] bg-card p-4 shadow-card">
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold', i === 0 ? 'bg-accent-strong text-white' : 'bg-raised')}>{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="flex justify-between gap-2 text-sm font-semibold">
                  {s.label}
                  <span className="tabular">{s.time}</span>
                </span>
                <span className="mt-0.5 block text-xs text-muted">{s.detail}</span>
                {s.to && (
                  <Link to={s.to} className="mt-2 inline-flex h-8 items-center rounded-full bg-raised px-3 text-xs font-semibold">
                    {s.action}
                  </Link>
                )}
              </span>
            </li>
          ))}
      </ol>
      <OneId />
      <PhoneCard>
        <p className="text-sm font-semibold">Arrival clearance</p>
        <p className="mt-1 text-xs text-muted">{journey?.clearance}. Immigration and customs officers decide, not this app.</p>
      </PhoneCard>
      <PhoneCard>
        <p className="mb-2 text-sm font-semibold">Updates</p>
        {journey?.notifications.length ? (
          <ul className="space-y-2">
            {journey.notifications.toReversed().map((n) => (
              <li key={n.at + n.text} className="text-sm">
                <span className="mr-2 font-mono text-xs text-muted">{wita(n.at)}</span>
                {n.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted">Changes to your flight and services appear here.</p>
        )}
      </PhoneCard>
    </Screen>
  )
}
