import { useState, type FormEvent } from 'react'
import { FileText, Plus, X } from 'lucide-react'
import { PLAYBOOKS, ROLES } from '@/domain/catalogue'
import type { DemoState, Incident, IncidentReview } from '@/domain/model'
import { diffMin, wita, witaDate } from '@/domain/time'
import { DocumentDialog, Paper } from '../../business/Document'
import { RoleHint } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { areaClass, Input, Select } from '../../ui/Field'
import { EmptyState } from '../../ui/States'

const nameOf = (s: DemoState, id?: string) => s.staff.find((x) => x.id === id)?.name ?? 'Not assigned'

/** Causes, lessons and follow-up actions. A first cause comes from the alert, so nobody starts from an empty page. */
function ReviewForm({ inc, onDone }: { inc: Incident; onDone: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const firstOwner = inc.actions.find((a) => a.staffId)?.staffId ?? state.staff[0]?.id ?? ''
  const [cause, setCause] = useState(inc.review?.cause ?? inc.detail ?? state.alerts.find((a) => inc.alertIds.includes(a.id))?.detail ?? '')
  const [lessons, setLessons] = useState(inc.review?.lessons ?? '')
  const [followUps, setFollowUps] = useState<IncidentReview['followUps']>(inc.review?.followUps ?? [{ text: '', staffId: firstOwner }])
  const change = (index: number, next: Partial<IncidentReview['followUps'][number]>) => setFollowUps(followUps.map((f, i) => (i === index ? { ...f, ...next } : f)))
  function save(e: FormEvent) {
    e.preventDefault()
    if (act({ type: 'saveIncidentReview', incidentId: inc.id, cause, lessons, followUps }, 'Report saved')) onDone()
  }
  return (
    <form className="space-y-4" onSubmit={save}>
      <label className="block text-xs font-medium text-muted">
        Cause
        <textarea rows={3} className={`${areaClass} mt-1.5`} value={cause} onChange={(e) => setCause(e.target.value)} required />
      </label>
      <label className="block text-xs font-medium text-muted">
        Lessons
        <textarea rows={3} className={`${areaClass} mt-1.5`} placeholder="What worked, what took too long, what to change" value={lessons} onChange={(e) => setLessons(e.target.value)} required />
      </label>
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-muted">Follow-up actions</legend>
        <ul className="space-y-2">
          {followUps.map((f, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <Input aria-label={`Follow-up action ${i + 1}`} placeholder="What to change" className="h-10 min-w-0 flex-1 basis-52" value={f.text} onChange={(e) => change(i, { text: e.target.value })} />
              <Select aria-label={`Person for follow-up ${i + 1}`} className="max-w-48" value={f.staffId} onChange={(e) => change(i, { staffId: e.target.value })} options={state.staff.map((x) => ({ value: x.id, label: x.name }))} />
              <Button size="icon-sm" variant="ghost" aria-label={`Remove follow-up ${i + 1}`} onClick={() => setFollowUps(followUps.filter((_, n) => n !== i))}>
                <X aria-hidden className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
        <Button size="sm" className="mt-2" onClick={() => setFollowUps([...followUps, { text: '', staffId: firstOwner }])}>
          <Plus aria-hidden className="size-3.5" /> Add an action
        </Button>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="accent">
          Save report
        </Button>
        <RoleHint role="duty" />
      </div>
    </form>
  )
}

function ReportPaper({ inc, review, closedAt }: { inc: Incident; review: IncidentReview; closedAt?: string }) {
  const { state } = useDemo()
  const part = (title: string) => <h3 className="mb-1.5 text-sm font-bold">{title}</h3>
  return (
    <Paper
      kind="Incident report"
      number={inc.id}
      facts={[
        { label: 'Incident', value: inc.title },
        { label: 'Severity', value: inc.severity },
        { label: 'Date', value: witaDate(inc.openedAt) },
        { label: 'Opened', value: `${wita(inc.openedAt)} WITA` },
        { label: 'Closed', value: closedAt ? `${wita(closedAt)} WITA, after ${diffMin(closedAt, inc.openedAt)} minutes` : 'Not closed yet' },
        { label: 'Playbook', value: PLAYBOOKS[inc.playbookId]?.name },
        { label: 'Coordinated by', value: ROLES[inc.ownerRole].person },
      ]}
      note={`Saved at ${wita(review.at)} WITA.`}
    >
      <section>
        {part('Timeline')}
        <ol className="space-y-1 text-sm">
          {inc.chronology.map((c, i) => (
            <li key={i} className="flex gap-3">
              <span className="w-12 shrink-0 font-mono text-xs leading-5">{wita(c.at)}</span>
              <span>{c.text}</span>
            </li>
          ))}
        </ol>
      </section>
      <section>
        {part('Cause')}
        <p className="text-sm whitespace-pre-line">{review.cause}</p>
      </section>
      <section>
        {part('Response')}
        <ul className="space-y-1 text-sm">
          {inc.actions.map((a) => (
            <li key={a.id} className="flex justify-between gap-4">
              <span>{a.label}</span>
              <span className="text-right">{nameOf(state, a.staffId)}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        {part('Lessons')}
        <p className="text-sm whitespace-pre-line">{review.lessons}</p>
      </section>
      <section>
        {part('Follow-up actions')}
        {review.followUps.length === 0 ? (
          <p className="text-sm">None.</p>
        ) : (
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {review.followUps.map((f, i) => (
              <li key={i}>
                {f.text}. <span className="font-medium">{nameOf(state, f.staffId)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </Paper>
  )
}

export function IncidentReport({ inc, closedAt }: { inc: Incident; closedAt?: string }) {
  const { state } = useDemo()
  const [editing, setEditing] = useState(false)
  const [printing, setPrinting] = useState(false)
  const { review } = inc
  if (inc.status !== 'Closed' && inc.status !== 'Resolved')
    return <EmptyState title="The report comes after the response">Verify every action on the Playbook tab. Then write the cause, the lessons and the follow-up here.</EmptyState>
  if (!review || editing) return <ReviewForm inc={inc} onDone={() => setEditing(false)} />
  return (
    <div className="space-y-4 text-sm">
      {([['Cause', review.cause], ['Lessons', review.lessons]] as const).map(([title, text]) => (
        <div key={title} className="rounded-panel bg-raised p-3">
          <p className="text-xs font-semibold text-muted">{title}</p>
          <p className="mt-1 whitespace-pre-line">{text}</p>
        </div>
      ))}
      <div className="rounded-panel bg-raised p-3">
        <p className="text-xs font-semibold text-muted">Follow-up actions</p>
        {review.followUps.length === 0 ? (
          <p className="mt-1">None.</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {review.followUps.map((f, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-x-4">
                <span>{f.text}</span>
                <span className="text-muted">{nameOf(state, f.staffId)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="solid" onClick={() => setPrinting(true)}>
          <FileText aria-hidden className="size-4" /> Open the printed report
        </Button>
        <Button onClick={() => setEditing(true)}>Edit</Button>
      </div>
      {printing && (
        <DocumentDialog title={`Report for ${inc.id}`} onClose={() => setPrinting(false)}>
          <ReportPaper inc={inc} review={review} closedAt={closedAt} />
        </DocumentDialog>
      )}
    </div>
  )
}
