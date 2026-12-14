import { lazy, useState } from 'react'
import { Footprints, MapPin, Play, Siren } from 'lucide-react'
import { deviceSilent, type PerimeterAlarm, type PerimeterCause, type PerimeterZone } from '@/domain/avsecModel'
import type { DemoState } from '@/domain/model'
import { diffMin, wita } from '@/domain/time'
import { Kpi, KpiRow, PageIntro, ReasonDialog, RecLink, RoleHint, SimTag, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { areaClass, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { Dot, type Tone } from '../../ui/Badge'
import { EmptyState } from '../../ui/States'
import { View3D } from '../../three/View3D'
import { PlanMap } from './PlanMap'
import { asOptions, countBy, DetailPane, DeviceLink, Facts, Field, FormModal, OfficerField, Row, useOfficers } from './parts'

const PerimeterScene = lazy(() => import('./PerimeterScene'))

const CAUSES: readonly PerimeterCause[] = ['Person', 'Animal', 'Wave', 'Wind']
const STATUSES = asOptions(['New', 'Dispatched', 'Arrived', 'Closed'] as const)

type ZoneState = 'alarm' | 'silent' | 'disarmed' | 'armed'
const ZONE_STATE: Record<ZoneState, { label: string; tone: Tone; color: string }> = {
  alarm: { label: 'In alarm', tone: 'danger', color: 'var(--color-danger)' },
  silent: { label: 'No signal', tone: 'neutral', color: 'var(--color-subtle)' },
  disarmed: { label: 'Disarmed', tone: 'warning', color: 'var(--color-warning)' },
  armed: { label: 'Armed', tone: 'success', color: 'var(--color-success)' },
}
const zoneState = (s: DemoState, z: PerimeterZone): ZoneState =>
  s.perimeterAlarms.some((a) => a.zoneId === z.id && a.status !== 'Closed') ? 'alarm' : deviceSilent(s, z.deviceId) ? 'silent' : z.armed ? 'armed' : 'disarmed'

function ZoneMap({ zoneId, onPick }: { zoneId?: string; onPick: (id: string) => void }) {
  const { state } = useDemo()
  const thermal = state.devices.find((d) => d.kind === 'Thermal camera')
  const sees = !!thermal && !deviceSilent(state, thermal.id)
  const plan = (
    <PlanMap label="Plan of the perimeter. The zone buttons below give the same states as text.">
      {sees && <path d="M50 43L28 56H72z" fill="var(--color-warning)" opacity={0.14} />}
      {state.perimeterZones.map((z) => {
        const [x1, y1, x2, y2] = z.line
        const on = zoneState(state, z)
        const vertical = x1 === x2
        return (
          <g key={z.id} className="cursor-pointer" onClick={() => onPick(z.id)}>
            <path d={`M${x1} ${y1}L${x2} ${y2}`} stroke="transparent" strokeWidth={7} />
            <path d={`M${x1 + (vertical ? 0 : 0.8)} ${y1 + (vertical ? 0.8 : 0)}L${x2 - (vertical ? 0 : 0.8)} ${y2 - (vertical ? 0.8 : 0)}`} stroke={ZONE_STATE[on].color} strokeWidth={zoneId === z.id ? 2.6 : 1.4} strokeDasharray={on === 'silent' ? '1.5 1.2' : undefined} />
            <text x={(x1 + x2) / 2 + (vertical ? (x1 < 50 ? -4 : 4) : 0)} y={(y1 + y2) / 2 + (vertical ? 1 : z.beach ? 5.4 : -2)} fontSize={2.8} fontWeight={600} textAnchor="middle" fill="var(--color-fg)">
              {z.id}
            </text>
            {on === 'alarm' && <circle cx={(x1 + x2) / 2} cy={(y1 + y2) / 2} r={2.4} fill="var(--color-danger)" stroke="var(--color-card)" strokeWidth={0.6} className="animate-pulse" />}
          </g>
        )
      })}
    </PlanMap>
  )
  return (
    <Card>
      <CardHeader title="Perimeter" action={<SimTag>Schematic plan</SimTag>} />
      <View3D
        plan={plan}
        scene={(full) => (
          <PerimeterScene zones={state.perimeterZones.map((zone) => ({ zone, color: ZONE_STATE[zoneState(state, zone)].color, alarm: zoneState(state, zone) === 'alarm' }))} thermal={sees} selected={zoneId} full={full} onPick={onPick} />
        )}
      />
      <ul className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
        {state.perimeterZones.map((z) => {
          const { label, tone } = ZONE_STATE[zoneState(state, z)]
          return (
            <li key={z.id}>
              <button type="button" aria-pressed={zoneId === z.id} onClick={() => onPick(z.id)} className={`w-full cursor-pointer rounded-tile border px-2.5 py-2 text-left text-xs ${zoneId === z.id ? 'border-fg' : 'border-line hover:bg-raised'}`}>
                <span className="flex items-center gap-1.5 font-semibold">
                  <Dot tone={tone} /> {z.id}
                </span>
                <span className="block truncate text-muted">{z.name}</span>
                <span className="sr-only">{label}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {Object.values(ZONE_STATE).map((x) => (
          <span key={x.label} className="flex items-center gap-1.5">
            <Dot tone={x.tone} /> {x.label}
          </span>
        ))}
      </p>
    </Card>
  )
}

function ZoneCard({ z }: { z: PerimeterZone }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [arming, setArming] = useState(false)
  const [walking, setWalking] = useState(false)
  const thermal = state.devices.find((d) => d.kind === 'Thermal camera')
  const silent = deviceSilent(state, z.deviceId)
  const last = state.patrolLog.findLast((p) => p.zoneId === z.id)
  return (
    <Card>
      <CardHeader title={`${z.id} ${z.name}`} action={<Status status={z.armed ? 'Armed' : 'Disarmed'} />} />
      {silent && <p className="mb-3 rounded-panel bg-danger-soft p-3 text-sm text-danger">The fence sensor sends nothing. Walk this zone every 30 minutes and log each round until it is back.</p>}
      <Facts
        rows={[
          ['Fence sensor', <DeviceLink key="d" deviceId={z.deviceId} />],
          ['Thermal view', z.beach && thermal ? <DeviceLink key="t" deviceId={thermal.id} /> : 'Outside the camera range'],
          ['Last round', last ? `${wita(last.at)}, ${last.text}` : 'None today'],
          ...(z.disarmReason ? ([['Disarmed because', z.disarmReason]] as const) : []),
        ]}
      />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button onClick={() => setWalking(true)}>
          <Footprints aria-hidden className="size-4" /> Log a round
        </Button>
        <Button onClick={() => setArming(true)}>{z.armed ? 'Disarm' : 'Arm'}</Button>
        <RoleHint role="avsec" />
      </div>
      <ReasonDialog open={arming} title={`${z.armed ? 'Disarm' : 'Arm'} ${z.name}`} label="Reason" confirm={z.armed ? 'Disarm' : 'Arm'} onClose={() => setArming(false)} onConfirm={(reason) => act({ type: 'setZoneArmed', zoneId: z.id, armed: !z.armed, reason }, `${z.name} ${z.armed ? 'disarmed' : 'armed'}`) && setArming(false)}>
        {z.armed && 'A disarmed zone raises no alarm. Arm it again as soon as the work ends.'}
      </ReasonDialog>
      {walking && <RoundForm z={z} onClose={() => setWalking(false)} />}
    </Card>
  )
}

function RoundForm({ z, onClose }: { z: PerimeterZone; onClose: () => void }) {
  const { act } = useAct()
  const officers = useOfficers()
  const [officerId, setOfficer] = useState(officers[0]?.value ?? '')
  const [finding, setFinding] = useState('')
  return (
    <FormModal title={`Round at ${z.name}`} kicker={z.id} submit="Save the round" onClose={onClose} onSubmit={() => act({ type: 'logPatrol', zoneId: z.id, officerId, finding }, 'Round logged')}>
      <OfficerField value={officerId} onChange={setOfficer} />
      <Field label="What the officer saw">
        <textarea rows={3} className={areaClass} value={finding} onChange={(e) => setFinding(e.target.value)} />
      </Field>
    </FormModal>
  )
}

function DispatchForm({ a, onClose }: { a: PerimeterAlarm; onClose: () => void }) {
  const { act } = useAct()
  const officers = useOfficers()
  const [officerId, setOfficer] = useState(officers[0]?.value ?? '')
  return (
    <FormModal title="Send a patrol" kicker={a.id} submit="Send" onClose={onClose} onSubmit={() => act({ type: 'dispatchPatrol', alarmId: a.id, officerId }, 'Patrol sent')}>
      <OfficerField value={officerId} onChange={setOfficer} />
    </FormModal>
  )
}

function CloseForm({ a, onClose }: { a: PerimeterAlarm; onClose: () => void }) {
  const { act } = useAct()
  const [cause, setCause] = useState(a.cause)
  const [finding, setFinding] = useState('')
  return (
    <FormModal title={`Close ${a.id}`} submit="Close the alarm" onClose={onClose} onSubmit={() => act({ type: 'closePerimeterAlarm', alarmId: a.id, cause, finding }, `${a.id} closed`)}>
      <Field label="Real cause">
        <Select className="w-full" options={asOptions(CAUSES)} value={cause} onChange={(e) => setCause(e.target.value as PerimeterCause)} />
      </Field>
      <Field label="Finding">
        <textarea rows={3} className={areaClass} value={finding} onChange={(e) => setFinding(e.target.value)} />
      </Field>
    </FormModal>
  )
}

function AlarmDetail({ a, zone }: { a: PerimeterAlarm; zone?: PerimeterZone }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [dialog, setDialog] = useState<'dispatch' | 'close' | null>(null)
  const officer = state.staff.find((x) => x.id === a.officerId)
  return (
    <Card>
      <CardHeader title={`${a.cause} at ${zone?.name ?? a.zoneId}`} action={<Status status={a.status} />} />
      <p className="text-sm text-body">{a.reading}.</p>
      <p className="mt-1 text-xs text-muted">
        <span className="font-mono">{a.id}</span> · {wita(a.at)} WITA · the class is a proposal, the patrol confirms it
      </p>
      <div className="mt-3">
        <Facts
          rows={[
            ['Class and confidence', `${a.cause}, ${a.confidence}%`],
            ['Patrol', officer ? `${officer.name}, sent ${wita(a.dispatchedAt ?? a.at)}` : 'Not sent'],
            ...(a.arrivedAt ? ([['Time to arrive', `${diffMin(a.arrivedAt, a.dispatchedAt ?? a.at)} min`]] as const) : []),
            ...(a.finding ? ([['Finding', `${a.confirmedCause}: ${a.finding}`]] as const) : []),
            ...(a.alertId ? ([['Control room', <RecLink key="a" id={a.alertId} />]] as const) : []),
          ]}
        />
      </div>
      {a.status !== 'Closed' && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {a.status === 'New' && (
            <Button variant="accent" onClick={() => setDialog('dispatch')}>
              <Footprints aria-hidden className="size-4" /> Send a patrol
            </Button>
          )}
          {a.status === 'Dispatched' && (
            <Button variant="accent" onClick={() => act({ type: 'arrivePatrol', alarmId: a.id }, 'Patrol arrived')}>
              <MapPin aria-hidden className="size-4" /> Patrol arrived
            </Button>
          )}
          {(a.status === 'Arrived' || (a.status === 'New' && a.cause !== 'Person')) && (
            <Button variant={a.status === 'Arrived' ? 'accent' : 'soft'} onClick={() => setDialog('close')}>
              Close with a finding
            </Button>
          )}
          {a.status !== 'New' && !a.alertId && (
            <Button onClick={() => act({ type: 'raiseSecurityAlert', refId: a.id }, 'Sent to the control room')}>
              <Siren aria-hidden className="size-4" /> Open incident
            </Button>
          )}
          <RoleHint role="avsec" />
        </div>
      )}
      {dialog === 'dispatch' && <DispatchForm a={a} onClose={() => setDialog(null)} />}
      {dialog === 'close' && <CloseForm a={a} onClose={() => setDialog(null)} />}
    </Card>
  )
}

export function Perimeter() {
  const { state } = useDemo()
  const { actAs } = useAct()
  const [cause, setCause] = useState<PerimeterCause>('Person')
  const [status, setStatus] = useParam('status')
  const [id, setId] = useParam('id')
  const [zoneId, setZone] = useParam('zone')
  const zones = state.perimeterZones
  const all = state.perimeterAlarms.toReversed()
  const rows = all.filter((a) => !status || a.status === status)
  const selected = all.find((a) => a.id === id) ?? rows[0]
  const zone = zones.find((z) => z.id === zoneId) ?? zones.find((z) => z.id === selected?.zoneId) ?? zones[0]!
  const nameOf = (x: string) => zones.find((z) => z.id === x)?.name ?? x
  const open = all.filter((a) => a.status !== 'Closed').length
  const armed = zones.filter((z) => z.armed).length
  const arrivals = all.flatMap((a) => (a.arrivedAt ? [diffMin(a.arrivedAt, a.dispatchedAt ?? a.at)] : []))
  const natural = all.filter((a) => a.confirmedCause === 'Wave' || a.confirmedCause === 'Wind' || a.confirmedCause === 'Animal').length
  return (
    <>
      <PageIntro
        action={
          <>
            <Select compact tone="card" aria-label="Alarm to simulate" options={asOptions(CAUSES)} value={cause} onChange={(e) => setCause(e.target.value as PerimeterCause)} />
            <Button size="sm" variant="card" onClick={() => actAs('system', { type: 'simulatePerimeterAlarm', cause }, 'Perimeter alarm') && setId(undefined)}>
              <Play aria-hidden className="size-3.5" /> Simulate
            </Button>
          </>
        }
      >
        Fence sensors and the thermal camera guard the land side and the beach. Each alarm gets a class, then a patrol confirms it.
      </PageIntro>
      <KpiRow>
        <Kpi label="Open alarms" value={open} tone={open ? 'danger' : 'success'} basis="Alarms that are not closed" to="/security/perimeter" />
        <Kpi label="Zones armed" value={`${armed}/${zones.length}`} tone={armed < zones.length ? 'warning' : 'success'} sub="6 land, 4 beach" basis="Armed zones / all zones" to="/security/perimeter" />
        <Kpi label="Time to arrive" value={arrivals.length ? `${Math.round(arrivals.reduce((t, m) => t + m, 0) / arrivals.length)} min` : 'No patrol yet'} sub="Average today" basis="Minutes from dispatch to arrival, averaged over today's alarms" to="/security/perimeter?status=Closed" />
        <Kpi label="Waves, wind, animals" value={natural} sub="Closed without a person" basis="Closed alarms with a natural cause" to="/security/perimeter?status=Closed" />
      </KpiRow>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ZoneMap zoneId={zone.id} onPick={setZone} />
        <ZoneCard key={zone.id} z={zone} />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Alarms" />
          <FilterChips label="Status" className="mb-3" options={STATUSES} value={STATUSES.find((s) => s.value === status)?.value} counts={countBy(all.map((a) => a.status))} total={all.length} onChange={setStatus} />
          {rows.length === 0 ? (
            <EmptyState title="No alarms here">Show all, or press Simulate to add one.</EmptyState>
          ) : (
            <ul className="space-y-2">
              {rows.map((a) => (
                <Row key={a.id} active={selected?.id === a.id} onClick={() => setId(a.id)}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">
                      {a.cause} at {nameOf(a.zoneId)}
                    </span>
                    <Status status={a.status} />
                  </span>
                  <span className="mt-1 block text-xs text-muted">
                    {wita(a.at)} · {a.id} · {a.confidence}%
                  </span>
                </Row>
              ))}
            </ul>
          )}
        </Card>
        {selected && (
          <DetailPane id={selected.id}>
            <AlarmDetail key={selected.id} a={selected} zone={zones.find((z) => z.id === selected.zoneId)} />
          </DetailPane>
        )}
        <Card className="lg:col-span-2">
          <CardHeader title="Patrol log" />
          <ul className="space-y-2 text-sm">
            {state.patrolLog.toReversed().map((p) => (
              <li key={p.id} className="flex flex-wrap gap-x-3 gap-y-1 rounded-panel bg-raised px-3 py-2.5">
                <span className="font-mono text-xs leading-5 text-muted tabular">{wita(p.at)}</span>
                <span className="font-medium">{nameOf(p.zoneId)}</span>
                <span className="min-w-0 flex-1 basis-48 text-body">{p.text}</span>
                <span className="text-xs leading-5 text-muted">{state.staff.find((x) => x.id === p.officerId)?.name}</span>
                {p.alarmId && <RecLink id={p.alarmId} />}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}
