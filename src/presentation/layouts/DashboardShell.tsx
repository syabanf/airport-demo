import { useEffect, useRef, useState, type Ref } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { currentStep } from '@/domain/scenario'
import { Bell, BookOpenCheck, Clock, FlaskConical, Menu, Smartphone } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import { wita, witaDate } from '@/domain/time'
import { cn } from '@/lib/cn'
import { useAct, useDemo, useStore } from '../hooks/demo'
import { usePreference } from '../hooks/usePreference'
import { Dot } from '../ui/Badge'
import { Button } from '../ui/Button'
import { buttonStyles } from '../ui/buttonStyles'
import { Entrance } from '../ui/Motion'
import { menuItem, Popover } from '../ui/Popover'
import { CommandPalette } from './CommandPalette'
import { DemoGuide } from './DemoGuide'
import { GuidedBar } from './GuidedBar'
import { locate } from './nav'
import { RoleSwitcher } from './RoleSwitcher'
import { Sidebar, SidebarContent } from './Sidebar'
import { Welcome } from './Welcome'

function initialCollapsed() {
  try {
    const saved = localStorage.getItem('wit-sidebar')
    if (saved) return saved === 'collapsed'
  } catch {
    // Storage blocked: fall back to the width rule.
  }
  return window.innerWidth < 1280
}

/** Inbox for the current role: business alerts persist here; toasts only confirm actions. */
function Notifications() {
  const { state, role } = useDemo()
  const { act } = useAct()
  const navigate = useNavigate()
  const mine = state.notifications.filter((n) => n.roles.includes(role)).reverse()
  const unread = mine.filter((n) => !n.read)
  return (
    <Popover
      width="w-80"
      trigger={(props) => (
        <Button {...props} variant="card" size="icon-lg" aria-label={`Notifications, ${unread.length} unread`} className="relative">
          <Bell aria-hidden className="size-5" />
          {unread.length > 0 && <Dot tone="accent" className="absolute top-3 right-3.5 ring-2 ring-card" />}
        </Button>
      )}
    >
      {(close) => (
        <div>
          <p className="px-3 pt-1 pb-2 text-xs font-semibold tracking-wider text-muted uppercase">For {ROLES[role].name}</p>
          {mine.length === 0 && <p className="px-3 pb-2 text-sm text-body">Nothing for this role yet.</p>}
          {mine.slice(0, 5).map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                close()
                if (!n.read) act({ type: 'readNotification', notificationId: n.id }, 'Marked as read')
                navigate(n.to)
              }}
              className={menuItem}
            >
              <Dot tone={n.read ? 'neutral' : 'accent'} />
              <span className="min-w-0 flex-1 truncate">{n.title}</span>
              <span className="font-mono text-xs text-muted">{wita(n.at)}</span>
            </button>
          ))}
          <Link to="/notifications" onClick={close} className={menuItem}>
            See all notifications
          </Link>
        </div>
      )}
    </Popover>
  )
}

function Header({ onMenu, menuRef, onGuide, guideOpen }: { onMenu: () => void; menuRef: Ref<HTMLButtonElement>; onGuide: () => void; guideOpen: boolean }) {
  const { pathname } = useLocation()
  const { state } = useDemo()
  const place = locate(pathname)
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-3 px-4 pt-4 pb-4 md:px-6 lg:px-8 lg:pt-6">
      <Button ref={menuRef} variant="card" size="icon-lg" className="md:hidden" aria-label="Open menu" onClick={onMenu}>
        <Menu aria-hidden className="size-5" />
      </Button>
      <div className="min-w-0 flex-1">
        {place && (
          <nav aria-label="Breadcrumb">
            <ol className="flex items-center gap-1.5 text-xs text-muted">
              <li>
                {place.section.label}
                {place.section.code && <span className="ml-1 font-mono">{place.section.code}</span>}
              </li>
              <li aria-hidden>/</li>
              <li>
                {place.detail ? (
                  <Link to={place.page.to} className="hover:text-fg hover:underline">
                    {place.page.label}
                  </Link>
                ) : (
                  <span aria-current="page">{place.page.label}</span>
                )}
              </li>
              {place.detail && (
                <>
                  <li aria-hidden>/</li>
                  <li aria-current="page">Details</li>
                </>
              )}
            </ol>
          </nav>
        )}
        <h1 className="truncate text-2xl font-bold tracking-tight md:text-[28px]">
          {place?.page.label ?? 'Page not found'}
          <span className="text-accent">.</span>
        </h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span title="Every feed, telemetry sample, payment and AI output in this demo is simulated" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-info-soft px-3 text-xs font-semibold tracking-wide text-info-text uppercase">
          <FlaskConical aria-hidden className="size-3.5" /> Simulated
        </span>
        <Link to="/demo" title="Demo clock. Only Demo Studio moves it." className="hidden h-10 items-center gap-1.5 rounded-full border border-line bg-card px-3 text-xs font-medium text-muted shadow-card hover:text-fg sm:inline-flex">
          <Clock aria-hidden className="size-3.5" />
          <span className="font-semibold text-fg tabular">{wita(state.clock)} WITA</span> · {witaDate(state.clock)}
        </Link>
        <span className="hidden lg:block">
          <Button variant={guideOpen ? 'solid' : 'card'} size="md" aria-pressed={guideOpen} onClick={onGuide}>
            <BookOpenCheck aria-hidden className="size-4" /> Demo guide
          </Button>
        </span>
        <RoleSwitcher />
        <Notifications />
      </div>
    </header>
  )
}

