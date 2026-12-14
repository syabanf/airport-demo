import { Link, NavLink, useLocation } from 'react-router'
import { ArrowRight, Check, ChevronDown, ChevronsLeft, ChevronsRight, ChevronsUpDown, Moon, PlayCircle, Search, X } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import type { DemoState } from '@/domain/model'
import { cn } from '@/lib/cn'
import { useDemo } from '../hooks/demo'
import { useFlow } from '../hooks/useFlow'
import { usePreference } from '../hooks/usePreference'
import { useTheme } from '../hooks/useTheme'
import { Avatar } from '../ui/Avatar'
import { Button } from '../ui/Button'
import { menuItem, Popover } from '../ui/Popover'
import { POP } from '../ui/pop'
import { Switch } from '../ui/Switch'
import { ThemeToggle } from '../ui/ThemeToggle'
import { locate, NAV, type NavItem, type NavSection } from './nav'

interface SidebarProps {
  collapsed: boolean
  onNavigate?: () => void
  onClose?: () => void
  onSearch?: () => void
}

/** Red counts beside the links that have work waiting. */
function counts(s: DemoState): Record<string, number> {
  const fresh = (list: readonly { status: string }[], status = 'New') => list.filter((x) => x.status === status).length
  return {
    '/devices': fresh(s.devices, 'offline'),
    '/airside/slots': fresh(s.slots, 'Requested'),
    '/airside/safety': fresh(s.findings),
    '/passengers/requests': fresh(s.serviceRequests),
    '/passengers/lounge/pos': fresh(s.tickets, 'Ready'),
    '/security': fresh(s.cameraDetections),
    '/security/perimeter': fresh(s.perimeterAlarms),
    '/security/sms': fresh(s.hazards),
    '/assets/requests': fresh(s.requests),
    '/operations/incidents': fresh(s.alerts),
    '/ground': s.proposals.filter((p) => p.status === 'Pending' && p.kind !== 'trip-reschedule').length + s.tasks.filter((t) => t.status === 'Blocked' || t.status === 'Submitted').length,
    '/mobility': s.proposals.filter((p) => p.status === 'Pending' && p.kind === 'trip-reschedule').length,
    '/finance/invoices': s.invoices.filter((i) => i.status === 'PendingApproval').length,
    '/assets/predictive': s.recommendations.filter((r) => r.domain === 'M6' && r.state === 'Pending' && r.targetId.startsWith('AST-GPU')).length,
  }
}

function SideLink({ item, collapsed, count = 0, onNavigate }: { item: NavItem; collapsed: boolean; count?: number; onNavigate?: () => void }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end
      title={collapsed ? item.label : item.fr}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'relative flex h-9 items-center gap-3 rounded-xl text-sm font-medium transition-colors',
          collapsed ? 'justify-center' : 'px-3',
          isActive ? 'bg-accent-soft text-accent-text' : 'text-muted hover:bg-raised hover:text-fg',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <span aria-hidden className="absolute top-2 bottom-2 -left-3 w-1 rounded-r-full bg-accent" />}
          <Icon aria-hidden className="size-[18px] shrink-0" />
          {collapsed ? <span className="sr-only">{item.label}</span> : <span className="flex-1 truncate">{item.label}</span>}
          {count > 0 &&
            (collapsed ? (
              <span aria-hidden className="absolute top-1.5 right-2.5 size-2 rounded-full bg-accent ring-2 ring-card" />
            ) : (
              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent-strong px-1.5 text-[11px] font-semibold text-white tabular">{count}</span>
            ))}
          {count > 0 && <span className="sr-only">, {count} waiting</span>}
        </>
      )}
    </NavLink>
  )
}

