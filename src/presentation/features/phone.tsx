import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Button } from '../ui/Button'
import { POP, type Pop } from '../ui/pop'

/** Phone screen: optional coloured band, condensed display title ending in the period, content above the tab bar. */
export function Screen({ title, kicker, band, back, actions, children }: { title: string; kicker?: ReactNode; band?: Pop; back?: string; actions?: ReactNode; children: ReactNode }) {
  const navigate = useNavigate()
  const onBand = band === 'red' || band === 'ink'
  return (
    <div className="pb-32">
      <header className={cn('px-5 pt-[max(env(safe-area-inset-top),1.5rem)] pb-5', band && cn(POP[band], 'rounded-b-[32px]'))}>
        <div className="flex items-center justify-between gap-2">
          {back ? (
            <Button variant={onBand ? 'onPop' : band ? 'ink' : 'card'} size="icon" aria-label="Back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(back))}>
              <ArrowLeft aria-hidden className="size-5" />
            </Button>
          ) : (
            <span />
          )}
          {actions}
        </div>
        {kicker && <p className={cn('mt-4 text-xs font-semibold tracking-wide uppercase', band ? 'opacity-75' : 'text-muted')}>{kicker}</p>}
        <h1 className={cn('font-display text-[40px] leading-[0.9] font-bold tracking-tight uppercase', kicker ? 'mt-1' : 'mt-4')}>
          {title}
          <span className={band === 'red' ? 'text-white' : band === 'blue' ? 'text-ink' : 'text-accent'}>.</span>
        </h1>
      </header>
      <div className="mt-4 space-y-4 px-5">{children}</div>
    </div>
  )
}

export function PhoneCard({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('rounded-[22px] bg-card p-4 shadow-card', className)}>{children}</section>
}
