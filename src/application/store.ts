import { run, type Command, type Result } from '@/domain/commands'
import type { Actor, DemoState, RoleId } from '@/domain/model'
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

  /** Runs a list of [actor, command] pairs in order and stops at the first refusal. */
  function runAll(pairs: ReadonlyArray<[Actor, Command]>): Result {
    let state = snap.state
    let last: Result = { ok: true, state, events: [] }
    for (const [actor, command] of pairs) {
      last = run(state, actor, command)
      if (!last.ok) break
      state = last.state
    }
    if (state !== snap.state) commit({ ...snap, state })
    return last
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
    exec: (body: CommandBody) => runAll([[snap.role, { requestId: requestId(), ...body } as Command]]),
    /** Runs a command as a named actor: Demo Studio uses `system`. */
    execAs: (actor: Actor, body: CommandBody) => runAll([[actor, { requestId: requestId(), ...body } as Command]]),
    runAll,
    setRole: (role: RoleId) => commit({ ...snap, role }),
    reset: () => commit({ state: seed(), role: snap.role, migrated: false }),
  }
}

export type DemoStore = ReturnType<typeof createDemoStore>
