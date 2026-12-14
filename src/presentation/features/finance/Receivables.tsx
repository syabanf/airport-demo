import { useState } from 'react'
import { AGE_BUCKETS, customerName, receivables, TERMS_DAYS } from '@/domain/commerceRules'
import { wita, witaDate } from '@/domain/time'
import { idr, idrShort } from '@/lib/format'
import { RecLink, RoleHint, TableWrap, td, th } from '../../business/parts'
import { PaymentDialog } from '../../business/Payment'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { ColumnChart } from '../../charts/ColumnChart'
import { Num } from './parts'

export function Receivables() {
  const { state } = useDemo()
  const { act } = useAct()
  const [bucket, setBucket] = useParam('age')
  const [paying, setPaying] = useState<string>()
  const all = receivables(state)
  const rows = all.filter((r) => !bucket || r.bucket === bucket)
  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[2fr_1fr]">
      <Card>
        <CardHeader title="Open receivables" action={<RoleHint role="financeMaker" />} />
        <FilterChips label="Age" className="mb-3" options={AGE_BUCKETS.map((b) => ({ value: b, label: b }))} value={bucket as (typeof AGE_BUCKETS)[number] | undefined} counts={Object.fromEntries(AGE_BUCKETS.map((b) => [b, all.filter((r) => r.bucket === b).length]))} total={all.length} onChange={setBucket} />
        {rows.length === 0 ? (
          <EmptyState title="Nothing is open here">Issued invoices show here until they are paid.</EmptyState>
        ) : (
          <TableWrap label="Open receivables by age">
            <thead>
              <tr>
                <th className={th}>Bill</th>
                <th className={th}>Customer</th>
                <th className={th}>Due</th>
                <th className={`${th} pr-3 text-right`}>Open</th>
                <th className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className={td}>
                    <RecLink id={r.id} />
                    <span className="block text-xs text-muted">{r.label}</span>
                  </td>
                  <td className={td}>{customerName(state, r.accountId)}</td>
                  <td className={td}>
                    {witaDate(r.dueAt)}
                    <span className={`block text-xs ${r.daysLate > 30 ? 'text-danger' : r.daysLate ? 'text-warning' : 'text-muted'}`}>{r.daysLate ? `${r.daysLate} days late` : 'Not due'}</span>
                  </td>
                  <Num strong>{idr(r.open)}</Num>
                  <td className={td}>
                    <span className="flex justify-end gap-2">
                      <Button size="sm" disabled={!!r.remindedAt} onClick={() => act({ type: 'sendReminder', targetId: r.id }, 'Reminder sent')}>
                        {r.remindedAt ? `Reminded ${wita(r.remindedAt)}` : 'Remind'}
                      </Button>
                      <Button size="sm" variant="solid" onClick={() => setPaying(r.id)}>
                        Take payment
                      </Button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
      <Card>
        <CardHeader title="By age" />
        <ColumnChart className="h-48" label="Open amount by age" data={AGE_BUCKETS.map((b) => ({ key: b, label: b.replace(' days', 'd'), value: all.filter((r) => r.bucket === b).reduce((n, r) => n + r.open, 0) }))} selected={bucket ?? null} onSelect={(b) => setBucket(b === bucket ? undefined : b)} format={idrShort} />
        <p className="mt-3 text-xs text-muted">Invoices are due {TERMS_DAYS} days after issue. Bills from earlier months start with OPN.</p>
      </Card>
      {paying && <PaymentDialog target={paying} methods={['qris', 'card']} onClose={() => setPaying(undefined)} />}
    </div>
  )
}
