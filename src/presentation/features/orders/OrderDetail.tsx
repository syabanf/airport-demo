import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Printer } from 'lucide-react'
import { wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { EventList, LinkButton, PageIntro, RecLink, Status, TableWrap, td, th } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { MessageGuest } from '../passengers/MessageGuest'
import { AmendOrder } from './AmendOrder'
import { ConfirmOrder } from './ConfirmOrder'
import { orderSummary } from './lineInfo'
import { OrderLines } from './OrderLines'
import { QuotationDialog } from './Quotation'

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
  const [tabParam, setTab] = useParam('tab')
  const tab: Tab = TABS.find((t) => t.value === tabParam)?.value ?? 'lines'
  const [printing, setPrinting] = useState(false)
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
        {order.id} for {state.accounts.find((a) => a.id === order.accountId)?.name}. Quote v{order.quoteVersion}, {order.confirmedAt ? `confirmed ${wita(order.confirmedAt)} WITA` : `valid until ${wita(order.quoteValidUntil)} WITA`}.
      </PageIntro>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {order.confirmedAt ? <AmendOrder order={order} /> : <ConfirmOrder order={order} />}
        <Button onClick={() => setPrinting(true)}>
          <Printer aria-hidden className="size-4" /> Print {order.confirmedAt ? 'order' : 'quotation'}
        </Button>
        <MessageGuest guestIds={state.journeys.find((j) => j.id === order.journeyId)?.guestIds ?? []} />
      </div>
      {printing && <QuotationDialog order={order} onClose={() => setPrinting(false)} />}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Order status', <Status key="s" status={sum.status} />],
          [order.confirmedAt ? 'Confirmed value' : 'Quoted value', idr(sum.total)],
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
          <Tabs label="Order sections" variant="underline" options={TABS} value={tab} onChange={setTab} />
        </div>
        {tab === 'lines' && <OrderLines order={order} />}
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
                    <td className={`${td} tabular`}>{t.actualStart ? `${wita(t.actualStart)}${t.actualEnd ? `–${wita(t.actualEnd)}` : ''}` : 'Not started'}</td>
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
                    <td className={td}>{c.invoiceId ? <RecLink id={c.invoiceId} /> : 'Not invoiced'}</td>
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
