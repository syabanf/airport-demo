import { Link, Navigate, useSearchParams } from 'react-router'
import { Plus, Search } from 'lucide-react'
import { cmmsKpis, engineers, isLate, orderCost, PRIORITIES, targetName } from '@/domain/cmms'
import { whenText } from '@/domain/days'
import type { WorkOrder, WorkOrderStatus } from '@/domain/model'
import { nameIn } from '@/domain/recordKit'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { LinkButton, PageIntro, RoleHint, Status, TableWrap, td, th } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { PriorityTag } from './shared'
import { WorkOrderForm } from './WorkOrderForm'

const STATUSES: ReadonlyArray<{ value: WorkOrderStatus; label: string }> = [
  { value: 'Draft', label: 'Draft' },
  { value: 'Approved', label: 'Approved' },
  { value: 'Assigned', label: 'Assigned' },
  { value: 'InProgress', label: 'In progress' },
  { value: 'PendingVerification', label: 'Pending verification' },
  { value: 'Closed', label: 'Closed' },
]
const TYPES: ReadonlyArray<WorkOrder['type']> = ['Corrective', 'Preventive', 'Condition-based']
const any = (label: string, values: readonly string[]) => [{ value: '', label }, ...values.map((v) => ({ value: v, label: v }))]

export function WorkOrders() {
  const { state } = useDemo()
  const [params, setParams] = useSearchParams()
  const get = (key: string) => params.get(key) ?? ''
  const patch = (next: Record<string, string | undefined>) =>
    setParams(
      (p) => {
        for (const [key, value] of Object.entries(next)) {
          if (value) p.set(key, value)
          else p.delete(key)
        }
        return p
      },
      { replace: true },
    )

  const opened = params.get('id')
  if (opened) return <Navigate to={`/assets/work-orders/${opened}`} replace />

  const archive = get('view') === 'archive'
  const status = STATUSES.find((s) => s.value === get('status'))?.value
  const late = get('late') === '1'
  const q = get('q').toLowerCase()
  const source = archive ? state.pastJobs : state.workOrders
  const scoped = source
    .filter((w) => (!get('type') || w.type === get('type')) && (!get('priority') || (w.priority ?? 'Medium') === get('priority')) && (!get('tech') || w.ownerId === get('tech')))
    .filter((w) => !late || isLate(w, state.clock))
    .filter((w) => !q || `${w.id} ${w.title} ${targetName(state, w)} ${w.assetId ?? ''} ${w.deviceId ?? ''}`.toLowerCase().includes(q))
  const rows = scoped.filter((w) => !status || w.status === status).toReversed()
  const counts = scoped.reduce<Partial<Record<WorkOrderStatus, number>>>((m, w) => ((m[w.status] = (m[w.status] ?? 0) + 1), m), {})
  const kpis = cmmsKpis(state)

  return (
    <>
      <PageIntro
        action={
          <>
            <RoleHint role="engineer" />
            <LinkButton to="/data/workOrders" size="md">Edit list</LinkButton>
            <Button variant="accent" onClick={() => patch({ new: '1' })}>
              <Plus aria-hidden className="size-4" /> New work order
            </Button>
          </>
        }
      >
        Every repair, planned service and condition check, from draft to verified. {kpis.backlog} are open, {kpis.late} are late.
      </PageIntro>
      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Input className="h-10 w-full sm:w-64" icon={<Search className="size-4" />} placeholder="Search id, job, asset or device" aria-label="Search work orders" value={get('q')} onChange={(e) => patch({ q: e.target.value })} />
          <Select aria-label="Type" value={get('type')} options={any('All types', TYPES)} onChange={(e) => patch({ type: e.target.value })} />
          <Select aria-label="Priority" value={get('priority')} options={any('All priorities', PRIORITIES)} onChange={(e) => patch({ priority: e.target.value })} />
          <Select aria-label="Technician" value={get('tech')} options={[{ value: '', label: 'All technicians' }, ...engineers(state).map((x) => ({ value: x.id, label: x.name }))]} onChange={(e) => patch({ tech: e.target.value })} />
          <Button size="sm" variant={late ? 'solid' : 'soft'} aria-pressed={late} onClick={() => patch({ late: late ? undefined : '1' })}>
            Late only
          </Button>
          <Button size="sm" variant={archive ? 'solid' : 'soft'} aria-pressed={archive} onClick={() => patch({ view: archive ? undefined : 'archive', status: undefined })}>
            Before today <span className="tabular opacity-60">{state.pastJobs.length}</span>
          </Button>
        </div>
        <FilterChips label="Status" options={archive ? STATUSES.slice(-1) : STATUSES} value={status} counts={counts} total={scoped.length} onChange={(v) => patch({ status: v })} className="mb-4" />
        {rows.length === 0 ? (
          <EmptyState title="No work orders match" action={<Button size="sm" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>}>
            Change the filters or open a new work order.
          </EmptyState>
        ) : (
          <>
            <div className="hidden md:block">
              <TableWrap label="Work orders">
                <thead>
                  <tr>
                    {['Order', 'Asset or device', 'Type', 'Priority', 'Technician', 'Due', 'Cost', 'Status'].map((h) => (
                      <th key={h} className={th}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((w) => (
                    <tr key={w.id} className="hover:bg-raised">
                      <td className={td}>
                        <Link to={`/assets/work-orders/${w.id}`} className="block hover:underline">
                          <span className="block font-mono text-xs text-accent-text">{w.id}</span>
                          <span className="font-medium">{w.title}</span>
                        </Link>
                      </td>
                      <td className={td}>{targetName(state, w)}</td>
                      <td className={td}>{w.type}</td>
                      <td className={td}><PriorityTag priority={w.priority} /></td>
                      <td className={td}>{w.ownerId ? nameIn(state.staff, w.ownerId) : <span className="text-muted">Not assigned</span>}</td>
                      <td className={cn(td, 'tabular', isLate(w, state.clock) && 'font-semibold text-danger')}>{whenText(w.dueAt, state.clock)}</td>
                      <td className={cn(td, 'tabular')}>{orderCost(w) ? idr(orderCost(w)) : '–'}</td>
                      <td className={td}><Status status={w.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
            <ul className="space-y-2 md:hidden">
              {rows.map((w) => (
                <li key={w.id}>
                  <Link to={`/assets/work-orders/${w.id}`} className="block rounded-panel bg-raised p-3 text-sm">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-accent-text">{w.id}</span> <Status status={w.status} />
                    </span>
                    <span className="mt-1 block font-medium">{w.title}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      {targetName(state, w)} · due {whenText(w.dueAt, state.clock)} <PriorityTag priority={w.priority} />
                      {isLate(w, state.clock) && <Tag tone="danger">Late</Tag>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      {get('new') === '1' && <WorkOrderForm key={get('device') || get('asset')} target={get('device') || get('asset') || undefined} onClose={() => patch({ new: undefined, device: undefined, asset: undefined })} />}
    </>
  )
}
