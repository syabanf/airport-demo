import type { Emergency } from '@/domain/avsecModel'
import { planOf } from '@/domain/avsecModel'
import { ASSEMBLY_POINTS } from '@/domain/seedAvsec'
import { diffMin, wita } from '@/domain/time'
import { DocumentDialog, Paper } from '../../business/Document'
import { stamp } from './parts'

const pointName = (id: string) => ASSEMBLY_POINTS.find((p) => p.id === id)?.name ?? id
const cell = 'border-b border-neutral-200 py-1.5 pr-2 align-top'

function Lines({ title, head, rows }: { title: string; head: readonly string[]; rows: readonly (readonly string[])[] }) {
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold">{title}</h3>
      <table className="w-full text-left text-xs">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} className={`${cell} font-medium text-neutral-600`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, n) => (
                <td key={n} className={cell}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export function EmergencyReport({ e, onClose }: { e: Emergency; onClose: () => void }) {
  return (
    <DocumentDialog title="Emergency report" onClose={onClose}>
      <Paper
        kind={e.mode === 'Drill' ? 'Drill report' : 'Emergency report'}
        number={e.id}
        facts={[
          { label: 'Plan', value: planOf(e.planId).name },
          { label: 'Place', value: e.location },
          { label: 'Started', value: stamp(e.startedAt) },
          { label: 'Ended', value: e.endedAt ? stamp(e.endedAt) : 'Still active' },
          ...(e.endedAt ? [{ label: 'Duration', value: `${diffMin(e.endedAt, e.startedAt)} min` }] : []),
          ...(e.reason ? [{ label: 'Stand-down', value: e.reason }] : []),
        ]}
      >
        <Lines title="Checklist" head={['Step', 'Owner', 'Due', 'Done']} rows={e.steps.map((s) => [s.label, s.owner, wita(s.dueAt), s.doneAt ? wita(s.doneAt) : 'Not done'])} />
        <Lines title="Assembly points" head={['Point', 'Expected', 'Counted']} rows={e.headcount.map((p) => [pointName(p.pointId), String(p.expected), p.counted === undefined ? 'Not counted' : String(p.counted)])} />
        <Lines title="Messages" head={['Time', 'To', 'By', 'Text']} rows={e.notices.map((n) => [wita(n.at), n.to, n.channel, n.text])} />
      </Paper>
    </DocumentDialog>
  )
}
