import type { SnapshotPort } from '@/application/store'

const KEY = 'bea-demo-snapshot'

/** One browser holds the demo. Other tabs pick up a newer snapshot through the storage event. */
export const localSnapshot: SnapshotPort = {
  load() {
    try {
      const raw = localStorage.getItem(KEY)
      return raw ? (JSON.parse(raw) as { state: unknown; role: unknown }) : null
    } catch {
      return null
    }
  },
  save(state, role) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ state, role }))
    } catch {
      // Storage full or blocked: the demo keeps running in memory for this tab.
    }
  },
  watch(onChange) {
    const handler = (e: StorageEvent) => e.key === KEY && onChange()
    window.addEventListener('storage', handler)
    return () => window.removeEventListener('storage', handler)
  },
}
