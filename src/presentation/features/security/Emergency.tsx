import { lazy, useState } from 'react'
import { Check, FileText, Send, Siren } from 'lucide-react'
import { activeEmergency, onDuty, planOf, type Emergency as EmergencyRecord, type EmergencyPlan } from '@/domain/avsecModel'
import { ASSEMBLY_POINTS, PLANS } from '@/domain/seedAvsec'
import { diffMin, isBefore, wita, witaDate } from '@/domain/time'
import { cn } from '@/lib/cn'
import { PageIntro, ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { areaClass, Input, Select } from '../../ui/Field'
import { Meter } from '../../ui/Meter'
import { EmergencyReport } from './EmergencyReport'
import { View3D } from '../../three/View3D'
import { PlanMap } from './PlanMap'
import { asOptions, Facts, Field, FormModal, Row } from './parts'

type Mode = EmergencyRecord['mode']

function ActivateForm({ plan, mode, onClose, onStarted }: { plan: EmergencyPlan; mode: Mode; onClose: () => void; onStarted: () => void }) {
  const { act } = useAct()
  const [location, setLocation] = useState(plan.location)
  const real = mode === 'Real'
  return (
    <FormModal
      title={real ? `Activate: ${plan.name}` : `Start a drill: ${plan.name}`}
      submit={real ? 'Activate the plan now' : 'Start the drill'}
      onClose={onClose}
      onSubmit={() => {
        const started = act({ type: 'activateEmergency', planId: plan.id, mode, location }, real ? 'Plan active' : 'Drill started')
        if (started) onStarted()
        return started
      }}
    >
      <p className={cn('rounded-panel p-3 text-sm', real ? 'bg-danger-soft text-danger' : 'bg-info-soft text-info-text')}>
        {real ? `This warns ${plan.notices.map(([to]) => to.toLowerCase()).join(', ')} and raises a critical alert in the control room.` : 'Every message starts with DRILL. The control room gets a note and no alert.'}
      </p>
      <Field label="Where">
        <Input className="h-11 w-full" value={location} onChange={(e) => setLocation(e.target.value)} />
      </Field>
      {real && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" required className="size-4 accent-[var(--color-accent)]" />
          This is a real emergency
        </label>
      )}
    </FormModal>
  )
}

