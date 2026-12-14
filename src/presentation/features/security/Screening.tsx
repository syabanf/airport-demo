import { lazy, useState } from 'react'
import { Hand, Play, ShieldCheck } from 'lucide-react'
import { deviceSilent, flagged, laneWait, SEIZED_ACTIONS, type ScreenedBag, type ScreeningLane, type SeizedItem } from '@/domain/avsecModel'
import { at, diffMin, wita } from '@/domain/time'
import { ratioText } from '@/lib/format'
import { Kpi, KpiRow, PageIntro, ReasonDialog, RecLink, RoleHint, SimTag, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { areaClass, Input, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { View3D } from '../../three/View3D'
import { XRay } from './XRay'
import { asOptions, countBy, DetailPane, DeviceLink, Facts, Field, FormModal, Row } from './parts'

const BagScene = lazy(() => import('./BagScene'))

const STATUSES = [
  { value: 'Waiting', label: 'Waiting' },
  { value: 'ManualCheck', label: 'Manual check' },
  { value: 'Cleared', label: 'Cleared' },
  { value: 'Released', label: 'Released' },
  { value: 'Seized', label: 'Seized' },
] as const
const CATEGORIES = ['Sharp object', 'Liquid over 100 ml', 'Power bank', 'Dense object', 'Other item']
const RESULTS = [
  { value: 'nothing', label: 'Nothing wrong, give the bag back' },
  { value: 'found', label: 'Item taken out' },
]

function CheckForm({ bag, onClose }: { bag: ScreenedBag; onClose: () => void }) {
  const { act } = useAct()
  const [result, setResult] = useState('nothing')
  const [item, setItem] = useState('')
  const [category, setCategory] = useState(flagged(bag)?.flag?.category ?? CATEGORIES[0]!)
  const [action, setAction] = useState<SeizedItem['action']>(SEIZED_ACTIONS[0])
  const [note, setNote] = useState('')
  const found = result === 'found'
  return (
    <FormModal title="Result of the manual check" kicker={bag.id} submit="Save the result" onClose={onClose} onSubmit={() => act({ type: 'recordBagCheck', bagId: bag.id, note, seized: found ? { item, category, action } : undefined }, found ? 'Item recorded' : 'Bag released')}>
      <Field label="Result">
        <Select className="w-full" options={RESULTS} value={result} onChange={(e) => setResult(e.target.value)} />
      </Field>
      {found && (
        <>
          <Field label="Item">
            <Input className="h-11 w-full" placeholder="Scissors, 9 cm blade" value={item} onChange={(e) => setItem(e.target.value)} />
          </Field>
          <Field label="Category">
            <Select className="w-full" options={asOptions(CATEGORIES)} value={category} onChange={(e) => setCategory(e.target.value)} />
          </Field>
          <Field label="What happened to it">
            <Select className="w-full" options={asOptions(SEIZED_ACTIONS)} value={action} onChange={(e) => setAction(e.target.value as SeizedItem['action'])} />
          </Field>
        </>
      )}
      <Field label="Note">
        <textarea rows={2} className={areaClass} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </FormModal>
  )
}

function BagActions({ bag }: { bag: ScreenedBag }) {
  const { act } = useAct()
  const [dialog, setDialog] = useState<'clear' | 'result' | null>(null)
  const mark = flagged(bag)?.flag
  const clear = (reason: string) => act({ type: 'decideBag', bagId: bag.id, decision: 'clear', reason }, `${bag.id} cleared`)
  return (
    <div className="flex flex-wrap items-center gap-2">
      {bag.status === 'Waiting' && (
        <>
          <Button variant={mark ? 'soft' : 'accent'} onClick={() => (mark ? setDialog('clear') : clear(''))}>
            <ShieldCheck aria-hidden className="size-4" /> Clear
          </Button>
          <Button variant={mark ? 'accent' : 'soft'} onClick={() => act({ type: 'decideBag', bagId: bag.id, decision: 'check', reason: '' }, 'Manual check')}>
            <Hand aria-hidden className="size-4" /> Manual check
          </Button>
        </>
      )}
      {bag.status === 'ManualCheck' && (
        <Button variant="accent" onClick={() => setDialog('result')}>
          Record the result
        </Button>
      )}
      <RoleHint role="avsec" />
      <ReasonDialog open={dialog === 'clear'} title={`Clear ${bag.id}`} label={`Why is the ${mark?.category.toLowerCase()} safe?`} confirm="Clear the bag" onClose={() => setDialog(null)} onConfirm={(reason) => clear(reason) && setDialog(null)}>
        This counts as a false alarm for the lane.
      </ReasonDialog>
      {dialog === 'result' && <CheckForm bag={bag} onClose={() => setDialog(null)} />}
    </div>
  )
}

function LaneCard({ lane }: { lane: ScreeningLane }) {
  const { state } = useDemo()
  const { act, actAs } = useAct()
  const waiting = state.screenedBags.filter((b) => b.laneId === lane.id && b.status === 'Waiting')
  const bag = waiting[0]
  const silent = deviceSilent(state, lane.deviceId)
  return (
    <Card>
      <CardHeader
        title={lane.name}
        action={
          <>
            <Tag tone={lane.open ? 'success' : 'neutral'}>{lane.open ? 'Open' : 'Closed'}</Tag>
            <Button size="sm" onClick={() => act({ type: 'setLaneOpen', laneId: lane.id, open: !lane.open }, `${lane.name} ${lane.open ? 'closed' : 'opened'}`)}>
              {lane.open ? 'Close lane' : 'Open lane'}
            </Button>
          </>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span>
          Queue <span className="font-semibold tabular">{lane.queue}</span>
        </span>
        <span>
          Wait <span className="font-semibold tabular">{laneWait(lane)} min</span>
        </span>
        <DeviceLink deviceId={lane.deviceId} />
      </div>
      {silent && <p className="mb-3 rounded-panel bg-danger-soft p-3 text-sm text-danger">The X-ray sends no picture. Decide the waiting bags by hand, then close this lane so its queue moves over.</p>}
      {bag ? (
        <>
          <View3D className="aspect-[25/16]" plan={<XRay bag={bag} />} scene={(full) => <BagScene key={bag.id} bag={bag} full={full} />} />
          <p className="mt-2 mb-3 flex flex-wrap items-center gap-2 text-sm">
            <RecLink id={bag.id} />
            <span className="text-body">{bag.traveller}</span>
            {waiting.length > 1 && <span className="text-xs text-muted">{waiting.length - 1} more after this one</span>}
          </p>
          <BagActions key={bag.id} bag={bag} />
        </>
      ) : (
        <EmptyState
          title="No bag on the belt"
          action={
            lane.open && (
              <Button size="sm" onClick={() => actAs('system', { type: 'simulateBag', laneId: lane.id }, 'Bag scanned')}>
                <Play aria-hidden className="size-3.5" /> Simulate a bag
              </Button>
            )
          }
        >
          {lane.open ? 'The next bag shows here.' : 'Open the lane to screen bags here.'}
        </EmptyState>
      )}
    </Card>
  )
}

function BagDetail({ bag }: { bag: ScreenedBag }) {
  const { state } = useDemo()
  const mark = flagged(bag)?.flag
  return (
    <Card>
      <CardHeader title={bag.id} action={<Status status={bag.status} />} />
      <View3D className="aspect-[25/16]" plan={<XRay bag={bag} />} scene={(full) => <BagScene key={bag.id} bag={bag} full={full} />} />
      <div className="mt-3">
        <Facts
          rows={[
            ['Owner', bag.traveller],
            ['Lane', `${state.screeningLanes.find((l) => l.id === bag.laneId)?.name}, ${wita(bag.at)}`],
            ['Marked by the AI', mark ? `${mark.category}, ${mark.confidence}%` : 'Nothing'],
            ['Decision', bag.decidedAt ? `${wita(bag.decidedAt)}${bag.note ? `, ${bag.note}` : ''}` : 'Waits for an officer'],
            ...(bag.seized ? ([['Item', `${bag.seized.item} (${bag.seized.category})`], ['Handling', bag.seized.action]] as const) : []),
          ]}
        />
      </div>
      {(bag.status === 'Waiting' || bag.status === 'ManualCheck') && (
        <div className="mt-4">
          <BagActions bag={bag} />
        </div>
      )}
    </Card>
  )
}

export function Screening() {
  const { state } = useDemo()
  const { actAs } = useAct()
  const [status, setStatus] = useParam('status')
  const [id, setId] = useParam('id')
  const lanes = state.screeningLanes
  const all = state.screenedBags.toReversed()
  const rows = all.filter((b) => !status || b.status === status)
  const selected = all.find((b) => b.id === id) ?? all.find((b) => b.status === 'ManualCheck') ?? rows[0]
  const hours = Math.max(1, diffMin(state.clock, at('06:00')) / 60)
  const total = (of: (l: ScreeningLane) => number) => lanes.reduce((t, l) => t + of(l), 0)
  const open = lanes.filter((l) => l.open)
  const longest = open.toSorted((a, b) => laneWait(b) - laneWait(a))[0]
  return (
    <>
      <PageIntro
        action={
          <Button size="sm" variant="card" onClick={() => actAs('system', { type: 'simulateBag' }, 'Bag scanned')}>
            <Play aria-hidden className="size-3.5" /> Simulate a bag
          </Button>
        }
      >
        The AI marks items on the X-ray. The officer clears the bag or opens it, and every marked bag needs a reason.
      </PageIntro>
      <KpiRow>
        <Kpi label="Bags per hour" value={Math.round(total((l) => l.screened) / hours)} sub={`${total((l) => l.screened)} since 06:00`} basis="Bags decided since 06:00 / hours" to="/security/screening" />
        <Kpi label="Longest wait" value={longest ? `${laneWait(longest)} min` : 'No lane open'} tone={longest && laneWait(longest) > 10 ? 'warning' : 'success'} sub={longest?.name} basis="Queue × minutes per bag, for the slowest open lane" to="/security/screening?status=Waiting" />
        <Kpi label="Opened by hand" value={ratioText(total((l) => l.checks), total((l) => l.screened), 1)} sub={`${total((l) => l.checks)} manual checks`} basis="Manual checks / bags decided" to="/security/screening?status=ManualCheck" />
        <Kpi label="False alarms" value={total((l) => l.falseAlarms)} sub={`${ratioText(total((l) => l.falseAlarms), total((l) => l.screened), 1)} of all bags`} basis="Marked bags with nothing to take out / bags decided" to="/security/screening?status=Released" />
      </KpiRow>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {lanes.map((l) => (
          <LaneCard key={l.id} lane={l} />
        ))}
        <Card>
          <CardHeader title="Latest bags" action={<SimTag>Drawn images</SimTag>} />
          <FilterChips label="Status" className="mb-3" options={STATUSES} value={STATUSES.find((s) => s.value === status)?.value} counts={countBy(all.map((b) => b.status))} total={all.length} onChange={setStatus} />
          {rows.length === 0 ? (
            <EmptyState title="No bags with this status">Show all bags, or simulate one.</EmptyState>
          ) : (
            <ul className="space-y-2">
              {rows.map((b) => (
                <Row key={b.id} active={selected?.id === b.id} onClick={() => setId(b.id)}>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-xs">{b.id}</span>
                    <span className="text-xs text-muted tabular">{wita(b.at)}</span>
                    <span className="min-w-0 flex-1 truncate">{flagged(b)?.flag?.category ?? 'Nothing marked'}</span>
                    <Status status={b.status} />
                  </span>
                </Row>
              ))}
            </ul>
          )}
        </Card>
        {selected && (
          <DetailPane id={selected.id}>
            <BagDetail key={selected.id} bag={selected} />
          </DetailPane>
        )}
        <Card>
          <CardHeader title="Lane performance" />
          <TableWrap label="Lane performance since 06:00">
            <thead>
              <tr>
                {['Lane', 'Bags', 'Per hour', 'Manual checks', 'False alarms'].map((h) => (
                  <th key={h} className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular">
              {lanes.map((l) => (
                <tr key={l.id}>
                  <td className={`${td} font-medium`}>{l.name}</td>
                  <td className={td}>{l.screened}</td>
                  <td className={td}>{Math.round(l.screened / hours)}</td>
                  <td className={td}>
                    {l.checks} ({ratioText(l.checks, l.screened, 1)})
                  </td>
                  <td className={td}>
                    {l.falseAlarms} ({ratioText(l.falseAlarms, l.screened, 1)})
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
        <Card>
          <CardHeader title="Items taken out" />
          <ul className="space-y-2">
            {all.flatMap((b) =>
              b.seized
                ? [
                    <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-panel bg-raised px-3 py-2.5 text-sm">
                      <RecLink id={b.id} />
                      <span className="font-medium">{b.seized.item}</span>
                      <span className="text-xs text-muted">{b.seized.category}</span>
                      <span className="ml-auto text-xs text-body">{b.seized.action}</span>
                    </li>,
                  ]
                : [],
            )}
          </ul>
        </Card>
      </div>
    </>
  )
}
