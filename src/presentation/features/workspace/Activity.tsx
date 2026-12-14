import { Link, useSearchParams } from 'react-router'
import { Search } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import type { DomainEvent, RoleId } from '@/domain/model'
import { wita } from '@/domain/time'
import { EventList, PageIntro } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useSetParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { Dot } from '../../ui/Badge'
import { EmptyState } from '../../ui/States'
import { Switch } from '../../ui/Switch'

type Domain = 'M1' | 'M3' | 'M5' | 'M6' | 'M7' | 'M8' | 'Demo'
const DOMAINS: ReadonlyArray<{ value: Domain; label: string }> = [
  { value: 'M1', label: 'Operations' },
  { value: 'M3', label: 'Passenger' },
  { value: 'M5', label: 'Ground' },
  { value: 'M6', label: 'Assets' },
  { value: 'M7', label: 'Mobility' },
  { value: 'M8', label: 'Finance' },
  { value: 'Demo', label: 'Demo Studio' },
]

/** Which module published an event, from its type. */
function domainOf(e: DomainEvent): Domain {
  const t = e.type
  if (/^(Flight|Alert|Incident|Coordination)/.test(t)) return 'M1'
  if (/^(ServiceOrder|ServiceLine|Consent|Feedback|ServiceRecovery|Lounge|ServiceCompletion)/.test(t)) return 'M3'
  if (/^(Assignment|Resource|Task|Proposal)/.test(t)) return 'M5'
  if (/^(Asset|Condition|WorkOrder|Recommendation)/.test(t)) return 'M6'
  if (/^(Trip|Transport|Parking)/.test(t)) return 'M7'
  if (/^(Invoice|Payment|ERP|Tariff|Concession|DuplicatePayment)/.test(t)) return 'M8'
  return 'Demo'
}

export function Activity() {
  const { state } = useDemo()
  const [params, setParams] = useSearchParams()
  const domain = (params.get('domain') as Domain | null) ?? undefined
  const q = params.get('q') ?? ''
  const set = useSetParam()
  const counts = state.events.reduce<Partial<Record<Domain, number>>>((acc, e) => {
    const d = domainOf(e)
    acc[d] = (acc[d] ?? 0) + 1
    return acc
  }, {})
  const needle = q.trim().toLowerCase()
  const shown = [...state.events]
    .reverse()
    .filter((e) => (!domain || domainOf(e) === domain) && (!needle || `${e.summary} ${e.entityId} ${e.type} ${e.correlationId ?? ''}`.toLowerCase().includes(needle)))

  return (
    <>
      <PageIntro>Every state change in the demo, with simulated WITA time, the acting role and the record it touched. The log is append-only.</PageIntro>
      <Card>
        <CardHeader title={`${shown.length} of ${state.events.length} events`} />
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
          <FilterChips label="Module" options={DOMAINS} value={domain} counts={counts} total={state.events.length} onChange={(v) => set('domain', v)} />
          <Input className="h-10 lg:ml-auto lg:w-72" icon={<Search className="size-4" />} placeholder="Search events or ids" aria-label="Search events" value={q} onChange={(e) => set('q', e.target.value)} />
        </div>
        {state.events.length === 0 ? (
          <EmptyState title="No activity yet">Quote services on JRN-001 or run step 2 in Demo Studio. Each action lands here.</EmptyState>
        ) : shown.length === 0 ? (
          <EmptyState title="No events match" action={<Button size="sm" variant="soft" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>} />
        ) : (
          <EventList events={shown} />
        )}
      </Card>
    </>
  )
}

export function Notifications() {
  const { state, role } = useDemo()
  const { act } = useAct()
  const [params, setParams] = useSearchParams()
  const all = params.get('all') === '1'
  const list = state.notifications.filter((n) => all || n.roles.includes(role)).reverse()
  return (
    <>
      <PageIntro>Business alerts that stay until someone reads them, addressed to roles. Toasts only confirm your own actions.</PageIntro>
      <Card>
        <CardHeader
          title={all ? 'All roles' : `For ${ROLES[role].name}`}
          action={<Switch label="Show every role" checked={all} onChange={(on) => setParams(on ? { all: '1' } : {}, { replace: true })} />}
        />
        {list.length === 0 ? (
          <EmptyState title="Nothing here yet">Notifications appear as the scenario moves: an ETA change, a held asset, an invoice waiting for approval.</EmptyState>
        ) : (
          <ul className="space-y-2">
            {list.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center gap-3 rounded-panel bg-raised px-4 py-3">
                <Dot tone={n.read ? 'neutral' : 'accent'} />
                <span className="w-12 font-mono text-xs text-muted">{wita(n.at)}</span>
                <Link to={n.to} className="min-w-0 flex-1 text-sm font-medium hover:underline">
                  {n.title}
                </Link>
                <span className="text-xs text-muted">{n.roles.map((r: RoleId) => ROLES[r].name).join(', ')}</span>
                {!n.read && n.roles.includes(role) && (
                  <Button size="sm" variant="ghost" onClick={() => act({ type: 'readNotification', notificationId: n.id }, 'Marked as read')}>
                    Mark read
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
