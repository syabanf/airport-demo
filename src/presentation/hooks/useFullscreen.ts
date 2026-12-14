import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Full screen for one element. Browsers without the Fullscreen API for elements (iPhone Safari) or that refuse it
 * still report `full`, so the caller can cover the page with CSS. Escape leaves both.
 */
export function useFullscreen<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [full, setFull] = useState(false)

  useEffect(() => {
    if (!full) return
    const onChange = () => document.fullscreenElement === null && setFull(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false)
    document.addEventListener('fullscreenchange', onChange)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      document.removeEventListener('keydown', onKey)
    }
  }, [full])

  const toggle = useCallback(() => {
    if (full) {
      if (document.fullscreenElement) void document.exitFullscreen()
      setFull(false)
      return
    }
    setFull(true)
    ref.current?.requestFullscreen?.().catch(() => undefined)
  }, [full])

  return [ref, full, toggle] as const
}
