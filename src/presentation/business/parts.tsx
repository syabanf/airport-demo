import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, Check, FlaskConical, Info, Sparkles, X } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import type { DomainEvent, Recommendation, RoleId } from '@/domain/model'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { useAct, useDemo } from '../hooks/demo'
import { hrefFor, statusLabel, toneOf } from '../links'
import { StatusPill, Tag, type Tone } from '../ui/Badge'
import { Button } from '../ui/Button'
import { buttonStyles } from '../ui/buttonStyles'
import { areaClass } from '../ui/Field'

export function Status({ status, className }: { status: string; className?: string }) {
  return (
    <StatusPill tone={toneOf(status)} className={className}>
      {statusLabel(status)}
    </StatusPill>
  )
}

/** A record id that opens its record. */
export function RecLink({ id, className, children }: { id: string; className?: string; children?: ReactNode }) {
  const { state } = useDemo()
  return (
    <Link to={hrefFor(id, state)} className={cn('font-mono text-xs font-medium text-accent-text hover:underline', className)}>
      {children ?? id}
    </Link>
  )
}

/**
 * Says which role an action belongs to when the viewer is acting as someone else. The button next to it
 * stays enabled: pressing it explains the refusal and offers to switch role and retry.
 */
export function RoleHint({ role }: { role: RoleId }) {
  const { role: current } = useDemo()
  if (current === role) return null
  return <span className="inline-flex h-6 items-center rounded-full bg-warning-soft px-2 text-[11px] font-semibold text-warning">Needs {ROLES[role].name}</span>
}

export function SimTag({ children = 'Simulated' }: { children?: ReactNode }) {
  return (
    <Tag tone="info" className="gap-1 uppercase">
      <FlaskConical aria-hidden className="size-3" />
      {children}
    </Tag>
  )
}

/** One sentence that says what the page is for, the data basis, and at most one primary action. */
export function PageIntro({ children, action, simulated = true }: { children: ReactNode; action?: ReactNode; simulated?: boolean }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <p className="flex max-w-2xl flex-wrap items-center gap-2 text-sm text-body">
        {children}
        {simulated && <SimTag />}
      </p>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  )
}

/** A KPI tile that opens the records behind it. `basis` explains the formula on hover and to screen readers. */
export function Kpi({ label, value, sub, basis, to, tone }: { label: string; value: ReactNode; sub?: ReactNode; basis: string; to: string; tone?: Tone }) {
  return (
    <Link
      to={to}
      data-motion="rise"
      title={basis}
      className="group block min-w-0 rounded-card border border-line bg-card p-4 shadow-card transition-transform hover:-translate-y-1"
    >
      <span className="flex items-center justify-between gap-2 text-xs font-medium text-muted">
        <span className="flex items-center gap-1.5">
          {tone && <span aria-hidden className={cn('size-2 rounded-full', tone === 'danger' ? 'bg-danger' : tone === 'warning' ? 'bg-warning' : tone === 'success' ? 'bg-success' : 'bg-accent')} />}
          {label}
        </span>
        <ArrowUpRight aria-hidden className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
      </span>
      <span className="mt-2 block text-[22px] leading-tight font-medium tracking-tight [overflow-wrap:anywhere] tabular sm:text-[28px] sm:leading-none">{value}</span>
      {sub && <span className="mt-1.5 block truncate text-xs text-muted">{sub}</span>}
      <span className="sr-only">. {basis}</span>
    </Link>
  )
}

export function KpiRow({ children }: { children: ReactNode }) {
  return <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
}

/** Event timeline: WITA time, actor, what happened, linked record. */
export function EventList({ events, empty = 'Nothing has happened yet.' }: { events: readonly DomainEvent[]; empty?: string }) {
  if (events.length === 0) return <p className="text-sm text-muted">{empty}</p>
  return (
    <ol className="space-y-2">
      {events.map((e) => (
        <li key={e.id} className="flex gap-3 rounded-panel bg-raised px-3 py-2.5 text-sm">
          <span className="w-12 shrink-0 font-mono text-xs text-muted tabular">{wita(e.occurredAt)}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-fg">{e.summary}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>{e.type}</span>
              <span>· {e.actor}</span>
              {e.entityId !== 'CLOCK' && <RecLink id={e.entityId} />}
            </span>
          </span>
        </li>
      ))}
    </ol>
  )
}

interface ReasonDialogProps {
  open: boolean
  title: string
  label: string
  confirm: string
  initial?: string
  children?: ReactNode
  onConfirm: (reason: string) => void
  onClose: () => void
}