/** A labelled group of links. People fold the modules they do not use; the module on screen always stays open. */
function SideSection({ section, divider, collapsed, waiting, onNavigate }: { section: NavSection; divider: boolean; collapsed: boolean; waiting: Record<string, number>; onNavigate?: () => void }) {
  const { pathname } = useLocation()
  const [unfolded, setUnfolded] = usePreference(`bea-nav-${section.label}`, true)
  const open = collapsed || unfolded || locate(pathname)?.section === section
  const hidden = open ? 0 : section.items.reduce((n, item) => n + (waiting[item.to] ?? 0), 0)
  return (
    <div>
      {collapsed ? (
        divider && <hr className="mx-2 mb-3 border-line" />
      ) : (
        <button type="button" aria-expanded={open} onClick={() => setUnfolded(!unfolded)} className="flex w-full cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1 text-left text-[11px] font-semibold tracking-wider text-muted uppercase hover:text-fg">
          <span className="flex-1">{section.label}</span>
          {hidden > 0 && <span className="grid h-4 min-w-4 place-items-center rounded-full bg-accent-strong px-1 text-[10px] text-white tabular">{hidden}</span>}
          {section.code && <span className="font-mono text-[10px] tracking-normal">{section.code}</span>}
          <ChevronDown aria-hidden className={cn('size-3.5 transition-transform', !open && '-rotate-90')} />
        </button>
      )}
      {open && (
        <ul className="space-y-0.5">
          {section.items.map((item) => (
            <li key={item.to}>
              <SideLink item={item} collapsed={collapsed} count={waiting[item.to] ?? 0} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function WorkspaceSwitcher({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const tile = <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl text-sm font-bold', POP.red)}>B</span>
  const go = (close: () => void) => () => {
    close()
    onNavigate?.()
  }
  return (
    <Popover
      align="left"
      trigger={(props) => (
        <button
          {...props}
          type="button"
          aria-label="Switch workspace"
          className={cn('flex w-full cursor-pointer items-center gap-3 rounded-2xl text-left transition-colors hover:bg-control', collapsed ? 'justify-center p-1.5' : 'border border-line bg-raised p-2')}
        >
          {tile}
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-sm font-semibold">Bali Exclusive Airport</span>
                <span className="block truncate text-xs text-muted">Airport OS console</span>
              </span>
              <ChevronsUpDown aria-hidden className="size-4 text-muted" />
            </>
          )}
        </button>
      )}
    >
      {(close) => (
        <div>
          <p className="px-3 pt-1 pb-2 text-[11px] font-semibold tracking-wider text-subtle uppercase">Workspaces</p>
          <Link to="/overview" onClick={go(close)} className={menuItem}>
            <span className="flex-1">Airport OS console</span>
            <Check aria-hidden className="size-4 text-accent-text" />
          </Link>
          <Link to="/guest" onClick={go(close)} className={menuItem}>
            Passenger portal (phone)
          </Link>
          <Link to="/staff" onClick={go(close)} className={menuItem}>
            Staff mobile (phone)
          </Link>
        </div>
      )}
    </Popover>
  )
}

/** Opens the command palette; the shortcut is shown so people learn it. */
function SearchButton({ collapsed, onSearch }: { collapsed: boolean; onSearch?: () => void }) {
  if (collapsed) {
    return (
      <div className="flex justify-center">
        <Button variant="ghost" size="icon" aria-label="Search pages, records and roles" title="Search (⌘K)" onClick={onSearch}>
          <Search aria-hidden className="size-[18px]" />
        </Button>
      </div>
    )
  }
  return (
    <button
      type="button"
      onClick={onSearch}
      className="flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-full border border-line-strong bg-raised px-4 text-left text-sm text-subtle transition-colors hover:text-fg"
    >
      <Search aria-hidden className="size-4" />
      <span className="flex-1">Search</span>
      <kbd className="rounded-md border border-line-strong px-1.5 font-sans text-[11px] text-muted">⌘K</kbd>
    </button>
  )
}

function ThemeRow({ collapsed }: { collapsed: boolean }) {
  const [theme, setTheme] = useTheme()
  if (collapsed) {
    return (
      <div className="flex justify-center">
        <ThemeToggle variant="ghost" size="icon" />
      </div>
    )
  }
  return (
    <div className="flex h-9 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted">
      <Moon aria-hidden className="size-[18px]" />
      <span className="flex-1">Dark theme</span>
      <Switch label="Dark theme" checked={theme === 'dark'} onChange={(on) => setTheme(on ? 'dark' : 'light')} />
    </div>
  )
}

export function SidebarContent({ collapsed, onNavigate, onClose, onSearch }: SidebarProps) {
  const { state, role } = useDemo()
  const { enter } = useFlow()
  const waiting = counts(state)
  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-16 shrink-0 items-center gap-2.5', collapsed ? 'justify-center' : 'px-5')}>
        <Link to="/overview" onClick={onNavigate} aria-label="BEA-AIMS, overview" className="flex items-center gap-2.5">
          <img src="/favicon.svg" alt="" className="size-7" />
          {!collapsed && (
            <span className="text-base font-bold tracking-tight">
              BEA-AIMS<span className="text-accent">.</span>
            </span>
          )}
        </Link>
        {onClose && (
          <Button variant="ghost" size="icon" aria-label="Close menu" className="ml-auto" onClick={onClose}>
            <X aria-hidden className="size-5" />
          </Button>
        )}
      </div>

      <div className="space-y-3 px-3">
        <WorkspaceSwitcher collapsed={collapsed} onNavigate={onNavigate} />
        <SearchButton collapsed={collapsed} onSearch={onSearch} />
      </div>

      <nav aria-label="Main" className="no-scrollbar mt-4 min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-4">
        {NAV.map((section, i) => (
          <SideSection key={section.label} section={section} divider={i > 0} collapsed={collapsed} waiting={waiting} onNavigate={onNavigate} />
        ))}
        {!collapsed && (
          <div className={cn('rounded-2xl p-4', POP.blue)}>
            <PlayCircle aria-hidden className="size-5" />
            <p className="mt-3 text-sm font-semibold">Private jet arrival, end to end</p>
            <p className="mt-0.5 text-xs opacity-70">Eight modules, one button, from first warning to paid bill.</p>
            <Button
              variant="ink"
              size="sm"
              className="mt-3"
              onClick={() => {
                onNavigate?.()
                enter()
              }}
            >
              Open the guided flow <ArrowRight aria-hidden className="size-3.5" />
            </Button>
          </div>
        )}
      </nav>

      <div className="shrink-0 space-y-1 border-t border-line px-3 pt-3 pb-4">
        <ThemeRow collapsed={collapsed} />
        <div className={cn('mt-2 flex items-center gap-3 pt-1', collapsed && 'justify-center')}>
          <Avatar name={ROLES[role].person} />
          {!collapsed && (
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-semibold">{ROLES[role].name}</p>
              <p className="truncate text-xs text-muted">{ROLES[role].person} · demo role</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function Sidebar({ collapsed, onToggle, onSearch }: { collapsed: boolean; onToggle: () => void; onSearch: () => void }) {
  return (
    <aside className={cn('relative hidden shrink-0 border-r border-line bg-card transition-[width] duration-200 md:block', collapsed ? 'w-[72px]' : 'w-60')}>
      <SidebarContent collapsed={collapsed} onSearch={onSearch} />
      <button
        type="button"
        onClick={onToggle}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!collapsed}
        className="absolute top-[76px] -right-3.5 z-10 grid size-7 cursor-pointer place-items-center rounded-full border border-line bg-card text-muted shadow-card transition-colors hover:text-fg"
      >
        {collapsed ? <ChevronsRight aria-hidden className="size-4" /> : <ChevronsLeft aria-hidden className="size-4" />}
      </button>
    </aside>
  )
}
