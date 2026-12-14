import { item } from '@/domain/catalogue'
import type { ServiceOrder } from '@/domain/model'
import { wita, witaDate } from '@/domain/time'
import { idr } from '@/lib/format'
import { DocumentDialog, Paper } from '../../business/Document'
import { useDemo } from '../../hooks/demo'
import { lineAmount, orderSummary } from './lineInfo'

/** The printable quotation. After confirmation the same paper is the service order. */
export function QuotationDialog({ order, onClose }: { order: ServiceOrder; onClose: () => void }) {
  const { state } = useDemo()
  const { live, total } = orderSummary(state, order)
  const journey = state.journeys.find((j) => j.id === order.journeyId)
  const flight = state.flights.find((f) => f.id === journey?.flightId)
  const kind = order.confirmedAt ? 'Service order' : 'Quotation'
  return (
    <DocumentDialog title={`${kind} ${order.id}`} onClose={onClose}>
      <Paper
        kind={kind}
        number={`${order.id} v${order.quoteVersion}`}
        facts={[
          { label: 'Customer', value: state.accounts.find((a) => a.id === order.accountId)?.name },
          { label: 'Journey', value: `${order.journeyId}, ${journey?.guestIds.length ?? 0} guests` },
          { label: 'Flight', value: flight ? `${flight.displayNo}, ${wita(flight.estimatedAt)} WITA` : 'Not set' },
          { label: 'Date', value: witaDate(order.createdAt) },
          order.confirmedAt ? { label: 'Confirmed', value: `${wita(order.confirmedAt)} WITA` } : { label: 'Valid until', value: `${wita(order.quoteValidUntil)} WITA` },
          { label: 'Tariff', value: [...new Set(live.map((l) => l.tariffVersionId))].join(', ') },
        ]}
        rows={[...live.map((l) => ({ label: `${item(l.serviceCode).name}, ${l.qty} × ${idr(l.unitPrice)}`, value: idr(lineAmount(l)) })), { label: 'Total', value: idr(total), strong: true }]}
        note="Taxes and regulated charges are not included."
      />
    </DocumentDialog>
  )
}
