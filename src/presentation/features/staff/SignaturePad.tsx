import { useRef, useState, type PointerEvent } from 'react'
import { Eraser } from 'lucide-react'
import { Button } from '../../ui/Button'

const WIDTH = 300
const HEIGHT = 120

/** A finger or mouse draws one SVG path. `onChange` gets the path after every stroke. */
export function SignaturePad({ path, onChange }: { path: string; onChange: (path: string) => void }) {
  const [stroke, setStroke] = useState('')
  const drawing = useRef(false)
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return `${Math.round(((e.clientX - box.left) / box.width) * WIDTH)} ${Math.round(((e.clientY - box.top) / box.height) * HEIGHT)}`
  }
  function finish() {
    if (!drawing.current) return
    drawing.current = false
    onChange(path + stroke)
    setStroke('')
  }
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={path ? 'Signature drawn' : 'Signature field, empty'}
        className="block w-full cursor-crosshair touch-none rounded-panel border border-dashed border-line-strong bg-raised"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drawing.current = true
          setStroke(`M${point(e)}`)
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return
          const next = `L${point(e)}`
          setStroke((s) => s + next)
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
      >
        <path d="M20 96H280" stroke="var(--color-line-strong)" />
        <path d={path + stroke || 'M0 0'} fill="none" stroke="var(--color-fg)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {path && (
        <Button size="icon-sm" variant="card" aria-label="Clear the signature" className="absolute top-2 right-2" onClick={() => onChange('')}>
          <Eraser aria-hidden className="size-4" />
        </Button>
      )}
    </div>
  )
}
