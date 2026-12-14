import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Check, Printer } from 'lucide-react'
import { allOrders, engineers, isLate, labourCost, missingWork, orderCost, partsCost, technicianProblem } from '@/domain/cmms'
import { whenText } from '@/domain/days'
import type { WorkOrder, WorkOrderStatus } from '@/domain/model'
import { nameIn } from '@/domain/recordKit'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { PageIntro, ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { FactGrid } from '../../ui/Headline'
import { EmptyState } from '../../ui/States'
import { JobCard } from './JobCard'
import { PriorityTag, TargetLink } from './shared'
import { Checklist, Evidence, Finding, Labour, PartsUsed } from './WorkSections'

const STEPS: ReadonlyArray<{ status: WorkOrderStatus; label: string }> = [
  { status: 'Draft', label: 'Draft' },
  { status: 'Approved', label: 'Approved' },
  { status: 'Assigned', label: 'Assigned' },
  { status: 'InProgress', label: 'In progress' },
  { status: 'PendingVerification', label: 'Verification' },
  { status: 'Closed', label: 'Closed' },
]

function LifeCycle({ wo }: { wo: WorkOrder }) {
  const now = STEPS.findIndex((s) => s.status === wo.status)
  return (
    <ol aria-label="Life cycle" className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
      {STEPS.map((s, i) => {
        const done = i < now || wo.status === 'Closed'
        return (
          <li key={s.status} aria-current={i === now ? 'step' : undefined} className={cn('flex items-center gap-2 rounded-panel border px-3 py-2 text-xs font-medium', i === now && !done ? 'border-accent bg-accent-soft text-accent-text' : 'border-line bg-card', done ? 'text-success' : i > now && 'text-muted')}>
            <span className={cn('grid size-5 shrink-0 place-items-center rounded-full text-[11px]', done ? 'bg-success-soft' : 'bg-control')}>{done ? <Check aria-hidden className="size-3" /> : i + 1}</span>
            {s.label}
          </li>
        )
      })}
    </ol>
  )
}

/** The one step that moves the order on, with what is still missing. */
function NextStep({ wo }: { wo: WorkOrder }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [staffId, setStaffId] = useState(wo.ownerId)
  const [returning, setReturning] = useState(false)
  const step = (title: string, inspectionResult?: 'pass' | 'fail') => act({ type: 'workOrderStep', workOrderId: wo.id, inspectionResult }, title)
  const missing = missingWork(wo)
  const technician = engineers(state).find((x) => x.id === staffId)
  const problem = technician && technicianProblem(state, technician, wo)
  const canAssign = wo.status === 'Draft' || wo.status === 'Approved' || wo.status === 'Assigned' || wo.status === 'InProgress'
  const assign = () => act({ type: 'assignWorkOrder', workOrderId: wo.id, staffId }, 'Technician assigned')
  return (
    <Card>
      <CardHeader title="Next step" action={<RoleHint role="engineer" />} />
      {canAssign && (
        <div className="mb-4">
          <label className="block text-xs font-medium text-muted">
            Technician
            <Select
              className="mt-1.5 w-full"
              value={staffId}
              options={[{ value: '', label: 'Pick a technician' }, ...engineers(state).map((x) => ({ value: x.id, label: `${x.name}, ${wita(x.shiftStart)}–${wita(x.shiftEnd)}` }))]}
              onChange={(e) => setStaffId(e.target.value)}
            />
          </label>
          {problem && <p className="mt-1.5 text-xs font-medium text-danger">{problem}</p>}
          {(staffId !== wo.ownerId || wo.status === 'Approved') && (
            <Button className="mt-2 w-full" variant={wo.status === 'Approved' ? 'accent' : 'soft'} disabled={!staffId} onClick={assign}>
              Assign {technician?.name ?? 'technician'}
            </Button>
          )}
        </div>
      )}
      {wo.status === 'Draft' && (
        <Button variant="accent" className="w-full" onClick={() => step(`${wo.id} approved`)}>
          Approve work order
        </Button>
      )}
      {wo.status === 'Assigned' && (
        <Button variant="accent" className="w-full" onClick={() => step(`${wo.id} started`)}>
          Start work
        </Button>
      )}
      {wo.status === 'InProgress' && (
        <>
          <p className={cn('mb-3 rounded-panel p-3 text-sm', missing.length ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success')}>{missing.length ? `Before the inspection: ${missing.join(', ')}.` : wo.checklist ? 'The work is complete. Record the inspection result.' : 'Ready for the inspection. The checklist, parts and finding are optional on this order.'}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="accent" onClick={() => step('Inspection passed', 'pass')}>
              Inspection passed
            </Button>
            <Button onClick={() => step('Inspection failed', 'fail')}>Inspection failed</Button>
          </div>
        </>
      )}
      {wo.status === 'PendingVerification' && (
        <>
          <p className="mb-3 text-sm text-body">The inspection {wo.inspectionResult === 'pass' ? 'passed. Check the record, then close it.' : 'failed. Send the order back for repair.'}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {wo.inspectionResult === 'pass' && (
              <Button variant="accent" onClick={() => step(`${wo.id} closed`)}>
                Verify and close
              </Button>
            )}
            <Button variant={wo.inspectionResult === 'pass' ? 'soft' : 'accent'} onClick={() => setReturning(true)}>
              Send back
            </Button>
          </div>
        </>
      )}
      {wo.status === 'Closed' && (
        <p className="rounded-panel bg-success-soft p-3 text-sm text-success">
          Closed {wo.closedAt && `at ${whenText(wo.closedAt, state.clock)}`} after a passed inspection. Closed work stays as evidence.
        </p>
      )}
      {wo.assetId && !wo.deviceId && wo.status !== 'Draft' && state.assets.some((a) => a.id === wo.assetId && (a.availability === 'MaintenanceHold' || a.availability === 'UnderMaintenance')) && (
        <p className="mt-3 text-xs text-muted">
          <RecLink id={wo.assetId} /> is on hold. Closing this order does not release it: the engineer does that on the asset page.
        </p>
      )}
      {wo.deviceId && wo.status !== 'Closed' && <p className="mt-3 text-xs text-muted">Starting the work sets the device to maintenance. Closing it brings the device back online.</p>}
      <ReasonDialog
        open={returning}
        title={`Send ${wo.id} back`}
        label="What must the technician correct?"
        confirm="Send back"
        onClose={() => setReturning(false)}
        onConfirm={(reason) => {
          if (act({ type: 'reopenWorkOrder', workOrderId: wo.id, reason }, `${wo.id} sent back`)) setReturning(false)
        }}
      />
    </Card>
  )
}

function Source({ wo }: { wo: WorkOrder }) {
  const id = wo.mrId ?? wo.planId
  if (id) return <RecLink id={id} />
  return <>{wo.pointId ? <Link to="/assets/environment" className="text-accent-text hover:underline">Inspection point {wo.pointId}</Link> : wo.type === 'Condition-based' && !wo.checklist ? 'Maintenance hold' : 'Opened by hand'}</>
}

export function WorkOrderDetail() {
  const { workOrderId } = useParams()
  const { state } = useDemo()
  const [printing, setPrinting] = useState(false)
  const wo = allOrders(state).find((w) => w.id === workOrderId)
  if (!wo)
    return (
      <EmptyState title={`${workOrderId} does not exist`} action={<Link to="/assets/work-orders" className={buttonStyles({ variant: 'solid', size: 'sm' })}>All work orders</Link>}>
        The link may be old. Search the list by id.
      </EmptyState>
    )
  const locked = wo.status !== 'InProgress'
  return (
    <>
      <PageIntro
        action={
          <>
            <Link to="/assets/work-orders" className={buttonStyles({ variant: 'card' })}>All work orders</Link>
            <Button variant="card" onClick={() => setPrinting(true)}>
              <Printer aria-hidden className="size-4" /> Job card
            </Button>
          </>
        }
      >
        <span className="font-mono text-xs">{wo.id}</span> {wo.type} work on <TargetLink assetId={wo.assetId} deviceId={wo.deviceId} />
      </PageIntro>
      <LifeCycle wo={wo} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader
              title={wo.title}
              action={
                <>
                  {isLate(wo, state.clock) && <Tag tone="danger">Late</Tag>}
                  <PriorityTag priority={wo.priority} />
                  <Status status={wo.status} />
                </>
              }
            />
            {wo.note && <p className="mb-4 text-sm text-body">{wo.note}</p>}
            <FactGrid
              className="grid-cols-2 sm:grid-cols-4"
              facts={[
                ['Technician', wo.ownerId ? nameIn(state.staff, wo.ownerId) : 'Not assigned'],
                ['Due', whenText(wo.dueAt, state.clock)],
                ['Opened', whenText(wo.createdAt, state.clock)],
                ['Source', <Source key="s" wo={wo} />],
                ['Parts', idr(partsCost(wo))],
                ['Labour', `${idr(labourCost(wo))} · ${wo.labourMin ?? 0} min`],
                ['Total cost', idr(orderCost(wo))],
                ['Downtime', wo.downtimeMin === undefined ? 'Not recorded' : `${wo.downtimeMin} min`],
              ]}
            />
          </Card>
          <Checklist wo={wo} locked={locked} />
          <PartsUsed wo={wo} locked={locked} />
          <Evidence wo={wo} locked={locked} />
        </div>
        <div className="min-w-0 space-y-4">
          <NextStep key={`${wo.status}-${wo.ownerId}`} wo={wo} />
          <Labour wo={wo} locked={locked} />
          <Finding wo={wo} locked={locked} />
          <Card>
            <CardHeader title="History" />
            <ol className="space-y-2 text-sm">
              {wo.history.map((h, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-24 shrink-0 font-mono text-xs text-muted">{whenText(h.at, state.clock)}</span>
                  <span className="min-w-0">{h.text.replace('PendingVerification', 'Waiting for verification').replace('InProgress', 'Work started')}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
      {printing && <JobCard wo={wo} onClose={() => setPrinting(false)} />}
    </>
  )
}
