import { useState } from 'react'
import { Camera, Check, Clock, PackageMinus } from 'lucide-react'
import { checklistOf, FAILURE_CODES, LABOUR_RATE, partFits } from '@/domain/cmms'
import { whenText } from '@/domain/days'
import type { WorkOrder } from '@/domain/model'
import { diffMin } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { RecLink, SimTag } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { areaClass, Input, Select } from '../../ui/Field'

/** `locked` while the order is not in progress: the sections show the record and take no input. */
interface SectionProps {
  wo: WorkOrder
  locked: boolean
}
const label = 'block text-xs font-medium text-muted'

export function Checklist({ wo, locked }: SectionProps) {
  const { act } = useAct()
  // Closed orders from a rule never had a checklist.
  if (locked && !wo.checklist) return null
  const items = checklistOf(wo)
  return (
    <Card>
      <CardHeader title="Checklist" action={<span className="text-sm text-muted tabular">{items.filter((i) => i.done).length} of {items.length} done</span>} />
      <ul className="space-y-1.5">
        {items.map((item, index) => (
          <li key={item.label}>
            <button type="button" aria-pressed={item.done} disabled={locked} onClick={() => act({ type: 'toggleWoItem', workOrderId: wo.id, index }, item.done ? 'Item opened again' : 'Item done')} className="flex min-h-11 w-full items-center gap-3 rounded-panel bg-raised px-3 py-2 text-left text-sm enabled:cursor-pointer enabled:hover:bg-control">
              <span className={cn('grid size-5 shrink-0 place-items-center rounded-md border', item.done ? 'border-transparent bg-success text-card' : 'border-line-strong bg-card')}>{item.done && <Check aria-hidden className="size-3.5" />}</span>
              <span className={cn(item.done && 'text-muted')}>{item.label}</span>
            </button>
          </li>
        ))}
      </ul>
      {locked && wo.status !== 'Closed' && wo.status !== 'PendingVerification' && <p className="mt-3 text-xs text-muted">Start the work to tick items, take parts and log time.</p>}
    </Card>
  )
}

export function PartsUsed({ wo, locked }: SectionProps) {
  const { state } = useDemo()
  const { act } = useAct()
  const sorted = state.spareParts.toSorted((a, b) => Number(partFits(state, b, wo)) - Number(partFits(state, a, wo)))
  const [partId, setPartId] = useState(sorted[0]?.id ?? '')
  const [qty, setQty] = useState('1')
  const used = wo.parts ?? []
  return (
    <Card>
      <CardHeader title="Parts used" />
      {used.length === 0 ? (
        <p className="text-sm text-muted">No parts taken from the store.</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {used.map((p) => (
            <li key={`${p.partId}-${p.price}`} className="flex items-center justify-between gap-3 rounded-panel bg-raised px-3 py-2">
              <span className="min-w-0">
                {p.qty} × {state.spareParts.find((x) => x.id === p.partId)?.name ?? p.partId} <RecLink id={p.partId} />
              </span>
              <span className="tabular">{idr(p.qty * p.price)}</span>
            </li>
          ))}
        </ul>
      )}
      {!locked && (
        <form
          className="mt-4 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (act({ type: 'useWoPart', workOrderId: wo.id, partId, qty: Number(qty) }, 'Part taken from the store')) setQty('1')
          }}
        >
          <label className={cn(label, 'min-w-0 flex-1 basis-56')}>
            Part
            <Select className="mt-1.5 w-full" value={partId} options={sorted.map((p) => ({ value: p.id, label: `${p.name}, ${p.stock} in stock${partFits(state, p, wo) ? ' (fits)' : ''}` }))} onChange={(e) => setPartId(e.target.value)} />
          </label>
          <label className={cn(label, 'w-20')}>
            Quantity
            <Input type="number" min={1} max={99} className="mt-1.5 h-10" value={qty} onChange={(e) => setQty(e.target.value)} />
          </label>
          <Button type="submit">
            <PackageMinus aria-hidden className="size-4" /> Take part
          </Button>
        </form>
      )}
    </Card>
  )
}