function Checklist({ e }: { e: EmergencyRecord }) {
  const { state } = useDemo()
  const { act } = useAct()
  const done = e.steps.filter((s) => s.doneAt).length
  return (
    <Card>
      <CardHeader title="Checklist" action={<RoleHint role="avsec" />} />
      <Meter value={done / e.steps.length} tone="success" label={`${done} of ${e.steps.length} steps done`} />
      <ol className="mt-3 space-y-2">
        {e.steps.map((s, i) => {
          const late = !s.doneAt && isBefore(s.dueAt, state.clock)
          return (
            <li key={s.label} className="flex flex-wrap items-center gap-3 rounded-panel bg-raised p-3 text-sm">
              <span className={cn('grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular', s.doneAt ? 'bg-success-soft text-success' : 'bg-control text-fg')}>{s.doneAt ? <Check aria-hidden className="size-4" /> : i + 1}</span>
              <span className="min-w-0 flex-1 basis-44">
                <span className="block font-medium">{s.label}</span>
                <span className={cn('block text-xs', late ? 'text-danger' : 'text-muted')}>
                  {s.owner} · {s.doneAt ? `done ${wita(s.doneAt)}` : `due ${wita(s.dueAt)}${late ? ', late' : ''}`}
                </span>
              </span>
              {!s.doneAt && e.status === 'Active' && (
                <Button size="sm" variant="solid" onClick={() => act({ type: 'completeEmergencyStep', emergencyId: e.id, index: i }, 'Step done')}>
                  Done
                </Button>
              )}
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

function Headcount({ e }: { e: EmergencyRecord }) {
  const { act } = useAct()
  const [counts, setCounts] = useState<Record<string, string>>({})
  const counted = e.headcount.reduce((t, p) => t + (p.counted ?? 0), 0)
  const expected = e.headcount.reduce((t, p) => t + p.expected, 0)
  const plan = (
    <PlanMap label={`Plan with the assembly points. ${e.headcount.map((p) => `${p.pointId}: ${p.counted ?? 0} of ${p.expected}`).join('. ')}`}>
      {ASSEMBLY_POINTS.map((point) => {
        const used = e.headcount.find((p) => p.pointId === point.id)
        const full = used?.counted !== undefined && used.counted >= used.expected
        return (
          <g key={point.id} opacity={used ? 1 : 0.35}>
            <circle cx={point.x} cy={point.y} r={3} fill={full ? 'var(--color-success)' : used ? 'var(--color-warning)' : 'var(--color-subtle)'} stroke="var(--color-card)" strokeWidth={0.7} />
            <text x={point.x + (point.x > 80 ? -4.5 : 4.5)} y={point.y + 1} fontSize={2.9} fontWeight={600} textAnchor={point.x > 80 ? 'end' : 'start'} fill="var(--color-fg)">
              {point.id}
              {used && `: ${used.counted ?? 0}/${used.expected}`}
            </text>
          </g>
        )
      })}
    </PlanMap>
  )
  return (
    <Card>
      <CardHeader title="Assembly points" action={<span className="text-sm font-semibold tabular">{counted} of {expected} people</span>} />
      <View3D plan={plan} scene={(full) => <AssemblyScene headcount={e.headcount} full={full} />} />
      <ul className="mt-3 space-y-2">
        {e.headcount.map((p) => {
          const missing = p.counted === undefined ? undefined : p.expected - p.counted
          return (
            <li key={p.pointId} className="rounded-panel bg-raised p-3 text-sm">
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={(ev) => {
                  ev.preventDefault()
                  act({ type: 'setHeadcount', emergencyId: e.id, pointId: p.pointId, counted: Number(counts[p.pointId] ?? p.expected) }, 'Headcount saved')
                }}
              >
                <span className="min-w-0 flex-1 basis-40">
                  <span className="block font-medium">{ASSEMBLY_POINTS.find((x) => x.id === p.pointId)?.name}</span>
                  <span className={cn('block text-xs', missing ? 'text-danger' : 'text-muted')}>{missing === undefined ? `${p.expected} expected, not counted` : missing > 0 ? `${p.counted} of ${p.expected}, ${missing} missing` : `${p.counted} of ${p.expected}, complete`}</span>
                </span>
                {e.status === 'Active' && (
                  <>
                    <Input type="number" min={0} max={500} aria-label={`People counted at ${p.pointId}`} className="h-9 w-24" value={counts[p.pointId] ?? String(p.expected)} onChange={(ev) => setCounts({ ...counts, [p.pointId]: ev.target.value })} />
                    <Button type="submit" size="sm">
                      Save
                    </Button>
                  </>
                )}
              </form>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

const AssemblyScene = lazy(() => import('./AssemblyScene'))

const UNIT_STEP = { Ready: 'Send', Dispatched: 'On scene', OnScene: 'Back to ready' } as const
function Resources() {
  const { state } = useDemo()
  const { act } = useAct()
  const staff = onDuty(state, 'rescue', 'avsec', 'aocc', 'airside')
  const running = activeEmergency(state)
  return (
    <Card>
      <CardHeader title="Resources" />
      <ul className="space-y-2">
        {state.rescueUnits.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3 text-sm">
            <span className="min-w-0 flex-1 basis-32">
              <span className="block font-medium">{u.name}</span>
              <span className="block text-xs text-muted">Crew of {u.crew}</span>
            </span>
            <Status status={u.status} />
            {running && (
              <Button size="sm" onClick={() => act({ type: 'moveRescueUnit', unitId: u.id }, `${u.name} moved`)}>
                {UNIT_STEP[u.status]}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <h3 className="mt-4 mb-2 text-sm font-semibold">Response staff on shift</h3>
      <ul className="flex flex-wrap gap-1.5">
        {staff.map((x) => (
          <li key={x.id} className="rounded-full bg-raised px-3 py-1 text-xs">
            {x.name}
          </li>
        ))}
      </ul>
    </Card>
  )
}

function Messages({ e }: { e: EmergencyRecord }) {
  const { act } = useAct()
  const groups = [...new Set(['All staff', ...planOf(e.planId).notices.map(([to]) => to)])]
  const [to, setTo] = useState('All staff')
  const [text, setText] = useState('')
  return (
    <Card>
      <CardHeader title="Messages" />
      {e.status === 'Active' && (
        <form
          className="mb-4 space-y-3"
          onSubmit={(ev) => {
            ev.preventDefault()
            if (act({ type: 'sendEmergencyNotice', emergencyId: e.id, to, text }, `Message to ${to.toLowerCase()}`)) setText('')
          }}
        >
          <Field label="To">
            <Select className="w-full" options={asOptions(groups)} value={to} onChange={(ev) => setTo(ev.target.value)} />
          </Field>
          <Field label="Message">
            <textarea rows={2} className={areaClass} value={text} onChange={(ev) => setText(ev.target.value)} />
          </Field>
          <Button type="submit" size="sm" variant="solid" disabled={!text.trim()}>
            <Send aria-hidden className="size-3.5" /> Send
          </Button>
        </form>
      )}
      <ul className="space-y-2">
        {e.notices.toReversed().map((n, i) => (
          <li key={i} className="rounded-panel bg-raised p-3 text-sm">
            <p className="text-xs text-muted">
              {wita(n.at)} · {n.to} · {n.channel}
            </p>
            <p className="mt-0.5">{n.text}</p>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function EmergencyView({ e }: { e: EmergencyRecord }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [ending, setEnding] = useState(false)
  const [report, setReport] = useState(false)
  const active = e.status === 'Active'
  const open = e.steps.filter((s) => !s.doneAt).length
  const missing = e.headcount.reduce((t, p) => t + Math.max(0, p.expected - (p.counted ?? 0)), 0)
  return (
    <div className="space-y-4">
      <Card className={active && e.mode === 'Real' ? 'border-danger' : undefined}>
        <CardHeader
          title={planOf(e.planId).name}
          action={
            <>
              <Status status={e.mode} />
              <Status status={e.status} />
            </>
          }
        />
        <Facts
          rows={[
            ['Place', e.location],
            ['Started', `${witaDate(e.startedAt)}, ${wita(e.startedAt)}`],
            [active ? 'Running for' : 'Took', `${diffMin(e.endedAt ?? state.clock, e.startedAt)} min`],
            ['Control room', e.alertId ? <RecLink key="a" id={e.alertId} /> : 'No alert for a drill'],
            ...(e.reason ? ([['Stand-down', e.reason]] as const) : []),
          ]}
        />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {active && (
            <Button variant="accent" onClick={() => setEnding(true)}>
              Stand down
            </Button>
          )}
          <Button onClick={() => setReport(true)}>
            <FileText aria-hidden className="size-4" /> Report
          </Button>
          <RoleHint role="avsec" />
        </div>
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Checklist e={e} />
        <Headcount e={e} />
        {active && <Resources />}
        <Messages e={e} />
      </div>
      <ReasonDialog open={ending} title={`Stand down ${e.id}`} label="Why is it safe now?" confirm="Stand down" onClose={() => setEnding(false)} onConfirm={(reason) => act({ type: 'standDown', emergencyId: e.id, reason }, 'Stood down') && setEnding(false)}>
        {open > 0 || missing > 0 ? `${open} steps are open and ${missing} people are not counted. The report shows both.` : 'All steps are done and everyone is counted.'}
      </ReasonDialog>
      {report && <EmergencyReport e={e} onClose={() => setReport(false)} />}
    </div>
  )
}

function PlanCard({ plan, onStart }: { plan: EmergencyPlan; onStart: (mode: Mode) => void }) {
  return (
    <Card>
      <CardHeader title={plan.name} action={<RoleHint role="avsec" />} />
      <p className="text-sm text-body">{plan.about}</p>
      <details className="mt-3 rounded-panel bg-raised p-3 text-sm">
        <summary className="cursor-pointer font-medium">
          {plan.steps.length} steps, {plan.notices.length} groups to warn
        </summary>
        <ol className="mt-2 space-y-1.5">
          {plan.steps.map((s) => (
            <li key={s.label} className="flex justify-between gap-3">
              <span className="min-w-0">
                {s.label}
                <span className="block text-xs text-muted">{s.owner}</span>
              </span>
              <span className="shrink-0 text-xs text-muted tabular">{s.minutes} min</span>
            </li>
          ))}
        </ol>
      </details>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => onStart('Drill')}>Start a drill</Button>
        <Button variant="accent" onClick={() => onStart('Real')}>
          <Siren aria-hidden className="size-4" /> Activate
        </Button>
      </div>
    </Card>
  )
}

export function Emergency() {
  const { state } = useDemo()
  const [id, setId] = useParam('id')
  const [starting, setStarting] = useState<{ plan: EmergencyPlan; mode: Mode } | null>(null)
  const running = activeEmergency(state)
  const shown = state.emergencies.find((e) => e.id === id) ?? running
  return (
    <>
      <PageIntro
        action={
          shown && shown !== running ? (
            <Button size="sm" variant="card" onClick={() => setId(undefined)}>
              {running ? `Back to ${running.id}` : 'Back to the plans'}
            </Button>
          ) : undefined
        }
      >
        Four response plans. Starting one warns every group, opens the checklist and asks each assembly point for a headcount.
      </PageIntro>
      {shown ? (
        <EmergencyView key={shown.id} e={shown} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {PLANS.map((plan) => (
              <PlanCard key={plan.id} plan={plan} onStart={(mode) => setStarting({ plan, mode })} />
            ))}
          </div>
          <div className="mt-4">
            <Resources />
          </div>
        </>
      )}
      <Card className="mt-4">
        <CardHeader title="Drills and activations" />
        <ul className="space-y-2">
          {state.emergencies.toReversed().map((e) => (
            <Row key={e.id} active={shown?.id === e.id} onClick={() => setId(e.id)}>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-mono text-xs">{e.id}</span>
                <span className="font-medium">{planOf(e.planId).name}</span>
                <span className="text-xs text-muted">
                  {e.mode}, {witaDate(e.startedAt)} {wita(e.startedAt)}
                </span>
                <Status status={e.status} className="ml-auto" />
              </span>
            </Row>
          ))}
        </ul>
      </Card>
      {starting && <ActivateForm {...starting} onClose={() => setStarting(null)} onStarted={() => setId(undefined)} />}
    </>
  )
}
