import { useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { isPeriod, PERIODS, taxReport, type PeriodId } from '@/domain/commerceRules'
import { wita } from '@/domain/time'
import { idr, idrShort, percent } from '@/lib/format'
import { DocumentDialog, Paper } from '../../business/Document'
import { downloadCsv } from '../../business/downloadCsv'
import { Kpi, KpiRow, RoleHint, SimTag, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Tabs } from '../../ui/Tabs'
import { Num } from './parts'

const PERIOD_TABS = [
  { value: 'today', label: 'Today' },
  { value: 'jul', label: '1 to 14 July' },
  { value: 'jun', label: 'June' },
] as const satisfies readonly { value: PeriodId; label: string }[]

const totalsOf = (r: ReturnType<typeof taxReport>) => [
  { label: 'Revenue before tax', value: idr(r.base) },
  { label: 'VAT', value: idr(r.vat) },
  { label: 'Restaurant tax (regional)', value: idr(r.regional) },
  { label: 'Non-tax state revenue', value: idr(r.state), strong: true },
]

function ReportPaper({ period, onClose }: { period: PeriodId; onClose: () => void }) {
  const { state } = useDemo()
  const report = taxReport(state, period)
  const filed = state.filings.find((f) => f.period === period)
  return (
    <DocumentDialog title={`Tax and state revenue, ${PERIODS[period]}`} onClose={onClose}>
      <Paper
        kind="Tax and state revenue report"
        number={filed?.id ?? 'Not filed'}
        facts={[
          { label: 'Period', value: PERIODS[period] },
          { label: 'Basis', value: 'Revenue earned, tax left out' },
        ]}
        rows={totalsOf(report)}
      >
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-neutral-300 text-neutral-600">
              <th className="py-1.5 font-medium">Category</th>
              <th className="py-1.5 text-right font-medium">Revenue</th>
              <th className="py-1.5 text-right font-medium">Tax</th>
              <th className="py-1.5 text-right font-medium">State share</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((r) => (
              <tr key={r.id} className="border-b border-neutral-200">
                <td className="py-1.5">{r.label}</td>
                <td className="py-1.5 text-right tabular">{idr(r.base)}</td>
                <td className="py-1.5 text-right tabular">{idr(r.tax)}</td>
                <td className="py-1.5 text-right tabular">{idr(r.state)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Paper>
    </DocumentDialog>
  )
}

export function Reports() {
  const { state } = useDemo()
  const { act } = useAct()
  const [param, setPeriod] = useParam('period')
  const [printing, setPrinting] = useState(false)
  const period = isPeriod(param) ? param : 'today'
  const report = taxReport(state, period)
  const filed = state.filings.find((f) => f.period === period)
  const here = `/finance?tab=reports&period=${period}`
  return (
    <>
      <div className="mb-4 max-w-full overflow-x-auto">
        <Tabs label="Report period" options={PERIOD_TABS} value={period} onChange={setPeriod} />
      </div>
      <KpiRow>
        <Kpi label="Revenue before tax" value={idrShort(report.base)} sub={PERIODS[period]} basis="Revenue earned in the period, tax left out" to={here} />
        <Kpi label="VAT" value={idrShort(report.vat)} basis="11% on rent, concession and advertising, demo rate" to={here} />
        <Kpi label="Restaurant tax" value={idrShort(report.regional)} basis="10% regional tax on lounge sales, demo rate" to={here} />
        <Kpi label="Non-tax state revenue" value={idrShort(report.state)} basis="State share per revenue category, demo rates" to={here} />
      </KpiRow>
      <Card>
        <CardHeader
          title="Tax and state revenue"
          action={
            <>
              <SimTag>Demo rates</SimTag>
              <Button size="sm" onClick={() => downloadCsv(`tax-report-${period}.csv`, [['Category', 'Revenue', 'Tax type', 'Tax rate', 'Tax', 'State share rate', 'State share'], ...report.rows.map((r) => [r.label, r.base, r.taxName, r.rate, r.tax, r.stateShare, r.state]), ['Total', report.base, '', '', report.vat + report.regional, '', report.state]])}>
                <Download aria-hidden className="size-3.5" /> Export CSV
              </Button>
              <Button size="sm" onClick={() => setPrinting(true)}>
                <FileText aria-hidden className="size-3.5" /> Open report
              </Button>
            </>
          }
        />
        <TableWrap label="Tax and state revenue per category">
          <thead>
            <tr>
              <th className={th}>Category</th>
              <th className={`${th} pr-3 text-right`}>Revenue</th>
              <th className={th}>Tax</th>
              <th className={`${th} pr-3 text-right`}>Tax amount</th>
              <th className={`${th} pr-3 text-right`}>State share</th>
              <th className={`${th} pr-3 text-right`}>State revenue</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((r) => (
              <tr key={r.id}>
                <td className={`${td} font-medium`}>{r.label}</td>
                <Num>{idr(r.base)}</Num>
                <td className={td}>{r.rate ? `${r.taxName} ${percent(r.rate, { digits: 0 })}` : r.taxName}</td>
                <Num>{idr(r.tax)}</Num>
                <Num>{percent(r.stateShare)}</Num>
                <Num>{idr(r.state)}</Num>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="pt-3 font-semibold">Total</td>
              <td className="pt-3 pr-3 text-right font-semibold tabular">{idr(report.base)}</td>
              <td />
              <td className="pt-3 pr-3 text-right font-semibold tabular">{idr(report.vat + report.regional)}</td>
              <td />
              <td className="pt-3 pr-3 text-right font-semibold tabular">{idr(report.state)}</td>
            </tr>
          </tfoot>
        </TableWrap>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {filed ? (
            <p className="rounded-panel bg-success-soft p-3 text-sm text-success">
              Filed as {filed.id} at {wita(filed.at)} WITA.
            </p>
          ) : (
            <>
              <Button variant="accent" size="sm" onClick={() => act({ type: 'fileTaxReport', period }, 'Report filed')}>
                File this period
              </Button>
              <RoleHint role="financeMaker" />
              {period === 'today' && <span className="text-xs text-muted">The day is open until midnight. Closed periods can be filed.</span>}
            </>
          )}
        </div>
      </Card>
      {printing && <ReportPaper period={period} onClose={() => setPrinting(false)} />}
    </>
  )
}
