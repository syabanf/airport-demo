import { useState } from 'react'
import { FlaskConical, Play } from 'lucide-react'
import { whatIf, type ScenarioKind, type WhatIfResult } from '@/domain/simulate'
import { cn } from '@/lib/cn'
import { PageIntro, TableWrap, td, th } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { useToast } from '../../ui/useToast'

const KINDS: ReadonlyArray<{ value: ScenarioKind; label: string }> = [
  { value: 'delay', label: 'Flight delay' },
  { value: 'facility', label: 'Facility unavailable' },
  { value: 'surge', label: 'Service surge' },
]

export function Simulator() {
  const { state } = useDemo()
  const toast = useToast()
  const [kind, setKind] = useState<ScenarioKind>('delay')
  const [delayMin, setDelay] = useState(30)
  const [extraFlights, setExtra] = useState(2)
  const [result, setResult] = useState<WhatIfResult | null>(null)

  return (
    <>
      <PageIntro
        action={
          <Button variant="accent" onClick={() => setResult(whatIf(state, { kind, delayMin, extraFlights }))}>
            <Play aria-hidden className="size-4" /> Run simulation
          </Button>
        }
      >
        Sandbox what-if over the current demo state. It compares baseline and scenario and changes nothing.
      </PageIntro>
      <p className="mb-4 flex items-center gap-2 rounded-panel bg-info-soft px-4 py-2.5 text-sm text-info-text">
        <FlaskConical aria-hidden className="size-4" /> Preview only. The demo state stays unchanged until an owner approves a real change.
      </p>
      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Scenario" />
          <Tabs label="Scenario type" value={kind} onChange={(k) => (setKind(k), setResult(null))} options={KINDS} className="flex-wrap" />
          <div className="mt-4 space-y-3 text-sm">
            {kind === 'delay' && (
              <label className="block text-xs text-muted">
                DEMO-101 arrival delay (minutes)
                <Input className="mt-1" type="number" min={0} max={180} step={5} value={delayMin} onChange={(e) => setDelay(Math.max(0, Number(e.target.value)))} />
              </label>
            )}
            {kind === 'surge' && (
              <label className="block text-xs text-muted">
                Extra charter flights in the window
                <Input className="mt-1" type="number" min={0} max={6} value={extraFlights} onChange={(e) => setExtra(Math.max(0, Number(e.target.value)))} />
              </label>
            )}
            {kind === 'facility' && <p className="text-body">One ground power unit becomes unavailable for the DEMO-101 window.</p>}
            <p className="text-xs text-muted">Windows tied to the ETA move with it. Fixed bookings show a conflict instead of moving.</p>
          </div>
        </Card>
        <div className="space-y-4">
          {!result ? (
            <EmptyState title="No run yet" action={<Button size="sm" variant="solid" onClick={() => setResult(whatIf(state, { kind, delayMin, extraFlights }))}>Run simulation</Button>}>
              Pick a scenario and press Run simulation.
            </EmptyState>
          ) : (
            <>
              <Card>
                <CardHeader title="Baseline vs scenario" action={<Tag tone="info">Sandbox</Tag>} />
                <TableWrap label="Scenario comparison">
                  <thead>
                    <tr>
                      <th className={th}>Metric</th>
                      <th className={th}>Baseline</th>
                      <th className={th}>Scenario</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((r) => (
                      <tr key={r.metric}>
                        <td className={td}>{r.metric}</td>
                        <td className={cn(td, 'tabular')}>{r.baseline}</td>
                        <td className={cn(td, 'tabular font-medium', r.worse && 'text-warning')}>{r.scenario}</td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
                <p className="mt-4 rounded-panel bg-warning-soft px-4 py-3 text-sm text-warning">{result.risk}</p>
              </Card>
              <Card>
                <CardHeader
                  title="Task timeline (WITA)"
                  action={
                    <Button size="sm" onClick={() => toast({ title: 'Not sent', description: 'Proposal records from the simulator are out of scope in this demo. Live changes come from the AODB flow.' })}>
                      Propose to supervisor
                    </Button>
                  }
                />
                <ul className="space-y-1.5 text-sm">
                  {result.timeline.map((t) => (
                    <li key={t.task} className="flex flex-wrap items-center gap-3 rounded-panel bg-raised px-3 py-2">
                      <span className="min-w-0 flex-1">{t.task}</span>
                      <span className="tabular text-muted">{t.baseline}</span>
                      <span aria-hidden>→</span>
                      <span className="font-medium tabular">{t.scenario}</span>
                      {t.conflict && <Tag tone="danger">{t.conflict}</Tag>}
                    </li>
                  ))}
                </ul>
              </Card>
            </>
          )}
        </div>
      </div>
    </>
  )
}
