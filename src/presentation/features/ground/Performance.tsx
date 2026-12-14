import { useState } from 'react'
import { useNavigate } from 'react-router'
import { FileText } from 'lucide-react'
import { VENDOR_HISTORY, VENDORS } from '@/domain/samples'
import { breachesOf, lateness, penaltyOf, vendorOf, vendorScore, type VendorId } from '@/domain/sla'
import { wita } from '@/domain/time'
import { flightOf } from '@/domain/workforce'
import { cn } from '@/lib/cn'
import { idr, percent, ratioText } from '@/lib/format'
import { seriesColor } from '../../charts/colors'
import { LineChart } from '../../charts/LineChart'
import { Kpi, KpiRow, LinkButton, PageIntro, RecLink, SimTag, Status, TableWrap, td, th } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { Breaches } from './Breaches'
import { windowText } from './parts'
import { VendorReport } from './VendorReport'

const PARTNERS = VENDORS.map((v) => ({ ...v, id: v.id as VendorId }))
const OPTIONS = PARTNERS.map((v) => ({ value: v.id, label: v.name }))

export function Performance() {
  const { state } = useDemo()
  const navigate = useNavigate()
  const [vendor, setVendor] = useParam('vendor')
  const [report, setReport] = useState<VendorId>()
  const all = state.tasks.filter((t) => t.status !== 'Cancelled')
  const tasks = all.filter((t) => !vendor || vendorOf(state, t) === vendor)
  const judged = tasks.flatMap((t) => lateness(state, t) ?? [])
  const onTime = judged.filter((x) => !x.late).length
  const breaches = breachesOf(state).filter((b) => !vendor || b.vendorId === vendor)
  const counts = Object.fromEntries(PARTNERS.map((v) => [v.id, all.filter((t) => vendorOf(state, t) === v.id).length]))

  return (
    <>
      <PageIntro>Planned against actual times from the task records, and each partner's service level.</PageIntro>
      <KpiRow>
        <Kpi label="On-time tasks" value={ratioText(onTime, judged.length)} sub={`${onTime} of ${judged.length} started tasks`} basis="Started tasks within the partner's margin / started tasks" to="/ground" />
        <Kpi label="Late tasks" value={judged.length - onTime} tone={judged.length - onTime ? 'warning' : undefined} basis="Start or end later than the margin allows" to="/ground" />
        <Kpi label="SLA breaches" value={breaches.length} sub="this week and today" basis="Breaches on file plus today's late partner tasks" to="/ground/performance" />
        <Kpi label="Estimated penalty" value={idr(breaches.reduce((n, b) => n + penaltyOf(b), 0))} sub="partner-caused delays only" basis="Late minutes times the demo rate, capped per breach" to="/finance/billing" />
      </KpiRow>
      <Card>
        <CardHeader title="Planned vs actual" action={<FilterChips label="Filter by partner" options={OPTIONS} value={OPTIONS.find((o) => o.value === vendor)?.value} counts={counts} total={all.length} onChange={setVendor} />} />
        {tasks.length === 0 ? (
          <EmptyState title="No task records yet" action={<LinkButton to="/ground" variant="solid">Open dispatch</LinkButton>}>
            Plan and run tasks in dispatch. The times follow from the staff app.
          </EmptyState>
        ) : (
          <TableWrap label="Planned vs actual task times">
            <thead>
              <tr>
                {['Task', 'Name', 'Flight', 'Planned', 'Actual', 'Delay', 'Status'].map((h) => (
                  <th key={h} className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => {
                const late = lateness(state, t)
                const flight = flightOf(state, t)
                return (
                  <tr key={t.id}>
                    <td className={td}>
                      <RecLink id={t.id} />
                    </td>
                    <td className={td}>{t.name}</td>
                    <td className={td}>{flight ? <RecLink id={flight.id}>{flight.displayNo}</RecLink> : 'None'}</td>
                    <td className={`${td} tabular`}>{windowText(t)}</td>
                    <td className={`${td} tabular`}>{t.actualStart ? `${wita(t.actualStart)} to ${t.actualEnd ? wita(t.actualEnd) : 'now'}` : 'Not started'}</td>
                    <td className={td}>{late ? <Tag tone={late.late ? 'warning' : 'success'}>{late.late ? `+${late.minutes} min` : 'On time'}</Tag> : <span className="text-muted">Open</span>}</td>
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
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Vendor on-time share, last 6 weeks" action={<SimTag>Synthetic history</SimTag>} />
          <LineChart
            label="Vendor on-time share by week"
            labels={VENDOR_HISTORY.weeks}
            series={PARTNERS.map((v, i) => ({ id: v.id, label: v.name, values: VENDOR_HISTORY[v.id], color: seriesColor(i + 1), muted: !!vendor && vendor !== v.id }))}
            format={(v) => percent(v, { digits: 0 })}
            tick={(v) => percent(v, { digits: 0 })}
            max={1}
            onPick={() => navigate('/ground')}
          />
        </Card>
        <Card>
          <CardHeader title="Scorecards" />
          <ul className="space-y-2">
            {PARTNERS.map((v) => {
              const { score, today } = vendorScore(state, v.id)
              return (
                <li key={v.id} className={cn('rounded-panel p-3', vendor === v.id ? 'bg-control' : 'bg-raised')}>
                  <button type="button" onClick={() => setVendor(vendor === v.id ? undefined : v.id)} aria-pressed={vendor === v.id} className="w-full cursor-pointer text-left">
                    <span className="block text-sm font-medium">{v.name}</span>
                    <span className="block text-xs text-muted">
                      {v.scope} · within {v.slaMinutes} min
                    </span>
                    <span className="mt-2 block text-2xl font-medium tabular">{percent(score, { digits: 1 })}</span>
                    <span className="text-xs text-muted">Six weeks and today ({today.den ? `${today.num} of ${today.den} on time` : 'nothing started yet'})</span>
                  </button>
                  <Button size="sm" variant="card" className="mt-3" onClick={() => setReport(v.id)}>
                    <FileText aria-hidden className="size-3.5" /> Service report
                  </Button>
                </li>
              )
            })}
          </ul>
        </Card>
      </div>
      <Breaches vendor={vendor} />
      {report && <VendorReport vendorId={report} onClose={() => setReport(undefined)} />}
    </>
  )
}
