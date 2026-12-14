import type { DemoState, RoleId } from './model'

/**
 * The records people list, add, change and delete by hand. Each type says which columns and fields it has, who owns it,
 * and when a record is locked. Statuses that belong to a workflow (work orders, trips, parking) are shown, never edited.
 */
export interface Option {
  value: string
  label: string
}
/** What a form holds: one string per field, as typed or picked. */
export type Form = Record<string, string>

export interface Field {
  key: string
  label: string
  kind: 'text' | 'number' | 'money' | 'time' | 'date' | 'select'
  options?: (s: DemoState) => readonly Option[]
  min?: number
  max?: number
  hint?: string
  /** Value a new record starts with. */
  initial?: string
}
export interface Column<T> {
  label: string
  of: (r: T, s: DemoState) => string | number
  kind?: 'money' | 'percent' | 'status'
}
export interface Metric {
  label: string
  value: number
  kind?: 'money' | 'percent'
  basis: string
  /** Status the tile filters the table by. */
  status?: string
}
export interface RecordType<T extends { id: string }> {
  one: string
  many: string
  module: string
  about: string
  /** The only role that may save or delete. */
  owner: RoleId
  list: (s: DemoState) => T[]
  columns: readonly Column<T>[]
  /** Drives the filter chips. */
  status: (r: T, s: DemoState) => string
  /** Drives the second filter and the breakdown. */
  group: { label: string; of: (r: T, s: DemoState) => string }
  summary: (rows: readonly T[], s: DemoState) => readonly Metric[]
  fields: readonly Field[]
  form: (r: T) => Form
  /** Rules that span fields or records. Returns a message per field. */
  check?: (f: Form, s: DemoState, id?: string) => Form
  prefix: (f: Form) => string
  build: (f: Form, s: DemoState, id: string, prev?: T) => T
  /** Why the record cannot be changed, if it cannot. */
  locked?: (r: T, s: DemoState) => string | undefined
  /** Why the record cannot be deleted, if it cannot. */
  inUse: (r: T, s: DemoState) => string | undefined
  /** Keeps other records in step after a save (`prev` set on a change) or a delete (`next` unset). */
  sync?: (s: DemoState, prev?: T, next?: T) => void
}

export const pick = (...values: string[]): ((s: DemoState) => readonly Option[]) => {
  const options = values.map((value) => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) }))
  return () => options
}
export const refs = (list: readonly { id: string; name: string }[]): readonly Option[] => list.map((x) => ({ value: x.id, label: `${x.name} (${x.id})` }))
export const accounts = (s: DemoState) => refs(s.accounts)
export const nameIn = (list: readonly { id: string; name: string }[], id?: string) => list.find((x) => x.id === id)?.name ?? '–'
export const count = <T>(rows: readonly T[], test: (r: T) => boolean) => rows.filter(test).length
export const sum = <T>(rows: readonly T[], of: (r: T) => number) => rows.reduce((t, r) => t + of(r), 0)
export const users = (what: string, ids: readonly string[]) => (ids.length ? `Used by ${ids.slice(0, 2).join(' and ')}${ids.length > 2 ? ` and ${ids.length - 2} more` : ''}. Change ${what} first.` : undefined)
