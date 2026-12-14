import { Component, Suspense, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { useFullscreen } from '../hooks/useFullscreen'
import { FullscreenButton } from '../ui/FullscreenButton'
import { Skeleton } from '../ui/States'
import { Tabs } from '../ui/Tabs'

let webgl: boolean | undefined
const hasWebgl = () => (webgl ??= !!document.createElement('canvas').getContext('webgl2'))

/** Shows the drawing when the 3D scene cannot start. */
class Fallback extends Component<{ plan: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    return this.state.failed ? this.props.plan : this.props.children
  }
}

const KEY = 'bea-view'
const MODES = [
  { value: '3d', label: '3D' },
  { value: '2d', label: '2D' },
] as const

interface View3DProps {
  /** The scene fills its frame. `full` is true in full screen. */
  scene: (full: boolean) => ReactNode
  /** The same content as a flat drawing: for the keyboard, print and browsers without WebGL. */
  plan: ReactNode
  /** Aspect ratio or height of the 3D frame. */
  className?: string
  /** Only the picture, without the switch and the full screen button. */
  bare?: boolean
}

/** A drawing that opens in 3D and switches to its flat plan. The last choice holds for the next drawing. */
export function View3D({ scene, plan, className = 'aspect-[5/3]', bare }: View3DProps) {
  const [mode, setMode] = useState<'3d' | '2d'>(() => (localStorage.getItem(KEY) === '2d' ? '2d' : '3d'))
  const [viewer, full, toggleFull] = useFullscreen<HTMLDivElement>()
  if (!hasWebgl()) return plan
  return (
    <div>
      {!bare && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs text-muted">{mode === '3d' ? 'Drag to turn' : 'Flat plan'}</span>
          <Tabs
            label="View"
            value={mode}
            options={MODES}
            onChange={(next) => {
              localStorage.setItem(KEY, next)
              setMode(next)
            }}
          />
        </div>
      )}
      {mode === '2d' ? (
        plan
      ) : (
        <div ref={viewer} className={cn('overflow-hidden bg-raised', full ? 'fixed inset-0 z-[1000]' : cn('relative rounded-panel border border-line', className))}>
          <Fallback plan={plan}>
            <Suspense fallback={<Skeleton className="h-full" />}>{scene(full)}</Suspense>
          </Fallback>
          {!bare && <FullscreenButton full={full} onToggle={toggleFull} />}
        </div>
      )}
    </div>
  )
}
