import { Link, useSearchParams } from 'react-router'
import { MODULE_IDS, MODULE_NAMES } from '@/domain/devices'
import { PageIntro } from '../../business/parts'
import { useSetParam } from '../../hooks/useParam'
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

/** Every requirement, its screen, what is simulated and what a viewer can do there. */
const ROWS: readonly Row[] = [
  { fr: 'FR-M1-01', priority: 'M', title: 'Integrated situational dashboard', route: '/operations', fidelity: 'I+S', proof: 'Flights, guests, assets, security and weather from the same records as their own pages' },
  { fr: 'FR-M1-02', priority: 'S', title: 'Connected 3D twin', route: '/operations/twin', fidelity: 'I+S', proof: 'Select a machine in 3D, see its devices and open its record; 2D fallback' },
  { fr: 'FR-M1-03', priority: 'M', title: 'Rule and AI alert engine', route: '/operations/incidents', fidelity: 'I+S', proof: 'ETA, device, weather and security events, acknowledgement, escalation ladder' },
  { fr: 'FR-M1-04', priority: 'S', title: 'What-if simulation', route: '/operations/simulator', fidelity: 'I+S', proof: 'Delay, storm, runway closure, saved scenarios, demo state untouched' },
  { fr: 'FR-M1-05', priority: 'M', title: 'Incident playbook and chronology', route: '/operations/incidents', fidelity: 'I', proof: 'Assign, verify, close, write the post-incident report and print it' },
  { fr: 'FR-M2-01', priority: 'M', title: 'AODB flight schedule', route: '/airside', fidelity: 'I+S', proof: 'One schedule with aircraft, route, guests, stand and milestones per flight' },
  { fr: 'FR-M2-02', priority: 'M', title: 'Slots and landing permits', route: '/airside/slots', fidelity: 'I', proof: 'Request online, decide, and the approved request becomes a flight' },
  { fr: 'FR-M2-03', priority: 'M', title: 'Stand allocation', route: '/airside/stands', fidelity: 'I+S', proof: 'Proposal by aircraft size and lounge distance, conflict check, manual choice' },
  { fr: 'FR-M2-04', priority: 'S', title: 'A-CDM milestones, TOBT and TSAT', route: '/airside/acdm', fidelity: 'I+S', proof: 'Target against actual per milestone, prediction with confidence' },
  { fr: 'FR-M2-05', priority: 'S', title: 'Turnaround monitoring by camera', route: '/airside/acdm', fidelity: 'I+S', proof: 'Fuelling, catering, boarding and pushback with late flags; drawn scenes, no video' },
  { fr: 'FR-M2-06', priority: 'M', title: 'FOD detection', route: '/airside/safety', fidelity: 'I+S', proof: 'Finding with position on the runway, dispatch, removal, inspection' },
  { fr: 'FR-M2-07', priority: 'M', title: 'Wildlife hazard management', route: '/airside/safety', fidelity: 'I+S', proof: 'Sightings, seasonal pattern, proposed action and dispatch' },
  { fr: 'FR-M2-08', priority: 'M', title: 'Aviation weather and impact', route: '/airside/weather', fidelity: 'I+S', proof: 'Synthetic AWOS, METAR and TAF, crosswind limits, effect per flight' },
  { fr: 'FR-M3-01', priority: 'M', title: 'Passenger app and portal', route: '/guest', fidelity: 'I', proof: 'Itinerary, booking, payment, requests, map, inbox on a phone' },
  { fr: 'FR-M3-02', priority: 'S', title: 'Consent-based One ID', route: '/guest/itinerary', fidelity: 'I+S', proof: 'Consent, face match or document at each checkpoint; no real biometrics' },
  { fr: 'FR-M3-03', priority: 'M', title: 'Multilingual AI concierge', route: '/passengers/concierge', fidelity: 'I+S', proof: 'Four languages, voice, live answers from records, handover to a person' },
  { fr: 'FR-M3-04', priority: 'M', title: 'VIP/CIP and lounge', route: '/passengers/lounge', fidelity: 'I', proof: 'Booking, QR pass, door scan, seat map, POS, kitchen, receipts, transfers' },
  { fr: 'FR-M3-05', priority: 'M', title: 'FBO services', route: '/passengers/fbo', fidelity: 'I', proof: 'Crew, hotel, baggage, catering and onward travel requests through their steps' },
  { fr: 'FR-M3-06', priority: 'S', title: 'Queue and density forecast', route: '/passengers/experience', fidelity: 'I+S', proof: 'Forecast from lounge occupancy, extra officer applied or automatic' },
  { fr: 'FR-M3-07', priority: 'C', title: 'Sentiment analytics', route: '/passengers/experience', fidelity: 'I+S', proof: 'Survey, app and review feedback, sentiment and follow-up' },
  { fr: 'FR-M4-01', priority: 'M', title: 'Video analytics', route: '/security', fidelity: 'I+S', proof: 'Intrusion, left item, behaviour and crowd detections that an officer confirms or rejects' },
  { fr: 'FR-M4-02', priority: 'M', title: 'Perimeter intrusion detection', route: '/security/perimeter', fidelity: 'I+S', proof: 'Thermal alarms by zone with the beach side, patrol dispatch, finding' },
  { fr: 'FR-M4-03', priority: 'M', title: 'Access control', route: '/security/access', fidelity: 'I+S', proof: 'Pass and biometric check per door, pass register, officer decision on exceptions' },
  { fr: 'FR-M4-04', priority: 'S', title: 'X-ray assistance', route: '/security/screening', fidelity: 'I+S', proof: 'The system marks items, the officer clears or checks the bag' },
  { fr: 'FR-M4-05', priority: 'M', title: 'Emergency response', route: '/security/emergency', fidelity: 'I', proof: 'Fire, crash, earthquake and tsunami plans, rescue units, headcount, notices' },
  { fr: 'FR-M4-06', priority: 'M', title: 'Safety management system', route: '/security/sms', fidelity: 'I', proof: 'Hazard report, 5 by 5 risk matrix, actions with owner and due date' },
  { fr: 'FR-M5-01', priority: 'M', title: 'Smart scheduling and rostering', route: '/ground/roster', fidelity: 'I+S', proof: 'Workload per hour, generated roster, conflict check, approval' },
  { fr: 'FR-M5-02', priority: 'S', title: 'GSE tracking and assignment', route: '/ground/gse', fidelity: 'I+S', proof: 'Positions that follow the clock, utilisation, assign from the map' },
  { fr: 'FR-M5-03', priority: 'M', title: 'Staff mobile app', route: '/staff', fidelity: 'I', proof: 'Tasks, evidence photo, blocked report, messages, pass scan, offline queue' },
  { fr: 'FR-M5-04', priority: 'S', title: 'SLA and vendor performance', route: '/ground/performance', fidelity: 'I', proof: 'Score from today\'s tasks, breaches with reasons, printable vendor report' },
  { fr: 'FR-M6-01', priority: 'M', title: 'EAM and CMMS', route: '/assets', fidelity: 'I', proof: 'Requests, work orders, checklists, parts, preventive plans, documents' },
  { fr: 'FR-M6-02', priority: 'M', title: 'Predictive condition warning', route: '/assets/predictive', fidelity: 'I+S', proof: 'Five asset classes, anomaly score and remaining life from stated rules' },
  { fr: 'FR-M6-03', priority: 'S', title: 'BMS and energy optimisation', route: '/assets/energy', fidelity: 'I+S', proof: 'Zone table, occupancy correlation, proposal that changes the numbers' },
  { fr: 'FR-M6-04', priority: 'S', title: 'Coastal corrosion monitoring', route: '/assets/environment', fidelity: 'I+S', proof: 'Readings per point, inspection work order' },
  { fr: 'FR-M6-05', priority: 'C', title: 'Renewable energy and battery', route: '/assets/environment', fidelity: 'I+S', proof: 'Generation per string, battery charge, proposed battery mode' },
  { fr: 'FR-M7-01', priority: 'S', title: 'Smart parking and valet', route: '/mobility/parking', fidelity: 'I+S', proof: 'Gate camera, bay map, fee by hour, QRIS at exit, valet steps' },
  { fr: 'FR-M7-02', priority: 'S', title: 'Ground transport orchestration', route: '/mobility', fidelity: 'I+S', proof: 'Limousine, shuttle, taxi and helicopter trips, fares, vehicle and driver change' },
  { fr: 'FR-M7-03', priority: 'C', title: 'Ferry Gilimanuk–Ketapang information', route: '/mobility/connections', fidelity: 'I+S', proof: 'Departures, onward options on Java, add to the itinerary' },
  { fr: 'FR-M7-04', priority: 'C', title: 'Traffic prediction and pickup', route: '/mobility/connections', fidelity: 'I+S', proof: 'Travel time and a proposed pickup for a trip' },
  { fr: 'FR-M8-01', priority: 'M', title: 'Automated aero and service billing', route: '/finance/billing', fidelity: 'I+S', proof: 'Charges from movements with demo tariffs and from verified services, VAT line' },
  { fr: 'FR-M8-02', priority: 'S', title: 'Tenant and concession', route: '/finance/tenants', fidelity: 'I', proof: 'Rent, monthly sales, share, concession invoice, POS sales of today' },
  { fr: 'FR-M8-03', priority: 'S', title: 'Revenue forecast and pricing', route: '/finance', fidelity: 'I+S', proof: 'Forecast, price proposal that opens a tariff draft' },
  { fr: 'FR-M8-04', priority: 'M', title: 'ERP, payment and reporting', route: '/finance/invoices', fidelity: 'I+S', proof: 'QRIS, card and account payment, credit note, journal, PNBP and VAT report' },
]

