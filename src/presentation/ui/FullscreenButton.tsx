import { Maximize2, Minimize2 } from 'lucide-react'
import { Button } from './Button'

/** Corner button for a viewer that uses `useFullscreen`. */
export function FullscreenButton({ full, onToggle }: { full: boolean; onToggle: () => void }) {
  const label = full ? 'Exit full screen' : 'Full screen'
  const Icon = full ? Minimize2 : Maximize2
  return (
    <Button variant="solid" size="icon" className="absolute right-3 bottom-3" aria-label={label} title={label} onClick={onToggle}>
      <Icon aria-hidden className="size-4" />
    </Button>
  )
}
