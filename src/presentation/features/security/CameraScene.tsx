import type { ReactNode } from 'react'
import type { Detection, DetectionKind } from '@/domain/avsecModel'

const BOX = { low: 'var(--color-info)', medium: 'var(--color-warning)', high: 'var(--color-danger)' } as const
const LINE = 'var(--color-line-strong)'
const FLOOR = 'var(--color-control)'
const SHAPE = 'var(--color-subtle)'

/** A person as a plain shape: no face, no features. */
function Figure({ x, y, h, tone = SHAPE }: { x: number; y: number; h: number; tone?: string }) {
  return (
    <g fill={tone}>
      <circle cx={x} cy={y + h * 0.14} r={h * 0.13} />
      <rect x={x - h * 0.16} y={y + h * 0.31} width={h * 0.32} height={h * 0.66} rx={h * 0.13} />
    </g>
  )
}
function Car({ x, y }: { x: number; y: number }) {
  return (
    <g fill={SHAPE} opacity={0.7}>
      <rect x={x} y={y + 3} width={17} height={6} rx={2} />
      <path d={`M${x + 3} ${y + 3}l2.5 -3.5h6l2.5 3.5z`} />
      <circle cx={x + 4} cy={y + 9} r={1.8} fill="var(--color-fg)" />
      <circle cx={x + 13} cy={y + 9} r={1.8} fill="var(--color-fg)" />
    </g>
  )
}

const PLACES: Record<string, ReactNode> = {
  'Terminal entrance': (
    <>
      <rect y={46} width={100} height={14} fill={FLOOR} />
      <rect x={6} y={8} width={88} height={5} rx={1} fill={LINE} />
      {[14, 34, 58, 78].map((x) => (
        <rect key={x} x={x} y={15} width={10} height={31} fill="none" stroke={LINE} />
      ))}
      <Figure x={74} y={30} h={18} />
      <Figure x={88} y={32} h={17} />
    </>
  ),
  'Baggage hall': (
    <>
      <rect y={42} width={100} height={18} fill={FLOOR} />
      <rect x={4} y={34} width={64} height={10} rx={5} fill="none" stroke={LINE} strokeWidth={2} />
      {[12, 28, 44].map((x) => (
        <rect key={x} x={x} y={29} width={9} height={7} rx={1.5} fill={SHAPE} opacity={0.6} />
      ))}
      <path d="M72 14V58" stroke="var(--color-warning)" strokeDasharray="2 2" />
      <text x={74} y={12} fontSize={3.2} fill="var(--color-muted)">
        Staff only
      </text>
      <rect x={86} y={16} width={10} height={26} fill="none" stroke={LINE} />
    </>
  ),
  'Car park gate': (
    <>
      <rect y={34} width={100} height={26} fill={FLOOR} />
      <path d="M0 47H100" stroke={LINE} strokeDasharray="5 4" />
      <rect x={30} y={26} width={5} height={14} rx={1} fill={LINE} />
      <path d="M33 29L78 24" stroke="var(--color-danger)" strokeWidth={1.4} strokeDasharray="5 3" />
      <Car x={6} y={46} />
      <Car x={74} y={48} />
    </>
  ),
  'Coastal fence': (
    <>
      <rect width={100} height={60} fill="var(--color-info-soft)" />
      <path d="M0 18q8 -4 16 0t16 0t16 0t16 0t16 0t20 0V30H0z" fill="var(--color-info)" opacity={0.35} />
      <path d="M0 27q8 -3 16 0t16 0t16 0t16 0t16 0t20 0V60H0z" fill={FLOOR} />
      {Array.from({ length: 11 }, (_, i) => (
        <path key={i} d={`M${i * 10} 34V50`} stroke={LINE} strokeWidth={1.2} />
      ))}
      <path d="M0 37H100M0 42H100M0 47H100" stroke={LINE} strokeWidth={0.6} />
    </>
  ),
}

const WARM = 'var(--color-warning)'
function Subject({ kind, box: { x, y, w, h } }: { kind: DetectionKind; box: Detection['box'] }) {
  if (kind === 'Unattended bag')
    return (
      <g fill={WARM}>
        <rect x={x + w * 0.2} y={y + h * 0.35} width={w * 0.6} height={h * 0.55} rx={1.2} />
        <path d={`M${x + w * 0.38} ${y + h * 0.35}v-2h${w * 0.24}v2`} fill="none" stroke={WARM} />
      </g>
    )
  if (kind === 'Crowd density') return [0.1, 0.24, 0.38, 0.52, 0.66, 0.8, 0.93].map((f, i) => <Figure key={f} x={x + w * f} y={y + (i % 2 ? 7 : 3)} h={h * 0.72} tone={WARM} />)
  return <Figure x={x + w / 2} y={y + h * 0.08} h={h * 0.86} tone={WARM} />
}

/** What one camera sees, drawn as shapes on a 100 × 60 frame, with a box around each detection. */
export function CameraScene({ location, detections, label }: { location: string; detections: readonly Detection[]; label: string }) {
  return (
    <svg viewBox="0 0 100 60" role="img" aria-label={`${label}. ${detections.length ? detections.map((d) => `${d.kind}, ${d.confidence}% confidence`).join('. ') : 'Nothing marked'}`} className="block w-full rounded-panel border border-line bg-raised">
      {PLACES[location] ?? <rect y={44} width={100} height={16} fill={FLOOR} />}
      {detections.map((d) => {
        const { x, y, w, h } = d.box
        const text = `${d.kind} ${d.confidence}%`
        return (
          <g key={d.id}>
            <Subject kind={d.kind} box={d.box} />
            <rect x={x} y={y} width={w} height={h} rx={1} fill="none" stroke={BOX[d.severity]} strokeWidth={0.8} />
            <rect x={Math.min(x, 98 - text.length * 1.9)} y={y - 5.5} width={text.length * 1.9 + 2} height={5} rx={1} fill="var(--color-invert)" />
            <text x={Math.min(x, 98 - text.length * 1.9) + 1.2} y={y - 2} fontSize={3.3} fontWeight={600} fill="var(--color-on-invert)">
              {text}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
