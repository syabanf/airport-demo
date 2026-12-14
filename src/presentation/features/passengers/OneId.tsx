import { Check, IdCard, ScanFace } from 'lucide-react'
import { TOUCHPOINTS, type TouchpointId } from '@/domain/care'
import type { Guest } from '@/domain/model'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { useAct, useDemo } from '../../hooks/demo'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { GuestPosition } from './GuestPosition'
import { maskedGuest } from './journey'

const POINTS = Object.keys(TOUCHPOINTS) as TouchpointId[]

/** Four touchpoints of one guest. The next open one takes a simulated face match or a document check by an officer. */
export function OneIdStrip({ guest }: { guest: Guest }) {
  const { state } = useDemo()
  const { act } = useAct()
  const passes = state.touchpoints.filter((t) => t.guestId === guest.id)
  const next = POINTS.find((p) => !passes.some((t) => t.point === p))
  const pass = (point: TouchpointId, method: 'face' | 'document') => act({ type: 'passTouchpoint', guestId: guest.id, point, method }, `${guest.name} passed ${TOUCHPOINTS[point]}`)
  return (
    <li className="rounded-panel bg-raised p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{maskedGuest(guest)}</span>
        <StatusPill tone={guest.biometricConsent ? 'success' : 'neutral'}>{guest.biometricConsent ? 'Face match allowed' : 'Documents only'}</StatusPill>
      </div>
      <GuestPosition guest={guest} />
      <ol className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
        {POINTS.map((p) => {
          const done = passes.find((t) => t.point === p)
          return (
            <li key={p} className={cn('rounded-xl border px-3 py-2', done ? 'border-success bg-success-soft' : p === next ? 'border-line-strong bg-card' : 'border-line')}>
              <span className="flex items-center gap-1.5 font-medium">
                {done && <Check aria-hidden className="size-3.5 text-success" />}
                {TOUCHPOINTS[p]}
              </span>
              <span className="block text-xs text-muted">{done ? `${wita(done.at)}, ${done.method === 'face' ? 'face match' : 'document'}` : p === next ? 'Next' : 'Not yet'}</span>
            </li>
          )
        })}
      </ol>
      {next ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">{TOUCHPOINTS[next]}</span>
          <Button size="sm" variant={guest.biometricConsent ? 'solid' : 'soft'} onClick={() => pass(next, 'face')}>
            <ScanFace aria-hidden className="size-3.5" /> Simulate face match
          </Button>
          <Button size="sm" variant={guest.biometricConsent ? 'soft' : 'solid'} onClick={() => pass(next, 'document')}>
            <IdCard aria-hidden className="size-3.5" /> Document checked
          </Button>
        </div>
      ) : (
        <p className="mt-3 text-xs text-success">All four touchpoints passed.</p>
      )}
    </li>
  )
}
