import { FOD_KINDS, placeOf, RUNWAY, type Finding, type FodKind } from '@/domain/airsideRules'
import { cn } from '@/lib/cn'
import { mapX, mapY, placeSightings, type RunwayMapProps } from './runwayPlan'

const PIN = 'absolute grid h-8 min-w-8 px-1 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full border-2 text-[11px] font-bold shadow-card'
const TONE: Partial<Record<Finding['status'], string>> = { New: 'border-card bg-accent-strong text-white', Dispatched: 'border-card bg-warning text-card', Removed: 'border-card bg-info text-ink' }

/** The example runway with findings at their distance and offset, or sightings in their zone. Each pin opens its record. */
export function RunwayMap({ findings, sightings, held, selected, onPick }: RunwayMapProps) {
  const placed = placeSightings(sightings)
  return (
    <div className="-mx-5 overflow-x-auto px-5">
      <div className="relative min-w-[680px]">
        <svg viewBox="0 0 1000 260" role="img" aria-label={`Drawing of ${RUNWAY.name}, ${RUNWAY.lengthM} m long, ${held ? 'on hold' : 'open'}. The sea is at the top, the apron at the bottom.`} className="block w-full rounded-panel border border-line">
          <rect width="1000" height="260" fill="var(--color-raised)" />
          <rect width="1000" height="44" fill="var(--color-info-soft)" />
          <text x="16" y="27" fontSize="14" fill="var(--color-info-text)">Sea side</text>
          <path d="M200 156v34h600v-34" stroke="var(--color-line-strong)" strokeWidth="14" fill="none" strokeLinejoin="round" />
          <rect x="300" y="198" width="300" height="50" rx="6" fill="var(--color-control)" />
          <text x="316" y="229" fontSize="14" fill="var(--color-muted)">Apron</text>
          <rect x="60" y="76" width="880" height="80" rx="3" fill="var(--color-fg)" opacity="0.85" />
          {held && <rect x="60" y="76" width="880" height="80" rx="3" fill="none" stroke="var(--color-danger)" strokeWidth="6" strokeDasharray="22 12" />}
          <path d="M150 116h700" stroke="var(--color-card)" strokeWidth="3" strokeDasharray="30 20" />
          {[88, 100, 124, 136].map((y) => (
            <path key={y} d={`M70 ${y}h26M904 ${y}h26`} stroke="var(--color-card)" strokeWidth="5" />
          ))}
          <text x="112" y="123" fontSize="20" fontWeight="700" fill="var(--color-card)">10</text>
          <text x="866" y="123" fontSize="20" fontWeight="700" fill="var(--color-card)">28</text>
          {[0, 500, 1000, 1500, 2000].map((d) => (
            <text key={d} x={mapX(d)} y="66" fontSize="12" textAnchor="middle" fill="var(--color-muted)">{d} m</text>
          ))}
        </svg>
        {findings.map((f) => (
          <button key={f.id} type="button" aria-pressed={f.id === selected} aria-label={`${f.id}: ${FOD_KINDS[f.kind]}, ${placeOf(f)}, ${f.status}`} title={`${f.id}, ${placeOf(f)}`} onClick={() => onPick(f.id)} style={{ left: `${mapX(f.distanceM) / 10}%`, top: `${mapY(f.offsetM) / 2.6}%` }} className={cn(PIN, TONE[f.status], f.id === selected && 'ring-2 ring-fg ring-offset-2 ring-offset-card')}>
            {f.id.slice(4)}
          </button>
        ))}
        {placed.map(({ x, left, top }) => (
          <button key={x.id} type="button" aria-pressed={x.id === selected} aria-label={`${x.id}: ${x.count} ${x.species.toLowerCase()} at ${x.zone.toLowerCase()}, risk ${x.risk.toLowerCase()}`} title={`${x.count} × ${x.species}`} onClick={() => onPick(x.id)} style={{ left: `${left / 10}%`, top: `${top / 2.6}%` }} className={cn(PIN, 'border-card', x.risk === 'High' ? 'bg-accent-strong text-white' : x.risk === 'Medium' ? 'bg-warning text-card' : 'bg-info text-ink', x.id === selected && 'ring-2 ring-fg ring-offset-2 ring-offset-card')}>
            {x.count}
          </button>
        ))}
      </div>
    </div>
  )
}

const OBJECT: Record<FodKind, string> = {
  bolt: 'M84 62l18 -10l18 10v20l-18 10l-18 -10z M96 92h12v46h-12z M96 102h12M96 112h12M96 122h12',
  tyre: 'M52 110q24 -56 92 -44l-10 26q-38 -8 -52 30z M74 84l8 14M98 72l4 16M122 68v16',
  plastic: 'M44 66l34 -12l30 16l38 -10l12 38l-24 34l-42 -10l-34 16l-22 -34z M78 54l12 78M108 70l-14 52',
  stone: 'M62 100l18 -34l38 -8l28 26l-6 34l-34 18l-36 -8z M80 66l22 26l44 -8M102 92l4 44',
  tool: 'M52 124l62 -58q-6 -20 14 -28l-2 18l12 8l14 -10q4 22 -18 28l-62 58q-14 4 -20 -4z',
}
/** A drawn close-up of the object, with a scale and the radar box. */
export function FodPicture({ finding }: { finding: Finding }) {
  return (
    <svg viewBox="0 0 200 180" role="img" aria-label={`Drawn close-up of the object: ${FOD_KINDS[finding.kind]}, ${finding.sizeCm} cm`} className="block w-full max-w-64 rounded-panel border border-line">
      <rect width="200" height="180" fill="var(--color-line-strong)" />
      <path d="M150 0v180" stroke="var(--color-card)" strokeWidth="10" opacity="0.7" />
      <path d={OBJECT[finding.kind]} fill="var(--color-fg)" stroke="var(--color-card)" strokeWidth="2" strokeLinejoin="round" />
      <rect x="36" y="32" width="126" height="116" fill="none" stroke="var(--color-accent)" strokeWidth="3" rx="3" />
      <path d="M36 164h126M36 159v10M162 159v10" stroke="var(--color-fg)" strokeWidth="2" />
      <text x="36" y="24" fontSize="12" fontWeight="600" fill="var(--color-fg)">{Math.round(finding.confidence * 100)}%</text>
      <text x="162" y="24" fontSize="12" textAnchor="end" fill="var(--color-fg)">{finding.sizeCm} cm</text>
    </svg>
  )
}