export function Labour({ wo, locked }: SectionProps) {
  const { act } = useAct()
  return (
    <Card>
      <CardHeader title="Labour" action={<span className="text-sm font-medium tabular">{wo.labourMin ?? 0} min</span>} />
      {locked ? (
        <p className="text-sm text-muted">{wo.labourMin ? 'Time logged by the technician.' : 'No time logged.'}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {[15, 30, 60].map((minutes) => (
            <Button key={minutes} size="sm" onClick={() => act({ type: 'logLabour', workOrderId: wo.id, minutes }, `${minutes} minutes logged`)}>
              <Clock aria-hidden className="size-3.5" /> Add {minutes} min
            </Button>
          ))}
        </div>
      )}
      <p className="mt-3 text-xs text-muted">{idr(LABOUR_RATE)} per hour, demo rate.</p>
    </Card>
  )
}

export function Finding({ wo, locked }: SectionProps) {
  const { state } = useDemo()
  const { act } = useAct()
  const [code, setCode] = useState(wo.failureCode ?? 'WEAR')
  const [cause, setCause] = useState(wo.rootCause ?? '')
  const [downtime, setDowntime] = useState(String(wo.downtimeMin ?? Math.max(0, diffMin(state.clock, wo.createdAt))))
  if (locked)
    return (
      <Card>
        <CardHeader title="Finding" />
        {wo.failureCode ? (
          <p className="text-sm">
            <span className="font-medium">{FAILURE_CODES.find((f) => f.value === wo.failureCode)?.label}.</span> {wo.rootCause}
          </p>
        ) : (
          <p className="text-sm text-muted">No failure recorded.</p>
        )}
      </Card>
    )
  return (
    <Card>
      <CardHeader title="Finding" />
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          act({ type: 'setWoFinding', workOrderId: wo.id, failureCode: code, rootCause: cause, downtimeMin: Number(downtime) }, 'Finding saved')
        }}
      >
        <label className={label}>
          Failure code
          <Select className="mt-1.5 w-full" value={code} options={FAILURE_CODES.map((f) => ({ value: f.value, label: `${f.value} · ${f.label}` }))} onChange={(e) => setCode(e.target.value)} />
        </label>
        <label className={label}>
          Root cause
          <textarea rows={2} className={`${areaClass} mt-1.5`} value={cause} onChange={(e) => setCause(e.target.value)} />
        </label>
        <label className={label}>
          Downtime in minutes
          <Input type="number" min={0} className="mt-1.5 h-10" value={downtime} onChange={(e) => setDowntime(e.target.value)} />
        </label>
        <Button type="submit" className="w-full" disabled={!cause.trim()}>
          Save finding
        </Button>
      </form>
    </Card>
  )
}

const SHOTS = ['Before the work', 'Fault found', 'Part replaced', 'After the repair']

/** A stand-in for the photo: a drawn unit with its label and time. */
function Shot({ text, at }: { text: string; at: string }) {
  return (
    <figure className="overflow-hidden rounded-panel border border-line bg-raised">
      <svg viewBox="0 0 160 90" role="img" aria-label={`Simulated photo: ${text}`} className="block w-full">
        <rect width="160" height="90" fill="var(--color-control)" />
        <rect y="66" width="160" height="24" fill="var(--color-hover)" />
        <rect x="46" y="26" width="68" height="46" rx="4" fill="var(--color-card)" stroke="var(--color-line-strong)" />
        <circle cx="66" cy="49" r="11" fill="none" stroke="var(--color-subtle)" strokeWidth="3" />
        <path d="M86 40h20M86 49h20M86 58h12" stroke="var(--color-subtle)" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <figcaption className="px-3 py-2 text-xs">
        <span className="block font-medium">{text}</span>
        <span className="text-muted tabular">{at} WITA</span>
      </figcaption>
    </figure>
  )
}

export function Evidence({ wo, locked }: SectionProps) {
  const { state } = useDemo()
  const { act } = useAct()
  const shots = wo.evidence ?? []
  return (
    <Card>
      <CardHeader title="Evidence" action={<SimTag />} />
      {shots.length === 0 ? (
        <p className="text-sm text-muted">No photos yet.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {shots.map((e, i) => (
            <Shot key={i} text={e.label} at={whenText(e.at, state.clock)} />
          ))}
        </div>
      )}
      {!locked && (
        <div className="mt-4 flex flex-wrap gap-2">
          {SHOTS.map((shot) => (
            <Button key={shot} size="sm" onClick={() => act({ type: 'addWoEvidence', workOrderId: wo.id, label: shot }, 'Photo added')}>
              <Camera aria-hidden className="size-3.5" /> {shot}
            </Button>
          ))}
        </div>
      )}
    </Card>
  )
}
