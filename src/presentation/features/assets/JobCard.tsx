import { checklistOf, FAILURE_CODES, isOpen, labourCost, orderCost, targetName } from '@/domain/cmms'
import { whenText } from '@/domain/days'
import type { WorkOrder } from '@/domain/model'
import { nameIn } from '@/domain/recordKit'
import { idr } from '@/lib/format'
import { DocumentDialog, Paper } from '../../business/Document'
import { useDemo } from '../../hooks/demo'
import { statusLabel } from '../../links'

/** The job card a technician takes along. The QR opens the order by its id. */
export function JobCard({ wo, onClose }: { wo: WorkOrder; onClose: () => void }) {
  const { state } = useDemo()
  const parts = wo.parts ?? []
  const checklist = wo.checklist ?? (isOpen(wo) ? checklistOf(wo) : [])
  return (
    <DocumentDialog title={`Job card ${wo.id}`} onClose={onClose}>
      <Paper
        kind="Maintenance job card"
        number={wo.id}
        facts={[
          { label: 'Job', value: wo.title },
          { label: 'Asset or device', value: `${targetName(state, wo)} (${wo.deviceId ?? wo.assetId ?? 'no id'})` },
          { label: 'Type and priority', value: `${wo.type}, ${wo.priority ?? 'Medium'}` },
          { label: 'Technician', value: wo.ownerId ? nameIn(state.staff, wo.ownerId) : 'Not assigned' },
          { label: 'Due', value: `${whenText(wo.dueAt, state.clock)} WITA` },
          { label: 'Status', value: statusLabel(wo.status) },
        ]}
        rows={[
          ...parts.map((p) => ({ label: `${p.qty} × ${nameIn(state.spareParts, p.partId)}`, value: idr(p.qty * p.price) })),
          { label: `Labour, ${wo.labourMin ?? 0} minutes`, value: idr(labourCost(wo)) },
          { label: 'Total', value: idr(orderCost(wo)), strong: true },
        ]}
        qr={{ text: `BEA-AIMS/WO/${wo.id}`, label: `QR code for ${wo.id}` }}
      >
        <div className="text-sm">
          {checklist.length > 0 && <p className="mb-2 font-semibold">Checklist</p>}
          <ul className="space-y-1.5">
            {checklist.map((i) => (
              <li key={i.label} className="flex items-center gap-2">
                <span aria-hidden className="grid size-4 place-items-center border border-neutral-900 text-[11px] leading-none">{i.done ? '✓' : ''}</span>
                {i.label}
                <span className="sr-only">{i.done ? 'done' : 'open'}</span>
              </li>
            ))}
          </ul>
          {wo.failureCode && (
            <p className="mt-4">
              <span className="font-semibold">Finding:</span> {FAILURE_CODES.find((f) => f.value === wo.failureCode)?.label}. {wo.rootCause}
            </p>
          )}
          <div className="mt-8 grid grid-cols-2 gap-8 text-xs text-neutral-600">
            <p className="border-t border-neutral-400 pt-1">Technician</p>
            <p className="border-t border-neutral-400 pt-1">Verified by</p>
          </div>
        </div>
      </Paper>
    </DocumentDialog>
  )
}
