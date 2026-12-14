import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { BellOff, BellRing, LifeBuoy, Radio, RotateCw, Wrench } from 'lucide-react'
import { deviceDown, FALLBACK, isWorking, lastSeen, MODULE_NAMES, outOfLimits, silentFor, uptimeStrip, type Device, type DeviceMetric, type DeviceStatus } from '@/domain/devices'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { LinkButton, PageIntro, ReasonDialog, RecLink, RoleHint, SimTag, Status } from '../../business/parts'
import { ReportFault } from '../../business/ReportFault'
import { useAct, useDemo } from '../../hooks/demo'
import { statusLabel } from '../../links'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Meter } from '../../ui/Meter'
import { EmptyState } from '../../ui/States'

const CELL: Record<DeviceStatus, string> = { online: 'bg-success', degraded: 'bg-warning', offline: 'bg-danger', maintenance: 'bg-info' }

/** Top of the scale, so the value and its limits both fit on the bar. */
const scaleOf = (m: DeviceMetric) => (m.unit === '%' ? 100 : Math.max(m.value, (m.max ?? m.min ?? 0) * 1.25))
const limitText = (m: DeviceMetric) => (m.min && m.max !== undefined ? `Limit ${m.min} to ${m.max}` : m.max !== undefined ? `Limit up to ${m.max}` : m.min ? `Limit from ${m.min}` : 'No limit')

function MetricTile({ metric, live }: { metric: DeviceMetric; live: boolean }) {
  const top = scaleOf(metric)
  const bad = outOfLimits(metric)
  const limits = [metric.min, metric.max].filter((x): x is number => !!x && x < top)
  return (
    <li className="rounded-panel bg-raised p-4">
      <p className="flex items-center justify-between gap-2 text-xs text-muted">
        {metric.label}
        {bad && <Tag tone="warning">Outside limit</Tag>}
      </p>
      <p className={cn('mt-1 text-2xl font-medium tabular', !live && 'text-muted')}>
        {metric.value} <span className="text-sm text-muted">{metric.unit}</span>
      </p>
      {limitText(metric) !== 'No limit' && (
        <div className="relative mt-3">
          <Meter label={metric.label} value={top ? metric.value / top : 0} tone={bad ? 'accent' : 'success'} />
          {limits.map((x) => (
            <span key={x} aria-hidden className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-fg" style={{ left: `${(x / top) * 100}%` }} />
          ))}
        </div>
      )}
      <p className="mt-2 text-xs text-muted">{live ? limitText(metric) : 'Last known value'}</p>
    </li>
  )
}

function UptimeCard({ device }: { device: Device }) {
  const { state } = useDemo()
  const cells = uptimeStrip(device, state.clock)
  const up = cells.filter((c) => c.status === 'online' || c.status === 'degraded').length
  return (
    <Card>
      <CardHeader title="Last 24 hours" action={<span className="text-sm text-muted tabular">{Math.round((up / cells.length) * 100)}% up · {device.uptimePct.toFixed(1)}% over 30 days</span>} />
      <div role="img" aria-label={`Up in ${up} of ${cells.length} half-hour periods`} className="flex h-9 gap-px sm:gap-0.5">
        {cells.map((c) => (
          <span key={c.from} title={`${wita(c.from)} ${statusLabel(c.status)}`} className={cn('min-w-0 flex-1 rounded-sm', CELL[c.status])} />
        ))}
      </div>
      <p className="mt-2 flex justify-between text-xs text-muted tabular">
        <span>{wita(state.clock)} yesterday</span>
        <span>{wita(state.clock)} now</span>
      </p>
    </Card>
  )
}

function Related({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-muted">{title}</p>
      {children.length ? <ul className="space-y-1.5">{children}</ul> : <p className="text-sm text-muted">{empty}</p>}
    </div>
  )
}
const Row = ({ id, text, status }: { id: string; text: string; status: string }) => (
  <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-panel bg-raised px-3 py-2 text-sm">
    <RecLink id={id} />
    <span className="min-w-0 flex-1">{text}</span>
    <Status status={status} />
  </li>
)

function RelatedCard({ device }: { device: Device }) {
  const { state } = useDemo()
  const asset = state.assets.find((a) => a.id === device.assetId)
  const onAsset = (assetId?: string) => !!device.assetId && assetId === device.assetId
  return (
    <Card>
      <CardHeader title="Related records" />
      <div className="space-y-4">
        <Related title="Asset" empty="This device stands on its own.">
          {asset ? [<Row key={asset.id} id={asset.id} text={asset.name} status={asset.availability} />] : []}
        </Related>
        <Related title="Alerts" empty="No alert names this device.">
          {state.alerts.filter((a) => a.impactRefs.includes(device.id)).toReversed().map((a) => <Row key={a.id} id={a.id} text={a.title} status={a.status} />)}
        </Related>
        <Related title="Work orders" empty="No work order yet.">
          {state.workOrders.filter((w) => w.deviceId === device.id || (!w.deviceId && onAsset(w.assetId))).map((w) => <Row key={w.id} id={w.id} text={w.title} status={w.status} />)}
        </Related>
        <Related title="Maintenance requests" empty="Nobody reported a fault.">
          {state.requests.filter((r) => r.deviceId === device.id || (!r.deviceId && onAsset(r.assetId))).map((r) => <Row key={r.id} id={r.id} text={r.title} status={r.status} />)}
        </Related>
      </div>
    </Card>
  )
}

