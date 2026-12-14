import { Link, useSearchParams } from 'react-router'
import { Download, Search } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import type { ModuleId } from '@/domain/devices'
import type { DomainEvent, RoleId } from '@/domain/model'
import { wita } from '@/domain/time'
import { downloadCsv } from '../../business/downloadCsv'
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

type Domain = ModuleId | 'Demo'
const DOMAINS: ReadonlyArray<{ value: Domain; label: string }> = [
  { value: 'M1', label: 'Operations' },
  { value: 'M2', label: 'Airside' },
  { value: 'M3', label: 'Passenger' },
  { value: 'M4', label: 'Security' },
  { value: 'M5', label: 'Ground' },
  { value: 'M6', label: 'Assets' },
  { value: 'M7', label: 'Mobility' },
  { value: 'M8', label: 'Finance' },
  { value: 'Demo', label: 'Demo Studio' },
]

/** The first module whose pattern matches the start of an event name owns the event. */
const OWNERS: readonly (readonly [Domain, RegExp])[] = [
  ['M4', /^Security/],
  ['M2', /^(FlightActual|Slot|Stand|Detection|Turnaround|Fod|Runway|Wildlife|Dispersal|Weather)/],
  ['M1', /^(Flight|Alert|Incident|Coordination|Scenario|Device|Feed)/],
  ['M6', /^(Asset|Condition|WorkOrder|Recommendation|Maintenance|Part|Document|Battery|Zone|PlanChanged)/],
  ['M5', /^(Assignment|ResourceAssignment|Task|Proposal|Roster|Shift|Staff|Absence|Sla|Geofence|Gse)/],
  ['M7', /^(Trip|Transport|Parking|Valet|Waitlist|Charging|Onward|Pickup|Helicopter|TravelDelay|FastTrack)/],
  ['M8', /^(Invoice|Payment|ERP|Tariff|Concession|DuplicatePayment|Correction|AdSpace|Lease|MovementCharges|Takings|Tax|TenantSales)/],
  ['M3', /^(Service|Consent|Feedback|Lounge|Menu|Chat|Desk|Fbo|FollowUp|Journey|Position|Preference|Reviews|Touchpoint)/],
]
const domainOf = (e: DomainEvent): Domain => OWNERS.find(([, pattern]) => pattern.test(e.type))?.[0] ?? 'Demo'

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

  const exportCsv = () =>
    downloadCsv('audit-log.csv', [['Event', 'Time (WITA)', 'Type', 'Role', 'Record', 'Summary', 'Correlation'], ...shown.map((e) => [e.id, wita(e.occurredAt), e.type, e.actor, e.entityId, e.summary, e.correlationId ?? ''])])

  return (
    <>
      <PageIntro>Every state change in the demo, with simulated WITA time, the acting role and the record it touched. The log is append-only.</PageIntro>
      <Card>
        <CardHeader
          title={`${shown.length} of ${state.events.length} events`}
          action={
            <Button size="sm" disabled={shown.length === 0} onClick={exportCsv}>
              <Download aria-hidden className="size-3.5" /> Export CSV
            </Button>
          }
        />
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
                <Link to={n.to} className="min-w-0 flex-[1_1_12rem] text-sm font-medium hover:underline">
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
