import { useState } from 'react'
import { Check, PhoneForwarded, ShieldCheck } from 'lucide-react'
import { PLAYBOOKS, ROLES } from '@/domain/catalogue'
import { crewFor, onShift } from '@/domain/control'
import type { Actor, Incident, ResponseAction } from '@/domain/model'
import { diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { EventList, ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { Tabs } from '../../ui/Tabs'
import { IncidentReport } from './IncidentReport'

const actorName = (a: Actor) => (a === 'system' ? 'System' : ROLES[a].name)
const closedAt = (inc: Incident) => inc.chronology.find((c) => c.text.startsWith('Closed:'))?.at

const TABS = [
  { value: 'summary', label: 'Summary' },
  { value: 'impact', label: 'Impact' },
  { value: 'playbook', label: 'Playbook' },
  { value: 'activity', label: 'Activity' },
  { value: 'report', label: 'Report' },
] as const
type Tab = (typeof TABS)[number]['value']

function Summary({ inc }: { inc: Incident }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [asking, setAsking] = useState<'close' | 'escalate'>()
  const verified = inc.actions.filter((a) => a.verified).length
  const ready = verified === inc.actions.length
  const open = inc.status !== 'Closed'
  return (
    <div className="space-y-3 text-sm">
      {inc.detail && <p className="text-body">{inc.detail}</p>}
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {[
          ['Severity', inc.severity],
          ['Open for', `${diffMin(closedAt(inc) ?? state.clock, inc.openedAt)} min`],
          ['Actions verified', `${verified} of ${inc.actions.length}`],
          ['Place', inc.location ?? 'See linked records'],
        ].map(([label, value]) => (
          <div key={label} className="rounded-panel bg-raised px-3 py-2">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-0.5 first-letter:uppercase">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="flex items-center gap-2 rounded-panel bg-raised p-3">
        <ShieldCheck aria-hidden className="size-4 shrink-0 text-muted" />
        {inc.coordinationApproved ? 'Coordination plan approved. Each owner still approves their own change.' : 'Coordination plan waits for the duty manager.'}
      </p>
      {inc.escalatedAt && <p className="flex items-center gap-2 rounded-panel bg-danger-soft p-3"><PhoneForwarded aria-hidden className="size-4 shrink-0 text-danger" /> The airport GM has this incident since {wita(inc.escalatedAt)} WITA.</p>}
      {inc.closeReason && <p className="text-muted">Closed: {inc.closeReason}</p>}
      {open && (
        <div className="flex flex-wrap items-center gap-2">
          {!inc.coordinationApproved && (
            <Button variant="solid" onClick={() => act({ type: 'approveCoordination', incidentId: inc.id }, 'Coordination plan approved')}>
              Approve coordination plan
            </Button>
          )}
          <Button variant="accent" disabled={!ready} title={ready ? undefined : 'Verify every playbook action first'} onClick={() => setAsking('close')}>
            Close incident
          </Button>
          {!inc.escalatedAt && <Button onClick={() => setAsking('escalate')}>Escalate to the airport GM</Button>}
          <RoleHint role="duty" />
        </div>
      )}
      {open && !ready && <p className="text-xs text-muted">Closing unlocks when every playbook action is verified.</p>}
      <ReasonDialog
        open={asking === 'close'}
        title={`Close ${inc.id}`}
        label="Closing note"
        confirm="Close incident"
        initial="All response actions verified"
        onClose={() => setAsking(undefined)}
        onConfirm={(reason) => {
          if (act({ type: 'closeIncident', incidentId: inc.id, reason }, `${inc.id} closed`)) setAsking(undefined)
        }}
      >
        Closing does not return held equipment to service. That stays with the engineer. Write the report on the Report tab afterwards.
      </ReasonDialog>
      <ReasonDialog
        open={asking === 'escalate'}
        title={`Escalate ${inc.id}`}
        label="Why must the airport GM know?"
        confirm="Escalate"
        onClose={() => setAsking(undefined)}
        onConfirm={(reason) => {
          if (act({ type: 'escalateIncident', incidentId: inc.id, reason }, `${inc.id} escalated`)) setAsking(undefined)
        }}
      >
        The incident becomes critical and the airport GM gets a notification.
      </ReasonDialog>
    </div>
  )
}

function Impact({ inc }: { inc: Incident }) {
  const { state } = useDemo()
  const proposals = state.proposals.filter((p) => inc.actions.some((a) => a.linkedId === p.id))
  if (inc.impactRefs.length === 0) return <p className="text-sm text-muted">No record is linked to this incident.</p>
  return (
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
                {i.newStart && <span className="tabular">moves to {wita(i.newStart)} WITA</span>}
                {i.conflict && <Tag tone="danger">{i.conflict}</Tag>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

function ActionRow({ inc, action, onReport }: { inc: Incident; action: ResponseAction; onReport: () => void }) {
  const { state, role } = useDemo()
  const { act } = useAct()
  const open = !action.verified && inc.status !== 'Closed'
  const waits = !!action.linkedId && !action.done
  const crew = crewFor(state, action.owner)
  return (
    <li className="rounded-panel bg-raised p-3 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn('grid size-6 shrink-0 place-items-center rounded-full', action.verified ? 'bg-success text-white' : 'bg-control text-muted')}>
          <Check aria-hidden className="size-3.5" />
        </span>
        <span className="min-w-0 flex-1 basis-48">
          <span className="block font-medium">{action.label}</span>
          <span className="text-xs text-muted">
            {ROLES[action.owner].name}
            {action.linkedId && (
              <>
                , waits on <RecLink id={action.linkedId} />
              </>
            )}
          </span>
          {action.report && (
            <span className="mt-0.5 block text-xs text-body">
              {wita(action.report.at)} {action.report.text}
            </span>
          )}
        </span>
        <Status status={action.verified ? 'Verified' : action.done || action.report ? 'Completed' : 'Pending'} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 sm:pl-9">
        {open && crew.length > 0 ? (
          <Select
            compact
            aria-label={`Person for ${action.label}`}
            value={action.staffId ?? ''}
            onChange={(e) => act({ type: 'assignIncidentAction', incidentId: inc.id, actionId: action.id, staffId: e.target.value }, 'Person changed')}
            options={crew.map((x) => ({ value: x.id, label: `${x.name}${onShift(state, x) ? '' : ' (off shift)'}` }))}
          />
        ) : (
          <span className="text-xs text-muted">{state.staff.find((x) => x.id === action.staffId)?.name ?? ROLES[action.owner].name}</span>
        )}
        {open && !action.linkedId && !action.report && (
          <Button size="sm" onClick={onReport}>
            Report as done
          </Button>
        )}
        {open && (
          <Button size="sm" variant={role === 'duty' ? 'solid' : 'soft'} disabled={waits} title={waits ? `${ROLES[action.owner].name} must act first` : undefined} onClick={() => act({ type: 'verifyAction', incidentId: inc.id, actionId: action.id }, 'Action verified')}>
            Verify
          </Button>
        )}
      </div>
    </li>
  )
}

function Playbook({ inc }: { inc: Incident }) {
  const { act } = useAct()
  const [reporting, setReporting] = useState<ResponseAction>()
  return (
    <>
      <p className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted">
        The owner reports an action as done. The duty manager verifies it. <RoleHint role="duty" />
      </p>
      <ol className="space-y-2">
        {inc.actions.map((a) => (
          <ActionRow key={a.id} inc={inc} action={a} onReport={() => setReporting(a)} />
        ))}
      </ol>
      <ReasonDialog
        open={!!reporting}
        title={reporting?.label ?? ''}
        label="What was done?"
        confirm="Report as done"
        onClose={() => setReporting(undefined)}
        onConfirm={(text) => {
          if (reporting && act({ type: 'reportIncidentAction', incidentId: inc.id, actionId: reporting.id, text }, 'Action reported')) setReporting(undefined)
        }}
      />
    </>
  )
}

function Activity({ inc }: { inc: Incident }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [text, setText] = useState('')
  const events = state.events.filter((e) => inc.alertIds.includes(e.entityId) || inc.impactRefs.includes(e.entityId)).toReversed()
  return (
    <div className="space-y-5">
      {inc.status !== 'Closed' && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (act({ type: 'addIncidentLog', incidentId: inc.id, text }, 'Log entry added')) setText('')
          }}
        >
          <Input aria-label="Log entry" placeholder="What happened, who you called, what you agreed" className="h-10 min-w-0 flex-1 basis-60" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" variant="solid" disabled={!text.trim()}>
            Add log entry
          </Button>
        </form>
      )}
      <ol aria-label="Incident log" className="space-y-1.5 text-sm">
        {inc.chronology.toReversed().map((c, i) => (
          <li key={i} className="flex gap-3">
            <span className="w-12 shrink-0 font-mono text-xs leading-5 text-muted">{wita(c.at)}</span>
            <span className="min-w-0">
              {c.text} <span className="text-xs text-muted">· {actorName(c.actor)}</span>
            </span>
          </li>
        ))}
      </ol>
      {events.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold text-muted">Events on the linked records</p>
          <EventList events={events} />
        </div>
      )}
    </div>
  )
}

export function IncidentDetail({ inc }: { inc: Incident }) {
  const [param, setTab] = useParam('tab')
  const tab: Tab = TABS.find((t) => t.value === param)?.value ?? 'summary'
  return (
    <Card>
      <CardHeader title={inc.title} action={<Status status={inc.status} />} />
      <p className="-mt-2 mb-3 text-xs text-muted">
        <span className="font-mono">{inc.id}</span> · opened {wita(inc.openedAt)} WITA{inc.reportedBy && ` by the ${actorName(inc.reportedBy).toLowerCase()}`} · playbook {PLAYBOOKS[inc.playbookId]?.name}
      </p>
      <div className="no-scrollbar overflow-x-auto">
        <Tabs variant="underline" label="Incident sections" value={tab} onChange={setTab} options={TABS} />
      </div>
      <div className="mt-4">
        {tab === 'summary' && <Summary inc={inc} />}
        {tab === 'impact' && <Impact inc={inc} />}
        {tab === 'playbook' && <Playbook inc={inc} />}
        {tab === 'activity' && <Activity inc={inc} />}
        {tab === 'report' && <IncidentReport inc={inc} closedAt={closedAt(inc)} />}
      </div>
    </Card>
  )
}
