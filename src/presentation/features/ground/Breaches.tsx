import { useState } from 'react'
import { VENDORS } from '@/domain/samples'
import { breachesOf, penaltyOf, SLA_CAUSES, type SlaBreach, type SlaCause } from '@/domain/sla'
import { idr } from '@/lib/format'
import { ReasonDialog, RecLink, RoleHint, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { EmptyState } from '../../ui/States'

const CAUSES = Object.entries(SLA_CAUSES).map(([value, label]) => ({ value, label }))

function Explain({ breach, onClose }: { breach: SlaBreach; onClose: () => void }) {
  const { act } = useAct()
  const [cause, setCause] = useState(breach.cause)
  return (
    <ReasonDialog
      open
      title={`${breach.service}, ${breach.minutes} minutes over`}
      label="Reason"
      confirm="Save"
      initial={breach.reason}
      onClose={onClose}
      onConfirm={(reason) => {
        if (act({ type: 'explainBreach', breachId: breach.id, cause, reason }, `${breach.id} updated`)) onClose()
      }}
    >
      <label className="block text-xs font-medium text-muted">
        Cause
        <Select className="mt-1.5 w-full" value={cause} options={CAUSES} onChange={(e) => setCause(e.target.value as SlaCause)} />
      </label>
    </ReasonDialog>
  )
}

/** Every breach with its cause. Only delays the partner caused count towards the penalty. */
export function Breaches({ vendor }: { vendor?: string }) {
  const { state } = useDemo()
  const [editing, setEditing] = useState<SlaBreach>()
  const list = breachesOf(state).filter((b) => !vendor || b.vendorId === vendor)
  const total = list.reduce((n, b) => n + penaltyOf(b), 0)
  return (
    <Card className="mt-4">
      <CardHeader title="SLA breaches" action={<RoleHint role="supervisor" />} />
      {list.length === 0 ? (
        <EmptyState title="No breaches on file">A task that starts or ends past the partner's margin appears here.</EmptyState>
      ) : (
        <TableWrap label="SLA breaches">
          <thead>
            <tr>
              {['Day', 'Partner', 'Service', 'Over', 'Cause and reason', 'Penalty', ''].map((h) => (
                <th key={h} className={th}>
                  {h || <span className="sr-only">Action</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((b) => (
              <tr key={b.id}>
                <td className={td}>{b.day}</td>
                <td className={td}>{VENDORS.find((v) => v.id === b.vendorId)?.name}</td>
                <td className={td}>
                  {b.service} {b.taskId && <RecLink id={b.taskId} />}
                </td>
                <td className={td}>
                  <Tag tone="warning">+{b.minutes} min</Tag>
                </td>
                <td className={td}>
                  <span className="block font-medium">{SLA_CAUSES[b.cause]}</span>
                  <span className="text-xs text-muted">{b.reason}</span>
                </td>
                <td className={`${td} tabular`}>{penaltyOf(b) ? idr(penaltyOf(b)) : 'None'}</td>
                <td className={td}>
                  <Button size="sm" onClick={() => setEditing(b)}>
                    Edit reason
                  </Button>
                </td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td colSpan={5} className="pt-3">
                Estimated penalty
              </td>
              <td colSpan={2} className="pt-3 tabular">
                {idr(total)}
              </td>
            </tr>
          </tbody>
        </TableWrap>
      )}
      {editing && <Explain breach={editing} onClose={() => setEditing(undefined)} />}
    </Card>
  )
}
