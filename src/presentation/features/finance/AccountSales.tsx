import { useState } from 'react'
import { fastTrackPrice } from '@/domain/commerce'
import { customerName } from '@/domain/commerceRules'
import { idr } from '@/lib/format'
import { LinkButton, RecLink, RoleHint, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { EmptyState } from '../../ui/States'
import { FieldLabel, Num } from './parts'

/** Lounge, parking, transport and fast track sales that a guest charged to an account. */
export function AccountSales({ account }: { account: string }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [passengers, setPassengers] = useState(2)
  const price = fastTrackPrice(state.tariffs.find((t) => t.status === 'Active'))
  const sales = state.charges.filter((c) => c.sourceType === 'sale' && c.accountId === account)
  const open = sales.filter((c) => c.status === 'Eligible')
  const name = customerName(state, account)
  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[2fr_1fr]">
      <Card>
        <CardHeader
          title={`Sales on account · ${name}`}
          action={
            <>
              <RoleHint role="financeMaker" />
              <Button variant="accent" disabled={open.length === 0} onClick={() => act({ type: 'generateDraft', accountId: account, chargeIds: open.map((c) => c.id) })}>
                Bill {open.length} sale{open.length === 1 ? '' : 's'}
              </Button>
            </>
          }
        />
        {sales.length === 0 ? (
          <EmptyState title="No sale on this account" action={<LinkButton to="/passengers/lounge/pos">Open the lounge POS</LinkButton>}>
            A lounge, parking or transport bill paid with "Charge to account" lands here.
          </EmptyState>
        ) : (
          <TableWrap label="Sales on account">
            <thead>
              <tr>
                <th className={th}>Charge</th>
                <th className={th}>Sale</th>
                <th className={th}>Source</th>
                <th className={`${th} text-right`}>Amount</th>
                <th className={`${th} pl-4`}>Status</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((c) => (
                <tr key={c.id}>
                  <td className={`${td} font-mono text-xs`}>{c.id}</td>
                  <td className={td}>
                    {c.label}
                    {c.formula && <span className="block text-xs text-muted">{c.formula}</span>}
                  </td>
                  <td className={td}>{c.code === 'FAST' ? <span className="font-mono text-xs">{c.sourceId}</span> : <RecLink id={c.sourceId} />}</td>
                  <Num>{idr(c.amount)}</Num>
                  <td className={`${td} pl-4`}>{c.invoiceId ? <RecLink id={c.invoiceId} /> : <Status status={c.status} />}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
      <Card>
        <CardHeader title="Sell fast track" />
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            act({ type: 'sellFastTrack', accountId: account, passengers }, 'Fast track sold')
          }}
        >
          <FieldLabel label="Passengers">
            <Input type="number" min={1} max={20} value={passengers} onChange={(e) => setPassengers(Math.round(Number(e.target.value)))} className="h-11" />
          </FieldLabel>
          <p className="flex justify-between text-sm">
            <span className="text-muted">
              {passengers} × {idr(price)}
            </span>
            <span className="font-semibold tabular">{idr(passengers * price)}</span>
          </p>
          <Button type="submit" variant="solid" className="w-full">
            Charge {name}
          </Button>
        </form>
      </Card>
    </div>
  )
}
