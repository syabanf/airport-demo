import { useMemo } from 'react'
import { encode } from 'uqr'
import { cn } from '@/lib/cn'

/** A scannable QR code. It stays black on white in both themes, because scanners need the contrast. */
export function QrCode({ text, label, className }: { text: string; label: string; className?: string }) {
  const { size, path } = useMemo(() => {
    const qr = encode(text, { ecc: 'M', border: 2 })
    return { size: qr.size, path: qr.data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join('') }
  }, [text])
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges" className={cn('block aspect-square w-48 rounded-xl bg-white', className)}>
      <path d={path} fill="#000" />
    </svg>
  )
}
