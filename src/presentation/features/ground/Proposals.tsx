import { useState } from 'react'
import { Check, Sparkles, X } from 'lucide-react'
import type { Proposal } from '@/domain/model'
import { wita } from '@/domain/time'
import { ReasonDialog, RecLink, RoleHint } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { CandidateList, staffName } from './parts'
import { Popover } from '../../ui/Popover'

const KIND_LABEL: Record<Proposal['kind'], string> = {
  assignment: 'Assignment plan',
  'task-reschedule': 'Task reschedule',
  'trip-reschedule': 'Pickup change',
  'backup-asset': 'Backup equipment',
}

export function ProposalPanel({ proposal }: { proposal: Proposal }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [rejecting, setRejecting] = useState(false)
  const conflicts = proposal.items.filter((i) => i.conflict).length
  return (
    <div className="rounded-panel border border-line-strong bg-raised p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-muted">{proposal.id}</span>
        <span className="text-sm font-semibold">{KIND_LABEL[proposal.kind]}</span>
        {conflicts > 0 ? <Tag tone="danger">{conflicts} conflict{conflicts > 1 ? 's' : ''}</Tag> : <Tag tone="success">No conflicts</Tag>}
      </div>
      <p className="mt-1 flex items-start gap-1.5 text-xs text-muted">
        <Sparkles aria-hidden className="mt-0.5 size-3 shrink-0" /> {proposal.reason}. A rule made this plan, so check it before you approve.
      </p>
      <ul className="mt-3 space-y-1.5">
        {proposal.items.map((i) => {
          const task = state.tasks.find((t) => t.id === i.targetId)
          return (
            <li key={i.targetId} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-card px-3 py-2 text-sm">
              <RecLink id={i.targetId} />
              <span className="min-w-0 flex-1 truncate text-body">{task?.name ?? 'Trip'}</span>
              {i.staffId && <span className="text-xs text-muted">{staffName(state, i.staffId)}</span>}
              {i.assetId && <RecLink id={i.assetId} />}
              {i.newStart && task && (
                <span className="font-mono text-xs tabular">
                  {wita(task.startAt)} → <span className="font-semibold text-fg">{wita(i.newStart)}</span>
                </span>
              )}
              {i.conflict && <span className="w-full text-xs text-danger">{i.conflict}</span>}
              {task && proposal.kind === 'assignment' && (
                <Popover
                  width="w-72"
                  trigger={(props) => (
                    <button type="button" {...props} className="cursor-pointer text-xs font-medium text-accent-text hover:underline">
                      Change
                    </button>
                  )}
                >
                  {(close) => <CandidateList task={task} onPick={close} />}
                </Popover>
              )}
            </li>
          )
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="solid" disabled={conflicts > 0} title={conflicts ? 'Resolve conflicts first' : undefined} onClick={() => act({ type: 'approveProposal', proposalId: proposal.id }, `${proposal.id} approved`)}>
          <Check aria-hidden className="size-3.5" /> Approve
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setRejecting(true)}>
          <X aria-hidden className="size-3.5" /> Reject
        </Button>
        <RoleHint role="supervisor" />
      </div>
      <ReasonDialog
        open={rejecting}
        title={`Reject ${proposal.id}`}
        label="Why reject it?"
        confirm="Reject"
        onClose={() => setRejecting(false)}
        onConfirm={(reason) => {
          if (act({ type: 'rejectProposal', proposalId: proposal.id, reason }, `${proposal.id} rejected`)) setRejecting(false)
        }}
      />
    </div>
  )
}
