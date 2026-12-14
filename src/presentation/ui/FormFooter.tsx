import type { ReactNode } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface FormCheck {
  label: string
  done: boolean
}

interface FormFooterProps {
  checks: readonly FormCheck[]
  /** What the count is of, in "3 dari 6 isian wajib terisi". */
  noun?: string
  children: ReactNode
  /** `floating` sits on the canvas under a page editor; `inset` closes a form inside a card or drawer. */
  variant?: 'floating' | 'inset'
  className?: string
}

/**
 * The bottom bar of every input flow: how far the user is, what still blocks saving, and the actions. It stays in view
 * while the form scrolls, so the reason a button is off is always next to it.
 */
export function FormFooter({ checks, noun = 'checks done', children, variant = 'floating', className }: FormFooterProps) {
  const done = checks.filter((c) => c.done).length
  const open = checks.filter((c) => !c.done).map((c) => c.label)
  return (
    <div
      className={cn(
        'sticky z-20 flex flex-wrap items-center gap-x-4 gap-y-3',
        variant === 'floating' ? 'bottom-3 rounded-card border border-line bg-card p-4 shadow-float' : 'bottom-0 border-t border-line bg-card pt-4',
        className,
      )}
    >
      {checks.length > 0 && (
        <div className="min-w-[180px] flex-1" role="status">
          {open.length ? (
            <p className="truncate text-xs text-muted">
              <span className="font-medium text-fg tabular">
                {done} dari {checks.length}
              </span>{' '}
              {noun} · belum: {open.slice(0, 3).join(', ')}
              {open.length > 3 && ` and ${open.length - 3} more`}
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-xs font-medium text-success">
              <CheckCircle2 aria-hidden className="size-3.5" /> Siap disimpan
            </p>
          )}
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-control">
            <div className={cn('h-full rounded-full transition-[width] duration-300', open.length ? 'bg-accent' : 'bg-success')} style={{ width: `${(done / checks.length) * 100}%` }} />
          </div>
        </div>
      )}
      <div className="ml-auto flex flex-wrap justify-end gap-2">{children}</div>
    </div>
  )
}
