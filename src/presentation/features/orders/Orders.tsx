import { useNavigate } from 'react-router'
import { Search } from 'lucide-react'
import { wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { Kpi, KpiRow, LinkButton, PageIntro, RecLink, Status, TableWrap, td, th } from '../../business/parts'
import { statusLabel } from '../../links'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { orderSummary } from './lineInfo'

export function Orders() {
  const { state } = useDemo()
  const navigate = useNavigate()
  const [q = '', setQ] = useParam('q')
  const [status, setStatus] = useParam('status')
  const account = (id: string) => state.accounts.find((a) => a.id === id)?.name ?? id
  const rows = state.orders.map((order) => ({ order, sum: orderSummary(state, order) }))
  const found = rows.filter(({ order }) => `${order.id} ${order.journeyId} ${account(order.accountId)}`.toLowerCase().includes(q.trim().toLowerCase()))
  const counts = Object.fromEntries([...new Set(rows.map((r) => r.sum.status))].map((s) => [s, found.filter((r) => r.sum.status === s).length]))
  const shown = found.filter((r) => !status || r.sum.status === status)
  const unquoted = state.journeys.filter((j) => j.status !== 'completed' && !state.orders.some((o) => o.journeyId === j.id))
  const sumOf = (pick: (s: ReturnType<typeof orderSummary>) => number) => idr(rows.reduce((t, r) => t + pick(r.sum), 0))

  return (
    <>
      <PageIntro action={<LinkButton to="/passengers?new=1" variant="accent" size="md">New journey</LinkButton>}>One order per journey. Its lines create the tasks, the trip and the invoice. The order status follows its lines.</PageIntro>
      <KpiRow>
        <Kpi label="Orders" value={rows.length} sub={`${unquoted.length} journeys without one`} basis="All service orders today" to="/orders" />
        <Kpi label="Waiting for confirmation" value={rows.filter((r) => !r.order.confirmedAt).length} basis="Quotations not confirmed yet" to="/orders?status=Quoted" />
        <Kpi label="Confirmed value" value={sumOf((s) => s.confirmed)} basis="Sum of live lines on confirmed orders" to="/orders" />
        <Kpi label="Verified value" value={sumOf((s) => s.verified)} basis="Lines whose work a supervisor verified" to="/finance/billing" />
      </KpiRow>
      <Card className="mb-4">
        <CardHeader title="Service orders" />
        {rows.length === 0 ? (
          <EmptyState title="No service orders yet" action={<LinkButton to="/passengers/JRN-001" variant="solid">Open JRN-001 and quote</LinkButton>}>
            Quote services on a journey and the order appears here.
          </EmptyState>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <Input className="h-10 w-full sm:w-64" icon={<Search aria-hidden className="size-4" />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Order, journey or account" aria-label="Search orders" />
              <FilterChips label="Order status" options={Object.keys(counts).map((s) => ({ value: s, label: statusLabel(s) }))} value={status} counts={counts} total={found.length} onChange={setStatus} />
            </div>
            {shown.length === 0 ? (
              <EmptyState
                title="No order matches"
                action={
                  <Button size="sm" onClick={() => navigate('/orders', { replace: true })}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <TableWrap label="Service orders">
                <thead>
                  <tr>
                    {['Order', 'Account', 'Journey', 'Lines', 'Status', 'Value', 'Verified', 'Billing'].map((h) => (
                      <th key={h} className={th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.map(({ order, sum }) => (
                    <tr key={order.id} onClick={() => navigate(`/orders/${order.id}`)} className="cursor-pointer hover:bg-raised">
                      <td className={td}>
                        <RecLink id={order.id} />
                      </td>
                      <td className={td}>{account(order.accountId)}</td>
                      <td className={td}>
                        <RecLink id={order.journeyId} />
                      </td>
                      <td className={`${td} tabular`}>{sum.live.length}</td>
                      <td className={td}>
                        <Status status={sum.status} />
                      </td>
                      <td className={`${td} tabular`}>{idr(sum.total)}</td>
                      <td className={`${td} tabular`}>{idr(sum.verified)}</td>
                      <td className={td}>
                        <Status status={sum.billing} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </>
        )}
      </Card>
      <Card>
        <CardHeader title="Journeys without an order" />
        {unquoted.length === 0 ? (
          <p className="text-sm text-muted">Every open journey has an order.</p>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2">
            {unquoted.map((j) => {
              const flight = state.flights.find((f) => f.id === j.flightId)
              return (
                <li key={j.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3 text-sm">
                  <RecLink id={j.id} />
                  <span className="min-w-0 flex-1">
                    {flight?.displayNo} {flight && wita(flight.estimatedAt)} · {account(j.accountId)}
                  </span>
                  <LinkButton to={`/passengers/${j.id}`}>Quote services</LinkButton>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </>
  )
}
