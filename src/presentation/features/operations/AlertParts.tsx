import { useState } from 'react'
import { Link } from 'react-router'
import { PLAYBOOKS } from '@/domain/catalogue'
import { ALERT_RULES, LADDER, ladder, ruleOf, suggestPlaybook } from '@/domain/control'
import type { Alert } from '@/domain/model'
import { ESCALATE_AFTER } from '@/domain/rules'
import { addMin, diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'

export const ORIGIN: Record<Alert['origin'], string> = { rule: 'Rule', 'AI-assisted rule': 'AI-assisted rule', feed: 'Feed', simulation: 'Simulator' }
export const severityTone = (s: Alert['severity']) => (s === 'critical' ? 'danger' : s === 'warning' ? 'warning' : 'neutral')

/** "Duty lead in 4 min" while an alert waits, "With airport GM" once it reached the top. */
export function EscalationTag({ step }: { step: ReturnType<typeof ladder> }) {
  if (!step) return null
  return <Tag tone={step.level ? 'danger' : 'warning'}>{step.next ? `${step.next.who} in ${step.next.minutes} min` : `With ${step.holder}`}</Tag>
}

function LadderSteps({ alert }: { alert: Alert }) {
  const { state } = useDemo()
  const step = ladder(alert, state.clock)
  if (!step || alert.severity === 'info') return null
  const age = diffMin(state.clock, alert.raisedAt)
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-semibold text-muted">Who gets it if nobody answers</p>
      <ol className="grid gap-2 sm:grid-cols-3">
        {[0, ...ESCALATE_AFTER[alert.severity]].map((minutes, i) => (
          <li key={minutes} aria-current={i === step.level || undefined} className={cn('rounded-panel px-3 py-2 text-sm', i === step.level ? 'bg-accent-soft' : 'bg-raised')}>
            <span className="block font-medium">{LADDER[i]}</span>
            <span className="block text-xs text-muted tabular">
              {i < step.level ? 'Did not answer' : i === step.level ? 'Holds it now' : `${wita(addMin(alert.raisedAt, minutes))} WITA, in ${minutes - age} min`}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function AlertDetail({ alert }: { alert: Alert }) {
  const { act } = useAct()
  const [playbook, setPlaybook] = useState(() => suggestPlaybook(alert))
  return (
    <Card>
      <CardHeader title={alert.title} action={<Status status={alert.status} />} />
      <p className="text-sm text-body">{alert.detail}</p>
      <p className="mt-2 text-xs text-muted">
        <span className="font-mono">{alert.id}</span> · raised {wita(alert.raisedAt)} WITA · {ORIGIN[alert.origin]}
        {alert.acknowledgedAt && ` · acknowledged ${wita(alert.acknowledgedAt)} WITA`}
      </p>
      {alert.impactRefs.length > 0 && (
        <p className="mt-3 flex flex-wrap gap-2">
          {alert.impactRefs.map((r) => (
            <RecLink key={r} id={r} />
          ))}
        </p>
      )}
      <LadderSteps alert={alert} />
      <div className="mt-4 flex flex-wrap items-end gap-2">
        {alert.status === 'New' && (
          <Button variant="solid" onClick={() => act({ type: 'acknowledgeAlert', alertId: alert.id }, `${alert.id} acknowledged`)}>
            Acknowledge
          </Button>
        )}
        {alert.incidentId && (
          <Link to={`?id=${alert.incidentId}`} className={buttonStyles({ variant: 'solid' })}>
            Open {alert.incidentId}
          </Link>
        )}
        {!alert.incidentId && alert.severity !== 'info' && alert.status !== 'Resolved' && (
          <>
            <label className="text-xs text-muted">
              Playbook
              <Select className="mt-1 block" value={playbook} onChange={(e) => setPlaybook(e.target.value)} options={Object.entries(PLAYBOOKS).map(([id, p]) => ({ value: id, label: p.name }))} />
            </label>
            <Button variant="accent" disabled={alert.status === 'New'} title={alert.status === 'New' ? 'Acknowledge the alert first' : undefined} onClick={() => act({ type: 'createIncident', alertId: alert.id, playbookId: playbook })}>
              Create incident
            </Button>
          </>
        )}
        <RoleHint role="duty" />
      </div>
      {alert.status === 'New' && !alert.incidentId && <p className="mt-2 text-xs text-muted">Acknowledge first, then open an incident with a playbook.</p>}
      {alert.origin === 'simulation' && <p className="mt-2 text-xs text-muted">This is a proposal from the simulator. Nothing has changed in the live plan.</p>}
    </Card>
  )
}

/** What raises an alert, how often it did today, and how fast an unanswered one moves up. */
export function RulesCard({ rule, onPick }: { rule?: string; onPick: (id?: string) => void }) {
  const { state } = useDemo()
  return (
    <Card>
      <CardHeader title="Alert rules" />
      <ul className="space-y-1.5">
        {ALERT_RULES.map((r) => {
          const fired = state.alerts.filter((a) => ruleOf(a) === r.id).length
          return (
            <li key={r.id}>
              <button type="button" aria-pressed={rule === r.id} onClick={() => onPick(rule === r.id ? undefined : r.id)} className={cn('flex w-full cursor-pointer items-start gap-3 rounded-panel px-3 py-2 text-left text-sm', rule === r.id ? 'bg-accent-soft' : 'bg-raised hover:bg-control')}>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 font-medium">
                    {r.name} <Tag tone={severityTone(r.severity)}>{r.severity}</Tag>
                  </span>
                  <span className="block text-xs text-muted">{r.trigger}</span>
                </span>
                <span className="shrink-0 text-xs text-muted tabular">{fired} today</span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="mt-4 mb-2 text-xs font-semibold text-muted">Minutes without an answer before it moves up</p>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        {(['critical', 'warning'] as const).map((s) => (
          <div key={s} className="rounded-panel bg-raised px-3 py-2">
            <dt><Tag tone={severityTone(s)}>{s}</Tag></dt>
            <dd className="mt-1 text-xs text-body tabular">
              {LADDER[1]} {ESCALATE_AFTER[s][0]} min, {LADDER[2]} {ESCALATE_AFTER[s][1]} min
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}