/** Guests and frontline staff have their own phone apps; the back office stays closed to them. */
function PhoneRoleGate() {
  const { role } = useDemo()
  const store = useStore()
  const app = role === 'guest' ? '/guest' : '/staff'
  return (
    <div className="mx-auto mt-10 max-w-md rounded-card border border-line bg-card p-6 text-center shadow-card">
      <Smartphone aria-hidden className="mx-auto size-8 text-muted" />
      <p className="mt-3 text-lg font-semibold">The back office is not open to the {ROLES[role].name} role</p>
      <p className="mt-1 text-sm text-muted">This role works in its own phone app. Operations, cost and finance data stay hidden.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link to={app} className={buttonStyles({ variant: 'accent' })}>
          Open {role === 'guest' ? 'passenger portal' : 'staff mobile'}
        </Link>
        <Button variant="soft" onClick={() => store.setRole('executive')}>
          Act as Executive
        </Button>
      </div>
    </div>
  )
}

export function DashboardShell() {
  const { pathname } = useLocation()
  const { role, migrated } = useDemo()
  const [collapsed, setCollapsed] = useState(initialCollapsed)
  const [drawer, setDrawer] = useState(false)
  const [guide, setGuide] = usePreference('bea-guide-open', false)
  const [guided, setGuided] = usePreference('bea-guided', true)
  const [welcomed, setWelcomed] = usePreference('bea-welcome-seen', false)
  const [palette, setPalette] = useState(false)
  const store = useStore()
  const navigate = useNavigate()
  const main = useRef<HTMLElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const phoneRole = ROLES[role].mobile

  useEffect(() => {
    main.current?.scrollTo({ top: 0 })
  }, [pathname])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((open) => !open)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  function startGuided() {
    setWelcomed(true)
    setGuided(true)
    const step = currentStep(store.get().state)
    if (!step) return
    store.setRole(step.role)
    navigate(step.screen)
  }

  useEffect(() => {
    if (!drawer) return
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setDrawer(false)
      menuButton.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drawer])

  function closeDrawer() {
    setDrawer(false)
    menuButton.current?.focus()
  }

  function toggle() {
    setCollapsed((c) => {
      try {
        localStorage.setItem('wit-sidebar', c ? 'open' : 'collapsed')
      } catch {
        // Storage blocked: the choice lasts for this page only.
      }
      return !c
    })
  }

  return (
    <div className="flex h-dvh bg-canvas">
      <a href="#main" className="sr-only z-50 rounded-full bg-invert px-4 py-2 text-on-invert focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      <Sidebar collapsed={collapsed} onToggle={toggle} onSearch={() => setPalette(true)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenu={() => setDrawer(true)} menuRef={menuButton} onGuide={() => setGuide(!guide)} guideOpen={guide} />
        {guided && !guide && !phoneRole && <GuidedBar onHide={() => setGuided(false)} />}
        {migrated && <p className="mx-4 mb-3 rounded-panel bg-warning-soft px-4 py-2 text-sm text-warning md:mx-6 lg:mx-8">A saved demo from an older version could not be restored, so the demo started from the 09:00 baseline.</p>}
        <main id="main" ref={main} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 outline-none md:px-6 lg:px-8">
          {phoneRole ? (
            <PhoneRoleGate />
          ) : (
            <Entrance key={pathname}>
              <Outlet />
            </Entrance>
          )}
        </main>
      </div>
      <div className={cn('hidden shrink-0', guide && 'lg:flex')}>{guide && <DemoGuide onClose={() => setGuide(false)} />}</div>
      {drawer && (
        <div role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-50 md:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 animate-fade bg-ink/40" onClick={closeDrawer} />
          <div ref={panel} tabIndex={-1} className="absolute inset-y-0 left-0 w-[86%] max-w-xs animate-slide-in bg-card shadow-float outline-none">
            <SidebarContent
              collapsed={false}
              onNavigate={() => setDrawer(false)}
              onClose={closeDrawer}
              onSearch={() => {
                setDrawer(false)
                setPalette(true)
              }}
            />
          </div>
        </div>
      )}
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
      {!welcomed && !phoneRole && (
        <Welcome
          onGuided={startGuided}
          onExplore={() => {
            setWelcomed(true)
            setGuided(false)
          }}
        />
      )}
    </div>
  )
}
