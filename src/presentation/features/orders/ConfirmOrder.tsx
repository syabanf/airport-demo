import { useState } from 'react'
import { loungeAvailable, packageOf } from '@/domain/lounge'
import type { ServiceOrder } from '@/domain/model'
import { addMin, wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { RoleHint } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Select } from '../../ui/Field'
import { orderSummary } from './lineInfo'

/** Seats free in each lounge while the journey's guests would use them. */
export function useLoungeRoom(flightId?: string) {
  const { state } = useDemo()
  const from = state.flights.find((f) => f.id === flightId)?.estimatedAt ?? state.clock
  return state.lounges.map((l) => ({ id: l.id, name: l.name, free: loungeAvailable(state, l.id, from, addMin(from, packageOf('ACCESS').minutes)), from }))
}

/** Confirms a quotation. With lounge access on it, the dialog asks which lounge and starts on one with room. */
export function ConfirmOrder({ order }: { order: ServiceOrder }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string>()
  const { live, total } = orderSummary(state, order)
  const seats = live.find((l) => l.serviceCode === 'SVC-LNG')?.qty
  const rooms = useLoungeRoom(state.journeys.find((j) => j.id === order.journeyId)?.flightId)
  const loungeId = picked ?? (rooms.find((r) => r.free >= (seats ?? 0)) ?? rooms[0])?.id
  const room = rooms.find((r) => r.id === loungeId)
  return (
    <>
      <Button variant="accent" onClick={() => setOpen(true)}>
        Review and confirm
      </Button>
      <RoleHint role="concierge" />
      <ConfirmDialog
        open={open}
        title={`Confirm ${order.id}?`}
        confirm="Confirm order"
        onClose={() => setOpen(false)}
        onConfirm={() => {
          if (act({ type: 'confirmOrder', orderId: order.id, quoteVersion: order.quoteVersion, loungeId: seats ? loungeId : undefined }, `${order.id} confirmed`)) setOpen(false)
        }}
      >
        {live.length} services for {idr(total)}. This holds the seats and the valet bay, and creates the trip and the ground tasks once. Use Amend order for later changes.
        {seats && room && (
          <label className="mt-4 block text-xs font-medium text-muted">
            Lounge for {seats} {seats === 1 ? 'guest' : 'guests'} from {wita(room.from)} WITA
            <Select className="mt-1.5 w-full" value={room.id} onChange={(e) => setPicked(e.target.value)} options={rooms.map((r) => ({ value: r.id, label: `${r.name}, ${r.free} seats free` }))} />
            {room.free < seats && <span className="mt-1.5 block text-warning">Not enough seats. Pick another lounge or lower the number of guests.</span>}
          </label>
        )}
      </ConfirmDialog>
    </>
  )
}
