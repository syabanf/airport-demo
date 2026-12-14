import { useState } from 'react'
import { Link } from 'react-router'
import { Cctv, CloudSun, Router, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { CommandBody } from '@/application/store'
import { WEATHER_LEVELS, weatherNow } from '@/domain/airsideRules'
import type { DetectionKind } from '@/domain/avsecModel'
import type { DeviceStatus } from '@/domain/devices'
import { Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'

const DETECTIONS: readonly DetectionKind[] = ['Intrusion', 'Unattended bag', 'Crowd density', 'Restricted area', 'Loitering']
const DEVICE_STATUSES: readonly DeviceStatus[] = ['online', 'degraded', 'offline']

/** Events that happen without a person, sent by hand so a presenter can show the response. */
const EVENTS: readonly { label: string; to: string; body: CommandBody }[] = [
  { label: 'Object on the runway', to: '/airside/safety', body: { type: 'simulateFod' } },
  { label: 'Birds near the approach', to: '/airside/safety', body: { type: 'simulateBirdStrikeRisk' } },
  { label: 'Fence alarm', to: '/security/perimeter', body: { type: 'simulatePerimeterAlarm' } },
  { label: 'Bag at the X-ray', to: '/security/screening', body: { type: 'simulateBag' } },
  { label: 'Full car park', to: '/mobility/parking', body: { type: 'fillParking' } },
]

function Tile({ icon: Icon, title, hint, children }: { icon: LucideIcon; title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="rounded-panel bg-raised p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Icon aria-hidden className="size-4" /> {title}
      </p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

export function Triggers() {
  const { state } = useDemo()
  const { actAs } = useAct()
  const [deviceId, setDeviceId] = useState('DEV-016')
  const device = state.devices.find((d) => d.id === deviceId)
  return (
    <Card className="mt-4">
      <CardHeader title="Send an event" />
      <div className="grid gap-3 md:grid-cols-2">
        <Tile icon={Router} title="Device" hint="Take a device offline. The control room gets an alert and the service switches to its fallback.">
          <Select className="max-w-full min-w-0 flex-1" aria-label="Device" value={deviceId} options={state.devices.map((d) => ({ value: d.id, label: `${d.id} ${d.name}` }))} onChange={(e) => setDeviceId(e.target.value)} />
          {device && <Status status={device.status} />}
          <span className="flex w-full flex-wrap gap-2">
            {DEVICE_STATUSES.map((status) => (
              <Button key={status} size="sm" variant="soft" disabled={device?.status === status} onClick={() => actAs('system', { type: 'setDeviceStatus', deviceId, status }, `${deviceId} ${status}`)}>
                {status === 'online' ? 'Back online' : `Set ${status}`}
              </Button>
            ))}
            <Link to={`/devices/${deviceId}`} className="self-center text-sm font-medium text-accent-text hover:underline">
              Open
            </Link>
          </span>
        </Tile>
        <Tile icon={CloudSun} title={`Weather: ${weatherNow(state).label}`} hint="The weather page works out which flights the wind or rain affects.">
          {WEATHER_LEVELS.map((level) => (
            <Button key={level} size="sm" variant={state.weather.level === level ? 'solid' : 'soft'} aria-pressed={state.weather.level === level} className="capitalize" onClick={() => actAs('system', { type: 'simulateWeather', level }, `Weather: ${level}`)}>
              {level.replace('-', ' ')}
            </Button>
          ))}
        </Tile>
        <Tile icon={Cctv} title="Camera detection" hint="The video system reports a case. A security officer confirms or rejects it.">
          {DETECTIONS.map((kind) => (
            <Button key={kind} size="sm" variant="soft" onClick={() => actAs('system', { type: 'simulateDetection', kind }, `Detection sent: ${kind.toLowerCase()}`)}>
              {kind}
            </Button>
          ))}
        </Tile>
        <Tile icon={TriangleAlert} title="Other events" hint="Each one opens work for the role that answers it.">
          {EVENTS.map((e) => (
            <Button key={e.label} size="sm" variant="soft" onClick={() => actAs('system', e.body, e.label)}>
              {e.label}
            </Button>
          ))}
        </Tile>
      </div>
    </Card>
  )
}
