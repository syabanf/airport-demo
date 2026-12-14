import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PlugZap, Search } from 'lucide-react'
import { isWorking, lastSeen, MODULE_IDS, MODULE_NAMES, type Device, type DeviceStatus, type ModuleId } from '@/domain/devices'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { Kpi, PageIntro, RecLink, SimTag, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useSetParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'

const STATUSES: ReadonlyArray<{ value: DeviceStatus; label: string }> = [
  { value: 'online', label: 'Online' },
  { value: 'degraded', label: 'Degraded' },
  { value: 'offline', label: 'Offline' },
  { value: 'maintenance', label: 'Maintenance' },
]
const FILL: Record<DeviceStatus, string> = { online: 'bg-success', degraded: 'bg-warning', offline: 'bg-danger', maintenance: 'bg-info' }
const countBy = (devices: readonly Device[]) => Object.fromEntries(STATUSES.map(({ value }) => [value, devices.filter((d) => d.status === value).length])) as Record<DeviceStatus, number>

function ModuleTile({ module, devices, active, onPick }: { module: ModuleId; devices: readonly Device[]; active: boolean; onPick: () => void }) {
  const counts = countBy(devices)
  return (
    <button type="button" aria-pressed={active} onClick={onPick} className={cn('min-w-0 cursor-pointer rounded-panel border p-3 text-left transition-colors', active ? 'border-accent bg-accent-soft' : 'border-transparent bg-raised hover:bg-control')}>
      <span className="flex items-baseline justify-between gap-2 text-sm">
        <span className="min-w-0 truncate font-medium">
          <span className="mr-1.5 font-mono text-xs text-muted">{module}</span>
          {MODULE_NAMES[module]}
        </span>
        <span className="shrink-0 text-xs text-muted tabular">
          {devices.filter(isWorking).length}/{devices.length}
        </span>
      </span>
      <span aria-hidden className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full">
        {STATUSES.filter((s) => counts[s.value]).map((s) => (
          <span key={s.value} className={FILL[s.value]} style={{ flexGrow: counts[s.value] }} />
        ))}
      </span>
      <span className="sr-only">{STATUSES.map((s) => `${counts[s.value]} ${s.label.toLowerCase()}`).join(', ')}</span>
    </button>
  )
}

function FailureSimulator({ devices }: { devices: readonly Device[] }) {
  const { actAs } = useAct()
  const [picked, setPicked] = useState('')
  const device = devices.find((d) => d.id === picked) ?? devices[0]
  if (!device) return null
  const set = (status: DeviceStatus, title: string) => actAs('system', { type: 'setDeviceStatus', deviceId: device.id, status }, title)
  return (
    <Card className="mb-4">
      <CardHeader title="Simulate device failure" icon={<PlugZap aria-hidden className="size-4 text-muted" />} action={<SimTag />} />
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Device" className="w-full sm:w-80" value={device.id} onChange={(e) => setPicked(e.target.value)} options={devices.map((d) => ({ value: d.id, label: `${d.module} · ${d.name}` }))} />
        <Button variant="solid" disabled={device.status === 'offline'} onClick={() => set('offline', `${device.name} is offline`)}>
          Take offline
        </Button>
        <Button disabled={device.status === 'degraded'} onClick={() => set('degraded', `${device.name} is degraded`)}>
          Degrade
        </Button>
        <Button disabled={device.status === 'online'} onClick={() => set('online', `${device.name} is back`)}>
          Bring back
        </Button>
        <Status status={device.status} />
      </div>
      <p className="mt-3 text-xs text-muted">An offline device raises an alert in the control room and puts a job on the engineer's list. Muted devices stay silent. The picker follows the filters below.</p>
    </Card>
  )
}

export function Devices() {
  const { state } = useDemo()
  const [params, setParams] = useSearchParams()
  const set = useSetParam()
  const module = MODULE_IDS.find((m) => m === params.get('module'))
  const status = STATUSES.find((s) => s.value === params.get('status'))?.value
  const q = params.get('q') ?? ''
  const inModule = state.devices.filter((d) => !module || d.module === module)
  const kinds = [...new Set(inModule.map((d) => d.kind))].toSorted()
  const kind = kinds.find((k) => k === params.get('kind'))
  const needle = q.trim().toLowerCase()
  const matching = inModule.filter((d) => (!kind || d.kind === kind) && (!needle || `${d.id} ${d.name} ${d.kind} ${d.location} ${d.protocol}`.toLowerCase().includes(needle)))
  const shown = matching.filter((d) => !status || d.status === status)
  const counts = countBy(state.devices)
  const uptime = state.devices.reduce((t, d) => t + d.uptimePct, 0) / state.devices.length

  return (
    <>
      <PageIntro>Every sensor, camera, reader and terminal of the airport in one list. Open a device to see its readings, restart it or hand it to maintenance.</PageIntro>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
        <Kpi label="Online" value={counts.online} sub={`of ${state.devices.length} devices`} basis="Devices that answer with all readings inside their limits" to="/devices?status=online" tone="success" />
        <Kpi label="Degraded" value={counts.degraded} sub="Answering, one reading is off" basis="Devices that answer with a reading outside its limit" to="/devices?status=degraded" tone={counts.degraded ? 'warning' : undefined} />
        <Kpi label="Offline" value={counts.offline} sub="No data, use the fallback" basis="Devices that stopped sending" to="/devices?status=offline" tone={counts.offline ? 'danger' : undefined} />
        <Kpi label="Under maintenance" value={counts.maintenance} sub="Taken out by an engineer" basis="Devices an engineer is working on" to="/devices?status=maintenance" />
        <Kpi label="Average uptime" value={`${uptime.toFixed(1)}%`} sub="Last 30 days" basis="Mean of the 30-day uptime of every device" to="/devices" />
      </div>

      <section aria-label="Modules" className="mb-4 grid grid-cols-1 gap-2 rounded-card border border-line bg-card p-3 shadow-card sm:grid-cols-2 xl:grid-cols-4">
        {MODULE_IDS.map((m) => (
          <ModuleTile key={m} module={m} devices={state.devices.filter((d) => d.module === m)} active={m === module} onPick={() => setParams((p) => { p.delete('kind'); if (m === module) p.delete('module'); else p.set('module', m); return p }, { replace: true })} />
        ))}
      </section>

      <FailureSimulator devices={matching} />

      <Card>
        <CardHeader
          title={`${shown.length} of ${state.devices.length} devices`}
          action={
            <Select aria-label="Device kind" className="max-w-56" value={kind ?? ''} onChange={(e) => set('kind', e.target.value)} options={[{ value: '', label: 'All kinds' }, ...kinds.map((k) => ({ value: k, label: k }))]} />
          }
        />
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Input aria-label="Search devices" placeholder="Name, id, place or protocol" icon={<Search aria-hidden className="size-4" />} className="h-10 w-full sm:w-72" value={q} onChange={(e) => set('q', e.target.value)} />
          <FilterChips label="Status" options={STATUSES} value={status} counts={countBy(matching)} total={matching.length} onChange={(v) => set('status', v)} />
        </div>
        {shown.length === 0 ? (
          <EmptyState title="No device matches" action={<Button size="sm" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>}>
            Change the search or clear the filters.
          </EmptyState>
        ) : (
          <TableWrap label="Devices">
            <thead>
              <tr>
                {['Device', 'Kind', 'Module', 'Location', 'Protocol', 'Last message', 'Battery', 'Signal', 'Status'].map((h) => (
                  <th key={h} className={cn(th, 'pr-3 whitespace-nowrap')}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((d) => (
                <tr key={d.id} className="hover:bg-raised">
                  <td className={td}>
                    <Link to={`/devices/${d.id}`} className="font-medium hover:underline">
                      {d.name}
                    </Link>
                    <span className="block">
                      <RecLink id={d.id} />
                    </span>
                  </td>
                  <td className={td}>{d.kind}</td>
                  <td className={cn(td, 'font-mono text-xs')}>{d.module}</td>
                  <td className={cn(td, 'text-muted')}>{d.location}</td>
                  <td className={cn(td, 'text-muted')}>{d.protocol}</td>
                  <td className={cn(td, 'tabular')}>{wita(lastSeen(d, state.clock))}</td>
                  <td className={cn(td, 'tabular')}>{d.battery === undefined ? <span className="text-xs text-muted">Mains</span> : `${d.battery}%`}</td>
                  <td className={cn(td, 'tabular')}>{isWorking(d) ? `${d.signal}%` : 'None'}</td>
                  <td className={td}>
                    <Status status={d.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
    </>
  )
}
