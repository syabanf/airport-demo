import type { ReactNode } from 'react'
import { useState } from 'react'
import { Sparkles, X } from 'lucide-react'
import type { Advice } from '@/domain/bms'
import type { Priority } from '@/domain/cmms'
import { whenText } from '@/domain/days'
import { ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Tag, type Tone } from '../../ui/Badge'
import { Button } from '../../ui/Button'

const PRIORITY_TONE: Record<Priority, Tone> = { Urgent: 'danger', High: 'warning', Medium: 'info', Low: 'neutral' }
/** Orders opened by a rule carry no priority and count as medium. */
export const PriorityTag = ({ priority = 'Medium' }: { priority?: Priority }) => <Tag tone={PRIORITY_TONE[priority]}>{priority}</Tag>

/** Opens the new work order form with its target filled in. */
export const newOrderPath = (target: { assetId?: string; deviceId?: string }) =>
  `/assets/work-orders?new=1&${target.deviceId ? `device=${target.deviceId}` : `asset=${target.assetId}`}`

export function TargetLink({ assetId, deviceId }: { assetId?: string; deviceId?: string }) {
  const { state } = useDemo()
  const id = deviceId ?? assetId
  if (!id) return <span className="text-muted">No asset</span>
  const name = (deviceId ? state.devices : state.assets).find((x) => x.id === id)?.name ?? id
  return <RecLink id={id} className="font-sans text-sm">{name}</RecLink>
}

/** A worked-out proposal with its evidence. The engineer accepts it with `accept` or rejects it with a reason. */
export function AdviceCard({ advice, accept }: { advice: Advice; accept: ReactNode }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [rejecting, setRejecting] = useState(false)
  const rejected = state.rejectedAdvice.find((r) => r.id === advice.id)
  const facts: ReadonlyArray<readonly [string, string]> = [
    ['Evidence', advice.evidence.join(' · ')],
    ['Impact', advice.impact],
    ['Confidence', advice.confidence],
    ['Limitations', advice.limitations],
  ]
  return (
    <div className="rounded-panel border border-line-strong bg-raised p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-info-soft text-info-text">
          <Sparkles aria-hidden className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            {advice.title} <Status status={rejected ? 'Rejected' : 'Pending'} />
          </p>
          <p className="mt-1 text-sm text-body">{advice.why}</p>
        </div>
      </div>
      <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
        {facts.map(([label, text]) => (
          <div key={label}>
            <dt className="font-semibold text-muted">{label}</dt>
            <dd className="mt-0.5 text-body">{text}</dd>
          </div>
        ))}
      </dl>
      {rejected ? (
        <p className="mt-3 text-xs text-muted">
          Rejected at {whenText(rejected.at, state.clock)}: {rejected.reason}
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {accept}
          <Button size="sm" variant="ghost" onClick={() => setRejecting(true)}>
            <X aria-hidden className="size-3.5" /> Reject
          </Button>
          <RoleHint role="engineer" />
        </div>
      )}
      <ReasonDialog
        open={rejecting}
        title={`Reject: ${advice.title}`}
        label="Why reject it?"
        confirm="Reject"
        onClose={() => setRejecting(false)}
        onConfirm={(reason) => {
          if (act({ type: 'rejectAdvice', adviceId: advice.id, title: advice.title, reason }, 'Proposal rejected')) setRejecting(false)
        }}
      />
    </div>
  )
}
