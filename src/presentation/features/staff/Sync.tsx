import { CloudOff, RefreshCw, Wifi } from 'lucide-react'
import { networkDown } from '@/domain/workforce'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { PhoneCard, Screen } from '../phone'

export function StaffSync() {
  const { state } = useDemo()
  const { act, actAs } = useAct()
  const offline = networkDown(state)
  const Icon = offline ? CloudOff : Wifi
  const waiting = [
    ...state.offlineQueue.map((q) => ({ id: q.requestId, text: `${q.taskId} completion` })),
    ...state.taskEvidence.filter((e) => e.onDevice).map((e) => ({ id: e.id, text: `${e.taskId} ${e.kind}: ${e.text}` })),
  ]
  return (
    <Screen title="Sync" kicker="Saved on this phone" band={offline ? 'ink' : undefined} back="/staff">
      <PhoneCard>
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Icon aria-hidden className="size-4" /> {offline ? 'No network (simulated)' : 'Connected'}
        </p>
        <p className="mt-1 text-xs text-muted">Work saved offline waits here. A sync sends each entry once, so a second try never doubles a submission.</p>
        <Button size="sm" className="mt-3" onClick={() => actAs('system', { type: 'setFeed', feed: 'staffNetwork', status: offline ? 'live' : 'offline' }, offline ? 'Network restored' : 'Network loss simulated')}>
          {offline ? 'Restore network' : 'Simulate network loss'}
        </Button>
      </PhoneCard>
      <PhoneCard>
        <p className="mb-2 text-sm font-semibold">{waiting.length} waiting</p>
        {waiting.length === 0 ? (
          <p className="text-xs text-muted">Nothing waiting to sync.</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {waiting.map((w) => (
              <li key={w.id} className="flex justify-between gap-3">
                <span className="min-w-0 truncate">{w.text}</span>
                <span className="shrink-0 text-xs text-warning">Not sent</span>
              </li>
            ))}
          </ul>
        )}
        <Button variant="solid" className="mt-3 w-full" disabled={offline || waiting.length === 0} title={offline ? 'Restore the network first' : undefined} onClick={() => act({ type: 'syncOffline' })}>
          <RefreshCw aria-hidden className="size-4" /> Sync now
        </Button>
      </PhoneCard>
    </Screen>
  )
}
