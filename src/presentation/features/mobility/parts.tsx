import type { DemoState, ParkingReservation, Trip } from '@/domain/model'
import { cn } from '@/lib/cn'
import type { ReactNode } from 'react'

/** Who holds the bay, in words. */
export const bookedBy = (r: ParkingReservation) => (r.lineId ? 'Valet service' : r.guestId ? 'Guest app' : r.walkIn ? 'Walk-in' : 'Parking desk')

/** Payment at the gate: no account, the car leaves at once. */
export const GATE_METHODS = ['qris', 'card', 'cash'] as const

export const pendingChange = (s: DemoState, trip: Trip) => s.proposals.find((p) => p.kind === 'trip-reschedule' && p.status === 'Pending' && p.items[0]?.targetId === trip.id)

export function Fact({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-medium [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

export function FieldLabel({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 text-xs font-medium text-muted">
      {label}
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block font-normal">{hint}</span>}
    </label>
  )
}
