import { TASK_TEMPLATES } from './catalogue'
import type { DemoState } from './model'
import { loungeAvailable, parkingCounts } from './rules'
import { addMin, wita } from './time'

/** FR-M1-04 what-if. A pure preview: it reads the state and never changes it. */
export type ScenarioKind = 'delay' | 'facility' | 'surge'
export interface WhatIfInput {
  kind: ScenarioKind
  delayMin: number
  extraFlights: number
}
export interface WhatIfRow {
  metric: string
  baseline: string
  scenario: string
  worse: boolean
}
export interface WhatIfResult {
  rows: WhatIfRow[]
  timeline: { task: string; baseline: string; scenario: string; conflict?: string }[]
  risk: string
}

export function whatIf(s: DemoState, input: WhatIfInput): WhatIfResult {
  const flight = s.flights.find((f) => f.id === 'FLT-001')
  const eta = flight?.estimatedAt ?? s.clock
  const delay = input.kind === 'delay' ? input.delayMin : 0
  const timeline = TASK_TEMPLATES.map((t) => {
    const base = addMin(eta, t.startOffset)
    const next = addMin(eta, t.startOffset + delay)
    const fixed = t.code === 'SVC-VLT' && delay > 45
    return { task: `${t.id} ${t.name}`, baseline: wita(base), scenario: fixed ? wita(base) : wita(next), conflict: fixed ? 'Fixed valet booking: conflict, not shifted' : undefined }
  })
  const gpuFree = s.assets.filter((a) => a.type === 'GPU' && a.availability === 'Available').length
  const gpuScenario = input.kind === 'facility' ? Math.max(0, gpuFree - 1) : gpuFree
  const loungeFree = loungeAvailable(s, 'LNG-A')
  const surgeGuests = input.kind === 'surge' ? input.extraFlights * 3 : 0
  const staffLoad = 5 + (input.kind === 'surge' ? input.extraFlights * 5 : 0)
  const park = parkingCounts(s)
  const rows: WhatIfRow[] = [
    { metric: 'DEMO-101 service window', baseline: `${wita(addMin(eta, -15))}–${wita(addMin(eta, 50))}`, scenario: `${wita(addMin(eta, -15 + delay))}–${wita(addMin(eta, 50 + delay))}`, worse: delay > 0 },
    { metric: 'Free GPUs', baseline: String(gpuFree), scenario: String(gpuScenario), worse: gpuScenario < gpuFree },
    { metric: 'Lounge A free seats', baseline: String(loungeFree), scenario: String(loungeFree - surgeGuests), worse: surgeGuests > 0 },
    { metric: 'Ground tasks to staff', baseline: '5', scenario: String(staffLoad), worse: staffLoad > 5 },
    { metric: 'Parking available', baseline: String(park.available), scenario: String(Math.max(0, park.available - input.extraFlights * (input.kind === 'surge' ? 2 : 0))), worse: input.kind === 'surge' && input.extraFlights > 0 },
  ]
  const risk =
    input.kind === 'facility'
      ? gpuScenario === 0
        ? 'No GPU left for DEMO-101. Ground handling would block.'
        : 'One GPU remains. A second failure would block ground handling.'
      : input.kind === 'surge'
        ? loungeFree - surgeGuests < 0
          ? `Lounge A short by ${surgeGuests - loungeFree} seats. Offer Lounge B or later slots.`
          : 'Capacity holds, but staff load rises. Review the roster.'
        : delay > 45
          ? 'Fixed valet booking conflicts. Ask the concierge to rebook.'
          : 'Windows shift with the ETA. No conflict expected.'
  return { rows, timeline, risk }
}
