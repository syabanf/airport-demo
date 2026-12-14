import { useState } from 'react'
import { Bird, Plus } from 'lucide-react'
import { airsideOfficers, birdRisk, METHODS, riskOf, SEASONS, SPECIES, ZONES, type Season, type Sighting, type Species, type Zone } from '@/domain/airsideRules'
import { nameIn } from '@/domain/recordKit'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { ReasonDialog, RoleHint, SimTag, Status } from '../../business/parts'
import { ColumnChart } from '../../charts/ColumnChart'
import { useAct, useDemo } from '../../hooks/demo'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { Modal } from '../../ui/Modal'
import { Tabs } from '../../ui/Tabs'
import { Labeled, OfficerSelect, plainOptions } from './parts'

function SightingForm({ onClose }: { onClose: () => void }) {
  const { act } = useAct()
  const [species, setSpecies] = useState<Species>('Egret')
  const [zone, setZone] = useState<Zone>('Touchdown zone')
  const [n, setCount] = useState(5)
  return (
    <Modal title="Log a sighting" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (act({ type: 'logSighting', species, count: n, zone }, 'Sighting logged')) onClose()
        }}
      >
        <Labeled label="Animal">
          <Select className="w-full" value={species} options={plainOptions(SPECIES)} onChange={(e) => setSpecies(e.target.value as Species)} />
        </Labeled>
        <Labeled label="How many">
          <Input type="number" required min={1} max={500} value={n} onChange={(e) => setCount(Number(e.target.value))} />
        </Labeled>
        <Labeled label="Where">
          <Select className="w-full" value={zone} options={plainOptions(ZONES)} onChange={(e) => setZone(e.target.value as Zone)} />
        </Labeled>
        <p className="text-sm text-body">
          Strike risk by the demo rule: <span className="font-semibold">{riskOf(n, zone, species)}</span>. High risk alerts the control room.
        </p>
        <Button type="submit" variant="accent" className="w-full">
          Log sighting
        </Button>
      </form>
    </Modal>
  )
}

function SightingRow({ x, active }: { x: Sighting; active: boolean }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [officerId, setOfficerId] = useState(airsideOfficers(state)[0]?.id ?? '')
  const [method, setMethod] = useState<string>(METHODS[0])
  const [closing, setClosing] = useState(false)
  return (
    <li className={cn('rounded-panel border bg-raised px-3 py-3 text-sm', active ? 'border-fg' : 'border-transparent')}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="font-medium">
            {x.count} × {x.species}, {x.zone.toLowerCase()}
          </span>
          <span className="block text-xs text-muted">
            {x.id}, {wita(x.at)}, {x.source === 'radar' ? 'bird radar' : 'seen by an officer'}
          </span>
        </span>
        <Tag tone={x.risk === 'High' ? 'danger' : x.risk === 'Medium' ? 'warning' : 'neutral'}>{x.risk} risk</Tag>
      </div>
      {x.task ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2">
          <span className="min-w-0 flex-1 text-xs text-muted">
            {nameIn(state.staff, x.task.officerId)}, {x.task.method.toLowerCase()}
            {x.task.result && `. ${x.task.result}`}
          </span>
          {x.task.status === 'Done' ? (
            <Status status="Done" />
          ) : (
            <Button size="sm" variant="solid" onClick={() => setClosing(true)}>
              Close task
            </Button>
          )}
        </div>
      ) : (
        x.risk !== 'Low' && (
          <div className="mt-2 grid grid-cols-1 gap-2 border-t border-line pt-2 sm:grid-cols-[1fr_1fr_auto]">
            <OfficerSelect value={officerId} onChange={setOfficerId} />
            <Select aria-label="Dispersal method" className="w-full" value={method} options={plainOptions(METHODS)} onChange={(e) => setMethod(e.target.value)} />
            <Button variant="solid" onClick={() => act({ type: 'assignDispersal', sightingId: x.id, officerId, method }, 'Dispersal task assigned')}>
              Assign dispersal
            </Button>
          </div>
        )
      )}
      <ReasonDialog
        open={closing}
        title={`Close the dispersal of ${x.id}`}
        label="Where did the animals go?"
        confirm="Close task"
        onClose={() => setClosing(false)}
        onConfirm={(result) => {
          if (act({ type: 'completeDispersal', sightingId: x.id, result }, 'Dispersal done')) setClosing(false)
        }}
      />
    </li>
  )
}

export function WildlifeTab({ id }: { id?: string }) {
  const { state } = useDemo()
  const { actAs } = useAct()
  const [logging, setLogging] = useState(false)
  const [season, setSeason] = useState<Season>('Dry season')
  const [hour, setHour] = useState(wita(state.clock).slice(0, 2))
  const risk = birdRisk(state, season)
  const picked = risk.find((r) => r.hour === hour)
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="h-fit">
        <CardHeader
          title="Sightings"
          action={
            <>
              <Button size="sm" onClick={() => actAs('system', { type: 'simulateBirdStrikeRisk' }, 'Bird radar detection')}>
                <Bird aria-hidden className="size-3.5" /> Simulate flock
              </Button>
              <Button size="sm" variant="accent" onClick={() => setLogging(true)}>
                <Plus aria-hidden className="size-3.5" /> Log sighting
              </Button>
            </>
          }
        />
        <ul className="space-y-2">
          {state.sightings.toReversed().map((x) => (
            <SightingRow key={x.id} x={x} active={x.id === id} />
          ))}
        </ul>
        <div className="mt-3">
          <RoleHint role="airside" />
        </div>
      </Card>
      <Card className="h-fit">
        <CardHeader title="Strike risk by hour" action={<SimTag />} />
        <Tabs className="mb-4" label="Season" options={SEASONS.map((value) => ({ value, label: value }))} value={season} onChange={setSeason} />
        <ColumnChart className="h-64" label="Bird strike risk by hour, index 0 to 100" data={risk.map((r) => ({ key: r.hour, label: r.hour, value: r.value }))} selected={hour} onSelect={setHour} format={(v) => String(v)} />
        <p className="mt-4 rounded-panel bg-raised px-3 py-2.5 text-sm">
          {hour}:00 has a risk index of <span className="font-semibold tabular">{picked?.value ?? 0}</span>. {picked && picked.value >= 60 ? 'Plan a patrol before each movement in this hour.' : 'The normal patrol every two hours is enough.'}
        </p>
        <p className="mt-2 text-xs text-muted">Seasonal pattern for the demo. In the dry season, today’s sightings near the runway raise their hour by 8 points each.</p>
      </Card>
      {logging && <SightingForm onClose={() => setLogging(false)} />}
    </div>
  )
}