const PRIORITY: Record<Priority, { label: string; tone: Tone }> = { M: { label: 'Must', tone: 'accent' }, S: { label: 'Should', tone: 'info' }, C: { label: 'Could', tone: 'neutral' } }
const FIDELITY = { I: 'Interactive', 'I+S': 'Interactive, simulated inputs', S: 'Simulated' } as const

export function Coverage() {
  const [params, setParams] = useSearchParams()
  const priority = (params.get('priority') as Priority | null) ?? undefined
  const module = params.get('module') ?? undefined
  const set = useSetParam()
  const counts = ROWS.reduce<Partial<Record<Priority, number>>>((acc, r) => ({ ...acc, [r.priority]: (acc[r.priority] ?? 0) + 1 }), {})
  const shown = ROWS.filter((r) => (!priority || r.priority === priority) && (!module || r.fr.startsWith(`FR-${module}`)))
  return (
    <>
      <PageIntro simulated={false}>
        All {ROWS.length} requirements of modules M1 to M8, each linked to the screen that shows it. The mapping describes this demo and claims no compliance.
      </PageIntro>
      <Card>
        <CardHeader title={`${shown.length} requirements`} action={<FilterChips label="Priority" options={(['M', 'S', 'C'] as const).map((p) => ({ value: p, label: PRIORITY[p].label }))} value={priority} counts={counts} total={ROWS.length} onChange={(v) => set('priority', v)} />} />
        <FilterChips label="Module" className="mb-3" options={MODULE_IDS.map((m) => ({ value: m, label: `${m} ${MODULE_NAMES[m]}` }))} value={module} counts={Object.fromEntries(MODULE_IDS.map((m) => [m, ROWS.filter((r) => r.fr.startsWith(`FR-${m}`)).length]))} total={ROWS.length} onChange={(v) => set('module', v)} />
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
