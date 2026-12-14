import { useNavigate } from 'react-router'
import { Check, ChevronDown, UserCog } from 'lucide-react'
import { ROLE_IDS, ROLES } from '@/domain/catalogue'
import type { RoleId } from '@/domain/model'
import { workFor } from '@/domain/work'
import { cn } from '@/lib/cn'
import { useDemo, useStore } from '../hooks/demo'
import { menuItem, Popover } from '../ui/Popover'
import { useToast } from '../ui/useToast'

/**
 * Demo role switch. It changes who acts, never the records or their audit history.
 * Picking a role can jump to that role's home screen.
 */
export function RoleSwitcher({ compact = false, go = true, className }: { compact?: boolean; go?: boolean; className?: string }) {
  const { role, state } = useDemo()
  const mine = workFor(state, role).length
  const store = useStore()
  const navigate = useNavigate()
  const toast = useToast()

  function pick(next: RoleId, close: () => void) {
    close()
    if (next === role) return
    store.setRole(next)
    toast({ title: `Acting as ${ROLES[next].name}`, description: 'Records and audit history stay as they are.' })
    if (go) navigate(ROLES[next].home)
  }

  return (
    <Popover
      align="right"
      width="w-72"
      trigger={(props) => (
        <button
          {...props}
          type="button"
          aria-label={`Acting as ${ROLES[role].name}, ${mine} open item${mine === 1 ? '' : 's'}. Switch role`}
          className={cn(
            'inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-line bg-card pr-3 pl-1.5 text-sm font-medium shadow-card transition-colors hover:bg-raised',
            className,
          )}
        >
          <span className="grid size-7 place-items-center rounded-full bg-invert text-on-invert">
            <UserCog aria-hidden className="size-3.5" />
          </span>
          {!compact && <span className="max-w-36 truncate">{ROLES[role].name}</span>}
          {mine > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent-strong px-1.5 text-[11px] font-semibold text-white tabular">{mine}</span>}
          <ChevronDown aria-hidden className="size-3.5 text-muted" />
        </button>
      )}
    >
      {(close) => (
        <div>
          <p className="px-3 pt-1 pb-2 text-[11px] font-semibold tracking-wider text-subtle uppercase">Act as (demo role) · open work</p>
          {ROLE_IDS.map((id) => {
            const open = workFor(state, id).length
            return (
            <button key={id} type="button" onClick={() => pick(id, close)} className={menuItem} aria-current={id === role || undefined}>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-fg">{ROLES[id].name}</span>
                <span className="block truncate text-xs text-muted">{ROLES[id].person}</span>
              </span>
              {open > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent-soft px-1.5 text-[11px] font-semibold text-accent-text tabular">{open}</span>}
              {id === role && <Check aria-hidden className="size-4 text-accent-text" />}
            </button>
            )
          })}
        </div>
      )}
    </Popover>
  )
}
