import { useState } from 'react'
import type { Correction } from '@/domain/commerce'
import { openExceptions } from '@/domain/commerceRules'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { LinkButton, ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'
import { ExceptionRow } from './InvoicePayments'

function CorrectionRow({ c, selected }: { c: Correction; selected: boolean }) {
  const { act } = useAct()
  const [rejecting, setRejecting] = useState(false)
  return (
    <li className={cn('rounded-panel bg-raised p-4 text-sm', selected && 'ring-2 ring-accent')}>
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs font-semibold">{c.id}</span>
        {c.kind === 'void' ? 'Void' : 'Credit note'} on <RecLink id={c.invoiceId} />
        <span className="font-semibold tabular">{idr(c.amount)}</span>
        <Status status={c.status} className="ml-auto" />
      </p>
      <p className="mt-1 text-xs text-muted">
        {wita(c.createdAt)} {c.reason}
        {c.decidedAt && ` · decided ${wita(c.decidedAt)}${c.decision ? `: ${c.decision}` : ''}`}
      </p>
      {c.status === 'Pending' && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="accent" onClick={() => act({ type: 'decideCorrection', correctionId: c.id, approve: true, reason: '' }, `${c.id} approved`)}>
            Approve
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setRejecting(true)}>
            Reject
          </Button>
          <RoleHint role="financeChecker" />
        </div>
      )}
      <ReasonDialog
        open={rejecting}
        title={`Reject ${c.id}?`}
        label="Why reject it?"
        confirm="Reject"
        onClose={() => setRejecting(false)}
        onConfirm={(reason) => {
          if (act({ type: 'decideCorrection', correctionId: c.id, approve: false, reason }, `${c.id} rejected`)) setRejecting(false)
        }}
      />
    </li>
  )
}

export function Corrections() {
  const { state } = useDemo()
  const [id] = useParam('id')
  const exceptions = openExceptions(state)
  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader title="Voids and credit notes" />
        {state.corrections.length === 0 ? (
          <EmptyState title="No correction yet" action={<LinkButton to="/finance/invoices">Open invoices</LinkButton>}>
            The maker requests a void or a credit note on an issued invoice. The checker decides it here.
          </EmptyState>
        ) : (
          <ul className="space-y-2">
            {state.corrections.toReversed().map((c) => (
              <CorrectionRow key={c.id} c={c} selected={c.id === id} />
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title="Payments to match" />
        {exceptions.length === 0 ? (
          <EmptyState title="Every payment is matched">A transfer above the open amount waits here.</EmptyState>
        ) : (
          <ul className="space-y-2">
            {exceptions.map((p) => (
              <ExceptionRow key={p.id} payment={p} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
