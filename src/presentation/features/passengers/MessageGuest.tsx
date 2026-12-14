import { useState } from 'react'
import { useNavigate } from 'react-router'
import { MessageSquare } from 'lucide-react'
import { LANGUAGES } from '@/domain/concierge'
import { RoleHint } from '../../business/parts'
import { useAct, useDemo, useStore } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { areaClass, Select } from '../../ui/Field'
import { Modal } from '../../ui/Modal'
import { maskedGuest } from './journey'

/** Opens a message to one of the guests and then the conversation it landed in. */
export function MessageGuest({ guestIds, label = 'Message guest', size = 'md' }: { guestIds: readonly string[]; label?: string; size?: 'sm' | 'md' }) {
  const { state } = useDemo()
  const { act } = useAct()
  const store = useStore()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string>()
  const [text, setText] = useState('')
  const guests = state.guests.filter((g) => guestIds.includes(g.id))
  const guest = guests.find((g) => g.id === picked) ?? guests[0]
  if (!guest) return null
  return (
    <>
      <Button size={size} onClick={() => setOpen(true)}>
        <MessageSquare aria-hidden className="size-4" /> {label}
      </Button>
      {open && (
        <Modal title="Message a guest" kicker={guest.id} onClose={() => setOpen(false)}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (!act({ type: 'messageGuest', guestId: guest.id, text }, `Message sent to ${guest.name}`)) return
              const thread = store.get().state.conversations.find((c) => c.guestId === guest.id)
              void navigate(`/passengers/concierge?chat=${thread?.id}`)
            }}
          >
            <label className="block text-xs font-medium text-muted">
              Guest
              <Select className="mt-1.5 w-full" value={guest.id} options={guests.map((g) => ({ value: g.id, label: maskedGuest(g) }))} onChange={(e) => setPicked(e.target.value)} />
            </label>
            <label className="block text-xs font-medium text-muted">
              Message, the guest reads {LANGUAGES[guest.language]}
              <textarea rows={3} className={`${areaClass} mt-1.5`} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <RoleHint role="concierge" />
              <Button type="submit" variant="accent" disabled={!text.trim()}>
                Send and open the chat
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
