import { useState } from 'react'
import { Star } from 'lucide-react'
import { nextRequestStep, REQUEST_TYPES, requestDue, requestOpen, type ServiceRequest } from '@/domain/care'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { GuestPosition } from './GuestPosition'
import { due, requester, STEP_LABEL } from './requestParts'

/** Moves a request one step on. Ground staff and the concierge may both do it. */
export function AdvanceRequest({ request, variant = 'solid' }: { request: ServiceRequest; variant?: 'solid' | 'accent' }) {
  const { role } = useDemo()
  const { act } = useAct()
  if (!nextRequestStep(request)) return null
  return (
    <>
      {role !== 'staff' && <RoleHint role="concierge" />}
      <Button size="sm" variant={variant} onClick={() => act({ type: 'advanceRequest', serviceRequestId: request.id }, `${request.id} updated`)}>
        {STEP_LABEL[request.status]}
      </Button>
    </>
  )
}

export function RequestDialog({ request: r, onClose }: { request: ServiceRequest; onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [cancelling, setCancelling] = useState(false)
  const type = REQUEST_TYPES[r.kind]
  const { text, late } = due(state, r)
  const guest = state.guests.find((g) => g.id === r.guestId)
  const facts: [string, React.ReactNode][] = [
    ['For', <RecLink key="w" id={(r.guestId ?? r.flightId)!}>{requester(state, r)}</RecLink>],
    ['Place', r.place],
    ['Number', r.qty],
    ['Team', type.team === 'staff' ? 'Ground staff' : 'Concierge'],
    ['Wanted at', `${wita(r.wantedAt)} WITA`],
    ['Due', `${wita(requestDue(r))} WITA, ${text}`],
    ['Officer', r.officer ?? 'Nobody yet'],
    ['Raised by', r.raisedBy === 'guest' ? 'Guest app' : 'Concierge desk'],
  ]
  // The reason dialog replaces this one, so Escape closes only the dialog in front.
  if (cancelling)
    return (
      <ReasonDialog
        open
        title={`Cancel ${r.id}?`}
        label="Reason for the cancellation"
        confirm="Cancel request"
        onClose={() => setCancelling(false)}
        onConfirm={(reason) => {
          if (act({ type: 'cancelRequest', serviceRequestId: r.id, reason }, `${r.id} cancelled`)) setCancelling(false)
        }}
      />
    )
  return (
    <Modal
      title={type.name}
      kicker={r.id}
      onClose={onClose}
      footer={
        requestOpen(r) && (
          <>
            <Button size="sm" variant="ghost" onClick={() => setCancelling(true)}>
              Cancel request
            </Button>
            <AdvanceRequest request={r} variant="accent" />
          </>
        )
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <Status status={r.status} />
        {late && <span className="text-xs font-semibold text-danger">{text}</span>}
      </div>
      {guest && <GuestPosition guest={guest} />}
      {r.detail && <p className="mt-3 text-sm">{r.detail}</p>}
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-5 mb-2 text-sm font-semibold">Steps</h3>
      <ol className="space-y-1.5">
        {r.steps.map((s, i) => (
          <li key={i} className="flex gap-3 rounded-panel bg-raised px-3 py-2 text-sm">
            <span className="w-11 shrink-0 font-mono text-xs leading-5 text-muted">{wita(s.at)}</span>
            {s.text}
          </li>
        ))}
      </ol>
      {r.status === 'Done' && (
        <p className="mt-4 flex items-center gap-2 text-sm">
          {r.rating ? <Rating value={r.rating} /> : <span className="text-muted">Not rated. The guest rates it in the app.</span>}
        </p>
      )}
    </Modal>
  )
}

export function Rating({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`Rated ${value} of 5`} className="inline-flex">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden className={cn('size-4', n <= value ? 'fill-accent text-accent' : 'text-subtle')} />
      ))}
    </span>
  )
}
