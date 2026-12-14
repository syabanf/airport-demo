import { Link, useSearchParams } from 'react-router'
import type { WorkOrder, WorkOrderStatus } from '@/domain/model'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { LinkButton, PageIntro, RecLink, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'

const STATUSES: ReadonlyArray<{ value: WorkOrderStatus; label: string }> = [
  { value: 'Approved', label: 'Approved' },
  { value: 'Assigned', label: 'Assigned' },
  { value: 'InProgress', label: 'In progress' },
  { value: 'PendingVerification', label: 'Pending verification' },
  { value: 'Closed', label: 'Closed' },
]
const NEXT: Partial<Record<WorkOrderStatus, string>> = {
  Draft: 'Approve',
  Approved: 'Assign to engineer',
  Assigned: 'Start work',
  PendingVerification: 'Verify and close',
}

function Detail({ wo }: { wo: WorkOrder }) {
  const { act } = useAct()
  const step = (inspectionResult?: 'pass' | 'fail') => act({ type: 'workOrderStep', workOrderId: wo.id, inspectionResult }, `${wo.id} updated`)
  return (
    <Card>
      <CardHeader title={wo.title} action={<Status status={wo.status} />} />
      <p className="text-xs text-muted">
        <span className="font-mono">{wo.id}</span> · {wo.type} · asset <RecLink id={wo.assetId} /> · owner {wo.ownerId} · due {wita(wo.dueAt)} WITA
      </p>
      {wo.inspectionResult && <p className="mt-2 text-sm">Inspection: {wo.inspectionResult === 'pass' ? 'passed' : 'failed'}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {wo.status === 'InProgress' ? (
          <>
            <Button variant="solid" onClick={() => step('pass')}>
              Record inspection: pass
            </Button>
            <Button variant="soft" onClick={() => step('fail')}>
              Record inspection: fail
            </Button>
          </>
        ) : (
          NEXT[wo.status] && (
            <Button variant="solid" onClick={() => step()}>
              {NEXT[wo.status]}
            </Button>
          )
        )}
      </div>
      <p className="mt-3 text-xs text-muted">Closing a work order does not release the asset. The engineer releases it on the asset page after a passed inspection.</p>
      <ol className="mt-4 space-y-1.5 text-sm">
        {wo.history.map((h, i) => (
          <li key={i} className="flex gap-3">
            <span className="w-12 shrink-0 font-mono text-xs text-muted">{wita(h.at)}</span>
            {h.text}
          </li>
        ))}
      </ol>
    </Card>
  )
}

export function WorkOrders() {
  const { state } = useDemo()
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') as WorkOrderStatus | null) ?? undefined
  const list = [...state.workOrders].reverse().filter((w) => !status || w.status === status)
  const selected = state.workOrders.find((w) => w.id === params.get('id')) ?? list[0]
  const counts = state.workOrders.reduce<Partial<Record<WorkOrderStatus, number>>>((m, w) => ((m[w.status] = (m[w.status] ?? 0) + 1), m), {})
  return (
    <>
      <PageIntro action={<LinkButton to="/data/workOrders">Edit work order list</LinkButton>}>Corrective, preventive and condition-based work orders: Draft → Approved → Assigned → In progress → Pending verification → Closed.</PageIntro>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card>
          <CardHeader title="Work orders" />
          <FilterChips
            label="Status"
            options={STATUSES}
            value={status}
            counts={counts}
            total={state.workOrders.length}
            onChange={(v) =>
              setParams(
                (p) => {
                  if (v) p.set('status', v)
                  else p.delete('status')
                  return p
                },
                { replace: true },
              )
            }
          />
          <ul className="mt-3 space-y-1.5">
            {list.length === 0 && (
              <li>
                <EmptyState title="No work orders match" action={<Button size="sm" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>} />
              </li>
            )}
            {list.map((w) => (
              <li key={w.id}>
                <Link to={`?id=${w.id}`} className={cn('flex items-center justify-between gap-2 rounded-panel p-3 text-sm', w.id === selected?.id ? 'bg-accent-soft' : 'bg-raised hover:bg-control')}>
                  <span className="min-w-0">
                    <span className="block font-mono text-xs">{w.id}</span>
                    <span className="block truncate">{w.title}</span>
                  </span>
                  <Status status={w.status} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        {selected ? <Detail wo={selected} /> : <EmptyState title="No work order selected" />}
      </div>
    </>
  )
}
