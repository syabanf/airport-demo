import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { threadOf, unreadFor } from '@/domain/workforce'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { RoleHint } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Avatar } from '../../ui/Avatar'
import { Tag } from '../../ui/Badge'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { Thread } from '../staff/Chat'
import { staffName } from './parts'

export const DESK_REPLIES = ['Thank you, noted.', 'Please go to the stand now.', 'Help is on the way.', 'Stop and wait for me.']
const SIDE = ['Ground operator', 'Concierge']

/** The desk side of the staff app: one thread per person, unread first. */
export function StaffChat() {
  const { state } = useDemo()
  const { hash } = useLocation()
  const [chat, setChat] = useParam('chat')
  const threads = [...new Set(state.staffMessages.map((m) => m.staffId))]
    .map((id) => ({ id, unread: unreadFor(state, 'desk', id).length, last: threadOf(state, id).at(-1)! }))
    .toSorted((a, b) => Number(b.unread > 0) - Number(a.unread > 0) || b.last.at.localeCompare(a.last.at))
  const others = state.staff.filter((s) => SIDE.includes(s.role) && !threads.some((t) => t.id === s.id))
  useEffect(() => {
    if (hash === '#messages') document.getElementById('messages')?.scrollIntoView({ block: 'start' })
  }, [hash, chat])
  return (
    <Card id="messages" className="mt-4 scroll-mt-4">
      <CardHeader title="Staff messages" action={<RoleHint role="supervisor" />} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="space-y-2">
          <ul className="space-y-1.5">
            {threads.map((t) => (
              <li key={t.id}>
                <button type="button" aria-pressed={chat === t.id} onClick={() => setChat(t.id)} className={cn('flex w-full cursor-pointer items-center gap-3 rounded-panel p-3 text-left', chat === t.id ? 'bg-control' : 'bg-raised hover:bg-control')}>
                  <Avatar name={staffName(state, t.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2 text-sm font-medium">
                      {staffName(state, t.id)} <span className="text-xs text-muted tabular">{wita(t.last.at)}</span>
                    </span>
                    <span className="block truncate text-xs text-muted">{t.last.text}</span>
                  </span>
                  {t.unread > 0 && <Tag tone="accent">{t.unread} new</Tag>}
                </button>
              </li>
            ))}
          </ul>
          <Select aria-label="Message someone else" className="w-full" value="" options={[{ value: '', label: 'Message someone else' }, ...others.map((s) => ({ value: s.id, label: `${s.name} (${s.id})` }))]} onChange={(e) => e.target.value && setChat(e.target.value)} />
        </div>
        {chat ? <Thread key={chat} staffId={chat} side="desk" quick={DESK_REPLIES} className="max-h-80" /> : <p className="grid min-h-32 place-items-center rounded-panel bg-raised p-4 text-sm text-muted">Pick a person to read and answer.</p>}
      </div>
    </Card>
  )
}
