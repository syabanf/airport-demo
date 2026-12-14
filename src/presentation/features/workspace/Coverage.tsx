import { Link, useSearchParams } from 'react-router'
import { PageIntro } from '../../business/parts'
import { Tag, type Tone } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'

type Priority = 'M' | 'S' | 'C'
interface Row {
  fr: string
  priority: Priority
  title: string
  route: string
  fidelity: 'I' | 'I+S' | 'S'
  proof: string
}

/** Blueprint §17: every SRS requirement in scope, its screen, fidelity and what the demo proves. */
const ROWS: readonly Row[] = [
  { fr: 'FR-M1-01', priority: 'M', title: 'Integrated situational dashboard', route: '/operations', fidelity: 'I+S', proof: 'Flight, service, asset, weather and mock AVSEC in one view' },
  { fr: 'FR-M1-02', priority: 'S', title: 'Connected conceptual twin', route: '/operations/twin', fidelity: 'I+S', proof: 'GPU selection and status propagation; 3D with a labelled 2D fallback' },
  { fr: 'FR-M1-03', priority: 'M', title: 'Rule and AI alert engine', route: '/operations/incidents', fidelity: 'I+S', proof: 'ETA and condition events, acknowledgement, escalation, owner' },
  { fr: 'FR-M1-04', priority: 'S', title: 'What-if simulation', route: '/operations/simulator', fidelity: 'I+S', proof: 'Baseline vs delay scenario without changing demo state' },
  { fr: 'FR-M1-05', priority: 'M', title: 'Incident playbook and chronology', route: '/operations/incidents', fidelity: 'I', proof: 'Assign, verify, resolve, close' },
  { fr: 'FR-M3-01', priority: 'M', title: 'Passenger app and portal', route: '/guest', fidelity: 'I', proof: 'Itinerary, booking, wayfinding hint, notifications' },
  { fr: 'FR-M3-02', priority: 'S', title: 'Consent-based One ID', route: '/guest/profile', fidelity: 'I+S', proof: 'Consent, withdrawal, manual alternative; no real biometrics' },
  { fr: 'FR-M3-03', priority: 'M', title: 'Multilingual AI concierge', route: '/passengers/concierge', fidelity: 'I+S', proof: 'FAQ, quotation, confirmation, unsupported intent handover' },
  { fr: 'FR-M3-04', priority: 'M', title: 'VIP/CIP and lounge', route: '/passengers/lounge', fidelity: 'I', proof: 'Capacity, preference, reservation, transfer' },
  { fr: 'FR-M3-05', priority: 'M', title: 'FBO services', route: '/passengers/fbo', fidelity: 'I', proof: 'Catalogue and order workflow; five core lines exercised' },
  { fr: 'FR-M3-06', priority: 'S', title: 'Queue and density forecast', route: '/passengers/experience', fidelity: 'I+S', proof: 'Synthetic occupancy forecast and staffing recommendation' },
  { fr: 'FR-M3-07', priority: 'C', title: 'Sentiment analytics', route: '/passengers/experience', fidelity: 'I+S', proof: 'Synthetic feedback, sentiment and follow-up' },
  { fr: 'FR-M5-01', priority: 'M', title: 'Smart scheduling and rostering', route: '/ground/roster', fidelity: 'I+S', proof: 'Conflict-aware assignment proposal and approval' },
  { fr: 'FR-M5-02', priority: 'S', title: 'GSE tracking and assignment', route: '/ground/gse', fidelity: 'I+S', proof: 'Synthetic location, utilisation and reassignment' },
  { fr: 'FR-M5-03', priority: 'M', title: 'Staff mobile app', route: '/staff', fidelity: 'I', proof: 'Start, checklist, submit, verify; simulated offline' },
  { fr: 'FR-M5-04', priority: 'S', title: 'SLA and vendor performance', route: '/ground/performance', fidelity: 'I', proof: 'Vendor SLA from task records' },
  { fr: 'FR-M6-01', priority: 'M', title: 'EAM/CMMS registry', route: '/assets/registry', fidelity: 'I', proof: 'History, work orders, document placeholder, status' },
  { fr: 'FR-M6-02', priority: 'M', title: 'Predictive condition warning', route: '/assets/predictive', fidelity: 'I+S', proof: 'Synthetic trend and rule, engineer action; no model accuracy claim' },
  { fr: 'FR-M6-03', priority: 'S', title: 'BMS and energy optimisation', route: '/assets/energy', fidelity: 'I+S', proof: 'Mock BMS data, occupancy correlation, proposal' },
  { fr: 'FR-M6-04', priority: 'S', title: 'Coastal corrosion monitoring', route: '/assets/environment', fidelity: 'I+S', proof: 'Synthetic coastal condition and inspection record' },
  { fr: 'FR-M6-05', priority: 'C', title: 'Renewable energy and battery', route: '/assets/environment', fidelity: 'S', proof: 'Generation, SOC, energy balance sample' },
  { fr: 'FR-M7-01', priority: 'S', title: 'Smart parking and valet', route: '/mobility/parking', fidelity: 'I+S', proof: 'Capacity, reservation, mock ANPR, tariff preview' },
  { fr: 'FR-M7-02', priority: 'S', title: 'Ground transport orchestration', route: '/mobility', fidelity: 'I+S', proof: 'Vehicle assignment and reschedule; helicopter partner conceptual' },
  { fr: 'FR-M7-03', priority: 'C', title: 'Ferry Gilimanuk–Ketapang information', route: '/mobility/connections', fidelity: 'S', proof: 'Mock ferry and multimodal itinerary' },
  { fr: 'FR-M7-04', priority: 'C', title: 'Traffic prediction and pickup', route: '/mobility/connections', fidelity: 'I+S', proof: 'Synthetic ETA and pickup recommendation' },
  { fr: 'FR-M8-01', priority: 'M', title: 'Automated aero and service billing', route: '/finance/billing', fidelity: 'I+S', proof: 'Mock movement charges and verified service charges, tariff snapshot' },
  { fr: 'FR-M8-02', priority: 'S', title: 'Tenant and concession', route: '/finance/tenants', fidelity: 'I', proof: 'Contract share calculation' },
  { fr: 'FR-M8-03', priority: 'S', title: 'Revenue forecast and pricing', route: '/finance', fidelity: 'I+S', proof: 'Volume simulation and tariff approval' },
  { fr: 'FR-M8-04', priority: 'M', title: 'ERP, payment and reporting', route: '/finance/invoices', fidelity: 'I+S', proof: 'Posting status and audit; tax and PNBP conceptual only' },
]

