import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

/** Sets or clears one search param without a history entry, so filters survive Back and reload. */
export function useSetParam() {
  const [, setParams] = useSearchParams()
  return useCallback(
    (key: string, value?: string) =>
      setParams(
        (p) => {
          const next = new URLSearchParams(p)
          if (value) next.set(key, value)
          else next.delete(key)
          return next
        },
        { replace: true },
      ),
    [setParams],
  )
}

/** One search param as state: `[value, set]`. */
export function useParam(key: string) {
  const [params] = useSearchParams()
  const set = useSetParam()
  return [params.get(key) ?? undefined, (value?: string) => set(key, value)] as const
}
