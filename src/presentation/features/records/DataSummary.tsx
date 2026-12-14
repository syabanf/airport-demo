import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import { RECORD_TYPE_IDS, RECORD_TYPES } from '@/domain/records'
import { Kpi, KpiRow, PageIntro } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { NAV } from '../../layouts/nav'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { formatCell } from './formatCell'

/** Every list in the demo with its own totals. */
export function DataSummary() {
  const { state, role } = useDemo()
  const records = RECORD_TYPE_IDS.reduce((total, id) => total + RECORD_TYPES[id].list(state).length, 0)
  const changes = state.events.filter((e) => ['RecordAdded', 'RecordChanged', 'RecordDeleted'].includes(e.type)).length
  const mine = RECORD_TYPE_IDS.filter((id) => RECORD_TYPES[id].owner === role)
  return (
    <>
      <PageIntro>Totals for every list. Open one to search, add, change or delete its records.</PageIntro>
      <KpiRow>
        <Kpi label="Records" value={records} basis="Rows in all lists on this page" to="/data" />
        <Kpi label="Lists" value={RECORD_TYPE_IDS.length} basis="Lists people can edit" to="/data" />
        <Kpi label="Changes made" value={changes} basis="Records added, changed or deleted by hand since the demo started" to="/activity" />
        <Kpi label={`Lists for ${ROLES[role].name}`} value={mine.length} basis="Lists your current role may edit" to={mine[0] ? `/data/${mine[0]}` : '/data'} />
      </KpiRow>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {RECORD_TYPE_IDS.map((id) => {
          const def = RECORD_TYPES[id]
          const [total, ...rest] = def.summary(def.list(state), state)
          return (
            <Card key={id} className="flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-muted">
                    <span className="font-mono">{def.module}</span> {NAV.find((s) => s.code === def.module)?.label}
                  </p>
                  <h2 className="text-lg font-semibold">{def.many}</h2>
                </div>
                <span className="text-[28px] leading-none font-medium tabular">{total && formatCell(total.value)}</span>
              </div>
              <dl className="my-4 space-y-2 text-sm">
                {rest.map((m) => (
                  <div key={m.label} className="flex justify-between gap-3">
                    <dt className="text-muted">{m.label}</dt>
                    <dd className="font-medium tabular">{formatCell(m.value, m.kind)}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Edited by</dt>
                  <dd className="font-medium">{ROLES[def.owner].name}</dd>
                </div>
              </dl>
              <div className="mt-auto flex gap-2">
                <Link to={`/data/${id}`} className={buttonStyles({ variant: 'solid', className: 'flex-1' })}>
                  Open list
                </Link>
                <Link to={`/data/${id}?open=new`} aria-label={`Add ${def.one}`} title={`Add ${def.one}`} className={buttonStyles({ size: 'icon' })}>
                  <Plus aria-hidden className="size-4" />
                </Link>
              </div>
            </Card>
          )
        })}
      </div>
    </>
  )
}
