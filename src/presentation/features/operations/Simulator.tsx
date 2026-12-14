import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { FlaskConical, Save, Send, Trash2 } from 'lucide-react'
import type { SavedScenario } from '@/domain/control'
import { openFlights, whatIf, whatIfProblem, type Affected, type ScenarioKind, type ScenarioKpi, type WhatIfInput, type WhatIfResult } from '@/domain/simulate'
import { addMin, at, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { LinkButton, PageIntro, ReasonDialog, RecLink, RoleHint, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useSetParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { EmptyState } from '../../ui/States'

const KINDS: ReadonlyArray<{ value: ScenarioKind; label: string }> = [
  { value: 'delay', label: 'Flight delay' },
  { value: 'weather', label: 'Bad weather' },
  { value: 'runway', label: 'Runway closure' },
  { value: 'equipment', label: 'Equipment failure' },
  { value: 'surge', label: 'More flights' },
]
const ABOUT: Record<ScenarioKind, string> = {
  delay: 'One flight runs late. Its jobs and trips move with it.',
  weather: 'Every flight in the window runs late by the same time.',
  runway: 'Flights in the window wait, then use the runway one by one every 5 minutes.',
  equipment: 'One machine stops now. Jobs that need it look for a spare.',
  surge: 'Extra flights arrive within one hour.',
}
const FIELD = 'block text-xs font-medium text-muted'

function NumberField({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void }) {
  return (
    <label className={FIELD}>
      {label}
      <Input className="mt-1.5 h-10 w-full" type="number" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

function ScenarioForm({ input, problem, onChange }: { input: WhatIfInput; problem?: string; onChange: (next: Partial<WhatIfInput>) => void }) {
  const { state } = useDemo()
  const { kind } = input
  return (
    <Card>
      <CardHeader title="Scenario" />
      <Select aria-label="Scenario type" className="w-full" value={kind} onChange={(e) => onChange({ kind: KINDS.find((k) => k.value === e.target.value)?.value })} options={KINDS} />
      <p className="mt-2 text-xs text-muted">{ABOUT[kind]}</p>
      <div className="mt-4 space-y-3">
        {kind === 'delay' && (
          <label className={FIELD}>
            Flight
            <Select className="mt-1.5 w-full" value={input.flightId} onChange={(e) => onChange({ flightId: e.target.value })} options={openFlights(state).map((f) => ({ value: f.id, label: `${wita(f.estimatedAt)} ${f.displayNo} ${f.direction}` }))} />
          </label>
        )}
        {kind === 'equipment' && (
          <label className={FIELD}>
            Machine
            <Select className="mt-1.5 w-full" value={input.assetId} onChange={(e) => onChange({ assetId: e.target.value })} options={state.assets.map((a) => ({ value: a.id, label: a.name }))} />
          </label>
        )}
        {kind !== 'delay' && kind !== 'equipment' && (
          <label className={FIELD}>
            Starts at (WITA)
            <Input className="mt-1.5 h-10 w-full" type="time" value={wita(input.startAt)} onChange={(e) => e.target.value && onChange({ startAt: at(e.target.value) })} />
          </label>
        )}
        {(kind === 'weather' || kind === 'runway') && <NumberField label="Lasts (minutes)" min={15} max={360} step={15} value={input.durationMin} onChange={(durationMin) => onChange({ durationMin })} />}
        {(kind === 'delay' || kind === 'weather') && <NumberField label="Delay per flight (minutes)" min={5} max={240} step={5} value={input.delayMin} onChange={(delayMin) => onChange({ delayMin })} />}
        {kind === 'surge' && <NumberField label="Extra flights" min={1} max={8} value={input.extraFlights} onChange={(extraFlights) => onChange({ extraFlights })} />}
      </div>
      {problem && (
        <p role="alert" className="mt-3 rounded-panel bg-danger-soft px-3 py-2 text-sm text-danger">
          {problem}
        </p>
      )}
    </Card>
  )
}

const worse = (k: ScenarioKpi) => (k.better === 'low' ? k.after > k.before : k.after < k.before)
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

function KpiTable({ kpis }: { kpis: readonly ScenarioKpi[] }) {
  return (
    <TableWrap label="Before and after">
      <thead>
        <tr>
          {['Measure', 'Now', 'Scenario', 'Change'].map((h) => (
            <th key={h} className={th}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {kpis.map((k) => (
          <tr key={k.label}>
            <td className={td}>
              <span className="font-medium">{k.label}</span>
              <span className="block text-xs text-muted">{k.basis}</span>
            </td>
            <td className={cn(td, 'tabular')}>{k.before}</td>
            <td className={cn(td, 'tabular font-medium')}>{k.after}</td>
            <td className={td}>{k.after === k.before ? <span className="text-xs text-muted">Same</span> : <Tag tone={k.fix && k.after < 0 ? 'danger' : worse(k) ? 'warning' : 'success'}>{signed(k.after - k.before)}</Tag>}</td>
          </tr>
        ))}
      </tbody>
    </TableWrap>
  )
}

function AffectedList({ affected }: { affected: readonly Affected[] }) {
  if (affected.length === 0) return <p className="text-sm text-muted">No record changes. Pick another time or a longer window.</p>
  return (
    <ul className="space-y-1.5 text-sm">
      {affected.map((a, i) => (
        <li key={`${a.id}${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-panel bg-raised px-3 py-2">
          {a.id && <RecLink id={a.id} />}
          <span className="min-w-0 flex-1 basis-40">{a.label}</span>
          {a.from && (
            <span className="tabular">
              <span className="text-muted">{wita(a.from)}</span>
              {a.to && ` → ${wita(a.to)}`}
            </span>
          )}
          {a.conflict && <Tag tone="danger">{a.conflict}</Tag>}
        </li>
      ))}
    </ul>
  )
}

function Result({ result, children }: { result: WhatIfResult; children: ReactNode }) {
  return (
    <>
      <Card>
        <CardHeader title={result.title} action={<Tag tone="info">Preview</Tag>} />
        <KpiTable kpis={result.kpis} />
        <ul className="mt-4 space-y-2">
          {result.risks.map((r) => (
            <li key={r.text} className={cn('flex flex-wrap items-center justify-between gap-2 rounded-panel px-4 py-3 text-sm', result.short ? 'bg-warning-soft' : 'bg-success-soft')}>
              <span className="min-w-0 flex-1 basis-52">{r.text}</span>
              <LinkButton to={r.to}>Open</LinkButton>
            </li>
          ))}
        </ul>
        {children}
      </Card>
      <Card>
        <CardHeader title="Affected records" action={<Tag tone="neutral">{result.affected.length}</Tag>} />
        <AffectedList affected={result.affected} />
      </Card>
    </>
  )
}

function SavedScenarios({ saved, openId, onOpen, onDelete }: { saved: readonly SavedScenario[]; openId?: string; onOpen: (x: SavedScenario) => void; onDelete: (x: SavedScenario) => void }) {
  const first = saved[0]
  if (!first) return <p className="text-sm text-muted">Nothing saved yet. Save two scenarios to see their numbers side by side.</p>
  return (
    <TableWrap label="Saved scenarios side by side">
      <thead>
        <tr>
          <th className={th}>Measure</th>
          <th className={th}>Now</th>
          {saved.map((x) => (
            <th key={x.id} className={cn(th, 'min-w-36 pr-3 align-top')}>
              <span className="flex items-center gap-1">
                <button type="button" aria-pressed={x.id === openId} onClick={() => onOpen(x)} className={cn('cursor-pointer text-left font-medium hover:underline', x.id === openId ? 'text-accent' : 'text-fg')}>
                  {x.name}
                </button>
                <Button size="icon-sm" variant="ghost" aria-label={`Delete ${x.name}`} onClick={() => onDelete(x)}>
                  <Trash2 aria-hidden className="size-3.5" />
                </Button>
              </span>
              <span className="block font-normal">
                {x.result.title}, saved {wita(x.savedAt)}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {first.result.kpis.map((k, row) => (
          <tr key={k.label}>
            <td className={td}>{k.label}</td>
            <td className={cn(td, 'tabular')}>{k.before}</td>
            {saved.map((x) => {
              const cell = x.result.kpis[row]
              if (!cell) return null
              return (
                <td key={x.id} className={cn(td, 'tabular', worse(cell) ? 'font-medium text-warning' : 'text-body')}>
                  {cell.after}
                  {cell.label !== k.label && <span className="block text-xs text-muted">{cell.label}</span>}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </TableWrap>
  )
}

export function Simulator() {
  const { state } = useDemo()
  const { act } = useAct()
  const [params] = useSearchParams()
  const set = useSetParam()
  const open = state.scenarios.find((x) => x.id === params.get('saved'))
  const [asking, setAsking] = useState<'save' | 'send'>()
  const [draft, setDraft] = useState<WhatIfInput>(() => ({
    kind: KINDS.find((k) => k.value === params.get('kind'))?.value ?? 'delay',
    flightId: params.get('flight') ?? openFlights(state)[0]?.id ?? '',
    assetId: params.get('asset') ?? 'AST-GPU-001',
    startAt: addMin(state.clock, 60),
    durationMin: 60,
    delayMin: 60,
    extraFlights: 3,
  }))
  const input = open?.input ?? draft
  const problem = open ? undefined : whatIfProblem(state, input)
  const result = open?.result ?? (problem ? undefined : whatIf(state, input))

  function change(next: Partial<WhatIfInput>) {
    setDraft({ ...input, ...next })
    set('saved')
  }
  return (
    <>
      <PageIntro>Change one thing and see what the rest of the day looks like. The numbers follow the live plan, and the live plan stays as it is.</PageIntro>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <ScenarioForm input={input} problem={problem} onChange={change} />
          <p className="flex items-start gap-2 rounded-panel bg-info-soft px-4 py-3 text-sm text-info-text">
            <FlaskConical aria-hidden className="mt-0.5 size-4 shrink-0" /> Simulated. An owner must approve a change before anything moves.
          </p>
        </div>
        <div className="min-w-0 space-y-4">
          {result ? (
            <Result result={result}>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button variant="accent" onClick={() => setAsking('send')}>
                  <Send aria-hidden className="size-4" /> Send to duty manager
                </Button>
                {open ? (
                  <Button onClick={() => set('saved')}>Back to the live plan</Button>
                ) : (
                  <Button onClick={() => setAsking('save')}>
                    <Save aria-hidden className="size-4" /> Save scenario
                  </Button>
                )}
                <RoleHint role="duty" />
              </div>
              {open && <p className="mt-2 text-xs text-muted">"{open.name}" keeps the numbers from {wita(open.savedAt)} WITA. Change a field to run it again on the live plan.</p>}
            </Result>
          ) : (
            <EmptyState title="Check the scenario first">{problem}</EmptyState>
          )}
          <Card>
            <CardHeader title="Saved scenarios" />
            <SavedScenarios saved={state.scenarios} openId={open?.id} onOpen={(x) => set('saved', x.id)} onDelete={(x) => act({ type: 'deleteScenario', scenarioId: x.id }, `"${x.name}" deleted`)} />
          </Card>
        </div>
      </div>
      {result && (
        <>
          <ReasonDialog
            open={asking === 'save'}
            title="Save this scenario"
            label="Name"
            confirm="Save scenario"
            initial={result.title}
            onClose={() => setAsking(undefined)}
            onConfirm={(name) => {
              if (act({ type: 'saveScenario', name, input }, 'Scenario saved')) setAsking(undefined)
            }}
          />
          <ReasonDialog
            open={asking === 'send'}
            title="Send to the duty manager"
            label="Note"
            confirm="Send"
            initial="Please check this before the next wave."
            onClose={() => setAsking(undefined)}
            onConfirm={(note) => {
              if (act({ type: 'sendScenario', input, note }, 'Sent to the duty manager')) setAsking(undefined)
            }}
          >
            The duty manager gets an alert with the affected records and can open an incident from it.
          </ReasonDialog>
        </>
      )}
    </>
  )
}
