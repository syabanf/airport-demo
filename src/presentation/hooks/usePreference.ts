import { useCallback, useSyncExternalStore } from 'react'

const EVENT = 'bea-preference'

function read(key: string, initial: boolean): boolean {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? initial : JSON.parse(raw) === true
  } catch {
    return initial
  }
}

/** A per-viewer setting in localStorage that every component reading the same key sees change at once. */
export function usePreference(key: string, initial: boolean) {
  const value = useSyncExternalStore(
    (onChange) => {
      const handler = (e: Event) => (e instanceof CustomEvent ? e.detail === key : (e as StorageEvent).key === key) && onChange()
      window.addEventListener(EVENT, handler)
      window.addEventListener('storage', handler)
      return () => {
        window.removeEventListener(EVENT, handler)
        window.removeEventListener('storage', handler)
      }
    },
    () => read(key, initial),
  )
  const set = useCallback(
    (next: boolean) => {
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        // Blocked storage: the change still reaches open components through the event below.
      }
      window.dispatchEvent(new CustomEvent(EVENT, { detail: key }))
    },
    [key],
  )
  return [value, set] as const
}
