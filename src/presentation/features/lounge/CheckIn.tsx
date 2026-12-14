import { arrivals, packageOf, preferenceOf } from '@/domain/lounge'
import { wita } from '@/domain/time'
import { guests } from '@/lib/format'
import { PageIntro, RecLink, RoleHint } from '../../business/parts'
import { PassScanner } from '../../business/PassScanner'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'

const VIA = { scanner: 'QR', typed: 'Typed', list: 'List' } as const

export function LoungeCheckIn() {
  const { state } = useDemo()
  const [id, setId] = useParam('id')
  const due = arrivals(state, 720)
  return (
    <>
      <PageIntro action={<RoleHint role="concierge" />}>Scan the pass at the door. Green admits the guest and assigns seats, red says why not.</PageIntro>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Check a pass" />
          <PassScanner key={id} bookingId={id} />
        </Card>
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Due today" action={<span className="text-sm text-muted">{due.length} bookings</span>} />
            {due.length === 0 ? (
              <EmptyState title="All guests have arrived" />
            ) : (
              <ul className="space-y-2">
                {due.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-panel bg-raised p-3 text-sm">
                    <span className="w-12 shrink-0 font-semibold tabular">{wita(r.startAt)}</span>
                    <span className="min-w-0 flex-1 basis-40">
                      <span className="block font-medium">
                        {r.guestName} · {guests(r.quantity)}
                      </span>
                      <span className="block text-xs text-muted">
                        {packageOf(r.packageId).name} · {preferenceOf(state, r)}
                      </span>
                    </span>
                    {r.payment === 'Unpaid' && <Tag tone="warning">Unpaid</Tag>}
                    <Button size="sm" onClick={() => setId(r.id)}>
                      To the scanner
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Last checks" />
            {state.scans.length === 0 ? (
              <EmptyState title="No pass checked yet">Each scan is kept here, accepted or refused.</EmptyState>
            ) : (
              <ul className="space-y-2">
                {state.scans.slice(-8).toReversed().map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised px-3 py-2 text-sm">
                    <span className="w-12 text-xs text-muted tabular">{wita(x.at)}</span>
                    <span className="font-mono text-xs">{x.code}</span>
                    <Tag tone={x.accepted ? 'success' : 'danger'}>{x.accepted ? 'Admitted' : 'Refused'}</Tag>
                    <span className="min-w-0 flex-1 basis-40 text-xs text-muted">
                      {x.reason} · {VIA[x.via]}
                    </span>
                    {x.reservationId && <RecLink id={x.reservationId} />}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}
