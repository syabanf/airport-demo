import type { ReactNode } from 'react'
import { flagged, type BagItem, type ScreenedBag } from '@/domain/avsecModel'

const ORGANIC = 'var(--color-warning)'
const METAL = 'var(--color-info-text)'
const MIXED = 'var(--color-success)'

/** Items in the colours of a security X-ray: orange organic, blue metal, green mixed. Drawn in a unit box. */
const SHAPES: Record<BagItem['shape'], ReactNode> = {
  laptop: (
    <g fill={MIXED}>
      <rect width={100} height={100} rx={6} opacity={0.35} />
      <rect x={8} y={10} width={84} height={50} rx={3} opacity={0.5} />
      <rect x={14} y={68} width={30} height={20} fill={METAL} opacity={0.7} />
      <rect x={52} y={68} width={34} height={20} fill={METAL} opacity={0.5} />
    </g>
  ),
  clothes: <path d="M8 20Q30 -4 52 12T96 18Q104 60 88 88Q50 106 14 90Q-6 56 8 20z" fill={ORGANIC} opacity={0.28} />,
  phone: (
    <g fill={MIXED}>
      <rect width={100} height={100} rx={14} opacity={0.6} />
      <rect x={24} y={34} width={52} height={50} fill={METAL} opacity={0.7} />
    </g>
  ),
  bottle: (
    <g fill={ORGANIC}>
      <rect x={34} width={32} height={18} rx={4} opacity={0.9} />
      <path d="M34 18h32q28 12 28 34v36q0 12 -14 12H20q-14 0 -14 -12V52q0 -22 28 -34z" opacity={0.65} />
    </g>
  ),
  keys: (
    <g fill="none" stroke={METAL} strokeWidth={9}>
      <circle cx={28} cy={50} r={20} />
      <path d="M48 46L96 22M48 54L96 80M76 32l8 14M78 70l10 -12" />
    </g>
  ),
  scissors: (
    <g fill="none" stroke={METAL} strokeWidth={7}>
      <circle cx={16} cy={26} r={13} />
      <circle cx={16} cy={76} r={13} />
      <path d="M27 34L98 74M27 68L98 28" strokeWidth={10} />
    </g>
  ),
  book: (
    <g fill={ORGANIC}>
      <rect width={100} height={100} rx={5} opacity={0.5} />
      <rect width={14} height={100} opacity={0.6} />
    </g>
  ),
  shoes: (
    <g fill={ORGANIC} opacity={0.5}>
      <path d="M0 10h26q8 22 30 26q22 4 22 24H0z" />
      <path d="M22 44h26q8 22 30 26q22 4 22 24H22z" />
    </g>
  ),
  battery: (
    <g fill={METAL}>
      <rect width={100} height={100} rx={10} opacity={0.35} />
      {[10, 40, 70].map((x) => (
        <rect key={x} x={x} y={14} width={20} height={72} rx={6} opacity={0.85} />
      ))}
    </g>
  ),
}

/** One bag on the belt, on a 100 × 64 frame, with a box on the item the AI marked. */
export function XRay({ bag }: { bag: ScreenedBag }) {
  const mark = flagged(bag)
  const label = mark?.flag && `${mark.flag.category} ${mark.flag.confidence}%`
  return (
    <svg viewBox="0 0 100 64" role="img" aria-label={`X-ray of ${bag.id}. Inside: ${bag.items.map((i) => i.shape).join(', ')}. ${label ? `Marked: ${label}` : 'Nothing marked'}`} className="block w-full rounded-panel border border-line bg-raised">
      <path d="M40 8V4q0 -2 2 -2h16q2 0 2 2v4" fill="none" stroke="var(--color-line-strong)" strokeWidth={2} />
      <rect x={10} y={8} width={80} height={52} rx={7} fill="var(--color-card)" stroke="var(--color-line-strong)" strokeWidth={1.4} />
      {bag.items.map((i, n) => (
        <svg key={n} x={i.x} y={i.y} width={i.w} height={i.h} viewBox="0 0 100 100" preserveAspectRatio="none">
          {SHAPES[i.shape]}
        </svg>
      ))}
      {mark && label && (
        <g>
          <rect x={mark.x - 1.5} y={mark.y - 1.5} width={mark.w + 3} height={mark.h + 3} rx={1} fill="none" stroke="var(--color-danger)" strokeWidth={0.9} />
          <rect x={Math.min(mark.x - 1.5, 97 - label.length * 1.9)} y={mark.y - 7.5} width={label.length * 1.9 + 2} height={5.4} rx={1} fill="var(--color-invert)" />
          <text x={Math.min(mark.x - 1.5, 97 - label.length * 1.9) + 1.2} y={mark.y - 3.7} fontSize={3.3} fontWeight={600} fill="var(--color-on-invert)">
            {label}
          </text>
        </g>
      )}
    </svg>
  )
}
