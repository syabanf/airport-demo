import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, FileText, Search, UserCog, Zap } from 'lucide-react'
import { REQUEST_TYPES } from '@/domain/care'
import { ROLE_IDS, ROLES } from '@/domain/catalogue'
import type { RoleId } from '@/domain/model'
import { RECORD_TYPE_IDS, RECORD_TYPES } from '@/domain/records'
import { workFor } from '@/domain/work'
import { cn } from '@/lib/cn'
import { useDemo, useStore } from '../hooks/demo'
import { hrefFor, statusLabel } from '../links'
import { NAV } from './nav'

interface Entry {
  key: string
  group: 'Your work' | 'Pages' | 'Records' | 'Roles'
  label: string
  hint: string
  run: () => void
}

/** ⌘K: one box that finds pages, records, roles and the current role's open work. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { state, role } = useDemo()
  const store = useStore()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    input.current?.focus()
    return () => back?.focus()
  }, [])

  const entries = useMemo<Entry[]>(() => {
    const go = (to: string) => () => navigate(to)
    const act = (r: RoleId) => () => {
      store.setRole(r)
      navigate(ROLES[r].home)
    }
    // Every record type that people edit, then the records a workflow creates.
    const tables = RECORD_TYPE_IDS.flatMap((type) => {
      const { one, list, columns, status } = RECORD_TYPES[type]
      return list(state).map((r) => ({ id: r.id, label: `${r.id} ${columns[0]?.of(r, state) ?? ''}`, hint: `${one} · ${statusLabel(status(r, state))}` }))
    })
    const created = [
      ...state.journeys.map((j) => ({ id: j.id, label: j.id, hint: 'Passenger journey' })),
      ...state.orders.map((o) => ({ id: o.id, label: o.id, hint: 'Service order' })),
      ...state.tasks.map((t) => ({ id: t.id, label: `${t.id} ${t.name}`, hint: `Task · ${statusLabel(t.status)}` })),
      ...state.alerts.map((a) => ({ id: a.id, label: `${a.id} ${a.title}`, hint: `Alert · ${statusLabel(a.status)}` })),
      ...state.incidents.map((i) => ({ id: i.id, label: `${i.id} ${i.title}`, hint: `Incident · ${statusLabel(i.status)}` })),
      ...state.invoices.map((i) => ({ id: i.id, label: i.id, hint: `Invoice · ${statusLabel(i.status)}` })),
      ...state.receipts.map((r) => ({ id: r.id, label: `${r.id} ${r.title}`, hint: 'Receipt' })),
      ...state.tickets.map((t) => ({ id: t.id, label: `${t.id} seat ${t.seat}`, hint: `Lounge order · ${statusLabel(t.status)}` })),
      ...state.serviceRequests.map((r) => ({ id: r.id, label: `${r.id} ${REQUEST_TYPES[r.kind].name}`, hint: `Guest request · ${statusLabel(r.status)}` })),
      ...state.devices.map((d) => ({ id: d.id, label: `${d.id} ${d.name}`, hint: `Device · ${statusLabel(d.status)}` })),
      ...state.requests.map((r) => ({ id: r.id, label: `${r.id} ${r.title}`, hint: `Maintenance request · ${statusLabel(r.status)}` })),
    ]
    const records = [...new Map([...tables, ...created].map((r) => [r.id, r])).values()]
    return [
      ...workFor(state, role).map((w): Entry => ({ key: `w-${w.id}`, group: 'Your work', label: w.title, hint: w.detail, run: go(w.to) })),
      ...NAV.flatMap((s) => s.items.map((i): Entry => ({ key: `p-${i.to}`, group: 'Pages', label: i.label, hint: `${s.label}${s.code ? ` · ${s.code}` : ''}${i.fr ? ` · ${i.fr}` : ''}`, run: go(i.to) }))),
      ...records.map((r): Entry => ({ key: `r-${r.id}`, group: 'Records', label: r.label, hint: r.hint, run: go(hrefFor(r.id, state)) })),
      ...ROLE_IDS.map((r): Entry => ({ key: `a-${r}`, group: 'Roles', label: `Act as ${ROLES[r].name}`, hint: `${ROLES[r].person} · ${workFor(state, r).length} open`, run: act(r) })),
    ]
  }, [state, role, store, navigate])

  const needle = q.trim().toLowerCase()
  const shown = (needle ? entries.filter((e) => `${e.label} ${e.hint}`.toLowerCase().includes(needle)) : entries.filter((e) => e.group !== 'Records')).slice(0, 40)
  const index = Math.min(active, Math.max(0, shown.length - 1))

  function pick(e?: Entry) {
    if (!e) return
    onClose()
    e.run()
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose()
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const next = (index + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % Math.max(1, shown.length)
      setActive(next)
      list.current?.querySelector(`[data-i="${next}"]`)?.scrollIntoView({ block: 'nearest' })
    } else if (e.key === 'Enter') {
      e.preventDefault()
      pick(shown[index])
    }
  }

  const ICON = { 'Your work': Zap, Pages: ArrowRight, Records: FileText, Roles: UserCog }
  return (
    <div role="dialog" aria-modal="true" aria-label="Search and jump" className="fixed inset-0 z-[1000] flex items-start justify-center p-4 pt-[12vh]">
      <button type="button" aria-label="Close search" className="absolute inset-0 animate-fade bg-ink/40" onClick={onClose} />
      <div className="relative w-full max-w-xl animate-rise overflow-hidden rounded-card border border-line bg-card shadow-float">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search aria-hidden className="size-4 text-muted" />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setActive(0)
            }}
            onKeyDown={onKey}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={shown[index] ? `pal-${shown[index].key}` : undefined}
            placeholder="Search pages, records (JRN-001, GPU), roles…"
            className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-subtle md:text-sm"
          />
          <kbd className="rounded-md border border-line-strong px-1.5 text-[11px] text-muted">Esc</kbd>
        </div>
        <ul ref={list} id="palette-list" role="listbox" className="max-h-[55vh] overflow-y-auto p-2">
          {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Nothing matches "{q}". Try an id such as TSK-001 or a page name.</li>}
          {shown.map((e, i) => {
            const Icon = ICON[e.group]
            const header = i === 0 || shown[i - 1]?.group !== e.group
            return (
              <li key={e.key} role="presentation">
                {header && <p className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-subtle uppercase">{e.group}</p>}
                <button
                  id={`pal-${e.key}`}
                  data-i={i}
                  type="button"
                  role="option"
                  aria-selected={i === index}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(e)}
                  className={cn('flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left', i === index ? 'bg-accent-soft text-accent-text' : 'text-body')}
                >
                  <Icon aria-hidden className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg">{e.label}</span>
                    <span className="block truncate text-xs text-muted">{e.hint}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
