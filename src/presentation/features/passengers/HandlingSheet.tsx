import { fboChecklist, REQUEST_TYPES } from '@/domain/care'
import { item } from '@/domain/catalogue'
import type { Flight } from '@/domain/model'
import { wita, witaDate } from '@/domain/time'
import { DocumentDialog, Paper } from '../../business/Document'
import { statusLabel } from '../../links'
import { useDemo } from '../../hooks/demo'
import { orderSummary } from '../orders/lineInfo'

/** One page for the ramp: the flight, its guests, the ordered services and every FBO request. */
export function HandlingSheet({ flight, onClose }: { flight: Flight; onClose: () => void }) {
  const { state } = useDemo()
  const journeys = state.journeys.filter((j) => j.flightId === flight.id)
  const guests = state.guests.filter((g) => journeys.some((j) => j.guestIds.includes(g.id)))
  const lines = state.orders.filter((o) => journeys.some((j) => j.id === o.journeyId)).flatMap((o) => orderSummary(state, o).live)
  const cell = 'border-b border-neutral-200 py-1.5 pr-2 align-top'
  return (
    <DocumentDialog title={`Handling sheet ${flight.displayNo}`} onClose={onClose}>
      <Paper
        kind="Handling sheet"
        number={flight.displayNo}
        facts={[
          { label: 'Date', value: witaDate(flight.scheduledAt) },
          { label: flight.direction === 'arrival' ? 'Arrives' : 'Departs', value: `${wita(flight.estimatedAt)} WITA` },
          { label: 'Aircraft', value: flight.category },
          { label: 'Stand', value: flight.stand ?? 'Not set' },
          { label: 'Operator', value: state.accounts.find((a) => a.id === flight.accountId)?.name ?? 'Not set' },
          { label: 'Guests', value: guests.length ? guests.map((g) => g.name).join(', ') : 'None registered' },
        ]}
        rows={lines.map((l) => ({ label: `${item(l.serviceCode).name} × ${l.qty}`, value: statusLabel(l.status) }))}
        note={`Printed ${wita(state.clock)} WITA.`}
      >
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-xs text-neutral-600">
              {['Service', 'Details', 'Time', 'Status'].map((h) => (
                <th key={h} className={cell}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {fboChecklist(state, flight.id).map(({ kind, progress, request }) => (
              <tr key={kind}>
                <td className={cell}>{REQUEST_TYPES[kind].name}</td>
                <td className={cell}>{request ? `${request.qty} × ${request.detail || request.place}` : ''}</td>
                <td className={cell}>{request && wita(request.wantedAt)}</td>
                <td className={cell}>{statusLabel(progress)}</td>
              </tr>
            ))}
            {guests.map((g) => (
              <tr key={g.id}>
                <td className={cell}>{g.name}</td>
                <td className={cell} colSpan={3}>
                  {g.preference}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Paper>
    </DocumentDialog>
  )
}
