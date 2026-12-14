import { useState } from 'react'
import { Link } from 'react-router'
import { Clock, FastForward, Flag, Plane, RotateCcw, ShieldCheck, Thermometer, TrendingUp, Wifi } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import { billingCompleteness, contribution, revenue } from '@/domain/kpi'
import type { FeedId, FeedStatus } from '@/domain/model'
import { currentStep, STEPS } from '@/domain/scenario'
import { addMin, at, wita } from '@/domain/time'
import { idr, percent } from '@/lib/format'
import { EventList, PageIntro } from '../../business/parts'
import { useAct, useDemo, useStore } from '../../hooks/demo'
import { usePreference } from '../../hooks/usePreference'
import { Switch } from '../../ui/Switch'
import { StepCard } from '../../layouts/DemoGuide'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Select } from '../../ui/Field'
import { Tabs } from '../../ui/Tabs'
import { useToast } from '../../ui/useToast'

const FEED_OPTIONS: ReadonlyArray<{ value: FeedStatus; label: string }> = [
  { value: 'simulated', label: 'Simulated' },
  { value: 'live', label: 'Live (mock)' },
  { value: 'stale', label: 'Stale' },
  { value: 'offline', label: 'Offline' },
]

/** Next service window start after the clock, so the presenter can jump straight to it. */
function nextWindow(tasks: ReadonlyArray<{ startAt: string; status: string }>, clock: string) {
  return tasks
    .filter((t) => t.status !== 'Verified' && t.status !== 'Cancelled' && Date.parse(t.startAt) > Date.parse(clock))
    .map((t) => t.startAt)
    .sort()[0]
}

