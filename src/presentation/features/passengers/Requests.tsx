import { useNavigate } from 'react-router'
import { Search } from 'lucide-react'
import { REQUEST_KINDS, REQUEST_TYPES, requestOpen, type RequestStatus, type ServiceRequest } from '@/domain/care'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { Kpi, KpiRow, PageIntro, Status } from '../../business/parts'
import { statusLabel } from '../../links'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { AdvanceRequest, Rating, RequestDialog } from './RequestDialog'
import { RequestForm } from './RequestForm'
import { due, kindOptions, requester } from './requestParts'

const COLUMNS: readonly RequestStatus[] = ['New', 'Accepted', 'OnTheWay', 'Done']
const STATUSES: readonly RequestStatus[] = [...COLUMNS, 'Cancelled']

function RequestCard({ request: r, onOpen }: { request: ServiceRequest; onOpen: () => void }) {
  const { state } = useDemo()
  const { text, late } = due(state, r)
  return (
    <li className="rounded-panel bg-raised p-3 text-sm">
      <button type="button" onClick={onOpen} className="block w-full cursor-pointer text-left hover:opacity-80">
        <span className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-semibold text-accent-text">{r.id}</span>
          <span className={cn('text-xs tabular', late ? 'font-semibold text-danger' : 'text-muted')}>{text}</span>
        </span>
        <span className="mt-1.5 block font-semibold">
          {REQUEST_TYPES[r.kind].name}
          {r.qty > 1 && ` × ${r.qty}`}
        </span>
        <span className="block text-xs text-muted">
          {requester(state, r)} · {r.place} · {wita(r.wantedAt)}
        </span>
        {r.detail && <span className="mt-1 block text-xs text-body">{r.detail}</span>}
      </button>
      <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
        <span className="mr-auto text-xs text-muted">{r.officer ?? (REQUEST_TYPES[r.kind].team === 'staff' ? 'Ground staff' : 'Concierge')}</span>
        {r.rating && <Rating value={r.rating} />}
        <AdvanceRequest request={r} />
      </div>
    </li>
  )
}

export function Requests() {
  const { state } = useDemo()
  const navigate = useNavigate()
  const [id, setId] = useParam('id')
  const [q = '', setQ] = useParam('q')
  const [status, setStatus] = useParam('status')
  const [kind, setKind] = useParam('kind')
  const [team, setTeam] = useParam('team')
  const [audience, setAudience] = useParam('for')
  const [creating, setCreating] = useParam('new')
  const all = state.serviceRequests
  const found = all.filter(
    (r) =>
      (!kind || r.kind === kind) &&
      (!team || REQUEST_TYPES[r.kind].team === team) &&
      (!audience || REQUEST_TYPES[r.kind].audience === audience) &&
      `${r.id} ${REQUEST_TYPES[r.kind].name} ${requester(state, r)} ${r.place} ${r.detail}`.toLowerCase().includes(q.trim().toLowerCase()),
  )
  const counts = Object.fromEntries(STATUSES.map((x) => [x, found.filter((r) => r.status === x).length]))
  const columns = status ? [status as RequestStatus] : COLUMNS
  const selected = all.find((r) => r.id === id)
  const rated = all.filter((r) => r.rating)
  const late = all.filter((r) => due(state, r).late)
  return (
    <>
      <PageIntro
        action={
          <Button variant="accent" onClick={() => setCreating('1')}>
            New request
          </Button>
        }
      >
        Everything a guest or a flight crew asked for, from the app and the desk. Each request has a promised time and one officer.
      </PageIntro>
      {creating && <RequestForm onClose={() => setCreating()} />}
      {selected && <RequestDialog request={selected} onClose={() => setId()} />}
      <KpiRow>
        <Kpi label="Open" value={all.filter(requestOpen).length} basis="New, accepted or on the way" to="/passengers/requests" />
        <Kpi label="Late" value={late.length} tone={late.length ? 'danger' : undefined} basis="Open requests past their promised time" to={late[0] ? `/passengers/requests?id=${late[0].id}` : '/passengers/requests'} />
        <Kpi label="Done today" value={all.filter((r) => r.status === 'Done').length} basis="Requests finished since midnight" to="/passengers/requests?status=Done" />
        <Kpi label="Guest rating" value={rated.length ? (rated.reduce((t, r) => t + r.rating!, 0) / rated.length).toFixed(1) : 'No data'} sub={`${rated.length} rated`} basis="Average of the ratings guests gave after the service" to="/passengers/requests?status=Done" />
      </KpiRow>
      <Card>
        <CardHeader title="Service requests" />
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Input className="h-10 w-full sm:w-60" icon={<Search aria-hidden className="size-4" />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Id, guest, flight or place" aria-label="Search requests" />
          <Select aria-label="Service" value={kind ?? ''} options={[{ value: '', label: 'All services' }, ...kindOptions(REQUEST_KINDS)]} onChange={(e) => setKind(e.target.value)} />
          <Select aria-label="Team" value={team ?? ''} options={[{ value: '', label: 'All teams' }, { value: 'concierge', label: 'Concierge' }, { value: 'staff', label: 'Ground staff' }]} onChange={(e) => setTeam(e.target.value)} />
          <Select aria-label="Asked for" value={audience ?? ''} options={[{ value: '', label: 'Guests and flights' }, { value: 'guest', label: 'Guests' }, { value: 'fbo', label: 'Flights (FBO)' }]} onChange={(e) => setAudience(e.target.value)} />
        </div>
        <div className="mb-4 flex">
          <FilterChips label="Status" options={STATUSES.map((value) => ({ value, label: statusLabel(value) }))} value={status as RequestStatus | undefined} counts={counts} total={found.length} onChange={setStatus} />
        </div>
        {found.length === 0 ? (
          <EmptyState
            title="No request matches"
            action={
              <Button size="sm" onClick={() => navigate('/passengers/requests', { replace: true })}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className={cn('grid grid-cols-1 gap-4', !status && 'md:grid-cols-2 xl:grid-cols-4')}>
            {columns.map((column) => {
              const rows = found.filter((r) => r.status === column)
              return (
                <section key={column} aria-label={statusLabel(column)} className="min-w-0">
                  <h3 className="mb-2">
                    <Status status={column} />
                  </h3>
                  {rows.length === 0 ? (
                    <p className="rounded-panel border border-dashed border-line-strong p-4 text-center text-xs text-muted">Nothing here</p>
                  ) : (
                    <ul className={cn('space-y-2', status && 'md:grid md:grid-cols-2 md:gap-2 md:space-y-0')}>
                      {rows.map((r) => (
                        <RequestCard key={r.id} request={r} onOpen={() => setId(r.id)} />
                      ))}
                    </ul>
                  )}
                </section>
              )
            })}
          </div>
        )}
      </Card>
    </>
  )
}
