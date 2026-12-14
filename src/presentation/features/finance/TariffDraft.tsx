import { useState } from 'react'
import type { TariffVersion } from '@/domain/model'
import { ReasonDialog, RoleHint } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { ConfirmDialog } from '../../ui/ConfirmDialog'

/** The draft that waits for the checker. */
export function TariffDraft({ draft }: { draft: TariffVersion }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [dialog, setDialog] = useState<'approve' | 'reject'>()
  const close = () => setDialog(undefined)
  const active = state.tariffs.find((t) => t.status === 'Active')
  return (
    <div className="mt-4 rounded-panel bg-raised p-3 text-sm">
      <p>
        <span className="font-mono text-xs">{draft.id}</span> waits for approval: {draft.note}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="accent" onClick={() => setDialog('approve')}>
          Approve {draft.id}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setDialog('reject')}>
          Reject
        </Button>
        <RoleHint role="financeChecker" />
      </div>
      <ConfirmDialog
        open={dialog === 'approve'}
        title={`Approve ${draft.id}?`}
        confirm="Approve tariff"
        onClose={close}
        onConfirm={() => {
          if (act({ type: 'approveTariff', tariffId: draft.id }, `${draft.id} active`)) close()
        }}
      >
        New quotations and parking exits use it from now. {active?.id} stays on confirmed orders and invoices.
      </ConfirmDialog>
      <ReasonDialog
        open={dialog === 'reject'}
        title={`Reject ${draft.id}?`}
        label="Why reject it?"
        confirm="Reject tariff"
        onClose={close}
        onConfirm={(reason) => {
          if (act({ type: 'rejectTariff', tariffId: draft.id, reason }, `${draft.id} rejected`)) close()
        }}
      />
    </div>
  )
}
