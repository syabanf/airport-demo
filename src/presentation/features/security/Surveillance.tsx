import { lazy, useState } from 'react'
import { Check, CircleX, Play, Send, Siren, VideoOff } from 'lucide-react'
import { deviceSilent, isOpenDetection, type Detection, type DetectionKind } from '@/domain/avsecModel'
import type { Device } from '@/domain/devices'
import { wita } from '@/domain/time'
import { DeviceStrip } from '../../business/DeviceStrip'
import { Kpi, KpiRow, LinkButton, PageIntro, ReasonDialog, RecLink, RoleHint, SimTag, Status } from '../../business/parts'
import { ReportFault } from '../../business/ReportFault'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { areaClass, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { View3D } from '../../three/View3D'
import { CameraScene } from './CameraScene'
import { asOptions, countBy, DetailPane, DeviceLink, Facts, Field, FormModal, LogList, OfficerField, Row, useOfficers } from './parts'

const CameraSet = lazy(() => import('./CameraSet'))

const KINDS: readonly DetectionKind[] = ['Intrusion', 'Unattended bag', 'Crowd density', 'Restricted area', 'Loitering']
const STATUSES = asOptions(['New', 'Confirmed', 'Responding', 'Closed', 'Dismissed'] as const)
const SEVERITY = { low: 'info', medium: 'warning', high: 'danger' } as const

/** A camera picture: a turnable set, or the flat drawing. Tiles on the wall hold still. */
function CameraView({ tile, ...view }: { location: string; detections: readonly Detection[]; label: string; tile?: boolean }) {
  return <View3D bare={tile} plan={<CameraScene {...view} />} scene={(full) => <CameraSet {...view} still={tile} full={full} />} />
}

function CameraTile({ camera, open, active, onPick }: { camera: Device; open: readonly Detection[]; active: boolean; onPick: () => void }) {
  const { state } = useDemo()
  const silent = deviceSilent(state, camera.id)
  return (
    <li className="min-w-0 space-y-2">
      {silent ? (
        <div className="grid aspect-[5/3] place-items-center rounded-panel border border-dashed border-line-strong bg-raised p-3 text-center">
          <div>
            <VideoOff aria-hidden className="mx-auto size-6 text-muted" />
            <p className="mt-1 text-sm font-semibold">No signal</p>
            <p className="text-xs text-muted">Last picture {wita(camera.lastSeenAt)}. Send a patrol to this spot.</p>
          </div>
        </div>
      ) : (
        <CameraView location={camera.location} detections={open} label={camera.name} tile />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{camera.location}</p>
          <p className="text-xs text-muted">{camera.kind === 'Thermal camera' ? 'Thermal' : 'Video'} · {silent ? `silent since ${wita(camera.lastSeenAt)}` : `live ${wita(state.clock)}`}</p>
        </div>
        {silent ? (
          <span className="flex gap-1.5">
            <LinkButton to={`/devices/${camera.id}`}>Open the device</LinkButton>
            <ReportFault module="M4" location={camera.location} deviceId={camera.id} subject={camera.name} label="Report" />
          </span>
        ) : (
          <Button size="sm" variant={active ? 'solid' : 'soft'} aria-pressed={active} onClick={onPick}>
            {open.length} open
          </Button>
        )}
      </div>
    </li>
  )
}

function ConfirmForm({ d, onClose }: { d: Detection; onClose: () => void }) {
  const { act } = useAct()
  const officers = useOfficers()
  const [officerId, setOfficer] = useState(officers[0]?.value ?? '')
  const [reason, setReason] = useState('')
  return (
    <FormModal title={`Confirm ${d.kind.toLowerCase()}`} kicker={d.id} submit="Confirm and create the task" onClose={onClose} onSubmit={() => act({ type: 'confirmDetection', detectionId: d.id, officerId, reason }, `${d.id} confirmed`)}>
      <Field label="What you see on the camera">
        <textarea rows={3} className={areaClass} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <OfficerField value={officerId} onChange={setOfficer} />
    </FormModal>
  )
}

function DetectionDetail({ d }: { d: Detection }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [dialog, setDialog] = useState<'confirm' | 'dismiss' | 'close' | null>(null)
  const camera = state.devices.find((x) => x.id === d.deviceId)
  const alert = state.alerts.find((a) => a.id === d.alertId)
  const officer = state.staff.find((x) => x.id === d.task?.officerId)
  const close = () => setDialog(null)
  return (
    <Card>
      <CardHeader title={d.kind} action={<Status status={d.status} />} />
      <CameraView key={d.id} location={camera?.location ?? ''} detections={[d]} label={`Snapshot ${wita(d.at)}`} />
      <p className="mt-2 text-xs text-muted">
        <span className="font-mono">{d.id}</span> · snapshot {wita(d.at)} WITA · <DeviceLink deviceId={d.deviceId} />
      </p>
      <p className="mt-3 text-sm text-body">{d.evidence}.</p>
      <div className="mt-3">
        <Facts
          rows={[
            ['Confidence', `${d.confidence}%`],
            ['Priority', <Tag key="p" tone={SEVERITY[d.severity]}>{d.severity}</Tag>],
            ...(d.task ? ([['Response task', d.task.action], ['Officer', `${officer?.name ?? d.task.officerId}, due ${wita(d.task.dueAt)}`]] as const) : []),
            ...(d.finding ? ([['Finding', d.finding]] as const) : []),
            ...(alert ? ([['Control room', <span key="a" className="flex flex-wrap items-center gap-2"><RecLink id={alert.id} /> {alert.incidentId ? <RecLink id={alert.incidentId} /> : <Status status={alert.status} />}</span>]] as const) : []),
          ]}
        />
      </div>
      {isOpenDetection(d) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {d.status === 'New' && (
            <>
              <Button variant="accent" onClick={() => setDialog('confirm')}>
                <Check aria-hidden className="size-4" /> Confirm
              </Button>
              <Button onClick={() => setDialog('dismiss')}>
                <CircleX aria-hidden className="size-4" /> Dismiss
              </Button>
            </>
          )}
          {d.status === 'Confirmed' && (
            <Button variant="accent" onClick={() => act({ type: 'startResponse', detectionId: d.id }, 'Officer on the way')}>
              <Send aria-hidden className="size-4" /> Officer is on the way
            </Button>
          )}
          {d.status === 'Responding' && (
            <Button variant="accent" onClick={() => setDialog('close')}>
              Close with a finding
            </Button>
          )}
          {d.status !== 'New' && !d.alertId && (
            <Button onClick={() => act({ type: 'raiseSecurityAlert', refId: d.id }, 'Sent to the control room')}>
              <Siren aria-hidden className="size-4" /> Open incident
            </Button>
          )}
          <RoleHint role="avsec" />
        </div>
      )}
      {d.log.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <LogList log={d.log} />
        </div>
      )}
      {dialog === 'confirm' && <ConfirmForm d={d} onClose={close} />}
      <ReasonDialog open={dialog === 'dismiss'} title={`Dismiss ${d.id}`} label="Why is it a false alarm?" confirm="Dismiss" onClose={close} onConfirm={(reason) => act({ type: 'dismissDetection', detectionId: d.id, reason }, `${d.id} dismissed`) && close()} />
      <ReasonDialog open={dialog === 'close'} title={`Close ${d.id}`} label="What did the officer find?" confirm="Close" onClose={close} onConfirm={(finding) => act({ type: 'closeDetection', detectionId: d.id, finding }, `${d.id} closed`) && close()} />
    </Card>
  )
}

export function Surveillance() {
  const { state } = useDemo()
  const { actAs } = useAct()
  const [kind, setKind] = useState<DetectionKind>('Intrusion')
  const [status, setStatus] = useParam('status')
  const [camera, setCamera] = useParam('camera')
  const [id, setId] = useParam('id')
  const all = state.cameraDetections.toReversed()
  const onCamera = all.filter((d) => !camera || d.deviceId === camera)
  const rows = onCamera.filter((d) => !status || d.status === status || (status === 'response' && (d.status === 'Confirmed' || d.status === 'Responding')))
  const selected = all.find((d) => d.id === id) ?? rows[0]
  const cameras = state.devices.filter((d) => d.kind === 'CCTV camera' || d.kind === 'Thermal camera')
  const online = cameras.filter((d) => !deviceSilent(state, d.id)).length
  const place = (deviceId: string) => state.devices.find((d) => d.id === deviceId)?.location
  const counts = countBy(all.map((d) => d.status))
  return (
    <>
      <PageIntro
        action={
          <>
            <Select compact tone="card" aria-label="Detection to simulate" options={asOptions(KINDS)} value={kind} onChange={(e) => setKind(e.target.value as DetectionKind)} />
            <Button size="sm" variant="card" onClick={() => actAs('system', { type: 'simulateDetection', kind }, 'New detection') && setId(undefined)}>
              <Play aria-hidden className="size-3.5" /> Simulate
            </Button>
          </>
        }
      >
        The cameras mark events and an officer decides each one. They track shapes and never identify a person.
      </PageIntro>
      <DeviceStrip module="M4" />
      <KpiRow>
        <Kpi label="To check" value={counts.New ?? 0} tone={counts.New ? 'warning' : 'success'} sub="New detections" basis="Detections without a decision" to="/security?status=New" />
        <Kpi label="In response" value={(counts.Confirmed ?? 0) + (counts.Responding ?? 0)} sub="Confirmed or officer sent" basis="Confirmed plus responding" to="/security?status=response" />
        <Kpi label="Cameras online" value={`${online}/${cameras.length}`} tone={online < cameras.length ? 'danger' : 'success'} sub="Video and thermal" basis="Cameras that send a picture / all cameras" to="/devices?module=M4" />
        <Kpi label="Dismissed today" value={counts.Dismissed ?? 0} sub="False alarms" basis="Detections an officer dismissed with a reason" to="/security?status=Dismissed" />
      </KpiRow>
      <Card className="mb-4">
        <CardHeader title="Camera wall" action={<SimTag>Drawn scenes</SimTag>} />
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cameras.map((c) => (
            <CameraTile key={c.id} camera={c} open={all.filter((d) => d.deviceId === c.id && isOpenDetection(d))} active={camera === c.id} onPick={() => setCamera(camera === c.id ? undefined : c.id)} />
          ))}
        </ul>
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card>
          <CardHeader title="Detections" action={camera && <Button size="sm" onClick={() => setCamera(undefined)}>{place(camera)}, show all</Button>} />
          <FilterChips label="Status" className="mb-3" options={STATUSES} value={STATUSES.find((s) => s.value === status)?.value} counts={countBy(onCamera.map((d) => d.status))} total={onCamera.length} onChange={setStatus} />
          {rows.length === 0 ? (
            <EmptyState title="No detections here">Show all cameras, or press Simulate to add one.</EmptyState>
          ) : (
            <ul className="space-y-2">
              {rows.map((d) => (
                <Row key={d.id} active={selected?.id === d.id} onClick={() => setId(d.id)}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{d.kind}</span>
                    <Status status={d.status} />
                  </span>
                  <span className="mt-1 block text-xs text-muted">
                    {wita(d.at)} · {place(d.deviceId)} · {d.confidence}% · {d.severity} priority
                  </span>
                </Row>
              ))}
            </ul>
          )}
        </Card>
        {selected && (
          <DetailPane id={selected.id}>
            <DetectionDetail key={selected.id} d={selected} />
          </DetailPane>
        )}
      </div>
    </>
  )
}