const PRIORITY: Record<Priority, { label: string; tone: Tone }> = { M: { label: 'Must', tone: 'accent' }, S: { label: 'Should', tone: 'info' }, C: { label: 'Could', tone: 'neutral' } }
const FIDELITY = { I: 'Interactive', 'I+S': 'Interactive, simulated inputs', S: 'Simulated' } as const

export function Coverage() {
  const [params, setParams] = useSearchParams()
  const priority = (params.get('priority') as Priority | null) ?? undefined
  const counts = ROWS.reduce<Partial<Record<Priority, number>>>((acc, r) => ({ ...acc, [r.priority]: (acc[r.priority] ?? 0) + 1 }), {})
  const shown = ROWS.filter((r) => !priority || r.priority === priority)
  return (
    <>
      <PageIntro simulated={false}>
        All 29 SRS requirements for M1, M3, M5, M6, M7 and M8, each mapped to the screen that represents it. The mapping is a proposed demo representation, not a compliance claim.
      </PageIntro>
      <Card>
        <CardHeader title={`${shown.length} requirements`} action={<FilterChips label="Priority" options={(['M', 'S', 'C'] as const).map((p) => ({ value: p, label: PRIORITY[p].label }))} value={priority} counts={counts} total={ROWS.length} onChange={(v) => setParams(v ? { priority: v } : {}, { replace: true })} />} />
        {shown.length === 0 ? (
          <EmptyState title="No requirements match" action={<Button size="sm" variant="soft" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>} />
        ) : (
          <ul className="divide-y divide-line">
            {shown.map((r) => (
              <li key={r.fr} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-4">
                <span className="w-24 shrink-0 font-mono text-xs font-semibold">{r.fr}</span>
                <Tag tone={PRIORITY[r.priority].tone} className="w-14 justify-center">
                  {PRIORITY[r.priority].label}
                </Tag>
                <span className="min-w-0 flex-1">
                  <Link to={r.route} className="text-sm font-medium hover:underline">
                    {r.title}
                  </Link>
                  <span className="block text-xs text-muted">{r.proof}</span>
                </span>
                <span className="text-xs text-muted sm:w-48 sm:text-right">{FIDELITY[r.fidelity]}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
