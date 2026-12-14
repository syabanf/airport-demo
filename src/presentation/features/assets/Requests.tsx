import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ROLES } from '@/domain/catalogue'
import { engineers, technicianProblem, type MaintenanceRequest } from '@/domain/cmms'
import { whenText } from '@/domain/days'
import { MODULE_IDS, MODULE_NAMES, type ModuleId } from '@/domain/devices'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { PageIntro, ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { FactGrid } from '../../ui/Headline'
import { EmptyState } from '../../ui/States'
import { PriorityTag, TargetLink } from './shared'

const STATUSES: ReadonlyArray<{ value: MaintenanceRequest['status']; label: string }> = [
  { value: 'New', label: 'New' },
  { value: 'Converted', label: 'Converted' },
  { value: 'Rejected', label: 'Rejected' },
]
const MODULES = MODULE_IDS.map((value) => ({ value, label: `${value} ${MODULE_NAMES[value]}` }))

function Detail({ request: r }: { request: MaintenanceRequest }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [ownerId, setOwnerId] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const technician = engineers(state).find((x) => x.id === ownerId)
  const problem = technician && technicianProblem(state, technician, { dueAt: state.clock })
  const device = state.devices.find((d) => d.id === r.deviceId)
  return (
    <Card>
      <CardHeader title={r.title} action={<><PriorityTag priority={r.priority} /><Status status={r.status} /></>} />
      <p className="text-sm text-body">{r.detail || 'No details given.'}</p>
      <FactGrid
        className="mt-4 grid-cols-2"
        facts={[
          ['Reported by', ROLES[r.raisedBy].name],
          ['Reported at', `${whenText(r.raisedAt, state.clock)} WITA`],
          ['Module', `${r.module} ${MODULE_NAMES[r.module]}`],
          ['Location', r.location],
          ['Asset or device', <TargetLink key="t" assetId={r.assetId} deviceId={r.deviceId} />],
          ['Device status', device ? <Status key="d" status={device.status} /> : 'Not a device'],
        ]}
      />
      {r.status === 'New' && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <label className="block text-xs font-medium text-muted">
            Technician
            <Select
              className="mt-1.5 w-full"
              value={ownerId}
              options={[{ value: '', label: 'Assign later' }, ...engineers(state).map((x) => ({ value: x.id, label: `${x.name}, ${wita(x.shiftStart)}–${wita(x.shiftEnd)}` }))]}
              onChange={(e) => setOwnerId(e.target.value)}
            />
          </label>
          {problem && <p className="text-xs font-medium text-danger">{problem}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="accent" onClick={() => act({ type: 'decideRequest', mrId: r.id, decision: 'convert', ownerId: ownerId || undefined }, 'Work order opened')}>
              Convert to work order
            </Button>
            <Button onClick={() => setRejecting(true)}>Reject</Button>
            <RoleHint role="engineer" />
          </div>
          <p className="text-xs text-muted">The priority sets the due time: urgent 2 hours, high 4, medium 8, low 24.</p>
        </div>
      )}
      {r.workOrderId && (
        <p className="mt-4 rounded-panel bg-success-soft p-3 text-sm text-success">
          Continues in <RecLink id={r.workOrderId} />
        </p>
      )}
      {r.reason && <p className="mt-4 rounded-panel bg-raised p-3 text-sm">Rejected: {r.reason}</p>}
      <ReasonDialog
        open={rejecting}
        title={`Reject ${r.id}`}
        label="Reason, sent to the person who reported it"
        confirm="Reject request"
        onClose={() => setRejecting(false)}
        onConfirm={(reason) => {
          if (act({ type: 'decideRequest', mrId: r.id, decision: 'reject', reason }, 'Request rejected')) setRejecting(false)
        }}
      />
    </Card>
  )
}

export function Requests() {
  const { state } = useDemo()
  const [params, setParams] = useSearchParams()
  const status = STATUSES.find((s) => s.value === params.get('status'))?.value
  const module = MODULE_IDS.find((m) => m === params.get('module'))
  const set = (key: string, value?: string) =>
    setParams(
      (p) => {
        if (value) p.set(key, value)
        else p.delete(key)
        if (key !== 'id') p.delete('id')
        return p
      },
      { replace: true },
    )
  const tally = <K extends string>(keys: readonly K[], of: (r: MaintenanceRequest) => K, rows: readonly MaintenanceRequest[]) => Object.fromEntries(keys.map((k) => [k, rows.filter((r) => of(r) === k).length])) as Record<K, number>
  const inModule = state.requests.filter((r) => !module || r.module === module)
  const list = inModule.filter((r) => !status || r.status === status).toReversed()
  const selected = state.requests.find((r) => r.id === params.get('id')) ?? list.find((r) => r.status === 'New') ?? list[0]
  return (
    <>
      <PageIntro>Faults reported from every module land here. Turn one into a work order, or send it back with a reason.</PageIntro>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Card>
          <CardHeader title="Inbox" />
          <FilterChips label="Status" options={STATUSES} value={status} counts={tally(['New', 'Converted', 'Rejected'], (r) => r.status, inModule)} total={inModule.length} onChange={(v) => set('status', v)} />
          <FilterChips<ModuleId> label="Module" className="mt-2" options={MODULES} value={module} counts={tally(MODULE_IDS, (r) => r.module, state.requests)} total={state.requests.length} onChange={(v) => set('module', v)} />
          <ul className="mt-4 space-y-1.5">
            {list.map((r) => (
              <li key={r.id}>
                <Link to={`?${new URLSearchParams({ ...Object.fromEntries(params), id: r.id })}`} replace aria-current={r.id === selected?.id ? 'true' : undefined} className={cn('flex items-center justify-between gap-3 rounded-panel p-3 text-sm', r.id === selected?.id ? 'bg-accent-soft' : 'bg-raised hover:bg-control')}>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 font-mono text-xs text-muted">
                      {r.id} {r.module} <PriorityTag priority={r.priority} />
                    </span>
                    <span className="mt-1 block truncate font-medium">{r.title}</span>
                    <span className="block truncate text-xs text-muted">{r.location}</span>
                  </span>
                  <Status status={r.status} />
                </Link>
              </li>
            ))}
          </ul>
          {list.length === 0 && (
            <EmptyState title="No requests match" action={<Button size="sm" onClick={() => setParams({}, { replace: true })}>Show all requests</Button>}>
              Staff report a fault from any module page.
            </EmptyState>
          )}
        </Card>
        {selected && <Detail key={selected.id} request={selected} />}
      </div>
    </>
  )
}
