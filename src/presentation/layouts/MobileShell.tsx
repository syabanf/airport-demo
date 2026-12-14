import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { ArrowLeft, type LucideIcon } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import type { RoleId } from '@/domain/model'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { useDemo, useStore } from '../hooks/demo'
import { useFlow } from '../hooks/useFlow'
import { Button } from '../ui/Button'
import { ThemeToggle } from '../ui/ThemeToggle'
import { RoleSwitcher } from './RoleSwitcher'

export interface PhoneTab {
  to: string
  label: string
  icon: LucideIcon
}

function TabBar({ tabs }: { tabs: readonly PhoneTab[] }) {
  return (
    <nav
      aria-label="App"
      className="absolute inset-x-5 bottom-[max(env(safe-area-inset-bottom),1.25rem)] z-30 flex h-16 items-center justify-between rounded-[22px] bg-ink/95 px-3 text-on-ink shadow-float ring-1 ring-white/5 backdrop-blur-md"
    >
      {tabs.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) => cn('flex h-11 min-w-11 flex-col items-center justify-center rounded-2xl px-2 transition-colors', isActive ? 'bg-accent-strong text-white shadow-glow' : 'text-on-ink-muted hover:text-white')}
        >
          <Icon aria-hidden className="size-5" />
          <span className="sr-only">{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

/** Inside the frame when the current demo role does not own this app. */
function WrongRole({ roles, app }: { roles: readonly RoleId[]; app: string }) {
  const { role } = useDemo()
  const store = useStore()
  const first = roles[0] as RoleId
  return (
    <div className="flex h-full flex-col justify-center px-6 text-center">
      <p className="font-display text-[34px] leading-[0.9] font-bold uppercase">
        {app}
        <span className="text-accent">.</span>
      </p>
      <p className="mt-3 text-sm text-muted">You are acting as {ROLES[role].name}. This app opens for {roles.map((r) => ROLES[r].name).join(' or ')} only.</p>
      <Button variant="accent" className="mx-auto mt-5" onClick={() => store.setRole(first)}>
        Act as {ROLES[first].name}
      </Button>
    </div>
  )
}

/**
 * Phone shell for the passenger portal and the staff app. Full screen on phones; a 390 px device frame
 * with a screen index beside it from `lg` up. `more` lists screens that the app opens from its home tiles, not the bar.
 */
export function MobileShell({ title, intro, tabs, more = [], roles }: { title: string; intro: string; tabs: readonly PhoneTab[]; more?: readonly PhoneTab[]; roles: readonly RoleId[] }) {
  const { pathname } = useLocation()
  const { role, state } = useDemo()
  const { guided } = useFlow()
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
  }, [pathname])
  const allowed = roles.includes(role)

  return (
    <div className="h-full overflow-y-auto bg-void md:flex md:justify-center md:gap-16 md:p-8">
      <aside className={cn('my-auto hidden w-72 shrink-0', !guided && 'lg:block')}>
        <div className="mb-6 flex items-center justify-between gap-2">
          <RoleSwitcher go={false} />
          <ThemeToggle />
        </div>
        <p className="font-display text-5xl leading-[0.9] font-bold uppercase">
          {title}
          <span className="text-accent">.</span>
        </p>
        <p className="mt-3 text-sm text-muted">{intro}</p>
        <p className="mt-2 text-xs font-semibold tracking-wide text-info-text uppercase">Simulated · {wita(state.clock)} WITA</p>
        <ul className="mt-6 space-y-1">
          {[...tabs, ...more].map((s) => (
            <li key={s.to}>
              <NavLink
                to={s.to}
                end
                className={({ isActive }) => cn('flex items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors', isActive ? 'bg-invert font-medium text-on-invert' : 'text-body hover:bg-card')}
              >
                {s.label}
                <s.icon aria-hidden className="size-4 opacity-70" />
              </NavLink>
            </li>
          ))}
        </ul>
        <Link to="/overview" className="mt-6 inline-flex items-center gap-2 text-sm text-muted hover:text-fg">
          <ArrowLeft aria-hidden className="size-4" /> Back to the console
        </Link>
      </aside>
      <div className="relative h-full w-full transform-gpu overflow-hidden bg-canvas md:my-auto md:h-[844px] md:w-[390px] md:shrink-0 md:rounded-phone md:border-[10px] md:border-ink md:shadow-float md:ring-1 md:ring-line-strong">
        <div ref={scroller} className="no-scrollbar h-full overflow-y-auto overscroll-contain">
          {allowed ? <Outlet /> : <WrongRole roles={roles} app={title} />}
        </div>
        {allowed && <TabBar tabs={tabs} />}
      </div>
    </div>
  )
}
