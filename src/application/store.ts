import { run, type Command, type Result } from '@/domain/commands'
import type { Actor, DemoState, Flow, RoleId } from '@/domain/model'
import { POINTS, stateAt } from '@/domain/scenario'
import { SCHEMA, seed } from '@/domain/seed'

/** Where the snapshot lives. The browser adapter uses localStorage; tests pass a memory one. */
export interface SnapshotPort {
  load(): { state: unknown; role: unknown } | null
  save(state: DemoState, role: RoleId): void
  /** Fires when another tab wrote a newer snapshot. Returns an unsubscribe. */
  watch(onChange: () => void): () => void
}

export type CommandBody = Command extends infer C ? (C extends { requestId: string } ? Omit<C, 'requestId'> : never) : never

interface DemoSnapshot {
  state: DemoState
  role: RoleId
  /** Set when a saved snapshot came from an older schema and the demo started fresh. */
  migrated: boolean
}

let seq = 0
const requestId = () => `req-${Date.now().toString(36)}-${(seq++).toString(36)}`

export function createDemoStore(port: SnapshotPort) {
  let snap: DemoSnapshot = restore()
  const listeners = new Set<() => void>()

  function restore(): DemoSnapshot {
    const saved = port.load()
    const state = saved?.state as DemoState | undefined
    const role = (saved?.role as RoleId | undefined) ?? 'executive'
    if (state && state.schema === SCHEMA) return { state, role, migrated: false }
    return { state: seed(), role, migrated: !!state }
  }

  function commit(next: DemoSnapshot) {
    snap = next
    port.save(snap.state, snap.role)
    for (const l of listeners) l()
  }

  /** Puts the demo at one stop of the guided flow, as the role that owns it. Changes made by hand are replaced. */
  function goTo(flow: Flow | undefined) {
    commit({ state: stateAt(flow), role: (flow && POINTS[flow.at]?.role) ?? 'executive', migrated: false })
  }

  function exec(actor: Actor, body: CommandBody): Result {
    const result = run(snap.state, actor, { requestId: requestId(), ...body } as Command)
    if (result.ok && result.state !== snap.state) commit({ ...snap, state: result.state })
    return result
  }

  port.watch(() => {
    snap = restore()
    for (const l of listeners) l()
  })

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    get: () => snap,
    /** Runs a command as the current role. */
    exec: (body: CommandBody) => exec(snap.role, body),
    /** Runs a command as a named actor: Demo Studio uses `system`. */
    execAs: exec,
    goTo,
    setRole: (role: RoleId) => commit({ ...snap, role }),
    reset: () => commit({ state: seed(), role: snap.role, migrated: false }),
  }
}

export type DemoStore = ReturnType<typeof createDemoStore>
