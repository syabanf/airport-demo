import { useState } from 'react'
import { BookingFields, newDraft } from '../../business/LoungeParts'
import { useAct, useDemo, useStore } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Input, Select } from '../../ui/Field'
import { Modal } from '../../ui/Modal'

const WALK_IN = 'walk-in'

/** Desk booking for a known guest or a walk-in. Hands the new booking id back, so the caller can take the payment. */
export function BookingForm({ onBooked, onClose }: { onBooked: (id: string) => void; onClose: () => void }) {
  const { state } = useDemo()
  const store = useStore()
  const { act } = useAct()
  const [draft, setDraft] = useState(() => newDraft(state))
  const [guestId, setGuestId] = useState(WALK_IN)
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const guest = state.guests.find((g) => g.id === guestId)
  const guestName = guest?.name ?? name.trim()
  function book() {
    const ok = act({ type: 'bookLounge', ...draft, guestName, guestId: guest?.id, accountId: guest?.accountId, note: note || guest?.preference, source: guest ? 'desk' : 'walk-in' }, 'Lounge booked')
    if (ok) onBooked(store.get().state.reservations.at(-1)!.id)
  }
  return (
    <Modal
      title="New lounge booking"
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="accent" disabled={!guestName} onClick={book}>
            Book and take payment
          </Button>
        </>
      }
    >
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-medium text-muted">
          Guest
          <Select className="mt-1.5 w-full" value={guestId} options={[{ value: WALK_IN, label: 'Walk-in guest' }, ...state.guests.map((g) => ({ value: g.id, label: `${g.name} (${g.tier})` }))]} onChange={(e) => setGuestId(e.target.value)} />
        </label>
        {!guest && (
          <label className="block text-xs font-medium text-muted">
            Name or alias
            <Input className="mt-1.5 h-10" value={name} placeholder="Guest Z" onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label className="block text-xs font-medium text-muted sm:col-span-2">
          Preference or note
          <Input className="mt-1.5 h-10" value={note} placeholder={guest?.preference ?? 'Window seat, allergies, celebration'} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <BookingFields draft={draft} onChange={setDraft} />
    </Modal>
  )
}
