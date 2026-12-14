import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Check, ShieldCheck } from 'lucide-react'
import { PLAYBOOKS, ROLES } from '@/domain/catalogue'
import type { Alert, AlertStatus, Incident } from '@/domain/model'
import { escalation } from '@/domain/rules'
import { ALERT_HISTORY } from '@/domain/samples'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { EventList, PageIntro, ReasonDialog, RecLink, SimTag, Status } from '../../business/parts'
import { ColumnChart } from '../../charts/ColumnChart'
import { useAct, useDemo } from '../../hooks/demo'
import { useSetParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'

const STATUSES: ReadonlyArray<{ value: AlertStatus; label: string }> = [
  { value: 'New', label: 'New' },
  { value: 'Acknowledged', label: 'Acknowledged' },
  { value: 'Assigned', label: 'Assigned' },
  { value: 'Resolved', label: 'Resolved' },
]
type Severity = Alert['severity']
const SEVERITIES: ReadonlyArray<{ value: Severity; label: string }> = [
  { value: 'critical', label: 'Critical' },
  { value: 'warning', label: 'Warning' },
  { value: 'info', label: 'Info' },
]
const count = <K extends string>(keys: K[]) => keys.reduce<Partial<Record<K, number>>>((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {})

function AlertDetail({ alert }: { alert: Alert }) {
  const { act } = useAct()
  const [playbook, setPlaybook] = useState(alert.title.includes('ETA') ? 'PB-ETA' : 'PB-ASSET')
  return (
    <Card>
      <CardHeader title={alert.title} action={<Status status={alert.status} />} />
      <p className="text-sm text-body">{alert.detail}</p>
      <p className="mt-2 text-xs text-muted">
        <span className="font-mono">{alert.id}</span> · raised {wita(alert.raisedAt)} WITA · {alert.origin}
        {alert.acknowledgedAt && ` · acknowledged ${wita(alert.acknowledgedAt)} WITA`}
      </p>
      <p className="mt-3 flex flex-wrap gap-2">
        {alert.impactRefs.map((r) => (
          <RecLink key={r} id={r} />
        ))}
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-2">
        {alert.status === 'New' && (
          <Button variant="solid" onClick={() => act({ type: 'acknowledgeAlert', alertId: alert.id }, `${alert.id} acknowledged`)}>
            Acknowledge
          </Button>
        )}
        {alert.incidentId ? (
          <Link to={`?id=${alert.incidentId}`} className="text-sm font-medium text-accent-text hover:underline">
            Open {alert.incidentId}
          </Link>
        ) : (
          alert.severity !== 'info' && (
            <>
              <label className="text-xs text-muted">
                Playbook
                <Select className="mt-1" value={playbook} onChange={(e) => setPlaybook(e.target.value)} options={Object.entries(PLAYBOOKS).map(([id, p]) => ({ value: id, label: p.name }))} />
              </label>
              <Button variant="accent" disabled={alert.status === 'New'} title={alert.status === 'New' ? 'Acknowledge the alert first' : undefined} onClick={() => act({ type: 'createIncident', alertId: alert.id, playbookId: playbook })}>
                Create incident
              </Button>
            </>
          )
        )}
      </div>
      {alert.status === 'New' && !alert.incidentId && <p className="mt-2 text-xs text-muted">Acknowledge first, then open an incident with a playbook.</p>}
    </Card>
  )
}

function IncidentDetail({ inc }: { inc: Incident }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [tab, setTab] = useState<'summary' | 'impact' | 'playbook' | 'activity'>('summary')
  const [closing, setClosing] = useState(false)
  const events = state.events.filter((e) => e.entityId === inc.id || inc.alertIds.includes(e.entityId) || inc.impactRefs.includes(e.entityId)).reverse()
  const proposals = state.proposals.filter((p) => inc.actions.some((a) => a.linkedId === p.id))
  return (
    <Card>
      <CardHeader title={inc.title} action={<Status status={inc.status} />} />
      <p className="-mt-2 mb-3 text-xs text-muted">
        <span className="font-mono">{inc.id}</span> · opened {wita(inc.openedAt)} WITA · owner {ROLES[inc.ownerRole].name} · playbook {PLAYBOOKS[inc.playbookId]?.name}
      </p>
      <Tabs
        variant="underline"
        label="Incident sections"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'summary', label: 'Summary' },
          { value: 'impact', label: 'Impact' },
          { value: 'playbook', label: 'Playbook' },
          { value: 'activity', label: 'Activity' },
        ]}
      />
      <div className="mt-4">
        {tab === 'summary' && (
          <div className="space-y-3 text-sm">
            <p>
              {inc.actions.filter((a) => a.verified).length} of {inc.actions.length} response actions verified. Severity {inc.severity}.
            </p>
            <p className="flex items-center gap-2 rounded-panel bg-raised p-3">
              <ShieldCheck aria-hidden className="size-4 text-muted" />
              {inc.coordinationApproved ? 'Coordination plan approved. Each domain owner still approves its own change.' : 'Coordination plan waiting for the duty manager.'}
            </p>
            {inc.closeReason && <p className="text-muted">Closed: {inc.closeReason}</p>}
            <div className="flex flex-wrap gap-2">
              {!inc.coordinationApproved && inc.status !== 'Closed' && (
                <Button variant="solid" onClick={() => act({ type: 'approveCoordination', incidentId: inc.id }, 'Coordination plan approved')}>
                  Approve coordination plan
                </Button>
              )}
              {inc.status !== 'Closed' && (
                <Button variant="accent" disabled={!inc.actions.every((a) => a.verified)} title={inc.actions.every((a) => a.verified) ? undefined : 'Verify every playbook action first'} onClick={() => setClosing(true)}>
                  Close incident
                </Button>
              )}
            </div>
            {inc.status !== 'Closed' && !inc.actions.every((a) => a.verified) && <p className="text-xs text-muted">Closing unlocks once every playbook action is verified.</p>}
          </div>
        )}
        {tab === 'impact' && (
          <div className="space-y-3">
            <ul className="flex flex-wrap gap-2">
              {inc.impactRefs.map((r) => (
                <li key={r} className="rounded-full bg-raised px-3 py-1">
                  <RecLink id={r} />
                </li>
              ))}
            </ul>
            {proposals.map((p) => (
              <div key={p.id} className="rounded-panel bg-raised p-3 text-sm">
                <p className="flex items-center gap-2 font-medium">
                  <RecLink id={p.id} /> {p.kind.replace('-', ' ')} <Status status={p.status} />
                </p>
                <p className="mt-1 text-xs text-muted">{p.reason}</p>
                <ul className="mt-2 space-y-1 text-xs">
                  {p.items.map((i) => (
                    <li key={i.targetId} className="flex flex-wrap gap-2">
                      <RecLink id={i.targetId} />
                      {i.newStart && <span className="tabular">→ {wita(i.newStart)} WITA</span>}
                      {i.conflict && <Tag tone="danger">{i.conflict}</Tag>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        {tab === 'playbook' && (
          <ol className="space-y-2">
            {inc.actions.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-panel bg-raised p-3 text-sm">
                <span className={cn('grid size-6 place-items-center rounded-full', a.verified ? 'bg-success text-white' : 'bg-control text-muted')}>
                  <Check aria-hidden className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{a.label}</span>
                  <span className="text-xs text-muted">
                    Owner: {ROLES[a.owner].name}
                    {a.linkedId && (
                      <>
                        {' '}
                        · waits on <RecLink id={a.linkedId} />
                      </>
                    )}
                  </span>
                </span>
                <Status status={a.verified ? 'Verified' : a.done ? 'Completed' : 'Pending'} />
                {!a.verified && inc.status !== 'Closed' && (
                  <Button size="sm" variant="soft" disabled={!!a.linkedId && !a.done} title={a.linkedId && !a.done ? `${ROLES[a.owner].name} must act first` : undefined} onClick={() => act({ type: 'verifyAction', incidentId: inc.id, actionId: a.id }, 'Action verified')}>
                    Verify
                  </Button>
                )}
              </li>
            ))}
          </ol>
        )}
        {tab === 'activity' && (
          <div className="space-y-4">
            <ol className="space-y-1.5 text-sm">
              {inc.chronology.map((c, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-12 shrink-0 font-mono text-xs text-muted">{wita(c.at)}</span>
                  <span>
                    {c.text} <span className="text-xs text-muted">· {c.actor}</span>
                  </span>
                </li>
              ))}
            </ol>
            <EventList events={events} />
          </div>
        )}
      </div>
      <ReasonDialog
        open={closing}
        title={`Close ${inc.id}`}
        label="Closing note"
        confirm="Close incident"
        initial="All response actions verified"
        onClose={() => setClosing(false)}
        onConfirm={(reason) => {
          if (act({ type: 'closeIncident', incidentId: inc.id, reason }, `${inc.id} closed`)) setClosing(false)
        }}
      >
        Closing does not return held equipment to service. That stays with the engineer.
      </ReasonDialog>
    </Card>
  )
}

export function Incidents() {
  const { state } = useDemo()
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') as AlertStatus | null) ?? undefined
  const severity = (params.get('severity') as Severity | null) ?? undefined
  const set = useSetParam()
  const [day, setDay] = useState<string | null>(null)
  const alerts = [...state.alerts].reverse().filter((a) => (!status || a.status === status) && (!severity || a.severity === severity))
  const alertId = params.get('alert')
  const incId = params.get('id') ?? (alertId ? undefined : state.incidents.find((i) => i.status !== 'Closed')?.id)
  const alert = alertId ? state.alerts.find((a) => a.id === alertId) : undefined
  const inc = incId ? state.incidents.find((i) => i.id === incId) : undefined
  const pick = ALERT_HISTORY.find((d) => d.day === day)

  return (
    <>
      <PageIntro>Rule and AI-assisted alerts with acknowledgement, escalation and digital playbooks. Nothing approves itself; owners decide.</PageIntro>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Alerts" />
            <FilterChips label="Status" options={STATUSES} value={status} counts={count(state.alerts.map((a) => a.status))} total={state.alerts.length} onChange={(v) => set('status', v)} />
            <FilterChips className="mt-2" label="Severity" options={SEVERITIES} value={severity} counts={count(state.alerts.map((a) => a.severity))} total={state.alerts.length} onChange={(v) => set('severity', v)} />
            <ul className="mt-3 space-y-1.5">
              {alerts.length === 0 && (
                <li>
                  <EmptyState title="No alerts match" action={<Button size="sm" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>} />
                </li>
              )}
              {alerts.map((a) => {
                const level = escalation(a, state.clock)
                return (
                  <li key={a.id}>
                    <Link to={`?alert=${a.id}`} aria-current={a.id === alertId || undefined} className={cn('block rounded-panel p-3 text-sm transition-colors', a.id === alertId ? 'bg-accent-soft' : 'bg-raised hover:bg-control')}>
                      <span className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate font-medium">{a.title}</span>
                        <Status status={a.status} />
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span className="font-mono">{a.id}</span>
                        <span className="tabular">{wita(a.raisedAt)}</span>
                        <Tag tone={a.severity === 'critical' ? 'danger' : a.severity === 'warning' ? 'warning' : 'neutral'}>{a.severity}</Tag>
                        {level > 0 && <Tag tone="danger">Escalated L{level}</Tag>}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Incidents" />
            {state.incidents.length === 0 ? (
              <p className="text-sm text-muted">No incidents yet. Acknowledge an alert and open one with a playbook.</p>
            ) : (
              <ul className="space-y-1.5">
                {state.incidents.map((i) => (
                  <li key={i.id}>
                    <Link to={`?id=${i.id}`} className={cn('flex items-center justify-between gap-2 rounded-panel p-3 text-sm', i.id === inc?.id ? 'bg-accent-soft' : 'bg-raised hover:bg-control')}>
                      <span className="min-w-0">
                        <span className="block font-mono text-xs">{i.id}</span>
                        <span className="block truncate">{i.title}</span>
                      </span>
                      <Status status={i.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="space-y-4">
          {alert ? <AlertDetail alert={alert} /> : inc ? <IncidentDetail key={inc.id} inc={inc} /> : <EmptyState title="Pick an alert or incident">The details and the checklist open here.</EmptyState>}
          <Card>
            <CardHeader title="Alerts, last 14 days" action={<SimTag />} />
            <ColumnChart
              className="h-48"
              label="Alerts per day"
              data={ALERT_HISTORY.map((d) => ({ key: d.day, label: d.day.slice(0, 2), value: d.critical + d.warning }))}
              selected={day}
              onSelect={(k) => setDay(k === day ? null : k)}
              format={(v) => `${v} alerts`}
            />
            <p className="mt-2 text-xs text-muted">{pick ? `${pick.day}: ${pick.critical} critical, ${pick.warning} warning (synthetic history)` : 'Select a day for the severity split.'}</p>
          </Card>
        </div>
      </div>
    </>
  )
}
