import { useState } from 'react'
import { Link } from 'react-router'
import { CalendarPlus } from 'lucide-react'
import { cmmsKpis, lastDone, nextDue, planOrder, planStatus, targetName, type PmPlan } from '@/domain/cmms'
import { addDays, dayOf, daysBetween, dayText } from '@/domain/days'
import { nameIn } from '@/domain/recordKit'
import { cn } from '@/lib/cn'
import { ratioText } from '@/lib/format'
import { Kpi, KpiRow, LinkButton, PageIntro, RecLink, RoleHint, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { TargetLink } from './shared'

const STATUSES = [
  { value: 'Overdue', label: 'Overdue' },
  { value: 'DueToday', label: 'Due today' },
  { value: 'Planned', label: 'Planned' },
] as const
const STRIP_DAYS = 14
const weekday = (day: string) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(day).getUTCDay()]

/** Two weeks from today. Overdue plans wait in the first column. */
function Strip({ selectedId }: { selectedId?: string }) {
  const { state } = useDemo()
  const today = dayOf(state.clock)
  const columns = [
    { key: 'Overdue', top: 'Late', plans: state.pmPlans.filter((p) => nextDue(p) < today) },
    ...Array.from({ length: STRIP_DAYS }, (_, i) => addDays(today, i)).map((day) => ({ key: dayText(day), top: weekday(day), plans: state.pmPlans.filter((p) => nextDue(p) === day) })),
  ]
  return (
    <div role="region" aria-label="Next two weeks" tabIndex={0} className="-mx-5 overflow-x-auto px-5 pb-1 outline-none">
      <ol className="grid min-w-[1260px] grid-cols-15 gap-1.5">
        {columns.map((c, i) => (
          <li key={c.key} className={cn('min-h-32 rounded-panel p-2', i === 0 ? 'bg-danger-soft' : i === 1 ? 'bg-accent-soft' : 'bg-raised')}>
            <p className="text-[11px] text-muted">{i === 1 ? 'Today' : c.top}</p>
            <p className="mb-2 text-xs font-semibold tabular">{c.key}</p>
            <ul className="space-y-1">
              {c.plans.map((p) => (
                <li key={p.id}>
                  <Link to={`?id=${p.id}`} replace aria-label={`${p.title}, ${targetName(state, p)}`} className={cn('block rounded-lg border bg-card px-1.5 py-1 text-[11px] leading-tight hover:border-fg', p.id === selectedId ? 'border-fg' : 'border-line')}>
                    <span className="line-clamp-2 font-medium">{p.title}</span>
                    <span className="block truncate text-muted">{targetName(state, p)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  )
}

function PlanDetail({ plan }: { plan: PmPlan }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [days, setDays] = useState(String(plan.intervalDays))
  const order = planOrder(state, plan)
  return (
    <Card>
      <CardHeader title={plan.title} action={<Status status={planStatus(state, plan)} />} />
      <p className="text-sm">
        <span className="font-mono text-xs text-muted">{plan.id}</span> <TargetLink assetId={plan.assetId} deviceId={plan.deviceId} />
      </p>
      <p className="mt-2 text-sm text-body">
        Takes about {plan.estMin} minutes. Last done {dayText(lastDone(plan))}, next on {dayText(nextDue(plan))}.
        {plan.partId && <> Usual part: <RecLink id={plan.partId} className="font-sans text-sm">{nameIn(state.spareParts, plan.partId)}</RecLink>.</>}
      </p>
      <form
        className="mt-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          act({ type: 'setPmInterval', planId: plan.id, intervalDays: Number(days) }, 'Interval changed')
        }}
      >
        <label className="w-32 text-xs font-medium text-muted">
          Every (days)
          <Input type="number" min={1} max={365} className="mt-1.5 h-10" value={days} onChange={(e) => setDays(e.target.value)} />
        </label>
        <Button type="submit">Save interval</Button>
        <RoleHint role="engineer" />
      </form>
      <h3 className="mt-5 mb-2 text-sm font-semibold">Checklist</h3>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-body">
        {plan.checklist.map((label) => (
          <li key={label}>{label}</li>
        ))}
      </ol>
      <h3 className="mt-5 mb-2 text-sm font-semibold">Runs</h3>
      <ul className="space-y-1.5 text-sm">
        {order && (
          <li className="flex items-center justify-between gap-2 rounded-panel bg-raised px-3 py-2">
            <RecLink id={order.id} /> <Status status={order.status} />
          </li>
        )}
        {plan.runs.toReversed().map((r) => {
          const late = daysBetween(r.due, r.done)
          return (
            <li key={r.done} className="flex items-center justify-between gap-2 rounded-panel bg-raised px-3 py-2">
              <span className="tabular">{dayText(r.done)}</span>
              <span className={late > 0 ? 'text-xs font-medium text-warning' : 'text-xs text-success'}>{late > 0 ? `${late} day${late > 1 ? 's' : ''} late` : 'On time'}</span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export function PmPlans() {
  const { state } = useDemo()
  const { act } = useAct()
  const [status, setStatus] = useParam('status')
  const [id] = useParam('id')
  const plans = state.pmPlans.toSorted((a, b) => nextDue(a).localeCompare(nextDue(b)))
  const counts = Object.fromEntries(STATUSES.map((s) => [s.value, plans.filter((p) => planStatus(state, p) === s.value).length])) as Record<(typeof STATUSES)[number]['value'], number>
  const shown = plans.filter((p) => !status || planStatus(state, p) === status)
  const selected = plans.find((p) => p.id === id) ?? shown[0]
  const { compliance } = cmmsKpis(state)
  const open = state.workOrders.filter((w) => w.planId && w.status !== 'Closed').length
  return (
    <>
      <PageIntro
        action={
          <>
            <RoleHint role="engineer" />
            <LinkButton to="/data/pmPlans" size="md">Add or edit plans</LinkButton>
            <Button variant="accent" onClick={() => act({ type: 'generatePmOrders', days: 0 }, 'Due work orders opened')}>
              <CalendarPlus aria-hidden className="size-4" /> Open due work orders
            </Button>
          </>
        }
      >
        Service that repeats for assets and devices. Closing a work order sets the next date of its plan.
      </PageIntro>
      <KpiRow>
        <Kpi label="Compliance" value={ratioText(compliance.num, compliance.den)} sub={`${compliance.num} of ${compliance.den} on time`} basis="Runs finished on or before their due day / all runs due in the last 90 days, overdue plans included" to="/assets/pm" />
        <Kpi label="Overdue" value={counts.Overdue} tone={counts.Overdue ? 'danger' : 'success'} basis="Plans whose next day is before today" to="/assets/pm?status=Overdue" />
        <Kpi label="Due today" value={counts.DueToday} basis="Plans whose next day is today" to="/assets/pm?status=DueToday" />
        <Kpi label="Open orders" value={open} basis="Preventive work orders opened from a plan and not closed" to="/assets/work-orders?type=Preventive" />
      </KpiRow>
      <Card className="mb-4">
        <CardHeader
          title="Next two weeks"
          action={
            <Button size="sm" onClick={() => act({ type: 'generatePmOrders', days: 7 }, 'Work orders opened for the week')}>
              Open orders for 7 days
            </Button>
          }
        />
        <Strip selectedId={selected?.id} />
      </Card>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Plans" />
          <FilterChips label="Status" options={STATUSES} value={STATUSES.find((s) => s.value === status)?.value} counts={counts} total={plans.length} onChange={setStatus} className="mb-4" />
          {shown.length === 0 ? (
            <EmptyState title="No plan has this status" action={<Button size="sm" onClick={() => setStatus(undefined)}>Show all plans</Button>} />
          ) : (
            <TableWrap label="Preventive plans">
              <thead>
                <tr>
                  {['Service', 'Asset or device', 'Every', 'Last done', 'Next due', 'Status', 'Order'].map((h) => (
                    <th key={h} className={th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => {
                  const order = planOrder(state, p)
                  return (
                    <tr key={p.id} className={p.id === selected?.id ? 'bg-raised' : undefined}>
                      <td className={td}>
                        <Link to={`?${new URLSearchParams({ ...(status ? { status } : {}), id: p.id })}`} replace className="font-medium hover:underline">
                          {p.title}
                        </Link>
                      </td>
                      <td className={td}><TargetLink assetId={p.assetId} deviceId={p.deviceId} /></td>
                      <td className={`${td} tabular`}>{p.intervalDays} days</td>
                      <td className={`${td} tabular`}>{dayText(lastDone(p))}</td>
                      <td className={`${td} tabular`}>{dayText(nextDue(p))}</td>
                      <td className={td}><Status status={planStatus(state, p)} /></td>
                      <td className={td}>{order ? <RecLink id={order.id} /> : <span className="text-muted">–</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </TableWrap>
          )}
        </Card>
        {selected && <PlanDetail key={`${selected.id}-${selected.intervalDays}`} plan={selected} />}
      </div>
    </>
  )
}
