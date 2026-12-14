import type { Actor, Alert, DemoState, DomainEvent, RoleId } from './model'

export interface DomainErrorInfo {
  code: 'forbidden' | 'not-found' | 'invalid' | 'conflict' | 'capacity'
  message: string
  /** For a role refusal: the role that may run it, so the UI can offer to switch. */
  needs?: RoleId
}

export class DomainError extends Error {
  readonly code: DomainErrorInfo['code']
  readonly needs?: RoleId
  constructor(code: DomainErrorInfo['code'], message: string, needs?: RoleId) {
    super(message)
    this.code = code
    this.needs = needs
  }
}
export const fail = (code: DomainErrorInfo['code'], message: string, needs?: RoleId): never => {
  throw new DomainError(code, message, needs)
}

/** Mutable context for one command. Failures throw and the caller keeps the original state. */
export class Tx {
  events: DomainEvent[] = []
  message?: string
  /** The command ran and was logged, but its answer is no: a pass the door refused. */
  refused?: boolean
  readonly s: DemoState
  readonly actor: Actor
  constructor(s: DemoState, actor: Actor) {
    this.s = s
    this.actor = actor
  }

  id(prefix: string, pad = 3) {
    const n = (this.s.counters[prefix] ?? 0) + 1
    this.s.counters[prefix] = n
    return `${prefix}-${String(n).padStart(pad, '0')}`
  }

  emit(type: string, entityId: string, summary: string, notify?: { roles: RoleId[]; title: string; to: string }, correlationId?: string) {
    const event: DomainEvent = { id: this.id('EVT', 4), type, actor: this.actor, entityId, correlationId, occurredAt: this.s.clock, summary, simulation: true }
    this.s.events.push(event)
    this.events.push(event)
    if (notify) this.s.notifications.push({ id: this.id('NTF'), eventId: event.id, roles: notify.roles, title: notify.title, to: notify.to, at: this.s.clock, read: false })
    return event
  }

  get<T extends { id: string }>(list: T[], id: string, what: string): T {
    return list.find((x) => x.id === id) ?? fail('not-found', `${what} ${id} does not exist`)
  }
}

/** One handler per command of a module. `commands.ts` merges the maps and looks the handler up by type. */
export type Handlers<C extends { type: string }> = { [K in C['type']]: (tx: Tx, c: Extract<C, { type: K }>) => void }
/** Who may run each command of a module. */
export type Permissions<C extends { type: string }> = Record<C['type'], readonly Actor[]>

/** Puts a new alert on the control room's list. Escalation starts counting from now. */
export function raiseAlert(tx: Tx, a: Pick<Alert, 'sourceEventId' | 'title' | 'detail' | 'severity' | 'origin' | 'impactRefs'>): Alert {
  const alert: Alert = { id: tx.id('ALR'), status: 'New', raisedAt: tx.s.clock, ...a }
  tx.s.alerts.push(alert)
  return alert
}
