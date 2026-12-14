import { Link, useLocation } from 'react-router'
import { ArrowRight, CircleCheck, Play, X } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import { currentStep, STEPS } from '@/domain/scenario'
import { cn } from '@/lib/cn'
import { useAct, useDemo, useStore } from '../hooks/demo'
import { Button } from '../ui/Button'
import { buttonStyles } from '../ui/buttonStyles'

/**
 * The next step of the guided story, pinned under the header on every console page:
 * where we are, who acts, what to press, and a way to the right screen as the right role.
 */
export function GuidedBar({ onHide }: { onHide: () => void }) {
  const { state, role } = useDemo()
  const store = useStore()
  const { runPlan } = useAct()
  const { pathname } = useLocation()
  const step = currentStep(state)
  const screenPath = step?.screen.split('?')[0]

  if (!step) {
    return (
      <div className="mx-4 mb-3 flex flex-wrap items-center gap-3 rounded-panel bg-success-soft px-4 py-2.5 text-sm text-success md:mx-6 lg:mx-8">
        <CircleCheck aria-hidden className="size-4" />
        <span className="flex-1 font-medium">The guided story is complete: booking to paid invoice.</span>
        <Link to="/demo" className="font-semibold underline">
          See the closing summary
        </Link>
        <Button variant="ghost" size="icon-sm" aria-label="Hide the guided bar" onClick={onHide}>
          <X aria-hidden className="size-4" />
        </Button>
      </div>
    )
  }

  const onScreen = pathname === screenPath
  return (
    <section aria-label="Guided story" className="mx-4 mb-3 rounded-panel border border-line bg-card px-4 py-3 shadow-card md:mx-6 lg:mx-8">
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:gap-4">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="flex items-center gap-1" aria-hidden>
              {STEPS.map((s) => (
                <span key={s.n} className={cn('h-1.5 w-3 rounded-full', s.n < step.n ? 'bg-success' : s.n === step.n ? 'bg-accent' : 'bg-control')} />
              ))}
            </span>
            <span>
              Step {step.n} of {STEPS.length} · as <span className="font-semibold text-fg">{ROLES[step.role].name}</span>
            </span>
          </p>
          <p className="mt-1 text-sm font-semibold">{step.title}</p>
          <p className="mt-0.5 hidden text-xs text-muted md:block">{step.does}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!onScreen && (
            <Link to={step.screen} onClick={() => role !== step.role && store.setRole(step.role)} className={buttonStyles({ variant: 'soft', size: 'sm' })}>
              Go to screen <ArrowRight aria-hidden className="size-3.5" />
            </Link>
          )}
          {step.actions.map((a) => (
            <Button key={a.id} size="sm" variant="solid" onClick={() => runPlan(a.plan(state), a.label)}>
              <Play aria-hidden className="size-3" /> {a.label}
            </Button>
          ))}
          <Button variant="ghost" size="icon-sm" aria-label="Hide the guided bar" title="Explore freely. Turn it back on in Demo Studio." onClick={onHide}>
            <X aria-hidden className="size-4" />
          </Button>
        </div>
      </div>
    </section>
  )
}
