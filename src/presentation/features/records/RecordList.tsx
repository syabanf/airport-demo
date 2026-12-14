import { useState, type ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { isRecordType, RECORD_TYPES, type AnyRecord, type Column, type RecordTypeId } from '@/domain/records'
import { cn } from '@/lib/cn'
import { Kpi, KpiRow, PageIntro, RoleHint, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { statusLabel } from '../../links'
import { BarList } from '../../ui/BarList'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import NotFound from '../NotFound'
import { formatCell } from './formatCell'
import { RecordDrawer } from './RecordDrawer'

const PER_PAGE = 10

function tally(values: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const value of values) counts[value] = (counts[value] ?? 0) + 1
  return counts
}

function Cell({ column, record }: { column: Column<AnyRecord>; record: AnyRecord }): ReactNode {
  const { state } = useDemo()
  const value = column.of(record, state)
  return column.kind === 'status' ? <Status status={String(value)} /> : formatCell(value, column.kind)
}

/** One list of records: summary, search, filters, sorting, pages, and add, edit and delete in a drawer. All of it lives in the URL. */
export function RecordList() {
  const { type } = useParams()
  return isRecordType(type) ? <List key={type} type={type} /> : <NotFound />
}

function List({ type }: { type: RecordTypeId }) {
  const { state, role } = useDemo()
  const { act } = useAct()
  const [params, setParams] = useSearchParams()
  const [deleting, setDeleting] = useState<AnyRecord>()
  const def = RECORD_TYPES[type]
  const all = def.list(state)
  const q = params.get('q') ?? ''
  const status = params.get('status') ?? undefined
  const group = params.get('group') ?? undefined
  const sort = params.get('sort') ?? ''
  const open = params.get('open')
  const hit = params.get('hit')

  const set = (changes: Record<string, string | undefined>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }
        return next
      },
      { replace: true },
    )
  const filter = (changes: Record<string, string | undefined>) => set({ ...changes, page: undefined, hit: undefined })

  const text = (r: AnyRecord) => [r.id, ...def.columns.map((c) => c.of(r, state))].join(' ').toLowerCase()
  const searched = all.filter((r) => !q || text(r).includes(q.toLowerCase()))
  const grouped = searched.filter((r) => !group || def.group.of(r, state) === group)
  const rows = grouped.filter((r) => !status || def.status(r, state) === status)
  const sortBy = def.columns[Math.abs(Number(sort)) - 1]
  if (sortBy) {
    const order = sort.startsWith('-') ? -1 : 1
    rows.sort((a, b) => {
      const [x, y] = [sortBy.of(a, state), sortBy.of(b, state)]
      return order * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y)))
    })
  }
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE))
  const page = Math.min(pages, Math.max(1, Number(params.get('page')) || 1))
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  const statusCounts = tally(grouped.map((r) => def.status(r, state)))
  const statuses = [...new Set(all.map((r) => def.status(r, state)))].map((value) => ({ value, label: statusLabel(value) }))
  const groups = Object.entries(tally(all.map((r) => def.group.of(r, state)))).sort((a, b) => b[1] - a[1])
  const record = all.find((r) => r.id === open)
  const owner = role === def.owner
  const close = () => set({ open: undefined })

  function saved(id: string) {
    if (record) set({ open: undefined, hit: id })
    // A new record lands at the end of the unfiltered list.
    else setParams({ hit: id, page: String(Math.ceil((all.length + 1) / PER_PAGE)) }, { replace: true })
  }

  return (
    <>
      <PageIntro
        action={
          <>
            <RoleHint role={def.owner} />
            <Button variant="accent" onClick={() => set({ open: 'new' })}>
              <Plus aria-hidden className="size-4" /> Add {def.one}
            </Button>
          </>
        }
      >
        {def.about}
      </PageIntro>
      <KpiRow>
        {def.summary(all, state).map((m) => (
          <Kpi key={m.label} label={m.label} value={formatCell(m.value, m.kind)} basis={m.basis} to={m.status ? `?status=${encodeURIComponent(m.status)}` : '?'} />
        ))}
      </KpiRow>
      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Input className="h-10 w-full sm:w-64" icon={<Search className="size-4" />} placeholder={`Search ${def.many.toLowerCase()}`} aria-label={`Search ${def.many.toLowerCase()}`} value={q} onChange={(e) => filter({ q: e.target.value })} />
            <FilterChips label="Filter by status" options={statuses} value={status} counts={statusCounts} total={grouped.length} onChange={(value) => filter({ status: value })} />
            {group && (
              <Button size="sm" onClick={() => filter({ group: undefined })}>
                {def.group.label}: {statusLabel(group)} ×
              </Button>
            )}
          </div>
          {shown.length === 0 ? (
            <EmptyState title={all.length ? `No ${def.many.toLowerCase()} match` : `No ${def.many.toLowerCase()} yet`} action={all.length ? <Button size="sm" onClick={() => setParams({}, { replace: true })}>Clear filters</Button> : <Button size="sm" variant="accent" onClick={() => set({ open: 'new' })}>Add {def.one}</Button>} />
          ) : (
            <>
              <div className="hidden md:block">
                <TableWrap label={def.many}>
                  <thead>
                    <tr>
                      <th className={th}>ID</th>
                      {def.columns.map((c, i) => {
                        const key = String(i + 1)
                        const direction = sort === key ? 'ascending' : sort === `-${key}` ? 'descending' : undefined
                        return (
                          <th key={c.label} className={th} aria-sort={direction}>
                            <button type="button" className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap hover:text-fg" onClick={() => filter({ sort: direction === 'ascending' ? `-${key}` : direction ? undefined : key })}>
                              {c.label}
                              {direction === 'ascending' && <ArrowUp aria-hidden className="size-3" />}
                              {direction === 'descending' && <ArrowDown aria-hidden className="size-3" />}
                            </button>
                          </th>
                        )
                      })}
                      <th className={th}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r.id} onClick={() => set({ open: r.id })} aria-current={r.id === hit || undefined} className={cn('cursor-pointer', r.id === hit ? 'bg-accent-soft' : 'hover:bg-raised')}>
                        <td className={cn(td, 'font-mono text-xs whitespace-nowrap')}>{r.id}</td>
                        {def.columns.map((c, i) => (
                          <td key={c.label} className={cn(td, i === 0 ? 'font-medium' : 'text-body', 'tabular')}>
                            <Cell column={c} record={r} />
                          </td>
                        ))}
                        <td className={cn(td, 'pr-0')}>
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon-sm" aria-label={`Edit ${r.id}`} title="Edit" onClick={(e) => { e.stopPropagation(); set({ open: r.id }) }}>
                              <Pencil aria-hidden className="size-4" />
                            </Button>
                            <Button variant="ghost" size="icon-sm" aria-label={`Delete ${r.id}`} title={def.inUse(r, state) ?? 'Delete'} disabled={!owner || !!def.inUse(r, state)} onClick={(e) => { e.stopPropagation(); setDeleting(r) }}>
                              <Trash2 aria-hidden className="size-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              </div>
              <ul className="space-y-2 md:hidden">
                {shown.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => set({ open: r.id })} aria-current={r.id === hit || undefined} className={cn('w-full cursor-pointer rounded-panel p-4 text-left', r.id === hit ? 'bg-accent-soft' : 'bg-raised')}>
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block font-mono text-xs text-muted">{r.id}</span>
                          <span className="block font-semibold">{formatCell(def.columns[0]!.of(r, state))}</span>
                        </span>
                        <Status status={def.status(r, state)} />
                      </span>
                      <span className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                        {def.columns.slice(1).filter((c) => c.of(r, state) !== def.status(r, state)).map((c) => (
                          <span key={c.label} className="min-w-0">
                            <span className="block text-xs text-muted">{c.label}</span>
                            <span className="block [overflow-wrap:anywhere]">
                              <Cell column={c} record={r} />
                            </span>
                          </span>
                        ))}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
                <p role="status" className="tabular">
                  {(page - 1) * PER_PAGE + 1}–{(page - 1) * PER_PAGE + shown.length} of {rows.length}
                </p>
                {pages > 1 && (
                  <div className="flex items-center gap-2">
                    <Button size="icon" aria-label="Previous page" disabled={page === 1} onClick={() => set({ page: String(page - 1) })}>
                      <ChevronLeft aria-hidden className="size-4" />
                    </Button>
                    <span className="tabular">
                      Page {page} of {pages}
                    </span>
                    <Button size="icon" aria-label="Next page" disabled={page === pages} onClick={() => set({ page: String(page + 1) })}>
                      <ChevronRight aria-hidden className="size-4" />
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </Card>
        <Card className="self-start">
          <CardHeader title={`By ${def.group.label.toLowerCase()}`} />
          <BarList items={groups.map(([label, value]) => ({ key: label, label: statusLabel(label), value, to: `?group=${encodeURIComponent(label)}`, alert: label === group }))} />
        </Card>
      </div>
      {(record || open === 'new') && (
        <RecordDrawer
          key={open}
          type={type}
          record={record}
          onClose={close}
          onSaved={saved}
          onDelete={(r) => {
            close()
            setDeleting(r)
          }}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${deleting?.id}?`}
        confirm="Delete"
        onClose={() => setDeleting(undefined)}
        onConfirm={() => {
          if (deleting) act({ type: 'deleteRecord', record: type, id: deleting.id }, `${deleting.id} deleted`)
          setDeleting(undefined)
        }}
      >
        This removes the {def.one} from the demo. Reset the demo to bring the sample data back.
      </ConfirmDialog>
    </>
  )
}
