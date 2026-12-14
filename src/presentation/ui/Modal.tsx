import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Button } from './Button'

interface ModalProps {
  title: string
  kicker?: ReactNode
  /** `lg` for documents and two-column forms. */
  size?: 'md' | 'lg'
  footer?: ReactNode
  children: ReactNode
  onClose: () => void
}

/** Centred dialog that scrolls inside itself. Mount it to open it. Escape and the overlay close it; toasts stay on top. */
export function Modal({ title, kicker, size = 'md', footer, children, onClose }: ModalProps) {
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  const titleId = useId()
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current()
      if (e.key !== 'Tab' || !panel.current) return
      const stops = [...panel.current.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)')]
      const edge = e.shiftKey ? stops[0] : stops.at(-1)
      if (document.activeElement !== edge && !(e.shiftKey && document.activeElement === panel.current)) return
      e.preventDefault()
      ;(e.shiftKey ? stops.at(-1) : stops[0])?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      back?.focus()
    }
  }, [])
  return (
    <div className="fixed inset-0 z-[900] grid place-items-end sm:place-items-center sm:p-4">
      <button type="button" tabIndex={-1} aria-label="Close" className="absolute inset-0 animate-fade bg-ink/40" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn('relative flex max-h-[92dvh] w-full animate-rise flex-col rounded-t-card border border-line bg-card shadow-float outline-none sm:rounded-card', size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-md')}
      >
        <header className="flex items-start justify-between gap-3 p-5 pb-3">
          <div className="min-w-0">
            {kicker && <p className="font-mono text-xs text-muted">{kicker}</p>}
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
          </div>
          <Button variant="soft" size="icon-sm" aria-label="Close" onClick={onClose}>
            <X aria-hidden className="size-4" />
          </Button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line p-4">{footer}</footer>}
      </div>
    </div>
  )
}
