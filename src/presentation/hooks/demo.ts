import { createContext, useCallback, useContext, useSyncExternalStore } from 'react'
import type { CommandBody, DemoStore } from '@/application/store'
import { ROLES } from '@/domain/catalogue'
import type { Command, Result } from '@/domain/commands'
import type { Actor } from '@/domain/model'
import { useToast } from '../ui/useToast'

export const DemoContext = createContext<DemoStore | null>(null)

export function useStore(): DemoStore {
  const store = useContext(DemoContext)
  if (!store) throw new Error('useStore needs a <DemoContext.Provider> above it')
  return store
}

/** The live demo snapshot: state, current role, migration flag. Re-renders on every committed command. */
export function useDemo() {
  const store = useStore()
  return useSyncExternalStore(store.subscribe, store.get)
}

/**
 * Runs commands and reports the result in a toast. A refusal keeps the user's input and shows the reason.
 * When the wrong role tried, the toast offers to switch to the role that can act and run it again.
 * `act` uses the current role; `actAs` names the actor (Demo Studio uses `system`).
 */
export function useAct() {
  const store = useStore()
  const toast = useToast()
  const report = useCallback(
    (r: Result, title?: string, retry?: () => void) => {
      if (r.ok) toast({ title: title ?? r.message ?? 'Saved', description: title && r.message ? r.message : r.events[0]?.summary })
      else {
        const needs = r.error.needs
        toast({
          tone: 'danger',
          title: needs ? `${ROLES[needs].name} needed` : 'Not done',
          description: r.error.message,
          action: needs && retry ? { label: `Act as ${ROLES[needs].name} and retry`, onClick: () => { store.setRole(needs); retry() } } : undefined,
        })
      }
      return r.ok
    },
    [toast, store],
  )
  const act = useCallback(
    (body: CommandBody, title?: string): boolean => report(store.exec(body), title, () => void report(store.exec(body), title)),
    [store, report],
  )
  const actAs = useCallback((actor: Actor, body: CommandBody, title?: string) => report(store.execAs(actor, body), title), [store, report])
  const runPlan = useCallback((pairs: ReadonlyArray<[Actor, Command]>, title?: string) => report(store.runAll(pairs), title), [store, report])
  return { act, actAs, runPlan }
}
