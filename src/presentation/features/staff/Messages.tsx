import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import type { Notification, RoleId } from '@/domain/model'
import { wita } from '@/domain/time'
import { networkDown, personId } from '@/domain/workforce'
import { cn } from '@/lib/cn'
import { useDemo, useStore } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { PhoneCard, Screen } from '../phone'
import { Thread } from './Chat'
import { SyncChip } from './parts'

const QUICK = ['Understood.', 'On my way.', 'I need help here.', 'I am five minutes late.', 'All done.']

/** The phone screen behind a notification. Console pages that ground staff cannot open lead to the matching phone screen. */
function screenFor(n: Notification, role: RoleId): string {
  if (n.to.startsWith('/staff') || role === 'concierge') return n.to
  const task = /TSK-(?:A-)?\d+/.exec(n.title)?.[0]
  return task ? `/staff/tasks/${task}` : '/staff'
}

function Alerts() {
  const { state, role } = useDemo()
  const store = useStore()
  const list = state.notifications.filter((n) => n.roles.includes(role)).toReversed()
  if (!list.length) return <EmptyState title="No alerts yet">New assignments and time changes appear here.</EmptyState>
  return (
    <ul className="space-y-2">
      {list.map((n) => (
        <li key={n.id}>
          <Link to={screenFor(n, role)} onClick={() => store.exec({ type: 'readNotification', notificationId: n.id })} className="flex items-center gap-3 rounded-[22px] bg-card p-4 shadow-card">
            <span aria-hidden className={cn('size-2 shrink-0 rounded-full', n.read ? 'bg-control' : 'bg-accent')} />
            <span className="min-w-0 flex-1">
              <span className={cn('block text-sm', !n.read && 'font-semibold')}>
                {n.title}
                {!n.read && <span className="sr-only"> (new)</span>}
              </span>
              <span className="font-mono text-xs text-muted">{wita(n.at)} WITA</span>
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function StaffMessages() {
  const { state, role } = useDemo()
  const [tab, setTab] = useParam('tab')
  const alerts = tab === 'alerts'
  const fresh = state.notifications.filter((n) => n.roles.includes(role) && !n.read).length
  return (
    <Screen title="Messages" kicker="Supervisor and duty manager" actions={<SyncChip />}>
      <Tabs
        label="Messages"
        options={[
          { value: 'chat', label: 'Conversation' },
          { value: 'alerts', label: fresh ? `Alerts (${fresh})` : 'Alerts' },
        ]}
        value={alerts ? 'alerts' : 'chat'}
        onChange={(v) => setTab(v === 'alerts' ? v : undefined)}
      />
      {alerts ? (
        <Alerts />
      ) : (
        <PhoneCard>
          {networkDown(state) && <p className="mb-3 rounded-xl bg-warning-soft px-3 py-2 text-xs text-warning">No network. Use the radio for urgent news.</p>}
          <Thread staffId={personId(role)} side="staff" quick={QUICK} className="max-h-96" />
        </PhoneCard>
      )}
    </Screen>
  )
}
