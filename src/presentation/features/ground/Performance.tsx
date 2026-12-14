import { useNavigate } from 'react-router'
import { item } from '@/domain/catalogue'
import type { Task } from '@/domain/model'
import { VENDOR_HISTORY, VENDORS } from '@/domain/samples'
import { diffMin, wita } from '@/domain/time'
import { percent, ratioText } from '@/lib/format'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { Kpi, KpiRow, PageIntro, RecLink, SimTag, Status, TableWrap, td, th } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Card, CardHeader } from '../../ui/Card'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'


type VendorId = 'VEN-001' | 'VEN-002'

/** Start delay beyond the vendor SLA counts as late. Unfinished tasks are not judged. */
function lateness(task: Task, slaMinutes: number) {
  if (!task.actualStart) return null
  const startDelay = diffMin(task.actualStart, task.startAt)
  const endDelay = task.actualEnd ? diffMin(task.actualEnd, task.endAt) : 0
  return { startDelay, endDelay, late: startDelay > slaMinutes || endDelay > slaMinutes }
}

export function Performance() {
  const { state } = useDemo()
  const navigate = useNavigate()
  const [vendor, setVendor] = useParam('vendor')
  const vendorOf = (t: Task) => {
    const staffId = state.assignments.find((a) => a.taskId === t.id && a.state !== 'Replaced')?.staffId
    return state.staff.find((s) => s.id === staffId)?.vendorId
  }
  const tasks = state.tasks.filter((t) => t.status !== 'Cancelled' && (!vendor || vendorOf(t) === vendor))
  const sla = (t: Task) => VENDORS.find((v) => v.id === vendorOf(t))?.slaMinutes ?? 5
  const judged = tasks.map((t) => ({ t, l: lateness(t, sla(t)) })).filter((x) => x.l)
  const onTime = judged.filter((x) => !x.l?.late).length
  const options = VENDORS.map((v) => ({ value: v.id as VendorId, label: v.name.replace(' (fictional)', '') }))
  const counts = Object.fromEntries(VENDORS.map((v) => [v.id, state.tasks.filter((t) => vendorOf(t) === v.id).length]))

  return (
    <>
      <PageIntro>Planned against actual times from the task records, and each partner's service level.</PageIntro>
      <KpiRow>
        <Kpi label="On-time tasks" value={ratioText(onTime, judged.length)} sub={`${onTime} of ${judged.length} started tasks`} basis="Started tasks within the vendor SLA minutes / started tasks" to="/ground" />
        <Kpi label="Late tasks" value={judged.length - onTime} tone={judged.length - onTime ? 'warning' : undefined} basis="Start or end later than the SLA allows" to="/ground" />
        <Kpi label="Verified" value={tasks.filter((t) => t.status === 'Verified').length} sub={`of ${tasks.length} tasks`} basis="Supervisor-verified tasks in this filter" to="/ground" />
        <Kpi label="Partners" value={VENDORS.length} basis="Fictional ground and mobility partners" to="/ground/performance" />
      </KpiRow>
      <Card>
        <CardHeader title="Planned vs actual" action={<FilterChips label="Filter by vendor" options={options} value={vendor as VendorId | undefined} counts={counts} total={state.tasks.length} onChange={setVendor} />} />
        {tasks.length === 0 ? (
          <EmptyState title="No task records yet">Confirm a service order and run the tasks. Late or on-time follows from the records.</EmptyState>
        ) : (
          <TableWrap label="Planned vs actual task times">
            <thead>
              <tr>
                <th className={th}>Task</th>
                <th className={th}>Service</th>
                <th className={th}>Planned</th>
                <th className={th}>Actual</th>
                <th className={th}>Delay</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => {
                const l = lateness(t, sla(t))
                const line = state.lines.find((x) => x.id === t.lineId)
                return (
                  <tr key={t.id} className="cursor-pointer hover:bg-raised" onClick={() => navigate(`/ground?task=${t.id}`)}>
                    <td className={td}>
                      <RecLink id={t.id} />
                    </td>
                    <td className={td}>{line ? item(line.serviceCode).short : '—'}</td>
                    <td className={`${td} tabular`}>
                      {wita(t.startAt)}–{wita(t.endAt)}
                    </td>
                    <td className={`${td} tabular`}>{t.actualStart ? `${wita(t.actualStart)}–${t.actualEnd ? wita(t.actualEnd) : '…'}` : '—'}</td>
                    <td className={td}>{l ? l.late ? <Tag tone="warning">+{Math.max(l.startDelay, l.endDelay)} min</Tag> : <Tag tone="success">On time</Tag> : <span className="text-muted">Not started</span>}</td>
                    <td className={td}>
                      <Status status={t.status} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </TableWrap>
        )}
      </Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Vendor on-time share, last 6 weeks" action={<SimTag>Synthetic history</SimTag>} />
          <LineChart
            label="Vendor on-time share by week"
            labels={VENDOR_HISTORY.weeks}
            series={VENDORS.map((v, i) => ({ id: v.id, label: v.name, values: VENDOR_HISTORY[v.id as VendorId], color: seriesColor(i + 1), muted: !!vendor && vendor !== v.id }))}
            format={(v) => percent(v, { digits: 0 })}
            tick={(v) => percent(v, { digits: 0 })}
            max={1}
            onPick={() => navigate('/ground')}
          />
        </Card>
        <Card>
          <CardHeader title="Scorecards" />
          <ul className="space-y-2">
            {VENDORS.map((v) => {
              const history = VENDOR_HISTORY[v.id as VendorId]
              return (
                <li key={v.id}>
                  <button type="button" onClick={() => setVendor(v.id)} aria-pressed={vendor === v.id} className="w-full rounded-panel bg-raised p-3 text-left hover:bg-control">
                    <span className="flex items-center justify-between text-sm font-medium">
                      {v.name} <span className="font-mono text-xs text-muted">{v.id}</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">{v.scope} · SLA {v.slaMinutes} min</span>
                    <span className="mt-2 block text-2xl font-medium tabular">{percent(history[history.length - 1] ?? 0, { digits: 0 })}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>
      </div>
    </>
  )
}
