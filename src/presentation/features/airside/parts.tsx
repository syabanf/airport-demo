import { useState, type ReactNode } from 'react'
import { Sparkles } from 'lucide-react'
import { airsideOfficers, LATE_AFTER, milestones, type Stay } from '@/domain/airsideRules'
import { at, diffMin, wita } from '@/domain/time'
import { useDemo } from '../../hooks/demo'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Input, Select } from '../../ui/Field'
import { Modal } from '../../ui/Modal'

/** A label above its control. */
export function Labeled({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block text-xs font-medium text-muted ${className ?? ''}`}>
      {label}
      <span className="mt-1.5 block">{children}</span>
    </label>
  )
}

export function Facts({ rows }: { rows: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="grid grid-cols-2 gap-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0 rounded-panel bg-raised px-3 py-2">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="mt-0.5 font-medium [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** What the AI proposes, how sure it is, and the buttons of the person who decides. */
export function Proposal({ title, confidence, limits, children, actions }: { title: string; confidence: number; limits: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="rounded-panel border border-line-strong bg-raised p-4">
      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        <Sparkles aria-hidden className="size-4 shrink-0 text-info-text" />
        {title}
        <span className="ml-auto text-xs font-medium text-muted tabular">Confidence {Math.round(confidence * 100)}%</span>
      </p>
      <div className="mt-1.5 text-sm text-body">{children}</div>
      <p className="mt-2 text-xs text-muted">{limits}</p>
      {actions && <div className="mt-3 flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

interface TimeDialogProps {
  title: string
  kicker?: string
  label: string
  /** ISO time the field starts with. */
  initial: string
  confirm: string
  /** Leave out when the step needs no reason. */
  reasonLabel?: string
  earliest?: string
  children?: ReactNode
  /** Returns true when the command ran, which closes the dialog. */
  onSubmit: (time: string, reason: string) => boolean
  onClose: () => void
}
/** Asks for a time of the demo day, with a reason where the record needs one. */
export function TimeDialog({ title, kicker, label, initial, confirm, reasonLabel, earliest, children, onSubmit, onClose }: TimeDialogProps) {
  const [time, setTime] = useState(wita(initial))
  const [reason, setReason] = useState('')
  return (
    <Modal title={title} kicker={kicker} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (onSubmit(at(time), reason)) onClose()
        }}
      >
        {children && <div className="text-sm text-body">{children}</div>}
        <Labeled label={label}>
          <Input type="time" required min={earliest && wita(earliest)} value={time} onChange={(e) => setTime(e.target.value)} />
        </Labeled>
        {reasonLabel && (
          <Labeled label={reasonLabel}>
            <Input value={reason} maxLength={120} required onChange={(e) => setReason(e.target.value)} />
          </Labeled>
        )}
        <Button type="submit" variant="accent" className="w-full" disabled={!time || (!!reasonLabel && !reason.trim())}>
          {confirm}
        </Button>
      </form>
    </Modal>
  )
}

export function OfficerSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { state } = useDemo()
  return <Select aria-label="Officer" className="w-full" value={value} options={airsideOfficers(state).map((x) => ({ value: x.id, label: x.name }))} onChange={(e) => onChange(e.target.value)} />
}

export const stayName = (x: Stay) => [x.arrival?.displayNo, x.departure?.displayNo].filter(Boolean).join(' → ')

/** Target beside actual time for each milestone of one aircraft. */
export function MilestoneList({ stay }: { stay: Stay }) {
  const { state } = useDemo()
  return (
    <ul className="space-y-1.5 text-sm">
      {milestones(state, stay).map((m) => {
        const diff = m.actualAt ? diffMin(m.actualAt, m.targetAt) : undefined
        return (
          <li key={m.target} className="grid grid-cols-[minmax(0,1fr)_3rem_3rem_4rem] sm:grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_4rem] items-center gap-2 rounded-panel bg-raised px-3 py-2 tabular">
            <span className="leading-tight">{m.label}</span>
            <span>
              <span className="block text-[11px] text-muted">{m.target}</span>
              {wita(m.targetAt)}
            </span>
            <span>
              <span className="block text-[11px] text-muted">{m.actual}</span>
              {m.actualAt ? wita(m.actualAt) : '–'}
            </span>
            <span className="justify-self-end">{diff === undefined ? <span className="text-xs text-muted">Waiting</span> : <Tag tone={diff > LATE_AFTER ? 'warning' : 'success'}>{diff > 0 ? `+${diff}` : diff} min</Tag>}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** Select options whose label is the value itself. */
export const plainOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))
