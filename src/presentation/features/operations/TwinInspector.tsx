import type { ReactNode } from 'react'
import { isOpen } from '@/domain/cmms'
import type { Device, ModuleId } from '@/domain/devices'
import type { Asset, DemoState } from '@/domain/model'
import { EventList, LinkButton, RecLink, RoleHint, SimTag, Status } from '../../business/parts'
import { ReportFault } from '../../business/ReportFault'
import { useAct, useDemo } from '../../hooks/demo'
import { hrefFor } from '../../links'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { STATUS_TEXT, STATUS_TOKEN, type Layer, type TwinObject } from '../../business/twinModel'
import { twinDetails, type DetailSection } from './twinDetails'

const MODULE: Record<Layer, ModuleId> = { airside: 'M2', terminal: 'M3', equipment: 'M5', utilities: 'M6', landside: 'M7' }
/** Device locations that belong to a place without an asset record. */
const NEARBY: Record<string, RegExp> = {
  'Z-RWY': /^(Runway|Touchdown)/,
  'Z-APRON': /^(Apron|Stands|GSE)/,
  'Z-TERM': /^(Terminal|Security|Baggage|Boarding|Airside door)/,
  'Z-TWR': /^(Control|Data) room/,
}
function devicesOf(s: DemoState, id: string, object?: TwinObject): Device[] {
  if (id.startsWith('AST-')) return s.devices.filter((d) => d.assetId === id)
  if (object?.kind === 'lounge') return s.devices.filter((d) => d.location.startsWith(object.label))
  if (object?.kind === 'slot') return s.devices.filter((d) => d.location.startsWith('Car park'))
  return s.devices.filter((d) => NEARBY[id]?.test(d.location))
}

function Group({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-muted">{title}</p>
      {children.length ? <ul className="space-y-1.5">{children}</ul> : <p className="text-xs text-muted">{empty}</p>}
    </div>
  )
}
function Facts({ facts }: { facts: DetailSection['facts'] & {} }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 rounded-panel bg-raised p-3 text-xs">
      {facts.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="tabular break-words">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

const Row = ({ id, text, status, children }: { id: string; text: string; status: string; children?: ReactNode }) => (
  <li className="rounded-panel bg-raised px-3 py-2 text-xs">
    <span className="flex items-center justify-between gap-2">
      <RecLink id={id} />
      <Status status={status} />
    </span>
    <span className="mt-0.5 block text-body">{text}</span>
    {children}
  </li>
)

/** Everything bound to the selected object. An asset without a place in the model still shows its records. */
export function TwinInspector({ id, object, asset }: { id: string; object?: TwinObject; asset?: Asset }) {
  const { state } = useDemo()
  const { act } = useAct()
  if (!object && !asset)
    return (
      <Card>
        <CardHeader title="Inspector" action={<SimTag />} />
        <p className="text-sm text-muted">{id} is not on the plan at this time. Click any aircraft, vehicle, lounge, parking bay or machine.</p>
      </Card>
    )
  const name = asset?.name ?? object?.label ?? id
  const devices = devicesOf(state, id, object)
  const about = (refs: readonly string[]) => refs.includes(id) || devices.some((d) => refs.includes(d.id))
  const alerts = state.alerts.filter((a) => a.status !== 'Resolved' && about(a.impactRefs))
  const orders = state.workOrders.filter((w) => isOpen(w) && about([w.assetId, w.deviceId].filter((x) => x !== undefined)))
  const incident = state.incidents.find((i) => i.status !== 'Closed' && about(i.impactRefs))
  const link = object?.link ?? (asset && hrefFor(asset.id))
  return (
    <Card>
      <CardHeader title="Inspector" action={<SimTag />} />
      <div className="space-y-4 text-sm">
        <div>
          <p className="font-semibold">{name}</p>
          {object && object.detail !== name && <p className="text-xs text-body">{object.detail}</p>}
          <p className="font-mono text-xs text-muted">{id}</p>
        </div>
        {object ? (
          <>
            {object.status !== 'Zone' && (
              <p className="flex items-center gap-2">
                <span aria-hidden className="size-2.5 rounded-sm" style={{ background: `var(${STATUS_TOKEN[object.status]})` }} />
                {STATUS_TEXT[object.status]}
              </p>
            )}
            {object.reading && (
              <p className="rounded-panel bg-info-soft px-3 py-2 text-xs font-semibold text-info-text">
                Reading: <span className="tabular">{object.reading}</span>
              </p>
            )}
            {object.facts.length > 0 && <Facts facts={object.facts} />}
          </>
        ) : (
          <p className="rounded-panel bg-raised p-3 text-xs text-muted">This asset has no place on the plan yet. Its records are below.</p>
        )}
        {twinDetails(state, object, asset).map((d) => (
          <div key={d.title}>
            <p className="mb-1.5 text-xs font-semibold text-muted">{d.title}</p>
            {d.facts?.length ? <Facts facts={d.facts} /> : null}
            {d.records?.length ? (
              <ul className="space-y-1.5">
                {d.records.map((r) => (
                  <Row key={r.id} id={r.id} text={r.text} status={r.status} />
                ))}
              </ul>
            ) : null}
            {!d.facts?.length && !d.records?.length && <p className="text-xs text-muted">{d.empty}</p>}
          </div>
        ))}
        <Group title="Linked devices" empty="No device reports on this object.">
          {devices.map((d) => (
            <Row key={d.id} id={d.id} text={[d.name, ...d.metrics.map((m) => `${m.label} ${m.value}${m.unit ? ` ${m.unit}` : ''}`)].join(' · ')} status={d.status} />
          ))}
        </Group>
        <Group title="Open alerts" empty="No open alert.">
          {alerts.map((a) => (
            <Row key={a.id} id={a.id} text={a.title} status={a.status}>
              {a.status === 'New' && (
                <span className="mt-2 flex items-center gap-2">
                  <Button size="sm" variant="solid" onClick={() => act({ type: 'acknowledgeAlert', alertId: a.id }, `${a.id} acknowledged`)}>
                    Acknowledge
                  </Button>
                  <RoleHint role="duty" />
                </span>
              )}
            </Row>
          ))}
        </Group>
        <Group title="Open work orders" empty="No open work order.">
          {orders.map((w) => (
            <Row key={w.id} id={w.id} text={w.title} status={w.status} />
          ))}
        </Group>
        <div className="flex flex-wrap gap-2">
          {link && <LinkButton to={link}>Open the record</LinkButton>}
          <LinkButton to={incident ? `/operations/incidents?id=${incident.id}` : `/operations/incidents?new=1&ref=${id}`}>{incident ? `Go to ${incident.id}` : 'Open incident'}</LinkButton>
          <ReportFault module={object ? MODULE[object.layer] : 'M6'} location={object?.kind === 'gse' ? 'GSE yard' : name} assetId={asset?.id} subject={name} />
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold text-muted">Latest events</p>
          <EventList events={state.events.filter((e) => e.entityId === id).slice(-3).toReversed()} empty="No event on this object today." />
        </div>
      </div>
    </Card>
  )
}
