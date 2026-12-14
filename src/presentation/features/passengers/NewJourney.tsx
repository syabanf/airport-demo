import { useState } from 'react'
import { useNavigate } from 'react-router'
import { wita } from '@/domain/time'
import { LinkButton, RoleHint } from '../../business/parts'
import { useAct, useDemo, useStore } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Select } from '../../ui/Field'
import { Modal } from '../../ui/Modal'
import { maskedGuest } from './journey'

/** Registers a journey: one account, one flight that has no journey yet, and guests of that account. */
export function NewJourney({ onClose }: { onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const store = useStore()
  const navigate = useNavigate()
  const flights = state.flights
    .filter((f) => f.status !== 'landed' && f.status !== 'departed' && !state.journeys.some((j) => j.flightId === f.id))
    .toSorted((a, b) => Date.parse(a.estimatedAt) - Date.parse(b.estimatedAt))
  const [flightId, setFlightId] = useState(flights[0]?.id)
  const [accountId, setAccountId] = useState(flights[0]?.accountId ?? state.accounts[0]!.id)
  const guests = state.guests.filter((g) => g.accountId === accountId)
  const [guestIds, setGuestIds] = useState<readonly string[]>([])
  const picked = guests.filter((g) => guestIds.includes(g.id)).map((g) => g.id)

  if (!flightId)
    return (
      <Modal title="New journey" onClose={onClose} footer={<LinkButton to="/data/flights">Open flights</LinkButton>}>
        <p className="text-sm text-body">Every open flight already has a journey. Add a flight first.</p>
      </Modal>
    )
  return (
    <Modal title="New journey" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!act({ type: 'createJourney', accountId, flightId, guestIds: picked }, 'Journey registered')) return
          void navigate(`/passengers/${store.get().state.journeys.find((j) => j.flightId === flightId)?.id}`)
        }}
      >
        <label className="block text-xs font-medium text-muted">
          Flight
          <Select
            className="mt-1.5 w-full"
            value={flightId}
            options={flights.map((f) => ({ value: f.id, label: `${f.displayNo}, ${f.direction} ${wita(f.estimatedAt)}` }))}
            onChange={(e) => {
              setFlightId(e.target.value)
              setAccountId(flights.find((f) => f.id === e.target.value)?.accountId ?? accountId)
            }}
          />
        </label>
        <label className="block text-xs font-medium text-muted">
          Account that pays
          <Select className="mt-1.5 w-full" value={accountId} options={state.accounts.map((a) => ({ value: a.id, label: a.name }))} onChange={(e) => setAccountId(e.target.value)} />
        </label>
        <fieldset>
          <legend className="text-xs font-medium text-muted">Guests of this account</legend>
          {guests.length === 0 ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-body">
              This account has no guests yet. <LinkButton to="/data/guests">Add a guest</LinkButton>
            </div>
          ) : (
            <div className="mt-1.5 space-y-1.5">
              {guests.map((g) => (
                <label key={g.id} className="flex cursor-pointer items-center gap-3 rounded-panel bg-raised px-3 py-2.5 text-sm">
                  <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={picked.includes(g.id)} onChange={() => setGuestIds(picked.includes(g.id) ? picked.filter((id) => id !== g.id) : [...picked, g.id])} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{maskedGuest(g)}</span>
                    <span className="block text-xs text-muted">
                      {g.tier} · {g.preference}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <RoleHint role="concierge" />
          <Button type="submit" variant="accent" disabled={picked.length === 0}>
            Register {picked.length || ''} {picked.length === 1 ? 'guest' : 'guests'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
