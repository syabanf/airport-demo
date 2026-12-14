import { VENDOR_HISTORY, VENDORS } from '@/domain/samples'
import { PENALTY, penaltyOf, SLA_CAUSES, TASKS_PER_WEEK, vendorReport, type VendorId } from '@/domain/sla'
import { wita } from '@/domain/time'
import { idr, percent } from '@/lib/format'
import { DocumentDialog, Paper } from '../../business/Document'
import { useDemo } from '../../hooks/demo'

const cell = 'border-b border-neutral-300 py-1.5 pr-2 text-left align-top'

export function VendorReport({ vendorId, onClose }: { vendorId: VendorId; onClose: () => void }) {
  const { state } = useDemo()
  const vendor = VENDORS.find((v) => v.id === vendorId)!
  const { score, today, breaches, penalty } = vendorReport(state, vendorId)
  return (
    <DocumentDialog title={`Service report, ${vendor.name}`} onClose={onClose}>
      <Paper
        kind="Partner service report"
        number={`SLR-${vendorId.slice(4)}-28`}
        facts={[
          { label: 'Partner', value: vendor.name },
          { label: 'Scope', value: vendor.scope },
          { label: 'Service level', value: `Start and finish within ${vendor.slaMinutes} minutes of the plan` },
          { label: 'Made at', value: `15 July 2027, ${wita(state.clock)} WITA` },
        ]}
        rows={[
          { label: `On time, six weeks of ${TASKS_PER_WEEK} tasks and today`, value: percent(score, { digits: 1 }) },
          { label: 'On time today', value: `${today.num} of ${today.den} started tasks` },
          { label: 'Estimated penalty', value: idr(penalty), strong: true },
        ]}
        note={`Estimate: ${idr(PENALTY.perMinute)} per late minute, at most ${idr(PENALTY.cap)} per breach, only when the partner caused the delay.`}
      >
        <table className="w-full text-xs">
          <caption className="pb-1 text-left text-sm font-semibold">On-time share per week</caption>
          <tbody>
            <tr>
              {VENDOR_HISTORY.weeks.map((w) => (
                <th key={w} scope="col" className={cell}>
                  {w}
                </th>
              ))}
            </tr>
            <tr>
              {VENDOR_HISTORY[vendorId].map((v, i) => (
                <td key={VENDOR_HISTORY.weeks[i]} className={cell}>
                  {percent(v, { digits: 0 })}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
        <table className="w-full text-xs">
          <caption className="pb-1 text-left text-sm font-semibold">Breaches on file</caption>
          <thead>
            <tr>
              {['Day', 'Service', 'Over', 'Cause and reason', 'Penalty'].map((h) => (
                <th key={h} scope="col" className={cell}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {breaches.map((b) => (
              <tr key={b.id}>
                <td className={cell}>{b.day}</td>
                <td className={cell}>{b.service}</td>
                <td className={cell}>{b.minutes} min</td>
                <td className={cell}>
                  {SLA_CAUSES[b.cause]}. {b.reason}
                </td>
                <td className={cell}>{idr(penaltyOf(b))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Paper>
    </DocumentDialog>
  )
}