function Actions({ device }: { device: Device }) {
  const { act } = useAct()
  const [asking, setAsking] = useState(false)
  const serviced = device.status === 'maintenance'
  return (
    <div className="mt-5 flex flex-wrap items-center gap-2">
      <Button size="sm" variant="solid" onClick={() => act({ type: 'pingDevice', deviceId: device.id }, `Ping sent to ${device.id}`)}>
        <Radio aria-hidden className="size-3.5" /> Ping
      </Button>
      <Button size="sm" onClick={() => act({ type: 'restartDevice', deviceId: device.id }, `${device.name} restarted`)}>
        <RotateCw aria-hidden className="size-3.5" /> Restart
      </Button>
      <Button size="sm" onClick={() => (serviced ? act({ type: 'setDeviceMaintenance', deviceId: device.id, on: false, reason: '' }, 'Maintenance ended') : setAsking(true))}>
        <Wrench aria-hidden className="size-3.5" /> {serviced ? 'End maintenance' : 'Start maintenance'}
      </Button>
      <Button size="sm" aria-pressed={device.muted} onClick={() => act({ type: 'muteDevice', deviceId: device.id }, device.muted ? 'Alerts on' : 'Alerts muted')}>
        {device.muted ? <BellRing aria-hidden className="size-3.5" /> : <BellOff aria-hidden className="size-3.5" />}
        {device.muted ? 'Turn alerts on' : 'Mute alerts'}
      </Button>
      <ReportFault module={device.module} location={device.location} assetId={device.assetId} deviceId={device.id} subject={device.name} />
      <LinkButton to={`/assets/work-orders?new=1&device=${device.id}`}>Create work order</LinkButton>
      <RoleHint role="engineer" />
      <ReasonDialog
        open={asking}
        title={`Start maintenance on ${device.name}`}
        label="What will you do?"
        confirm="Start maintenance"
        onClose={() => setAsking(false)}
        onConfirm={(reason) => {
          if (act({ type: 'setDeviceMaintenance', deviceId: device.id, on: true, reason }, 'Maintenance started')) setAsking(false)
        }}
      >
        The device stops counting as available. Teams use the fallback: {FALLBACK[device.kind]}
      </ReasonDialog>
    </div>
  )
}

export function DeviceDetail() {
  const { state } = useDemo()
  const { deviceId } = useParams()
  const device = state.devices.find((d) => d.id === deviceId)
  if (!device)
    return (
      <EmptyState title={`${deviceId} is not a device`} action={<LinkButton to="/devices">All devices</LinkButton>}>
        It may have an old id. Find it in the device list.
      </EmptyState>
    )
  const live = isWorking(device)
  const silent = silentFor(device, state.clock)
  const spares = state.devices.filter((d) => d.kind === device.kind && d.id !== device.id)
  const down = deviceDown(state, device.kind)
  const facts: ReadonlyArray<readonly [string, ReactNode]> = [
    ['Module', <Link key="m" to={`/devices?module=${device.module}`} className="hover:underline">{device.module} {MODULE_NAMES[device.module]}</Link>],
    ['Location', device.location],
    ['Protocol', device.protocol],
    ['Firmware', device.firmware],
    ['Last message', `${wita(lastSeen(device, state.clock))} WITA${silent ? `, silent for ${silent} min` : ''}`],
    ['Alerts', device.muted ? 'Muted' : 'On'],
  ]
  return (
    <>
      <PageIntro action={<LinkButton to={`/devices?module=${device.module}`} variant="card" size="md">All {device.module} devices</LinkButton>}>
        Readings, history and open work of one device.
      </PageIntro>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title={device.name} action={<Status status={device.status} />} />
            <p className="-mt-3 mb-4 text-sm text-muted">
              <span className="font-mono text-xs">{device.id}</span> · {device.kind}
            </p>
            <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
              {facts.map(([label, value]) => (
                <div key={label} className="min-w-0 rounded-panel bg-raised px-3 py-2">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="mt-0.5 [overflow-wrap:anywhere]">{value}</dd>
                </div>
              ))}
            </dl>
            <Actions device={device} />
          </Card>
          <Card>
            <CardHeader title="Live readings" action={<SimTag />} />
            <ul className="grid gap-3 sm:grid-cols-2">
              {device.metrics.map((x) => (
                <MetricTile key={x.label} metric={x} live={live} />
              ))}
              <MetricTile live={live} metric={{ label: 'Signal', value: live ? device.signal : 0, unit: '%', min: 40 }} />
              {device.battery !== undefined && <MetricTile live={live} metric={{ label: 'Battery', value: device.battery, unit: '%', min: 20 }} />}
            </ul>
          </Card>
          <UptimeCard device={device} />
        </div>
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Fallback" icon={<LifeBuoy aria-hidden className="size-4 text-muted" />} action={<Tag tone={down ? 'danger' : live ? 'success' : 'warning'}>{down ? 'In use now' : live ? 'Not needed' : 'Other units work'}</Tag>} />
            <p className="text-sm text-body">{FALLBACK[device.kind]}</p>
            {spares.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {spares.map((d) => (
                  <Row key={d.id} id={d.id} text={d.name} status={d.status} />
                ))}
              </ul>
            )}
          </Card>
          <RelatedCard device={device} />
          <Card>
            <CardHeader title="Device log" />
            <ol className="space-y-1.5 text-sm">
              {device.log.toReversed().map((l, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-12 shrink-0 font-mono text-xs leading-5 text-muted">{wita(l.at)}</span>
                  <span className="min-w-0">{l.text}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  )
}
