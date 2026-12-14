import { lazy, useState } from 'react'
import { Camera, Check, Pencil, Plus } from 'lucide-react'
import { actualOf, followsFeed, hasCamera, isDone, LATE_AFTER, predict, stays, stayWith, TAXI_IN, TAXI_OUT, turnSteps, type Stay, type TurnStep } from '@/domain/airsideRules'
import { deviceDown } from '@/domain/devices'
import { addMin, diffMin, isBefore, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { Kpi, KpiRow, LinkButton, PageIntro, RoleHint, SimTag, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'
import { View3D } from '../../three/View3D'
import { ApronScene } from './ApronScene'
import { MilestoneList, Proposal, stayName, TimeDialog } from './parts'

const TurnScene = lazy(() => import('./TurnScene'))

const isOver = (x: Stay) => (x.departure ? x.departure.status === 'departed' : false)
const isRunningLate = (x: TurnStep) => x.state !== 'planned' && x.late > LATE_AFTER

function Overview({ all, selected, onPick }: { all: readonly Stay[]; selected?: Stay; onPick: (id: string) => void }) {
  const { state } = useDemo()
  return (
    <TableWrap label="Turnarounds of the day">
      <thead>
        <tr>
          {['Aircraft', 'Stand', 'EIBT', 'AIBT', 'TOBT', 'TSAT', 'TTOT', 'Steps seen', 'State'].map((h) => (
            <th key={h} className={th}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {all.map((x) => {
          const steps = turnSteps(state, x)
          const done = steps.filter((s) => s.detection).length
          const late = steps.filter(isRunningLate).length
          const active = x.lead.id === selected?.lead.id
          const off = x.departure && (isDone(x.departure) ? x.departure.estimatedAt : predict(state, x).at)
          const chocks = steps.find((s) => s.id === 'chocks')?.detection?.at
          return (
            <tr key={x.lead.id} onClick={() => onPick(x.lead.id)} className={cn('cursor-pointer tabular hover:bg-raised', active && 'bg-raised')}>
              <td className={td}>
                <button type="button" aria-pressed={active} className="cursor-pointer font-medium whitespace-nowrap hover:underline">
                  {stayName(x)}
                </button>
              </td>
              <td className={cn(td, 'whitespace-nowrap')}>{x.stand ?? 'None'}</td>
              <td className={td}>{x.arrival ? wita(addMin(x.arrival.estimatedAt, TAXI_IN)) : '–'}</td>
              <td className={td}>{chocks ? wita(chocks) : '–'}</td>
              <td className={td}>{x.departure ? wita(x.departure.estimatedAt) : '–'}</td>
              <td className={cn(td, off && x.departure && off !== x.departure.estimatedAt && 'font-semibold text-warning')}>{off ? wita(off) : '–'}</td>
              <td className={td}>{off ? wita(addMin(off, TAXI_OUT)) : '–'}</td>
              <td className={td}>
                {done} of {steps.length}
              </td>
              <td className={cn(td, 'whitespace-nowrap')}>{late ? <Tag tone="warning">{late} late</Tag> : <Tag tone={isOver(x) ? 'neutral' : 'success'}>{isOver(x) ? 'Departed' : 'On plan'}</Tag>}</td>
            </tr>
          )
        })}
      </tbody>
    </TableWrap>
  )
}

function PredictionCard({ stay }: { stay: Stay }) {
  const { state } = useDemo()
  const { act } = useAct()
  const { departure } = stay
  if (isOver(stay)) return <p className="text-sm text-muted">{departure?.displayNo} left its stand at {wita(actualOf(departure!) ?? stay.to)}. Nothing to predict.</p>
  const p = predict(state, stay)
  const start = addMin(p.low, -15)
  const span = diffMin(p.high, start) + 15
  const x = (iso: string) => `${(diffMin(iso, start) / span) * 100}%`
  const moved = departure && p.at !== departure.estimatedAt
  return (
    <Proposal
      title={`${departure ? 'Off stand' : 'On stand'} at ${wita(p.at)}`}
      confidence={p.confidence}
      limits="Adds the delays listed here to the target time. Synthetic values, no trained model."
      actions={
        moved && !followsFeed(state, departure) ? (
          <>
            <Button size="sm" variant="accent" onClick={() => act({ type: 'changeEstimate', flightId: departure.id, time: p.at, reason: `Prediction accepted: ${p.drivers.map((d) => d.label.toLowerCase()).join(', ')}` }, 'Estimate changed')}>
              <Check aria-hidden className="size-3.5" /> Use {wita(p.at)} as the new estimate
            </Button>
            <RoleHint role="airside" />
          </>
        ) : undefined
      }
    >
      <div role="img" aria-label={`Between ${wita(p.low)} and ${wita(p.high)}`} className="relative mt-3 h-9">
        <span className="absolute inset-x-0 top-1.5 h-1 rounded-full bg-control" />
        <span className="absolute top-0 h-4 rounded-full bg-info" style={{ left: x(p.low), width: `${(diffMin(p.high, p.low) / span) * 100}%` }} />
        <span className="absolute top-0 h-4 w-1 -translate-x-1/2 rounded-full bg-fg" style={{ left: x(p.at) }} />
        <span className="absolute bottom-0 -translate-x-1/2 text-[11px] text-muted tabular" style={{ left: x(p.low) }}>
          {wita(p.low)}
        </span>
        <span className="absolute bottom-0 -translate-x-1/2 text-[11px] text-muted tabular" style={{ left: x(p.high) }}>
          {wita(p.high)}
        </span>
      </div>
      <p className="mt-3 text-xs font-semibold text-muted">What moves the time</p>
      {p.drivers.length === 0 ? (
        <p>Nothing so far. The prediction equals the target.</p>
      ) : (
        <ul>
          {p.drivers.map((d) => (
            <li key={d.label} className="flex justify-between gap-3">
              <span>{d.label}</span>
              <span className="font-semibold whitespace-nowrap tabular">+{d.minutes} min</span>
            </li>
          ))}
        </ul>
      )}
    </Proposal>
  )
}

function StepRow({ step, x }: { step: TurnStep; x: (iso: string) => number }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [dialog, setDialog] = useState<'log' | 'correct'>()
  const { detection: d } = step
  const late = isRunningLate(step)
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-panel bg-raised px-3 py-2.5 text-sm md:grid-cols-[150px_minmax(0,1fr)_230px]">
      <span className="min-w-0">
        <span className="block font-medium">{step.label}</span>
        <span className="text-xs text-muted tabular">
          Plan {wita(step.planned)}
          {d && `, seen ${wita(d.at)}`}
        </span>
      </span>
      <span aria-hidden className="relative col-span-2 row-start-2 h-5 md:col-span-1 md:row-start-auto">
        <span className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
        <span className="absolute inset-y-0.5 min-w-2 rounded border border-dashed border-subtle" style={{ left: `${x(step.planned)}%`, width: `${x(addMin(step.planned, step.minutes)) - x(step.planned)}%` }} />
        {d && <span className={cn('absolute inset-y-1 min-w-2 rounded', late ? 'bg-warning' : 'bg-success')} style={{ left: `${x(d.at)}%`, width: `${x(addMin(d.at, step.minutes)) - x(d.at)}%` }} />}
        {!isBefore(state.clock, step.planned) && !d && <span className="absolute inset-y-0 w-0.5 bg-accent" style={{ left: `${Math.min(100, x(state.clock))}%` }} />}
      </span>
      <span className="flex flex-wrap items-center justify-end gap-1.5">
        {late && <Tag tone="warning">{d ? `${step.late} min late` : `Not seen, ${step.late} min`}</Tag>}
        {d ? (
          <>
            {d.status === 'Detected' ? (
              <Button size="sm" variant="solid" aria-label={`Confirm ${step.label}`} onClick={() => act({ type: 'confirmTurnStep', detectionId: d.id }, `${step.label} confirmed`)}>
                Confirm
              </Button>
            ) : (
              <Status status={d.status} />
            )}
            <Button size="icon-sm" variant="ghost" aria-label={`Correct the time of ${step.label}`} onClick={() => setDialog('correct')}>
              <Pencil aria-hidden className="size-3.5" />
            </Button>
          </>
        ) : (
          <Button size="sm" aria-label={`Log the time of ${step.label}`} onClick={() => setDialog('log')}>
            <Plus aria-hidden className="size-3.5" /> Log time
          </Button>
        )}
      </span>
      {d?.note && (
        <span className="col-span-full text-xs text-muted">
          Corrected from {wita(d.seenAt ?? d.at)}: {d.note}
        </span>
      )}
      {dialog === 'correct' && d && (
        <TimeDialog title={`Correct ${step.label.toLowerCase()}`} kicker={`${d.source === 'camera' ? 'Camera' : 'Officer'}: ${wita(d.at)}`} label="Right time (WITA)" reasonLabel="Reason" confirm="Save time" initial={d.at} onClose={() => setDialog(undefined)} onSubmit={(time, reason) => act({ type: 'correctTurnStep', detectionId: d.id, time, reason }, 'Time corrected')} />
      )}
      {dialog === 'log' && (
        <TimeDialog title={`Log ${step.label.toLowerCase()}`} kicker={`Planned ${wita(step.planned)}`} label="Time (WITA)" confirm="Log time" initial={isBefore(step.planned, state.clock) ? step.planned : state.clock} onClose={() => setDialog(undefined)} onSubmit={(time) => act({ type: 'logTurnStep', flightId: step.flightId, step: step.id, time }, `${step.label} logged`)} />
      )}
    </li>
  )
}

function Turnaround({ stay }: { stay: Stay }) {
  const { state } = useDemo()
  const { actAs } = useAct()
  const steps = turnSteps(state, stay)
  const times = steps.flatMap((x) => [x.planned, x.detection?.at ?? x.planned]).map((t) => Date.parse(t))
  const [from, to] = [Math.min(...times) - 300_000, Math.max(...times) + 1_500_000]
  const x = (iso: string) => ((Date.parse(iso) - from) / (to - from)) * 100
  const camera = hasCamera(stay)
  const down = deviceDown(state, 'Apron camera')
  const cameraName = `Apron camera ${stay.stand === 'Stand 1' || stay.stand === 'Stand 2' ? 1 : 2}, ${stay.stand}`
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
      <Card className="h-fit">
        <CardHeader title="Turnaround steps" action={<RoleHint role="airside" />} />
        <p className="mb-3 text-xs text-muted">Dashed box: plan. Solid bar: seen. Orange: more than {LATE_AFTER} min late.</p>
        <ul className="space-y-1.5">
          {steps.map((s) => (
            <StepRow key={s.id} step={s} x={x} />
          ))}
        </ul>
      </Card>
      <Card className="h-fit">
        <CardHeader
          title="Apron camera"
          action={
            camera && (
              <Button size="sm" onClick={() => actAs('system', { type: 'simulateApronCamera', flightId: stay.lead.id }, 'Camera detection received')}>
                <Camera aria-hidden className="size-3.5" /> Simulate detection
              </Button>
            )
          }
        />
        {camera && !down ? (
          <>
            <View3D className="aspect-[4/3] md:aspect-[2/1]" plan={<ApronScene steps={steps} camera={cameraName} clock={state.clock} />} scene={(full) => <TurnScene steps={steps} camera={cameraName} full={full} />} />
            <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
              <SimTag>Drawn picture</SimTag> Boxes show equipment only. The camera does not identify people.
            </p>
          </>
        ) : (
          <EmptyState title={down ? 'The apron cameras are offline' : `${stay.stand ?? 'This aircraft'} has no camera`} action={down ? <LinkButton to="/devices?module=M2">Open the devices</LinkButton> : undefined}>
            Officers log each step by hand with Log time.
          </EmptyState>
        )}
      </Card>
    </div>
  )
}

export function Acdm() {
  const { state } = useDemo()
  const [id, setId] = useParam('id')
  const all = stays(state)
  const onStandNow = (x: Stay) => !isOver(x) && !isBefore(state.clock, x.from) && isBefore(state.clock, x.to)
  const selected = (id ? stayWith(state, id) : undefined) ?? all.find((x) => hasCamera(x) && onStandNow(x)) ?? all[0]
  const toConfirm = state.detections.filter((d) => d.status === 'Detected')
  const late = all.filter((x) => !isOver(x) && turnSteps(state, x).some(isRunningLate))
  const next = all.filter((x) => x.departure && !isDone(x.departure)).map((x) => ({ flight: x.departure!, at: predict(state, x).at })).toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at))[0]
  return (
    <>
      <PageIntro>Airport collaborative decision making: one set of target and actual times per aircraft, with the apron work behind them.</PageIntro>
      <KpiRow>
        <Kpi label="On stand now" value={all.filter(onStandNow).length} basis="Aircraft on a stand at the demo clock" to="/airside/stands" />
        <Kpi label="Running late" value={late.length} tone={late.length ? 'warning' : 'success'} basis={`Aircraft with a step more than ${LATE_AFTER} minutes behind plan`} to={late[0] ? `/airside/acdm?id=${late[0].lead.id}` : '/airside/acdm'} />
        <Kpi label="Times to confirm" value={toConfirm.length} tone={toConfirm.length ? 'warning' : undefined} basis="Camera detections an officer has not confirmed yet" to={toConfirm[0] ? `/airside/acdm?id=${toConfirm[0].flightId}` : '/airside/acdm'} />
        <Kpi label="Next off stand" value={next ? wita(next.at) : '–'} sub={next?.flight.displayNo} basis="Earliest predicted departure from a stand" to={next ? `/airside/acdm?id=${next.flight.id}` : '/airside/acdm'} />
      </KpiRow>
      <Card className="mb-4">
        <CardHeader title="Turnarounds today" />
        <Overview all={all} selected={selected} onPick={setId} />
        <p className="mt-3 text-xs text-muted">EIBT and AIBT: estimated and actual on stand. TOBT: target off stand. TSAT: start-up. TTOT: take-off.</p>
      </Card>
      {selected && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="h-fit">
              <CardHeader title={stayName(selected)} action={<LinkButton to={`/airside?id=${selected.lead.id}`}>Open flight</LinkButton>} />
              <MilestoneList stay={selected} />
            </Card>
            <Card className="h-fit">
              <CardHeader title="Prediction" action={<SimTag>AI proposal</SimTag>} />
              <PredictionCard stay={selected} />
            </Card>
          </div>
          <Turnaround key={selected.lead.id} stay={selected} />
        </div>
      )}
    </>
  )
}