/** Modal that asks for a reason before a decision: reject, close, hold. Mounts fresh each time it opens. */
export function ReasonDialog(props: ReasonDialogProps) {
  return props.open ? <ReasonForm {...props} /> : null
}

function ReasonForm({ title, label, confirm, initial = '', children, onConfirm, onClose }: ReasonDialogProps) {
  const [reason, setReason] = useState(initial)
  const field = useRef<HTMLTextAreaElement>(null)
  const close = useRef(onClose)
  const id = useId()
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    field.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current()
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      back?.focus()
    }
  }, [])
  return (
    <div role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} className="fixed inset-0 z-[1000] grid place-items-center p-4">
      <button type="button" aria-label="Cancel" className="absolute inset-0 animate-fade bg-ink/40" onClick={onClose} />
      <form
        className="relative w-full max-w-md animate-rise rounded-card border border-line bg-card p-6 shadow-float"
        onSubmit={(e) => {
          e.preventDefault()
          onConfirm(reason)
        }}
      >
        <h2 id={`${id}-t`} className="text-lg font-semibold">
          {title}
        </h2>
        {children && <div className="mt-2 text-sm text-body">{children}</div>}
        <label htmlFor={`${id}-r`} className="mt-4 block text-xs font-medium text-muted">
          {label}
        </label>
        <textarea ref={field} id={`${id}-r`} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={cn(areaClass, 'mt-1.5')} />
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="soft" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="accent" disabled={!reason.trim()}>
            {confirm}
          </Button>
        </div>
      </form>
    </div>
  )
}

/** AI or rule recommendation: what, why, evidence, limits, impact, and a human decision. */
export function RecommendationCard({ rec, accept }: { rec: Recommendation; accept?: ReactNode }) {
  const { act } = useAct()
  const [rejecting, setRejecting] = useState(false)
  return (
    <div className="rounded-panel border border-line-strong bg-raised p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-info-soft text-info-text">
          <Sparkles aria-hidden className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            {rec.title}
            <Status status={rec.state} />
          </p>
          <p className="mt-1 text-sm text-body">{rec.why}</p>
        </div>
      </div>
      <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
        <div>
          <dt className="font-semibold text-muted">Evidence</dt>
          <dd className="mt-0.5 text-body">{rec.evidence.join(' · ')}</dd>
        </div>
        <div>
          <dt className="font-semibold text-muted">Impact</dt>
          <dd className="mt-0.5 text-body">{rec.impact}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="flex items-center gap-1 font-semibold text-muted">
            <Info aria-hidden className="size-3" /> Limitations
          </dt>
          <dd className="mt-0.5 text-body">{rec.limitations}</dd>
        </div>
      </dl>
      {rec.state === 'Pending' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {accept ?? (
            <Button size="sm" variant="solid" onClick={() => act({ type: 'acceptRecommendation', recommendationId: rec.id }, 'Proposal accepted')}>
              <Check aria-hidden className="size-3.5" /> Accept proposal
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setRejecting(true)}>
            <X aria-hidden className="size-3.5" /> Reject
          </Button>
        </div>
      )}
      {rec.reason && <p className="mt-2 text-xs text-muted">Reason: {rec.reason}</p>}
      <ReasonDialog
        open={rejecting}
        title={`Reject: ${rec.title}`}
        label="Why reject it?"
        confirm="Reject"
        onClose={() => setRejecting(false)}
        onConfirm={(reason) => {
          if (act({ type: 'rejectRecommendation', recommendationId: rec.id, reason }, 'Recommendation rejected')) setRejecting(false)
        }}
      />
    </div>
  )
}

/** A table that scrolls inside its card on narrow screens, never the page. `compact` is for a table in a half-width card. */
export function TableWrap({ children, label, compact }: { children: ReactNode; label: string; compact?: boolean }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="relative -mx-5 overflow-x-auto px-5 outline-none">
      <table className={cn('w-full text-left text-sm', compact ? 'min-w-[440px]' : 'min-w-[640px]')}>{children}</table>
    </div>
  )
}
export const th = 'border-b border-line pr-3 pb-2 text-xs whitespace-nowrap font-medium text-muted'
export const td = 'border-b border-line py-2.5 pr-3 align-middle'

export function LinkButton({ to, children, variant = 'soft', size = 'sm' }: { to: string; children: ReactNode; variant?: 'soft' | 'solid' | 'accent' | 'ghost' | 'card'; size?: 'sm' | 'md' }) {
  return (
    <Link to={to} className={buttonStyles({ variant, size })}>
      {children}
    </Link>
  )
}
