import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ladder, ruleOf } from '@/domain/control'
import type { Alert, AlertStatus } from '@/domain/model'
import { ALERT_HISTORY } from '@/domain/samples'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { PageIntro, SimTag, Status } from '../../business/parts'
import { ColumnChart } from '../../charts/ColumnChart'
import { useDemo } from '../../hooks/demo'
import { useSetParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { AlertDetail, EscalationTag, RulesCard, severityTone } from './AlertParts'
import { IncidentDetail } from './IncidentDetail'
import { ReportIncident } from './ReportIncident'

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

export function Incidents() {
  const { state } = useDemo()
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') as AlertStatus | null) ?? undefined
  const severity = (params.get('severity') as Severity | null) ?? undefined
  const rule = params.get('rule') ?? undefined
  const set = useSetParam()
  const [day, setDay] = useState<string | null>(null)
  const alerts = [...state.alerts].reverse().filter((a) => (!status || a.status === status) && (!severity || a.severity === severity) && (!rule || ruleOf(a) === rule))
  const alertId = params.get('alert')
  const incId = params.get('id') ?? (alertId ? undefined : state.incidents.find((i) => i.status !== 'Closed')?.id)
  const alert = alertId ? state.alerts.find((a) => a.id === alertId) : undefined
  const inc = incId ? state.incidents.find((i) => i.id === incId) : undefined
  const pick = ALERT_HISTORY.find((d) => d.day === day)

  return (
    <>
      <PageIntro action={<Button variant="accent" onClick={() => set('new', '1')}>Report an incident</Button>}>Alerts wait here until somebody answers. An incident gives every action an owner and keeps the log. People decide, the system only proposes.</PageIntro>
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
              {alerts.map((a) => (
                <li key={a.id}>
                  <Link to={`?alert=${a.id}`} aria-current={a.id === alertId || undefined} className={cn('block rounded-panel p-3 text-sm transition-colors', a.id === alertId ? 'bg-accent-soft' : 'bg-raised hover:bg-control')}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-medium">{a.title}</span>
                      <Status status={a.status} />
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="font-mono">{a.id}</span>
                      <span className="tabular">{wita(a.raisedAt)}</span>
                      <Tag tone={severityTone(a.severity)}>{a.severity}</Tag>
                      <EscalationTag step={ladder(a, state.clock)} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Incidents" />
            {state.incidents.length === 0 ? (
              <p className="text-sm text-muted">No incidents yet. Acknowledge an alert and open one with a playbook, or report one yourself.</p>
            ) : (
              <ul className="space-y-1.5">
                {state.incidents.toReversed().map((i) => (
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
          {alert ? <AlertDetail key={alert.id} alert={alert} /> : inc ? <IncidentDetail key={inc.id} inc={inc} /> : <EmptyState title="Pick an alert or incident" action={<Button size="sm" variant="solid" onClick={() => set('new', '1')}>Report an incident</Button>}>The details and the checklist open here.</EmptyState>}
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
          <RulesCard rule={rule} onPick={(id) => set('rule', id)} />
        </div>
      </div>
      {params.has('new') && <ReportIncident refId={params.get('ref') ?? undefined} onClose={() => setParams((p) => (p.delete('new'), p.delete('ref'), p), { replace: true })} onOpened={(id) => setParams({ id, tab: 'playbook' }, { replace: true })} />}
    </>
  )
}
