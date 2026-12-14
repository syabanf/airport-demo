import { useEffect, useRef } from 'react'
import { Compass, FlaskConical, PlayCircle, UserCog } from 'lucide-react'
import { Button } from '../ui/Button'

/** First visit only: what this demo is, and the two ways to use it. */
export function Welcome({ onGuided, onExplore }: { onGuided: () => void; onExplore: () => void }) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    first.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onExplore()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onExplore])

  const points = [
    { icon: PlayCircle, text: 'One private jet arrival runs through every module: booking, staff and equipment, a delay, an equipment fault, delivery and billing.' },
    { icon: UserCog, text: 'You act as one role at a time. If an action needs someone else, the message offers to switch for you.' },
    { icon: FlaskConical, text: 'Everything is fictional and simulated. Nothing connects to a real airport, payment or device.' },
  ]
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="welcome-title" className="fixed inset-0 z-[1000] grid place-items-center p-4">
      <div className="absolute inset-0 animate-fade bg-ink/40" />
      <div className="relative w-full max-w-lg animate-rise rounded-card border border-line bg-card p-6 shadow-float md:p-8">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">Bali Exclusive Airport · BEA-AIMS</p>
        <h2 id="welcome-title" className="mt-2 text-2xl font-bold tracking-tight">
          Welcome to the airport OS demo<span className="text-accent">.</span>
        </h2>
        <ul className="mt-5 space-y-3">
          {points.map((p) => (
            <li key={p.text} className="flex gap-3 text-sm text-body">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-raised">
                <p.icon aria-hidden className="size-4" />
              </span>
              {p.text}
            </li>
          ))}
        </ul>
        <div className="mt-7 flex flex-wrap gap-2">
          <Button ref={first} variant="accent" onClick={onGuided}>
            <PlayCircle aria-hidden className="size-4" /> Start the guided story
          </Button>
          <Button variant="soft" onClick={onExplore}>
            <Compass aria-hidden className="size-4" /> Explore on my own
          </Button>
        </div>
        <p className="mt-4 text-xs text-muted">Press ⌘K or Ctrl K anytime to jump to a page, a record or a role.</p>
      </div>
    </div>
  )
}
