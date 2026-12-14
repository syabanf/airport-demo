import { useEffect, type RefObject } from 'react'
import { prefersReducedMotion } from '../ui/animate'

/** The element marked `data-look`, the card of a table labelled `look`, or the card whose title is `look`. */
function findCard(root: HTMLElement, look: string) {
  const marked = root.querySelector<HTMLElement>(`[data-look="${look}"]`)
  if (marked) return marked
  const table = root.querySelector<HTMLElement>(`[aria-label="${look}"]:has(table)`)
  if (table) return table.closest<HTMLElement>('.bg-card') ?? table
  const titles = [...root.querySelectorAll<HTMLElement>('h2, h3, p, span')]
  const text = (el: HTMLElement) => el.textContent?.trim() ?? ''
  const title = titles.find((el) => text(el) === look) ?? titles.find((el) => text(el).startsWith(look))
  return title?.closest<HTMLElement>('.bg-card') ?? undefined
}

/**
 * Rings the card titled `look` inside `root` and scrolls it into view once per `stop`.
 * Pages load lazily and cards swap as records change, so it keeps watching until the stop changes.
 */
export function useSpotlight(root: RefObject<HTMLElement | null>, look: string | undefined, stop: string) {
  useEffect(() => {
    const pane = root.current
    if (!pane || !look) return
    let card: HTMLElement | undefined
    let settle: number | undefined
    function mark() {
      if (!pane || !look || card?.isConnected) return
      card = findCard(pane, look)
      if (!card) return
      card.dataset.spot = ''
      if (settle !== undefined) return
      const show = () => card?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
      show()
      // Charts and lists above the card can still grow while the page loads, so check its place once more.
      settle = window.setTimeout(show, 700)
    }
    mark()
    const watcher = new MutationObserver(mark)
    watcher.observe(pane, { childList: true, subtree: true })
    return () => {
      watcher.disconnect()
      window.clearTimeout(settle)
      delete card?.dataset.spot
    }
  }, [root, look, stop])
}
