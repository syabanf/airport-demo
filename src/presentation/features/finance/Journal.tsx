import { Fragment } from 'react'
import { Download } from 'lucide-react'
import { journal, type JournalEntry } from '@/domain/commerceRules'
import { wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { downloadCsv } from '../../business/downloadCsv'
import { LinkButton, RecLink, SimTag, Status, TableWrap, td, th } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'
import { Num } from './parts'

export function JournalTable({ entries, withSource = false }: { entries: readonly JournalEntry[]; withSource?: boolean }) {
  return (
    <TableWrap label="Journal lines">
      <thead>
        <tr>
          <th className={th}>Account</th>
          <th className={`${th} pr-3 text-right`}>Debit</th>
          <th className={`${th} pr-3 text-right`}>Credit</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((e) => (
          <Fragment key={e.id}>
            <tr>
              <td colSpan={3} className="pt-4 pb-1 text-xs">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-muted">{wita(e.at)}</span>
                  <span className="font-semibold">{e.text}</span>
                  {withSource && (
                    <>
                      {e.source.startsWith('/') ? <LinkButton to={e.source}>Receipts</LinkButton> : <RecLink id={e.source} />}
                      <Status status={e.status} />
                    </>
                  )}
                </span>
              </td>
            </tr>
            {e.lines.map((l, i) => (
              <tr key={i}>
                <td className={td}>
                  <span className="font-mono text-xs text-muted">{l.account}</span> {l.name}
                </td>
                <Num>{l.debit ? idr(l.debit) : ''}</Num>
                <Num>{l.credit ? idr(l.credit) : ''}</Num>
              </tr>
            ))}
          </Fragment>
        ))}
      </tbody>
    </TableWrap>
  )
}

export function Journal() {
  const { state } = useDemo()
  const entries = journal(state)
  const lines = entries.flatMap((e) => e.lines.map((l) => ({ e, l })))
  const debit = lines.reduce((n, x) => n + x.l.debit, 0)
  const credit = lines.reduce((n, x) => n + x.l.credit, 0)
  return (
    <Card>
      <CardHeader
        title="ERP journal"
        action={
          <>
            <SimTag>Simulated ERP</SimTag>
            <Button size="sm" disabled={lines.length === 0} onClick={() => downloadCsv('erp-journal.csv', [['Entry', 'Time', 'Text', 'Account', 'Name', 'Debit', 'Credit', 'Status'], ...lines.map(({ e, l }) => [e.id, wita(e.at), e.text, l.account, l.name, l.debit, l.credit, e.status])])}>
              <Download aria-hidden className="size-3.5" /> Export CSV
            </Button>
          </>
        }
      />
      {entries.length === 0 ? (
        <EmptyState title="No entry yet">Issue an invoice or take a payment to see its debit and credit lines.</EmptyState>
      ) : (
        <>
          <p className={`mb-2 rounded-panel p-3 text-sm ${debit === credit ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`}>
            Debit {idr(debit)}, credit {idr(credit)}. {debit === credit ? 'The journal balances.' : 'The journal does not balance.'}
          </p>
          <JournalTable entries={entries} withSource />
        </>
      )}
    </Card>
  )
}
