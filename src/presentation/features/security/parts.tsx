import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { deviceSilent, onDuty, openJobs } from '@/domain/avsecModel'
import { wita, witaDate } from '@/domain/time'
import { cn } from '@/lib/cn'
import { useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Select } from '../../ui/Field'
import { Modal } from '../../ui/Modal'
import { Dot } from '../../ui/Badge'

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 text-xs font-medium text-muted">
      {label}
      <span className="mt-1.5 block">{children}</span>
    </label>
  )
}

/** A modal with one form. The domain checks the input, so a refusal keeps the form open and the toast says why. */
export function FormModal({ title, kicker, submit, onSubmit, onClose, children }: { title: string; kicker?: string; submit: string; onSubmit: () => boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Modal title={title} kicker={kicker} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (onSubmit()) onClose()
        }}
      >
        {children}
        <Button type="submit" variant="accent" className="w-full">
          {submit}
        </Button>
      </form>
    </Modal>
  )
}

/** Security officers on shift, with the cases each one already has. */
export function useOfficers() {
  const { state } = useDemo()
  return onDuty(state, 'avsec')
    .map((x) => ({ value: x.id, label: x.name, jobs: openJobs(state, x.id) }))
    .toSorted((a, b) => a.jobs - b.jobs)
    .map(({ value, label, jobs }) => ({ value, label: `${label}${jobs ? `, ${jobs} open` : ', free'}` }))
}
export function OfficerField({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const officers = useOfficers()
  if (officers.length === 0) return <p className="rounded-panel bg-warning-soft p-3 text-sm text-warning">No security officer is on shift now. Change a shift on the staff list first.</p>
  return (
    <Field label="Officer on shift">
      <Select className="w-full" options={officers} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

/** One selectable record in a list. */
export function Row({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <li>
      <button type="button" aria-pressed={active} onClick={onClick} className={cn('w-full cursor-pointer rounded-panel border p-3 text-left text-sm transition-colors', active ? 'border-fg bg-raised' : 'border-transparent bg-raised hover:bg-control')}>
        {children}
      </button>
    </li>
  )
}

/** Holds the selected record and brings it into view when the selection changes, which matters on phones. */
export function DetailPane({ id, children }: { id: string; children: ReactNode }) {
  const pane = useRef<HTMLDivElement>(null)
  const shown = useRef(id)
  useEffect(() => {
    if (shown.current === id) return
    shown.current = id
    pane.current?.scrollIntoView({ block: 'nearest' })
  }, [id])
  return (
    <div ref={pane} className="min-w-0 scroll-mt-20 space-y-4">
      {children}
    </div>
  )
}

/** The device behind a screen, with its state and a link to fix it. */
export function DeviceLink({ deviceId }: { deviceId: string }) {
  const { state } = useDemo()
  const device = state.devices.find((d) => d.id === deviceId)
  if (!device) return null
  return (
    <Link to={`/devices/${deviceId}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-body hover:underline">
      <Dot tone={deviceSilent(state, deviceId) ? 'danger' : device.status === 'degraded' ? 'warning' : 'success'} />
      {device.name}
      {deviceSilent(state, deviceId) && <span className="text-danger">{device.status}</span>}
    </Link>
  )
}

export function Facts({ rows }: { rows: ReadonlyArray<readonly [string, ReactNode]> }) {
  return (
    <dl className="grid grid-cols-2 gap-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0 rounded-panel bg-raised p-3">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="mt-0.5 font-medium [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function LogList({ log }: { log: ReadonlyArray<{ at: string; text: string }> }) {
  return (
    <ol className="space-y-1.5 text-sm">
      {log.map((l, i) => (
        <li key={i} className="flex gap-3">
          <span className="w-11 shrink-0 font-mono text-xs leading-5 text-muted tabular">{wita(l.at)}</span>
          <span className="min-w-0 text-body">{l.text}</span>
        </li>
      ))}
    </ol>
  )
}

export const stamp = (iso: string) => `${witaDate(iso)}, ${wita(iso)}`
export const countBy = <K extends string>(keys: readonly K[]) => keys.reduce<Partial<Record<K, number>>>((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), {})
export const asOptions = <T extends string>(values: readonly T[]) => values.map((value) => ({ value, label: value }))
