import { Link } from 'react-router'
import { ArrowRight, CircleCheck, Play, X } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import { currentStep, STEPS, type ScenarioStep } from '@/domain/scenario'
import { cn } from '@/lib/cn'
import { useAct, useDemo } from '../hooks/demo'
import { Button } from '../ui/Button'
import { buttonStyles } from '../ui/buttonStyles'

/** One step card: role, screen, what to do, what the audience should see, and its guided buttons. */
export function StepCard({ step, active }: { step: ScenarioStep; active: boolean }) {
  const { state } = useDemo()
  const { runPlan } = useAct()
  const done = step.done(state)
  return (
    <div className={cn('rounded-panel border p-4', active ? 'border-accent bg-card shadow-card' : 'border-line bg-raised')}>
      <p className="flex items-center gap-2 text-xs font-semibold text-muted">
        {done && step.n > 1 ? <CircleCheck aria-hidden className="size-4 text-success" /> : <span className="grid size-5 place-items-center rounded-full bg-invert text-[11px] text-on-invert">{step.n}</span>}
        Step {step.n} · {step.clock} WITA · {ROLES[step.role].name}
      </p>
      <p className="mt-2 text-sm font-semibold">{step.title}</p>
      {active && (
        <>
          <p className="mt-1 text-sm text-body">{step.does}</p>
          <p className="mt-2 rounded-xl bg-info-soft px-3 py-2 text-xs text-info-text">You should see: {step.outcome}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to={step.screen} className={buttonStyles({ variant: 'soft', size: 'sm' })}>
              Go to screen <ArrowRight aria-hidden className="size-3.5" />
            </Link>
            {step.actions.map((a) => (
              <Button key={a.id} size="sm" variant="solid" onClick={() => runPlan(a.plan(state), a.label)}>
                <Play aria-hidden className="size-3" /> {a.label}
              </Button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/** Side drawer that stays open while the presenter moves between screens. */
export function DemoGuide({ onClose }: { onClose: () => void }) {
  const { state } = useDemo()
  const step = currentStep(state)
  return (
    <aside aria-label="Demo guide" className="flex h-full w-full flex-col border-l border-line bg-card md:w-96">
      <div className="flex h-16 shrink-0 items-center justify-between px-5">
        <p className="text-base font-bold">
          Demo guide<span className="text-accent">.</span>
        </p>
        <Button variant="ghost" size="icon" aria-label="Close demo guide" onClick={onClose}>
          <X aria-hidden className="size-5" />
        </Button>
      </div>
      <div className="px-5 pb-3">
        <div className="flex gap-1" aria-label={`Step ${step?.n ?? 8} of 8`}>
          {STEPS.map((s) => (
            <span key={s.n} className={cn('h-1.5 flex-1 rounded-full', s.done(state) && s.n > 1 ? 'bg-success' : s.n === step?.n ? 'bg-accent' : 'bg-control')} />
          ))}
        </div>
      </div>
      <div className="no-scrollbar min-h-0 flex-1 space-y-2 overflow-y-auto px-5 pb-6">
        {step ? (
          STEPS.map((s) => <StepCard key={s.n} step={s} active={s.n === step.n} />)
        ) : (
          <div className="rounded-panel bg-success-soft p-4 text-sm text-success">
            All eight steps are done. Open <Link to="/demo" className="font-semibold underline">Demo Studio</Link> for the closing summary.
          </div>
        )}
      </div>
    </aside>
  )
}
