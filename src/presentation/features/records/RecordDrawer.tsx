import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, Lock, Trash2, X } from 'lucide-react'
import { ROLES } from '@/domain/catalogue'
import { emptyForm, optionsFor, RECORD_TYPES, validate, type AnyRecord, type Field, type Form, type RecordTypeId } from '@/domain/records'
import { useAct, useDemo, useStore } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Input, Select } from '../../ui/Field'

/** Types with a page of their own, where the workflow buttons live. */
const PAGE: Partial<Record<RecordTypeId, (id: string) => string>> = {
  flights: (id) => `/operations?flight=${id}`,
  assets: (id) => `/assets/${id}`,
  workOrders: (id) => `/assets/work-orders/${id}`,
  spareParts: (id) => `/assets/parts?q=${id}`,
  pmPlans: (id) => `/assets/pm?id=${id}`,
  trips: (id) => `/mobility?trip=${id}`,
  parking: () => '/mobility/parking',
  tenants: () => '/finance/tenants',
  loungeBookings: (id) => `/passengers/lounge/bookings?id=${id}`,
}
const INPUT = { text: 'text', number: 'number', money: 'number', time: 'time', date: 'date' } as const

interface FieldRowProps {
  field: Field
  value: string
  saved?: string
  error?: string
  onChange: (value: string) => void
}

function FieldRow({ field, value, saved, error, onChange }: FieldRowProps) {
  const { state } = useDemo()
  const id = useId()
  const note = error ?? field.hint
  const shared = { id, value, 'aria-invalid': !!error, 'aria-describedby': note ? `${id}-note` : undefined }
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-muted">
        {field.label}
      </label>
      {field.kind === 'select' ? (
        <Select {...shared} className="w-full" options={optionsFor(field, state, saved)} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input {...shared} type={INPUT[field.kind]} min={field.min} max={field.max} className="h-11" icon={field.kind === 'money' ? <span className="text-sm">Rp</span> : undefined} onChange={(e) => onChange(e.target.value)} />
      )}
      {note && (
        <p id={`${id}-note`} className={error ? 'mt-1.5 text-xs font-medium text-danger' : 'mt-1.5 text-xs text-muted'}>
          {note}
        </p>
      )}
    </div>
  )
}

interface RecordDrawerProps {
  type: RecordTypeId
  /** Missing while adding. */
  record?: AnyRecord
  onClose: () => void
  onSaved: (id: string) => void
  onDelete: (record: AnyRecord) => void
}

/** Adds, shows or changes one record beside its list. Mount it with a key per record, so each one opens with its own values. */
export function RecordDrawer({ type, record, onClose, onSaved, onDelete }: RecordDrawerProps) {
  const store = useStore()
  const { state, role } = useDemo()
  const { act } = useAct()
  const def = RECORD_TYPES[type]
  const saved = record && def.form(record)
  const [form, setForm] = useState<Form>(() => saved ?? emptyForm(type, state))
  const [tried, setTried] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  const errors = tried ? validate(type, form, state, record?.id) : {}
  const locked = record && def.locked?.(record, state)
  const inUse = record && def.inUse(record, state)
  const owner = role === def.owner
  const page = record && PAGE[type]?.(record.id)

  function submit() {
    setTried(true)
    if (Object.keys(validate(type, form, state, record?.id)).length) return
    if (act({ type: 'saveRecord', record: type, id: record?.id, form }, `${def.one.charAt(0).toUpperCase()}${def.one.slice(1)} ${record ? 'saved' : 'added'}`)) onSaved(record?.id ?? def.list(store.get().state).at(-1)!.id)
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-md animate-rise border-l border-line bg-card text-fg shadow-float backdrop:bg-ink/40"
    >
      <form
        noValidate
        className="flex min-h-full flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <header className="flex items-start justify-between gap-3 p-5 pb-4">
          <div className="min-w-0">
            <p className="font-mono text-xs text-muted">{record?.id ?? def.many}</p>
            <h2 id={titleId} className="text-xl font-semibold">
              {record ? (locked || !owner ? `View ${def.one}` : `Edit ${def.one}`) : `Add ${def.one}`}
            </h2>
          </div>
          <Button variant="soft" size="icon" aria-label="Close" onClick={() => dialog.current?.close()}>
            <X aria-hidden className="size-4" />
          </Button>
        </header>
        {locked && (
          <p className="mx-5 mb-4 flex gap-2 rounded-panel bg-raised p-3 text-sm text-body">
            <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
            {locked}
          </p>
        )}
        <fieldset disabled={!!locked || !owner} className="flex-1 space-y-4 px-5 pb-5 disabled:opacity-70">
          {def.fields.map((field) => (
            <FieldRow key={field.key} field={field} value={form[field.key] ?? ''} saved={saved?.[field.key]} error={errors[field.key]} onChange={(value) => setForm({ ...form, [field.key]: value })} />
          ))}
        </fieldset>
        <footer className="sticky bottom-0 space-y-3 border-t border-line bg-card p-5">
          {owner ? (
            <>
              {record && inUse && !locked && <p className="text-xs text-muted">Cannot delete: {inUse}</p>}
              <div className="flex flex-wrap gap-2">
                {!locked && (
                  <Button type="submit" variant="accent" className="flex-1">
                    {record ? 'Save' : `Add ${def.one}`}
                  </Button>
                )}
                {record && !inUse && (
                  <Button variant="soft" onClick={() => onDelete(record)}>
                    <Trash2 aria-hidden className="size-4" /> Delete
                  </Button>
                )}
              </div>
            </>
          ) : (
            <Button variant="accent" className="w-full" onClick={() => store.setRole(def.owner)}>
              Act as {ROLES[def.owner].name} to {record ? 'edit' : 'add'}
            </Button>
          )}
          {page && (
            <Link to={page} className={buttonStyles({ variant: 'ghost', className: 'w-full' })}>
              Open its page <ArrowUpRight aria-hidden className="size-4" />
            </Link>
          )}
        </footer>
      </form>
    </dialog>
  )
}
