import { Minus, Plus } from 'lucide-react'
import { Button } from '../../ui/Button'

/** Minus, number, plus. `label` names what is counted for screen readers. */
export function Stepper({ value, max, min = 1, label, onChange }: { value: number; max: number; min?: number; label: string; onChange: (value: number) => void }) {
  return (
    <span role="group" aria-label={label} className="inline-flex shrink-0 items-center gap-1">
      <Button size="icon-sm" aria-label={`Fewer: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus aria-hidden className="size-4" />
      </Button>
      <output className="w-7 text-center text-sm font-semibold tabular">{value}</output>
      <Button size="icon-sm" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus aria-hidden className="size-4" />
      </Button>
    </span>
  )
}
