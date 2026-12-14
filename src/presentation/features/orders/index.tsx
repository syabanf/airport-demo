import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { item, ROLES } from '@/domain/catalogue'
import type { DemoState, ServiceOrder } from '@/domain/model'
import { orderStatus } from '@/domain/rules'
import { wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { EventList, LinkButton, PageIntro, RecLink, Status, TableWrap, td, th } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { lineAmount, lineInfo } from './lineInfo'

/** Header numbers for one order, all derived from its lines. */
export function orderSummary(s: DemoState, order: ServiceOrder) {
  const lines = s.lines.filter((l) => l.orderId === order.id)
  const live = lines.filter((l) => l.status !== 'Cancelled' && l.status !== 'Rejected')
  const confirmed = order.confirmedAt ? live.reduce((t, l) => t + lineAmount(l), 0) : 0
  const verified = live.filter((l) => l.status === 'Verified' || l.status === 'Billed').reduce((t, l) => t + lineAmount(l), 0)
  const invoiceIds = [...new Set(s.charges.filter((c) => lines.some((l) => l.id === c.sourceId) && c.invoiceId).map((c) => c.invoiceId as string))]
  const invoice = s.invoices.find((i) => invoiceIds.includes(i.id))
  const billing = invoice ? invoice.status : verified > 0 ? 'Unbilled' : 'Not billable yet'
  return { lines, live, confirmed, verified, invoice, billing, status: orderStatus(lines), quoted: live.reduce((t, l) => t + lineAmount(l), 0) }
}

export function Orders() {
  const { state } = useDemo()
  const navigate = useNavigate()
  return (
    <>
      <PageIntro action={<LinkButton to="/passengers/JRN-001" variant="accent" size="md">Quote for JRN-001</LinkButton>}>
        One order per journey links the customer request to tasks, trips and the invoice. Line status is authoritative; the header status is derived.
      </PageIntro>
      <Card>
        <CardHeader title="Service orders" />
        {state.orders.length === 0 ? (
          <EmptyState title="No service orders yet" action={<LinkButton to="/passengers/JRN-001" variant="solid">Open JRN-001 and quote</LinkButton>}>
            Quote services on a passenger journey and the order appears here.
          </EmptyState>
        ) : (
          <TableWrap label="Service orders">
            <thead>
              <tr>
                {['Order', 'Account', 'Journey', 'Lines', 'Status', 'Confirmed', 'Verified', 'Billing'].map((h) => (
                  <th key={h} className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {state.orders.map((o) => {
                const sum = orderSummary(state, o)
                return (
                  <tr key={o.id} onClick={() => navigate(`/orders/${o.id}`)} className="cursor-pointer hover:bg-raised">
                    <td className={td}>
                      <RecLink id={o.id} />
                    </td>
                    <td className={td}>{state.accounts.find((a) => a.id === o.accountId)?.name}</td>
                    <td className={td}>
                      <RecLink id={o.journeyId} />
                    </td>
                    <td className={`${td} tabular`}>{sum.lines.length}</td>
                    <td className={td}>
                      <Status status={sum.status} />
                    </td>
                    <td className={`${td} tabular`}>{sum.confirmed ? idr(sum.confirmed) : '—'}</td>
                    <td className={`${td} tabular`}>{idr(sum.verified)}</td>
                    <td className={td}>
                      <Status status={sum.billing} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </TableWrap>
        )}
      </Card>
    </>
  )
}

const TABS = [
  { value: 'lines', label: 'Lines' },
  { value: 'execution', label: 'Execution' },
  { value: 'mobility', label: 'Mobility' },
  { value: 'assets', label: 'Asset dependencies' },
  { value: 'billing', label: 'Billing' },
  { value: 'activity', label: 'Activity' },
] as const
type Tab = (typeof TABS)[number]['value']

export function OrderDetail() {
  const { orderId = '' } = useParams()
  const { state } = useDemo()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.value === params.get('tab'))?.value ?? 'lines') as Tab
  const order = state.orders.find((o) => o.id === orderId)
  if (!order) {
    return (
      <EmptyState title="This order does not exist" action={<Link to="/orders" className={buttonStyles({ variant: 'solid', size: 'sm' })}>Back to service orders</Link>}>
        Orders appear once a journey is quoted. A demo reset removes them.
      </EmptyState>
    )
  }
  const sum = orderSummary(state, order)
  const lineIds = sum.lines.map((l) => l.id)
  const tasks = state.tasks.filter((t) => lineIds.includes(t.lineId))
  const trips = state.trips.filter((t) => t.lineId && lineIds.includes(t.lineId))
  const parking = state.parkingReservations.filter((p) => p.lineId && lineIds.includes(p.lineId))
  const assignments = state.assignments.filter((a) => a.assetId && tasks.some((t) => t.id === a.taskId))
  const charges = state.charges.filter((c) => lineIds.includes(c.sourceId))
  const events = state.events.filter((e) => e.entityId === order.id || lineIds.includes(e.entityId) || tasks.some((t) => t.id === e.entityId) || trips.some((t) => t.id === e.entityId)).reverse()

  return (
    <>
      <PageIntro action={<LinkButton to={`/passengers/${order.journeyId}`}>Open journey {order.journeyId}</LinkButton>}>
        {order.id} for {state.accounts.find((a) => a.id === order.accountId)?.name}. Quote v{order.quoteVersion}, {order.confirmedAt ? `confirmed ${wita(order.confirmedAt)} WITA` : 'not confirmed'}.
      </PageIntro>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Order status', <Status key="s" status={sum.status} />],
          ['Confirmed value', sum.confirmed ? idr(sum.confirmed) : '—'],
          ['Verified value', idr(sum.verified)],
          ['Billing', sum.invoice ? <RecLink key="i" id={sum.invoice.id}>{`${sum.invoice.id} · ${sum.invoice.status}`}</RecLink> : sum.billing],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-card border border-line bg-card p-4 shadow-card">
            <p className="text-xs font-medium text-muted">{label}</p>
            <div className="mt-2 text-lg font-medium tabular">{value}</div>
          </div>
        ))}
      </div>
      <Card>
        <div className="no-scrollbar mb-4 overflow-x-auto">
          <Tabs label="Order sections" variant="underline" options={TABS} value={tab} onChange={(v) => setParams({ tab: v }, { replace: true })} />
        </div>
        {tab === 'lines' && (
          <div className="space-y-2">
            {sum.lines.map((line) => {
              const info = lineInfo(state, line)
              return (
                <div key={line.id} className="rounded-panel bg-raised p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted">{line.id}</span>
                    <span className="font-semibold">{item(line.serviceCode).name}</span>
                    <Status status={line.status} />
                    <span className="ml-auto tabular">
                      {line.qty} × {idr(line.unitPrice)} = <span className="font-semibold">{idr(lineAmount(line))}</span>
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted">
                    Tariff {line.tariffVersionId} · owner {ROLES[line.ownerRole].name} · billable {info.billable ? 'yes' : 'no'}
                  </p>
                  <p className="mt-1 text-xs text-body">
                    <span className="font-semibold">Waiting on:</span> {info.waiting}. <span className="font-semibold">Unlocks when:</span> {info.unlock}.
                  </p>
                  {info.links.length > 0 && (
                    <p className="mt-1.5 flex flex-wrap gap-2">
                      {info.links.map((id) => (
                        <RecLink key={id} id={id} />
                      ))}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )}
        {tab === 'execution' &&
          (tasks.length ? (
            <TableWrap label="Tasks">
              <thead>
                <tr>
                  {['Task', 'Service', 'Window (WITA)', 'Status', 'Actual'].map((h) => (
                    <th key={h} className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.id}>
                    <td className={td}>
                      <RecLink id={t.id} />
                    </td>
                    <td className={td}>{t.name}</td>
                    <td className={`${td} tabular`}>
                      {wita(t.startAt)}–{wita(t.endAt)}
                    </td>
                    <td className={td}>
                      <Status status={t.status} />
                    </td>
                    <td className={`${td} tabular`}>{t.actualStart ? `${wita(t.actualStart)}${t.actualEnd ? `–${wita(t.actualEnd)}` : ''}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          ) : (
            <EmptyState title="No tasks yet">Confirming the order creates one task per service line.</EmptyState>
          ))}
        {tab === 'mobility' && (
          <div className="space-y-2 text-sm">
            {trips.length === 0 && parking.length === 0 && <EmptyState title="No trip or parking yet">Transfer and valet lines create them on confirmation.</EmptyState>}
            {trips.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3">
                <RecLink id={t.id} />
                <span>
                  {t.vehicleId} · pickup {wita(t.pickupAt)} WITA
                  {t.proposedPickupAt && ` (proposed ${wita(t.proposedPickupAt)})`} · {t.destination}
                </span>
                <Status status={t.status} className="ml-auto" />
              </div>
            ))}
            {parking.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3">
                <RecLink id={p.id} />
                <span>
                  Slot {p.slotId} · plate {p.plate}
                </span>
                <Status status={p.status} className="ml-auto" />
              </div>
            ))}
          </div>
        )}
        {tab === 'assets' &&
          (assignments.length ? (
            <div className="space-y-2 text-sm">
              {assignments.map((a) => {
                const asset = state.assets.find((x) => x.id === a.assetId)
                return (
                  <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3">
                    <RecLink id={a.taskId} />
                    <span>uses</span>
                    <RecLink id={a.assetId ?? ''} />
                    <span className="text-muted">{asset?.availability}</span>
                    <Status status={a.state} className="ml-auto" />
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState title="No equipment assigned">Ground handling needs a GPU once the supervisor approves the plan.</EmptyState>
          ))}
        {tab === 'billing' &&
          (charges.length ? (
            <TableWrap label="Charges">
              <thead>
                <tr>
                  {['Charge', 'Service', 'Tariff', 'Amount', 'Status', 'Invoice'].map((h) => (
                    <th key={h} className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {charges.map((c) => (
                  <tr key={c.id}>
                    <td className={td}>
                      <RecLink id={c.id} />
                    </td>
                    <td className={td}>{c.label}</td>
                    <td className={td}>{c.tariffVersionId}</td>
                    <td className={`${td} tabular`}>{idr(c.amount)}</td>
                    <td className={td}>
                      <Status status={c.status} />
                    </td>
                    <td className={td}>{c.invoiceId ? <RecLink id={c.invoiceId} /> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          ) : (
            <EmptyState title="Nothing billable yet" action={<LinkButton to="/ground">Open dispatch board</LinkButton>}>
              A line creates one charge when its work is verified.
            </EmptyState>
          ))}
        {tab === 'activity' && <EventList events={events} />}
      </Card>
    </>
  )
}
