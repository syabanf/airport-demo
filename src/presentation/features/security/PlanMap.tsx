import type { ReactNode } from 'react'

/** The airport plan on a 100 × 60 grid, beach side at the bottom. Pages draw their own layer on top. */
export function PlanMap({ label, children }: { label: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 100 60" role="img" aria-label={label} className="block w-full rounded-panel border border-line bg-raised">
      <path d="M0 50q6 -2 12.5 0t12.5 0t12.5 0t12.5 0t12.5 0t12.5 0t12.5 0t12.5 0V60H0z" fill="var(--color-info)" opacity={0.4} />
      <rect x={8} y={7} width={84} height={36} rx={1} fill="var(--color-card)" />
      <rect x={13} y={36} width={74} height={4} rx={0.6} fill="var(--color-control)" />
      <path d="M16 38H84" stroke="var(--color-muted)" strokeWidth={0.5} strokeDasharray="3 2" />
      <rect x={30} y={24} width={34} height={9} rx={0.8} fill="var(--color-control)" />
      <rect x={36} y={14} width={22} height={8} rx={0.8} fill="var(--color-hover)" />
      <rect x={66} y={12} width={22} height={10} rx={0.8} fill="none" stroke="var(--color-line-strong)" strokeDasharray="1.5 1" />
      <rect x={12} y={24} width={12} height={8} rx={0.8} fill="var(--color-hover)" />
      <g fontSize={2.6} fill="var(--color-muted)" textAnchor="middle">
        <text x={72} y={35.3}>Runway</text>
        <text x={47} y={29.4}>Apron</text>
        <text x={47} y={18.9}>Terminal</text>
        <text x={77} y={20}>Car park</text>
        <text x={18} y={28.8}>Utility</text>
        <text x={50} y={56}>Bali Strait</text>
      </g>
      {children}
    </svg>
  )
}
