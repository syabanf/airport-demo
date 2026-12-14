import { useState } from 'react'
import { Check, Sparkles, X } from 'lucide-react'
import { shiftText } from '@/domain/roster'
import type { RosterPlan } from '@/domain/workforce'
import { ReasonDialog, RoleHint } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { staffName } from './parts'

/** Proposed shift changes with the reason for each one. Nothing moves before a supervisor approves. */
export function RosterProposal({ plan }: { plan: RosterPlan }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [rejecting, setRejecting] = useState(false)
  return (
    <Card className="mb-4">
      <CardHeader title="Roster proposal" action={<span className="font-mono text-xs text-muted">{plan.id}</span>} />
      <p className="flex items-start gap-1.5 text-sm text-body">
        <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-info-text" />
        Open staff hours fall from {plan.before} to {plan.after}. Based on today's flights and tasks, two people for a heavy or regional aircraft and one for the rest.
      </p>
      <p className="mt-1 text-xs text-muted">The rule does not know rest times, pay or personal plans. Ask each person before you approve.</p>
      <ul className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
        {plan.items.map((i) => {
          const staff = state.staff.find((s) => s.id === i.staffId)
          return (
            <li key={i.staffId} className="rounded-panel bg-raised p-3 text-sm">
              <p className="font-medium">{staffName(state, i.staffId)}</p>
              <p className="tabular">
                {staff && <span className="text-muted">{shiftText(staff)}</span>} → <span className="font-semibold">{shiftText(i)}</span>
              </p>
              <p className="mt-1 text-xs text-muted">{i.reason}</p>
            </li>
          )
        })}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="solid" onClick={() => act({ type: 'approveRoster', planId: plan.id }, `${plan.id} approved`)}>
          <Check aria-hidden className="size-3.5" /> Approve
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setRejecting(true)}>
          <X aria-hidden className="size-3.5" /> Reject
        </Button>
        <RoleHint role="supervisor" />
      </div>
      <ReasonDialog
        open={rejecting}
        title={`Reject ${plan.id}`}
        label="Why reject it?"
        confirm="Reject"
        onClose={() => setRejecting(false)}
        onConfirm={(reason) => {
          if (act({ type: 'rejectRoster', planId: plan.id, reason }, `${plan.id} rejected`)) setRejecting(false)
        }}
      />
    </Card>
  )
}
