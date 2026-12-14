import { Link, useSearchParams } from 'react-router'
import { Search } from 'lucide-react'
import type { Availability } from '@/domain/model'
import { wita } from '@/domain/time'
import { PageIntro, Status } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { useSetParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'

const AVAILABILITY: ReadonlyArray<{ value: Availability; label: string }> = [
  { value: 'Available', label: 'Available' },
  { value: 'Assigned', label: 'Assigned' },
  { value: 'MaintenanceHold', label: 'On hold' },
  { value: 'UnderMaintenance', label: 'Under maintenance' },
]
const LOCATION: Record<string, string> = {
  'LOC-GSE': 'GSE yard',
  'LOC-UTILITY': 'Utility plant',
  'LOC-APR-DEMO': 'Apron and coastal edge',
}

/** Airport → Location → System → Asset, with search and availability chips kept in the URL. */
export function AssetRegistry() {
  const { state } = useDemo()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const availability = (params.get('availability') as Availability | null) ?? undefined
  const category = params.get('category')
  const set = useSetParam()
  const scoped = state.assets.filter((a) => !category || a.category === category)
  const list = scoped.filter((a) => (!availability || a.availability === availability) && (!q || `${a.id} ${a.name} ${a.type}`.toLowerCase().includes(q.toLowerCase())))
  const counts = scoped.reduce<Partial<Record<Availability, number>>>((m, a) => ((m[a.availability] = (m[a.availability] ?? 0) + 1), m), {})
  const locations = [...new Set(list.map((a) => a.locationId))]

  return (
    <>
      <PageIntro>Registry for BEA-DEMO: every asset carries an id, criticality, OEM, commissioning date and its sensor binding. Telemetry history is never editable here.</PageIntro>
      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Input className="h-10 w-full sm:w-64" icon={<Search className="size-4" />} placeholder="Search id, name or type" aria-label="Search assets" value={q} onChange={(e) => set('q', e.target.value || undefined)} />
          <FilterChips label="Availability" options={AVAILABILITY} value={availability} counts={counts} total={scoped.length} onChange={(v) => set('availability', v)} />
          {category && <Tag tone="info">Category: {category}</Tag>}
        </div>
        {list.length === 0 ? (
          <EmptyState title="No assets match" action={<Button size="sm" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>} />
        ) : (
          <div className="space-y-5">
            <p className="text-xs font-semibold tracking-wider text-subtle uppercase">BEA-DEMO · Bali Exclusive Airport (concept)</p>
            {locations.map((loc) => {
              const here = list.filter((a) => a.locationId === loc)
              return (
                <section key={loc} aria-label={LOCATION[loc] ?? loc}>
                  <h2 className="text-sm font-semibold">
                    {LOCATION[loc] ?? loc} <span className="font-mono text-xs font-normal text-muted">{loc}</span>
                  </h2>
                  {[...new Set(here.map((a) => a.system))].map((system) => (
                    <div key={system} className="mt-2">
                      <p className="mb-1 pl-3 text-xs text-muted">{system}</p>
                      <ul className="space-y-1.5">
                        {here
                          .filter((a) => a.system === system)
                          .map((a) => (
                            <li key={a.id}>
                              <Link to={`/assets/${a.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-panel bg-raised px-3 py-2.5 text-sm hover:bg-control">
                                <span className="w-28 font-mono text-xs font-medium">{a.id}</span>
                                <span className="min-w-0 flex-1 truncate">{a.name}</span>
                                <Tag tone={a.criticality === 'High' ? 'warning' : 'neutral'}>{a.criticality}</Tag>
                                <span className="text-xs text-muted tabular">{wita(a.lastTelemetryAt)} WITA</span>
                                <Status status={a.availability} />
                              </Link>
                            </li>
                          ))}
                      </ul>
                    </div>
                  ))}
                </section>
              )
            })}
          </div>
        )}
      </Card>
    </>
  )
}
