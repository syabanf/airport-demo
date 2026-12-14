import type { Trip } from '@/domain/model'
import { wita, witaDate } from '@/domain/time'
import { rideInfo } from '@/domain/transport'
import { idr } from '@/lib/format'
import { DocumentDialog, Paper } from '../../business/Document'
import { useDemo } from '../../hooks/demo'

export function TripSheet({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const { state } = useDemo()
  const ride = rideInfo(state, trip)
  const flight = state.flights.find((f) => f.id === state.journeys.find((j) => j.id === trip.journeyId)?.flightId)
  return (
    <DocumentDialog title={`Trip sheet ${trip.id}`} onClose={onClose}>
      <Paper
        kind="Trip sheet"
        number={trip.id}
        facts={[
          { label: 'Date', value: witaDate(trip.pickupAt) },
          { label: 'Trip for', value: trip.label },
          { label: 'Pickup at the curb', value: `${wita(trip.pickupAt)} WITA` },
          { label: 'Drop-off', value: `${wita(trip.dropoffAt)} WITA, ${trip.destination}` },
          ...(flight ? [{ label: 'Flight', value: `${flight.displayNo}, expected ${wita(flight.estimatedAt)} WITA` }] : []),
          { label: 'Vehicle', value: `${ride.vehicle}, ${ride.plate}` },
          { label: 'Driver', value: ride.driver },
          ...(trip.passengers ? [{ label: 'Passengers', value: trip.passengers }] : []),
          ...(trip.fare ? [{ label: 'Fare', value: `${idr(trip.fare)}, ${trip.receiptId ? `paid with ${trip.receiptId}` : 'to be paid'}` }] : []),
        ]}
        qr={{ text: `BEA-AIMS/TRIP/${trip.id}`, label: `Code of trip ${trip.id}` }}
        note="Show the code at the curb."
      >
        <div className="grid grid-cols-2 gap-6 pt-6 text-xs">
          <p className="border-t border-neutral-400 pt-1">Driver signature</p>
          <p className="border-t border-neutral-400 pt-1">Passenger signature</p>
        </div>
      </Paper>
    </DocumentDialog>
  )
}
