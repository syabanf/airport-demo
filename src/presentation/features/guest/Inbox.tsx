import { useNavigate } from 'react-router'
import { Bell, HandHelping, Plane } from 'lucide-react'
import { REQUEST_TYPES } from '@/domain/care'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { useDemo, useStore } from '../../hooks/demo'
import { EmptyState } from '../../ui/States'
import { Screen } from '../phone'
import { useMyJourney } from './useMyJourney'

/** Flight changes, replies and the progress of requests in one list, newest first. */
export function GuestInbox() {
  const { state } = useDemo()
  const store = useStore()
  const navigate = useNavigate()
  const { journey, requests } = useMyJourney()
  const messages = [
    ...state.notifications.filter((n) => n.roles.includes('guest')).map((n) => ({ key: n.id, id: n.id, at: n.at, text: n.title, to: n.to, unread: !n.read, icon: Bell })),
    ...(journey?.notifications ?? []).map((n) => ({ key: n.at + n.text, id: undefined, at: n.at, text: n.text, to: '/guest/itinerary', unread: false, icon: Plane })),
    ...requests.flatMap((r) => r.steps.slice(1).map((step) => ({ key: r.id + step.at + step.text, id: undefined, at: step.at, text: `${REQUEST_TYPES[r.kind].name}: ${step.text}`, to: `/guest/requests?id=${r.id}`, unread: false, icon: HandHelping }))),
  ].toSorted((a, b) => b.at.localeCompare(a.at))
  return (
    <Screen title="Inbox" back="/guest">
      {messages.length === 0 ? (
        <EmptyState title="No messages yet">Flight changes and replies from the airport appear here.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {messages.map((m) => (
            <li key={m.key}>
              <button
                type="button"
                onClick={() => {
                  if (m.id && m.unread) store.exec({ type: 'readNotification', notificationId: m.id })
                  navigate(m.to)
                }}
                className="flex w-full cursor-pointer items-start gap-3 rounded-[22px] bg-card p-4 text-left shadow-card"
              >
                <m.icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
                <span className="min-w-0 flex-1 text-sm">
                  <span className={cn(m.unread && 'font-semibold')}>{m.text}</span>
                  <span className="block font-mono text-xs text-muted">{wita(m.at)} WITA</span>
                </span>
                {m.unread && <span aria-label="Unread" className="mt-1.5 size-2 rounded-full bg-accent" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  )
}
