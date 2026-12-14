import { useState } from 'react'
import { item, ROLES } from '@/domain/catalogue'
import type { ServiceOrder } from '@/domain/model'
import { idr } from '@/lib/format'
import { ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { lineAmount, lineInfo } from './lineInfo'

/** Every line of an order: price, what it waits on, its records, and a cancel button until work starts. */
export function OrderLines({ order }: { order: ServiceOrder }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [cancel, setCancel] = useState<string | null>(null)
  return (
    <>
      <ul className="space-y-2">
        {state.lines
          .filter((l) => l.orderId === order.id)
          .map((line) => {
            const info = lineInfo(state, line)
            return (
              <li key={line.id} className="rounded-panel bg-raised p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted">{line.id}</span>
                  <span className="font-semibold">{item(line.serviceCode).name}</span>
                  <Status status={line.status} />
                  <span className="ml-auto tabular">
                    {line.qty} × {idr(line.unitPrice)} = <span className="font-semibold">{idr(lineAmount(line))}</span>
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-body">
                  <span className="font-semibold">Waiting on:</span> {info.waiting}. <span className="font-semibold">Next:</span> {info.unlock}.
                </p>
                <p className="mt-1 text-xs text-muted">
                  Tariff {line.tariffVersionId} · owner {ROLES[line.ownerRole].name} · {info.billable ? 'billable' : 'not billable yet'}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {info.links.map((id) => (
                    <RecLink key={id} id={id} />
                  ))}
                  {order.confirmedAt && (line.status === 'Confirmed' || line.status === 'Scheduled') && (
                    <span className="ml-auto flex items-center gap-2">
                      <RoleHint role="concierge" />
                      <Button size="sm" variant="ghost" onClick={() => setCancel(line.id)}>
                        Cancel line
                      </Button>
                    </span>
                  )}
                </div>
              </li>
            )
          })}
      </ul>
      <ReasonDialog
        open={!!cancel}
        title={`Cancel ${cancel}?`}
        label="Reason for the cancellation"
        confirm="Cancel line"
        onClose={() => setCancel(null)}
        onConfirm={(reason) => {
          if (cancel && act({ type: 'cancelLine', lineId: cancel, reason }, `${cancel} cancelled`)) setCancel(null)
        }}
      >
        The seats, bay, trip and tasks of this line are released. Add the service again with Amend order.
      </ReasonDialog>
    </>
  )
}
