import { lazy, useState } from 'react'
import { useNavigate } from 'react-router'
import { Check, OctagonX, Plus, Radar, Truck, X } from 'lucide-react'
import { airfieldStatus } from '@/domain/airside'
import { airsideOfficers, FOD_KINDS, isOpenFinding, placeOf, RUNWAY, type Finding, type FodKind, type FodStatus, type Inspection } from '@/domain/airsideRules'
import { nameIn } from '@/domain/recordKit'
import { diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { ReportFault } from '../../business/ReportFault'
import { Kpi, KpiRow, PageIntro, ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Dot, Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { Modal } from '../../ui/Modal'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { View3D } from '../../three/View3D'
import { Facts, Labeled, OfficerSelect, plainOptions } from './parts'
import { FodPicture, RunwayMap } from './RunwayMap'
import { WildlifeTab } from './Wildlife'

const FodScene = lazy(() => import('./FodScene'))
const RunwayScene = lazy(() => import('./RunwayScene'))

const TABS = [
  { value: 'fod', label: 'FOD' },
  { value: 'inspections', label: 'Inspections' },
  { value: 'wildlife', label: 'Wildlife' },
] as const
type Tab = (typeof TABS)[number]['value']

/** The hold is the controller's own decision. Detections never close the runway by themselves. */
function RunwayDecision() {
  const { state } = useDemo()
  const { act } = useAct()
  const [asking, setAsking] = useState(false)
  const held = state.runway.status === 'hold'
  const status = airfieldStatus(state)
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <span className="min-w-0 flex-[1_1_14rem]">
        <span className="flex items-center gap-2 text-lg font-semibold">
          <Dot tone={status.tone} /> {RUNWAY.name}: {held ? 'on hold' : 'open'}
        </span>
        <span className="text-sm text-muted">
          Since {wita(state.runway.since)}. {status.detail}
        </span>
      </span>
      <RoleHint role="airside" />
      <Button variant={held ? 'solid' : 'accent'} onClick={() => setAsking(true)}>
        {held ? <Check aria-hidden className="size-4" /> : <OctagonX aria-hidden className="size-4" />} {held ? 'Reopen runway' : 'Hold runway'}
      </Button>
      <ReasonDialog
        open={asking}
        title={held ? 'Reopen the runway' : 'Put the runway on hold'}
        label={held ? 'What confirms it is clear?' : 'Reason for the hold'}
        confirm={held ? 'Reopen runway' : 'Hold runway'}
        onClose={() => setAsking(false)}
        onConfirm={(reason) => {
          if (held ? act({ type: 'reopenRunway', reason }, 'Runway open again') : act({ type: 'holdRunway', reason }, 'Runway on hold')) setAsking(false)
        }}
      >
        {held ? 'Every finding must be verified or dismissed first.' : 'No landing or take-off can be logged during the hold. The control room gets an alert.'}
      </ReasonDialog>
    </div>
  )
}

// ---------------------------------------------------------------- FOD

const FLOW: readonly FodStatus[] = ['New', 'Dispatched', 'Removed', 'Verified']
const FOD_STATUSES: readonly FodStatus[] = [...FLOW, 'Dismissed']

function FindingPanel({ finding }: { finding: Finding }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [officerId, setOfficerId] = useState(airsideOfficers(state)[0]?.id ?? '')
  const [note, setNote] = useState('')
  const [dismissing, setDismissing] = useState(false)
  const step = FLOW.indexOf(finding.status)
  return (
    <Card className="h-fit">
      <CardHeader title={`${finding.id}: ${FOD_KINDS[finding.kind]}`} action={<Status status={finding.status} />} />
      <div className="space-y-4">
        {finding.status !== 'Dismissed' && (
          <ol className="grid grid-cols-4 gap-1.5 text-center text-xs">
            {FLOW.map((s, i) => (
              <li key={s} aria-current={i === step ? 'step' : undefined} className={cn('rounded-full px-1 py-1.5', i < step ? 'bg-success-soft text-success' : i === step ? 'bg-invert font-semibold text-on-invert' : 'bg-raised text-muted')}>
                {s}
              </li>
            ))}
          </ol>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
          <View3D className="aspect-[10/9] w-64 max-w-full" plan={<FodPicture finding={finding} />} scene={(full) => <FodScene finding={finding} full={full} />} />
          <Facts
            rows={[
              ['Place', placeOf(finding)],
              ['Size', `${finding.sizeCm} cm`],
              ['Found', `${wita(finding.foundAt)}, ${finding.source === 'radar' ? 'FOD radar' : 'inspection'}`],
              ['Confidence', `${Math.round(finding.confidence * 100)}%`],
              ['Officer', nameIn(state.staff, finding.officerId)],
              ['Open for', isOpenFinding(finding) ? `${diffMin(state.clock, finding.foundAt)} min` : 'Closed'],
            ]}
          />
        </div>
        {isOpenFinding(finding) && (
          <div className="flex flex-wrap items-end gap-2">
            {finding.status === 'New' && (
              <>
                <Labeled label="Send an officer" className="min-w-48 flex-1">
                  <OfficerSelect value={officerId} onChange={setOfficerId} />
                </Labeled>
                <Button variant="accent" onClick={() => act({ type: 'dispatchFod', findingId: finding.id, officerId }, 'Officer on the way')}>
                  <Truck aria-hidden className="size-4" /> Send officer
                </Button>
              </>
            )}
            {finding.status === 'Dispatched' && (
              <>
                <Labeled label="What was removed" className="min-w-48 flex-1">
                  <Input className="h-10" value={note} maxLength={80} placeholder="Tyre piece, 18 cm" onChange={(e) => setNote(e.target.value)} />
                </Labeled>
                <Button variant="accent" onClick={() => act({ type: 'removeFod', findingId: finding.id, note }, 'Object removed')}>
                  <Check aria-hidden className="size-4" /> Object removed
                </Button>
              </>
            )}
            {finding.status === 'Removed' && (
              <Button variant="accent" onClick={() => act({ type: 'verifyFod', findingId: finding.id }, 'Removal verified')}>
                <Radar aria-hidden className="size-4" /> Second sweep clear, verify
              </Button>
            )}
            {(finding.status === 'New' || finding.status === 'Dispatched') && (
              <Button variant="ghost" onClick={() => setDismissing(true)}>
                <X aria-hidden className="size-4" /> False alarm
              </Button>
            )}
            <RoleHint role="airside" />
          </div>
        )}
        <ol className="space-y-1.5 text-sm">
          {finding.history.map((h, i) => (
            <li key={i} className="flex gap-3 rounded-panel bg-raised px-3 py-2">
              <span className="font-mono text-xs text-muted tabular">{wita(h.at)}</span>
              {h.text}
            </li>
          ))}
        </ol>
        <p className="text-xs text-muted">The confidence is a synthetic radar score. An officer looks at the object before anybody removes it.</p>
      </div>
      <ReasonDialog
        open={dismissing}
        title={`Close ${finding.id} as a false alarm`}
        label="What did the officer see?"
        confirm="Close finding"
        onClose={() => setDismissing(false)}
        onConfirm={(reason) => {
          if (act({ type: 'dismissFod', findingId: finding.id, reason }, 'Finding closed')) setDismissing(false)
        }}
      />
    </Card>
  )
}

function FodTab({ id, onPick }: { id?: string; onPick: (id: string) => void }) {
  const { state } = useDemo()
  const { actAs } = useAct()
  const [status, setStatus] = useParam('status')
  const list = state.findings.toReversed()
  const rows = list.filter((f) => !status || f.status === status)
  const selected = list.find((f) => f.id === id) ?? list.find(isOpenFinding) ?? rows[0]
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <Card className="h-fit">
        <CardHeader
          title="Findings"
          action={
            <Button size="sm" onClick={() => actAs('system', { type: 'simulateFod' }, 'FOD radar detection')}>
              <Radar aria-hidden className="size-3.5" /> Simulate detection
            </Button>
          }
        />
        <FilterChips className="mb-4" label="Filter by status" options={FOD_STATUSES.map((value) => ({ value, label: value }))} value={FOD_STATUSES.find((s) => s === status)} counts={Object.fromEntries(FOD_STATUSES.map((s) => [s, list.filter((f) => f.status === s).length]))} total={list.length} onChange={setStatus} />
        {rows.length === 0 ? (
          <EmptyState title="No finding has this status" action={<Button size="sm" onClick={() => setStatus(undefined)}>Show all findings</Button>} />
        ) : (
          <ul className="space-y-2">
            {rows.map((f) => (
              <li key={f.id}>
                <button type="button" aria-pressed={f.id === selected?.id} onClick={() => onPick(f.id)} className={cn('flex w-full cursor-pointer flex-wrap items-center gap-3 rounded-panel border bg-raised px-3 py-3 text-left text-sm hover:bg-control', f.id === selected?.id ? 'border-fg' : 'border-transparent')}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {f.id}, {FOD_KINDS[f.kind]}
                    </span>
                    <span className="text-xs text-muted">
                      {wita(f.foundAt)}, {placeOf(f)}
                    </span>
                  </span>
                  <Status status={f.status} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {selected && <FindingPanel key={`${selected.id}-${selected.status}`} finding={selected} />}
    </div>
  )
}

// ---------------------------------------------------------------- inspections

function InspectionForm({ onClose }: { onClose: () => void }) {
  const { act } = useAct()
  const [surface, setSurface] = useState<Inspection['surface']>('Dry')
  const [note, setNote] = useState('')
  const [found, setFound] = useState(false)
  const [kind, setKind] = useState<FodKind>('stone')
  const [distanceM, setDistance] = useState(1000)
  const [offsetM, setOffset] = useState(0)
  return (
    <Modal title="Log an inspection round" kicker={RUNWAY.name} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (act({ type: 'logInspection', surface, note, finding: found ? { kind, distanceM, offsetM } : undefined }, 'Inspection logged')) onClose()
        }}
      >
        <Labeled label="Surface">
          <Select className="w-full" value={surface} options={plainOptions(['Dry', 'Wet', 'Flooded'])} onChange={(e) => setSurface(e.target.value as Inspection['surface'])} />
        </Labeled>
        <Labeled label="Note">
          <Input value={note} maxLength={120} placeholder="Lights and markings checked" onChange={(e) => setNote(e.target.value)} />
        </Labeled>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={found} onChange={(e) => setFound(e.target.checked)} />I found an object
        </label>
        {found && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Labeled label="Object">
              <Select className="w-full" value={kind} options={Object.entries(FOD_KINDS).map(([value, label]) => ({ value, label }))} onChange={(e) => setKind(e.target.value as FodKind)} />
            </Labeled>
            <Labeled label="Metres from 10">
              <Input className="h-10" type="number" required min={0} max={RUNWAY.lengthM} value={distanceM} onChange={(e) => setDistance(Number(e.target.value))} />
            </Labeled>
            <Labeled label="Metres to sea side">
              <Input className="h-10" type="number" required min={-RUNWAY.widthM / 2} max={RUNWAY.widthM / 2} value={offsetM} onChange={(e) => setOffset(Number(e.target.value))} />
            </Labeled>
          </div>
        )}
        <Button type="submit" variant="accent" className="w-full">
          Log inspection
        </Button>
      </form>
    </Modal>
  )
}

function InspectionsTab() {
  const { state } = useDemo()
  const [logging, setLogging] = useState(false)
  return (
    <Card>
      <CardHeader
        title="Inspection rounds"
        action={
          <>
            <RoleHint role="airside" />
            <Button size="sm" variant="accent" onClick={() => setLogging(true)}>
              <Plus aria-hidden className="size-3.5" /> Log inspection
            </Button>
          </>
        }
      />
      <ul className="space-y-2">
        {state.inspections.toReversed().map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-3 rounded-panel bg-raised px-3 py-3 text-sm">
            <span className="font-mono text-xs text-muted tabular">{wita(x.at)}</span>
            <span className="min-w-0 flex-1">
              <span className="font-medium">{x.id}</span>
              <span className="block text-xs text-muted">{x.note || 'No note'}</span>
            </span>
            <Tag tone={x.surface === 'Dry' ? 'neutral' : 'warning'}>{x.surface} surface</Tag>
            {x.findingId ? <RecLink id={x.findingId} /> : <Tag tone="success">Clear</Tag>}
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <ReportFault module="M2" location={RUNWAY.name} subject="Runway lights, markings or surface" label="Report a runway fault" />
      </div>
      {logging && <InspectionForm onClose={() => setLogging(false)} />}
    </Card>
  )
}

export function RunwaySafety() {
  const { state } = useDemo()
  const navigate = useNavigate()
  const [tabParam, setTab] = useParam('tab')
  const [id, setId] = useParam('id')
  const tab: Tab = TABS.find((t) => t.value === tabParam)?.value ?? 'fod'
  const open = state.findings.filter(isOpenFinding)
  const tasks = state.sightings.filter((x) => x.risk === 'High' && x.task?.status !== 'Done')
  const last = state.inspections.at(-1)
  const map = {
    findings: tab === 'wildlife' ? [] : open,
    sightings: tab === 'wildlife' ? state.sightings : [],
    held: state.runway.status === 'hold',
    selected: id,
    onPick: (picked: string) => (tab === 'inspections' ? navigate(`/airside/safety?id=${picked}`) : setId(picked)),
  }
  return (
    <>
      <PageIntro>Objects and animals on the example runway. The radar proposes, an officer looks, and the airside controller decides about the runway.</PageIntro>
      <KpiRow>
        <Kpi label="Runway" value={state.runway.status === 'hold' ? 'On hold' : 'Open'} tone={airfieldStatus(state).tone} sub={`Since ${wita(state.runway.since)}`} basis="The decision of the airside controller" to="/airside/safety" />
        <Kpi label="Open findings" value={open.length} tone={open.length ? 'warning' : 'success'} basis="Objects not yet verified or dismissed" to={open[0] ? `/airside/safety?id=${open[0].id}` : '/airside/safety'} />
        <Kpi label="Last inspection" value={last ? wita(last.at) : '–'} sub={last && `Surface ${last.surface.toLowerCase()}`} basis="Latest logged runway round" to="/airside/safety?tab=inspections" />
        <Kpi label="Wildlife tasks" value={tasks.length} tone={tasks.length ? 'danger' : undefined} basis="High-risk sightings without a finished dispersal" to="/airside/safety?tab=wildlife" />
      </KpiRow>
      <Card className="mb-4">
        <RunwayDecision />
        <View3D className="aspect-[4/3] md:aspect-[21/9]" plan={<RunwayMap {...map} />} scene={(full) => <RunwayScene {...map} full={full} />} />
        <p className="mt-3 text-xs text-muted">{tab === 'wildlife' ? 'Each pin shows the number of animals in its zone.' : 'Pins show open findings at their measured distance. The sideways offset is drawn wider than it is.'} Example layout, not the real design.</p>
      </Card>
      <Tabs className="mb-4" label="Runway safety views" options={TABS} value={tab} onChange={(v) => setTab(v === 'fod' ? undefined : v)} />
      {tab === 'fod' && <FodTab id={id} onPick={setId} />}
      {tab === 'inspections' && <InspectionsTab />}
      {tab === 'wildlife' && <WildlifeTab id={id} />}
    </>
  )
}
