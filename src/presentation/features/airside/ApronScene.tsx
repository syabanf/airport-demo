import { stepLabel, type StepId, type TurnStep } from '@/domain/airsideRules'
import { wita } from '@/domain/time'

/** Where each step shows up in the picture: the object, and the box the camera draws around it. */
const SPOTS: Record<StepId, { box: readonly [x: number, y: number, w: number, h: number]; shape: string }> = {
  chocks: { box: [402, 214, 44, 28], shape: 'M410 236h12l-4 -10h-6z M428 236h12l-4 -10h-6z' },
  stairs: { box: [128, 146, 58, 94], shape: 'M136 236L176 156h6v80z' },
  unloading: { box: [454, 158, 92, 82], shape: 'M460 222l66 -54l10 10l-60 50z M462 226h40v8h-40z' },
  cleaning: { box: [196, 186, 62, 54], shape: 'M202 232v-30h34l16 14v16z' },
  fueling: { box: [300, 180, 92, 60], shape: 'M306 230v-30q0 -10 10 -10h44v40z M364 230v-26h14l8 12v14z' },
  catering: { box: [222, 120, 70, 120], shape: 'M228 168v-40h56v40z M228 234v-22h56v22z M236 212l40 -44h6l-40 44z M276 212l-40 -44h-6l40 44z' },
  boarding: { box: [60, 176, 70, 64], shape: 'M72 232v-28h10v28z M92 232v-28h10v28z M112 232v-28h10v28z M77 190a6 6 0 1 0 .1 0z M97 190a6 6 0 1 0 .1 0z M117 190a6 6 0 1 0 .1 0z' },
  pushback: { box: [66, 196, 66, 44], shape: 'M72 232v-14h18v-14h22v14h14v14z' },
}

/** A drawn apron camera picture with the steps it has seen. The newest one carries the red box. */
export function ApronScene({ steps, camera, clock }: { steps: readonly TurnStep[]; camera: string; clock: string }) {
  const seen = steps.filter((x) => x.detection).toSorted((a, b) => Date.parse(a.detection?.at ?? '') - Date.parse(b.detection?.at ?? ''))
  const latest = seen.at(-1)
  // At pushback all other equipment has left the stand.
  const shown = latest?.id === 'pushback' ? [latest] : seen
  return (
    <svg viewBox="0 0 640 300" role="img" aria-label={`Drawn picture of ${camera} at ${wita(clock)}. Detected: ${seen.map((x) => x.label).join(', ') || 'the aircraft only'}.`} className="mx-auto block w-full max-w-2xl rounded-panel border border-line">
      <rect width="640" height="300" fill="var(--color-control)" />
      <rect y="206" width="640" height="94" fill="var(--color-line-strong)" />
      <path d="M0 206h640M40 262h560" stroke="var(--color-subtle)" strokeWidth="2" strokeDasharray="18 12" fill="none" />
      <path d="M120 168q10 -28 60 -30h300l52 -64h34l-18 76q-2 22 -34 24l-330 6q-56 0 -64 -12z" fill="var(--color-card)" stroke="var(--color-fg)" strokeWidth="2" />
      <path d="M300 168l110 34h30l-60 -38z" fill="var(--color-raised)" stroke="var(--color-fg)" strokeWidth="2" />
      <path d="M430 138h54q10 0 10 9t-10 9h-54z" fill="var(--color-raised)" stroke="var(--color-fg)" strokeWidth="2" />
      {Array.from({ length: 9 }, (_, i) => (
        <circle key={i} cx={206 + i * 24} cy={153} r={4.5} fill="var(--color-info)" />
      ))}
      <path d="M146 152h22l8 -10h-18z" fill="var(--color-info)" />
      <g stroke="var(--color-fg)" strokeWidth="3" fill="var(--color-fg)">
        <path d="M178 182v42M424 186v34" />
        <circle cx="178" cy="228" r="8" />
        <circle cx="424" cy="226" r="10" />
      </g>
      {shown.map((x) => {
        const { box, shape } = SPOTS[x.id]
        const [bx, by, w, h] = box
        const colour = x === latest ? 'var(--color-accent)' : 'var(--color-info-text)'
        const text = `${stepLabel(x.id)} ${Math.round((x.detection?.confidence ?? 0) * 100)}%`
        return (
          <g key={x.id}>
            <path d={shape} fill="var(--color-fg)" opacity="0.8" />
            <rect x={bx} y={by} width={w} height={h} fill="none" stroke={colour} strokeWidth="2.5" rx="3" />
            {x === latest && (
              <g>
                <rect x={bx} y={by - 22} width={text.length * 7.4 + 12} height="20" rx="4" fill="var(--color-accent-strong)" />
                <text x={bx + 6} y={by - 8} fontSize="12" fontWeight="600" fill="white">
                  {text}
                </text>
              </g>
            )}
          </g>
        )
      })}
      <text x="14" y="24" fontSize="13" fontWeight="600" fill="var(--color-fg)">
        {camera}
      </text>
      <text x="626" y="24" textAnchor="end" fontSize="13" fill="var(--color-fg)">
        {wita(clock)} WITA, drawn
      </text>
    </svg>
  )
}
