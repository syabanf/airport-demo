import { cn } from '@/lib/cn'

/** [label, value, note] */
export type Fact = readonly [string, string, string]

/** Read-only figure tiles for synthetic samples that have no records behind them. */
export function FactTiles({ tiles, className }: { tiles: readonly Fact[]; className?: string }) {
  return (
    <div className={cn('grid grid-cols-2 gap-3 lg:grid-cols-4', className)}>
      {tiles.map(([label, value, sub]) => (
        <div key={label} className="rounded-card border border-line bg-card p-4 shadow-card">
          <p className="text-xs text-muted">{label}</p>
          <p className="mt-2 text-[24px] leading-none font-medium tabular">{value}</p>
          <p className="mt-1.5 text-xs text-muted">{sub}</p>
        </div>
      ))}
    </div>
  )
}