function ScenarioControl() {
  const { state } = useDemo()
  const store = useStore()
  const { actAs, runPlan } = useAct()
  const toast = useToast()
  const [confirmReset, setConfirmReset] = useState(false)
  const flight = state.flights.find((f) => f.id === 'FLT-001')
  const loungeA = state.lounges.find((l) => l.id === 'LNG-A')
  const next = nextWindow(state.tasks, state.clock)

  function pitchStart() {
    store.reset()
    const pairs = STEPS.filter((s) => s.n <= 3).flatMap((s) => s.actions)
    // Each action plans against the state its predecessor produced.
    for (const a of pairs) if (!runPlan(a.plan(store.get().state), a.label)) return
    toast({ title: 'Pitch start checkpoint ready', description: 'Steps 1 to 3 ran through the same guarded actions. Continue at step 4.' })
  }

  return (
    <Card>
      <CardHeader title="Scenario control" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-panel bg-raised p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Clock aria-hidden className="size-4" /> Demo clock {wita(state.clock)} WITA
          </p>
          <p className="mt-1 text-xs text-muted">Moves forward only. Tasks cannot start before their window.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="soft" onClick={() => actAs('system', { type: 'setClock', to: addMin(state.clock, 5) }, 'Clock +5 min')}>
              +5 min
            </Button>
            <Button size="sm" variant="soft" onClick={() => actAs('system', { type: 'setClock', to: addMin(state.clock, 15) }, 'Clock +15 min')}>
              +15 min
            </Button>
            <Button size="sm" variant="solid" disabled={!next} title={next ? undefined : 'No later task window'} onClick={() => next && actAs('system', { type: 'setClock', to: next }, `Clock set to ${wita(next)} WITA`)}>
              <FastForward aria-hidden className="size-3.5" /> {next ? `Next window ${wita(next)}` : 'No later window'}
            </Button>
          </div>
        </div>
        <div className="rounded-panel bg-raised p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Plane aria-hidden className="size-4" /> AODB mock: DEMO-101
          </p>
          <p className="mt-1 text-xs text-muted">
            ETA {flight ? wita(flight.estimatedAt) : '—'} WITA, source version {flight?.sourceVersion}. A replayed version is ignored.
          </p>
          <Button
            size="sm"
            variant="solid"
            className="mt-3"
            onClick={() => actAs('system', { type: 'updateFlightMock', flightId: 'FLT-001', newEta: at('10:30'), sourceVersion: 2 }, 'ETA update sent')}
          >
            Send ETA 10:30 (v2)
          </Button>
        </div>
        <div className="rounded-panel bg-raised p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Thermometer aria-hidden className="size-4" /> GPU-001 telemetry
          </p>
          <p className="mt-1 text-xs text-muted">Injects the 09:15 sample: 72 °C, vibration 3.1. Availability changes only after an engineer approves a hold.</p>
          <Button size="sm" variant="solid" className="mt-3" onClick={() => actAs('system', { type: 'raiseConditionMock', assetId: 'AST-GPU-001' }, 'Telemetry sample injected')}>
            Inject 09:15 sample
          </Button>
        </div>
        <div className="rounded-panel bg-raised p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <TrendingUp aria-hidden className="size-4" /> Sandbox: Lounge A occupancy
          </p>
          <p className="mt-1 text-xs text-muted">Set occupancy to show the overbooking guard. Capacity {loungeA?.capacity}.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[4, 10, 11].map((n) => (
              <Button key={n} size="sm" variant={loungeA?.occupied === n ? 'solid' : 'soft'} aria-pressed={loungeA?.occupied === n} onClick={() => actAs('system', { type: 'setLoungeOccupancy', loungeId: 'LNG-A', occupied: n }, `Lounge A occupancy ${n}`)}>
                {n} occupied
              </Button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4">
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <Wifi aria-hidden className="size-4" /> Feed health
        </p>
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {state.feeds.map((f) => (
            <li key={f.id} className="flex items-center gap-2 rounded-panel bg-raised px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{f.name}</span>
                <span className="text-xs text-muted">Updated {wita(f.updatedAt)} WITA</span>
              </span>
              <Select
                compact
                aria-label={`${f.name} status`}
                value={f.status}
                options={FEED_OPTIONS}
                onChange={(e) => actAs('system', { type: 'setFeed', feed: f.id as FeedId, status: e.target.value as FeedStatus }, `${f.name}: ${e.target.value}`)}
              />
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        <Button variant="soft" onClick={pitchStart}>
          <Flag aria-hidden className="size-4" /> Load "Pitch start" (after step 3)
        </Button>
        <Button variant="ghost" onClick={() => setConfirmReset(true)}>
          <RotateCcw aria-hidden className="size-4" /> Reset demo
        </Button>
      </div>
      <ConfirmDialog
        open={confirmReset}
        title="Reset the demo to 09:00?"
        confirm="Reset demo"
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          store.reset()
          setConfirmReset(false)
          toast({ title: 'Demo reset', description: 'Back to the 09:00 WITA baseline, seed bea-demo-v1.' })
        }}
      >
        Every order, task, invoice and event from this session is removed. Only demo data is affected.
      </ConfirmDialog>
    </Card>
  )
}

function Closing() {
  const { state } = useDemo()
  const c = contribution(state)
  const cover = billingCompleteness(state)
  const money = revenue(state)
  const facts = [
    ['Journey', 'JRN-001'],
    ['Orders', String(state.orders.length)],
    ['Verified services', String(state.lines.filter((l) => l.status === 'Verified' || l.status === 'Billed').length)],
    ['Revised flight plans', String(state.proposals.filter((p) => p.kind === 'task-reschedule' && p.status === 'Approved').length)],
    ['Protected asset assignments', String(state.assignments.filter((a) => a.state === 'Replaced').length)],
    ['Invoice', `${state.invoices[0]?.id ?? '—'} · ${idr(money.paid)} paid`],
    ['Billing coverage', `${cover.num} of ${cover.den} lines`],
    ['Contribution', `${idr(c.contribution)}${c.margin !== null ? ` (${percent(c.margin)})` : ''}`],
  ] as const
  return (
    <Card className="border-success">
      <CardHeader title="Closing summary" icon={<ShieldCheck aria-hidden className="size-5 text-success" />} />
      <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {facts.map(([k, v]) => (
          <div key={k} className="rounded-panel bg-raised p-3">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="mt-1 text-sm font-semibold tabular">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {[
          ['Operational control', 'One AOCC view coordinated a delay and an equipment fault through accountable approvals.'],
          ['Premium experience', 'The guest saw one itinerary that changed only after the owners approved the new plan.'],
          ['Revenue accountability', 'Only verified services became charges, and one approved invoice covered all five.'],
        ].map(([t, d]) => (
          <div key={t} className="rounded-panel bg-info-soft p-4">
            <p className="text-sm font-semibold text-info-text">{t}</p>
            <p className="mt-1 text-xs text-body">{d}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">
        This proves the workflow on fictional data. It is not production readiness, certified airport operations, validated AI performance or a measured ROI.
      </p>
    </Card>
  )
}

export function DemoStudio() {
  const { state, role } = useDemo()
  const [view, setView] = useState<'guide' | 'health'>('guide')
  const [guided, setGuided] = usePreference('bea-guided', true)
  const step = currentStep(state)
  return (
    <>
      <PageIntro
        action={
          <Link to={step?.screen ?? '/overview'} className="text-sm font-medium text-accent-text hover:underline">
            {step ? `Go to step ${step.n} screen →` : 'Open the overview →'}
          </Link>
        }
      >
        Run the private jet arrival as eight guided steps, or explore freely. Both paths use the same guarded actions. Acting as {ROLES[role].name}.
      </PageIntro>
      <label className="mb-4 flex items-center justify-between gap-3 rounded-panel border border-line bg-card px-4 py-3 text-sm shadow-card">
        <span>
          <span className="block font-semibold">Show the next step on every page</span>
          <span className="text-xs text-muted">A bar under the header names the step, the role and the button to press.</span>
        </span>
        <Switch label="Show the guided bar" checked={guided} onChange={setGuided} />
      </label>
      {!step && (
        <div className="mb-4">
          <Closing />
        </div>
      )}
      <div className="grid gap-4 xl:grid-cols-[1fr_minmax(0,420px)]">
        <ScenarioControl />
        <Card>
          <CardHeader
            title={view === 'guide' ? 'Presentation guide' : 'System health'}
            action={
              <Tabs
                label="Demo studio view"
                value={view}
                onChange={setView}
                options={[
                  { value: 'guide', label: 'Guide' },
                  { value: 'health', label: 'Health' },
                ]}
              />
            }
          />
          {view === 'guide' ? (
            <div className="space-y-2">
              {STEPS.map((s) => (
                <StepCard key={s.n} step={s} active={s.n === step?.n} />
              ))}
            </div>
          ) : (
            <dl className="space-y-2 text-sm">
              {(
                [
                  ['Seed version', state.seedVersion],
                  ['Schema', String(state.schema)],
                  ['Events recorded', String(state.events.length)],
                  ['Processed request ids', String(state.processedRequests.length)],
                  ['Offline queue', String(state.offlineQueue.length)],
                  ['ERP retry queue', String(state.invoices.filter((i) => i.erpStatus === 'Error').length)],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between rounded-panel bg-raised px-3 py-2">
                  <dt className="text-muted">{k}</dt>
                  <dd className="font-mono text-xs">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader title="Event timeline" action={<Link to="/activity" className="text-sm font-medium text-accent-text hover:underline">Full audit log →</Link>} />
        <EventList events={[...state.events].reverse().slice(0, 12)} empty="No events yet. Run step 2 to quote and confirm the order." />
      </Card>
    </>
  )
}
