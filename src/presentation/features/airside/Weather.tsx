import { lazy, useState } from 'react'
import { Link } from 'react-router'
import { BellRing, Check, CloudLightning, CloudSun, Wind, X } from 'lucide-react'
import { weatherNow } from '@/domain/airside'
import { AIRCRAFT_SIZES, components, metar, needsDecision, observation, RUNWAY, SIZES, taf, weatherImpacts, windCheck, type WeatherImpact, type WeatherLevel, type WindCheck } from '@/domain/airsideRules'
import { deviceDown } from '@/domain/devices'
import { diffMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { Kpi, KpiRow, LinkButton, PageIntro, ReasonDialog, RecLink, RoleHint, SimTag, TableWrap, td, th } from '../../business/parts'
import { seriesColor } from '../../charts/colors'
import { LineChart } from '../../charts/LineChart'
import { useAct, useDemo } from '../../hooks/demo'
import { Dot, Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'
import { View3D } from '../../three/View3D'
import { Facts, Proposal } from './parts'

const WindScene = lazy(() => import('./WindScene'))

const LEVELS: readonly { level: WeatherLevel; label: string; Icon: typeof Wind }[] = [
  { level: 'normal', label: 'Calm', Icon: CloudSun },
  { level: 'strong-wind', label: 'Strong wind', Icon: Wind },
  { level: 'storm', label: 'Storm', Icon: CloudLightning },
]
const STATE = {
  ok: { tone: 'success', label: 'Under the limit' },
  close: { tone: 'warning', label: 'Gusts over the limit' },
  above: { tone: 'danger', label: 'Over the limit' },
} as const
const WindTag = ({ check }: { check: WindCheck }) => <Tag tone={STATE[check.state].tone}>{STATE[check.state].label}</Tag>

/** Compass with the runway at its heading and an arrow that flies with the wind. */
function WindRose({ dir, kt, gust }: { dir: number; kt: number; gust: number }) {
  const { cross, head } = components(dir, kt)
  return (
    <svg viewBox="0 0 240 240" role="img" aria-label={`Wind from ${dir} degrees at ${kt} knots, gusts ${gust}. Across ${RUNWAY.name}: ${cross} knots. Along it: ${Math.abs(head)} knots.`} className="mx-auto block w-full max-w-72">
      <circle cx="120" cy="120" r="104" fill="var(--color-raised)" stroke="var(--color-line-strong)" strokeWidth="2" />
      {Array.from({ length: 36 }, (_, i) => (
        <path key={i} d={i % 9 ? 'M120 18v6' : 'M120 18v12'} stroke="var(--color-subtle)" strokeWidth={i % 9 ? 1 : 2} transform={`rotate(${i * 10} 120 120)`} />
      ))}
      {(['N', 'E', 'S', 'W'] as const).map((c, i) => {
        const a = (i * Math.PI) / 2
        return (
          <text key={c} x={120 + Math.sin(a) * 78} y={120 - Math.cos(a) * 78} fontSize="13" fontWeight="600" textAnchor="middle" dominantBaseline="central" fill="var(--color-muted)">
            {c}
          </text>
        )
      })}
      <g transform={`rotate(${RUNWAY.heading} 120 120)`}>
        <rect x="109" y="56" width="22" height="128" rx="2" fill="var(--color-fg)" opacity="0.85" />
        <path d="M120 78v84" stroke="var(--color-card)" strokeWidth="2" strokeDasharray="9 7" />
      </g>
      <g transform={`rotate(${dir} 120 120)`}>
        <path d="M120 26v64" stroke="var(--color-accent)" strokeWidth="5" strokeLinecap="round" />
        <path d="M107 84l13 22l13 -22z" fill="var(--color-accent)" />
      </g>
    </svg>
  )
}

function Impact({ x }: { x: WeatherImpact }) {
  const { act } = useAct()
  const [deciding, setDeciding] = useState<'Raised' | 'Dismissed'>()
  const proposal = x.clearFrom ? `Ask the operator to move to ${wita(x.clearFrom)} or later, when the forecast wind is under the limit.` : 'The forecast shows no calmer period today. Ask the operator for an alternate airport.'
  return (
    <>
      <Proposal
        title={`${x.flight.displayNo} at ${wita(x.flight.estimatedAt)}`}
        confidence={x.state === 'above' ? 0.9 : 0.74}
        limits="Compares the synthetic forecast with a demo limit. The crew and air traffic control decide whether to fly."
        actions={
          <>
            <Button size="sm" variant="accent" onClick={() => setDeciding('Raised')}>
              <BellRing aria-hidden className="size-3.5" /> Alert the control room
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDeciding('Dismissed')}>
              <X aria-hidden className="size-3.5" /> Dismiss
            </Button>
            <RoleHint role="airside" />
          </>
        }
      >
        <p>
          {x.size}: crosswind {x.cross} kt, gusts {x.gustCross} kt, limit {x.limit} kt. {proposal}
        </p>
      </Proposal>
      <ReasonDialog
        open={!!deciding}
        title={deciding === 'Raised' ? `Alert the control room about ${x.flight.displayNo}` : `Dismiss the impact on ${x.flight.displayNo}`}
        label={deciding === 'Raised' ? 'Message for the duty manager' : 'Why is no action needed?'}
        confirm={deciding === 'Raised' ? 'Send alert' : 'Dismiss'}
        initial={deciding === 'Raised' ? proposal : ''}
        onClose={() => setDeciding(undefined)}
        onConfirm={(reason) => {
          if (deciding && act({ type: 'decideWeatherImpact', flightId: x.flight.id, decision: deciding, reason }, deciding === 'Raised' ? 'Alert sent' : 'Impact dismissed')) setDeciding(undefined)
        }}
      />
    </>
  )
}

export function Weather() {
  const { state } = useDemo()
  const { actAs } = useAct()
  const { weather } = state
  const now = observation(state)
  const { cross, head } = components(now.dir, now.kt)
  const condition = weatherNow(state)
  const impacts = weatherImpacts(state)
  const open = impacts.filter(needsDecision)
  const decided = impacts.filter((x) => x.decision)
  const offline = deviceDown(state, 'AWOS station')
  return (
    <>
      <PageIntro
        action={LEVELS.map(({ level, label, Icon }) => (
          <Button key={level} variant={weather.level === level ? 'solid' : 'card'} aria-pressed={weather.level === level} onClick={() => actAs('system', { type: 'simulateWeather', level }, 'Weather report received')}>
            <Icon aria-hidden className="size-4" /> {label}
          </Button>
        ))}
      >
        Readings of the automatic weather station (AWOS) and their effect on each flight. The buttons send a new synthetic report.
      </PageIntro>
      {offline && (
        <p className="mb-4 flex flex-wrap items-center gap-3 rounded-panel bg-warning-soft px-4 py-3 text-sm text-warning">
          The weather station is offline. These values are from {wita(weather.observedAt)}, {diffMin(state.clock, weather.observedAt)} min old.
          <LinkButton to="/devices?module=M2">Open the devices</LinkButton>
        </p>
      )}
      <KpiRow>
        <Kpi label="Condition" value={condition.label} tone={condition.tone} sub={`Report ${wita(weather.observedAt)}`} basis="Latest automatic weather report" to="/devices?module=M2&kind=AWOS%20station" />
        <Kpi label="Crosswind" value={`${cross} kt`} sub={`Gusts ${components(now.dir, now.gust).cross} kt`} basis={`Part of the wind that blows across ${RUNWAY.name}`} to="/airside/weather#limits" />
        <Kpi label="Visibility" value={`${now.visibilityKm} km`} sub={weather.rainMm ? `Rain ${weather.rainMm} mm/h` : 'No rain'} basis="Runway visibility from the weather station" to="/airside/safety?tab=inspections" />
        <Kpi label="Flights to review" value={open.length} tone={open.length ? 'warning' : 'success'} basis="Flights whose forecast gusts exceed the aircraft limit, without a decision" to="/airside/weather#impact" />
      </KpiRow>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        <Card>
          <CardHeader title={`Wind on ${RUNWAY.name.toLowerCase()}`} />
          <View3D className="aspect-square" plan={<WindRose {...now} />} scene={(full) => <WindScene dir={now.dir} kt={now.kt} gust={now.gust} full={full} />} />
          <div className="mt-4">
            <Facts
              rows={[
                ['Wind', `${now.dir}° at ${now.kt} kt`],
                ['Gusts', `${now.gust} kt`],
                [head >= 0 ? 'Headwind on 10' : 'Tailwind on 10', `${Math.abs(head)} kt`],
                ['Use runway', head >= 0 ? '10' : '28'],
                ['Temperature', `${weather.tempC} °C, dew point ${weather.dewC} °C`],
                ['Pressure', `${weather.pressure} hPa`],
              ]}
            />
          </div>
        </Card>
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Report and forecast" action={<SimTag>Synthetic text</SimTag>} />
            <p className="rounded-panel bg-raised px-4 py-3 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">{metar(state)}</p>
            <div className="mt-2 rounded-panel bg-raised px-4 py-3 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">
              {taf(state).map((line, i) => (
                <p key={line} className={cn(i > 0 && 'pl-4')}>
                  {line}
                </p>
              ))}
            </div>
            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {weather.periods.map((p) => (
                <li key={p.from} className="rounded-panel bg-raised px-3 py-2.5 text-sm">
                  <span className="text-xs text-muted">From {wita(p.from)}</span>
                  <span className="block font-medium">
                    {p.dir}° at {p.kt} kt
                  </span>
                  <span className="text-xs text-muted">
                    Gusts {p.gust} kt, crosswind {components(p.dir, p.kt).cross} kt
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Wind history" />
            <LineChart label="Wind speed and gusts in knots" labels={weather.history.map((h) => wita(h.at))} format={(v) => `${v} kt`} height={200} series={[{ id: 'gust', label: 'Gusts', values: weather.history.map((h) => h.gust), color: seriesColor(3) }, { id: 'wind', label: 'Wind', values: weather.history.map((h) => h.kt), color: seriesColor(2), area: true }]} />
            <p className="mt-2 flex gap-4 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="h-0.5 w-4 rounded-full" style={{ background: seriesColor(3) }} /> Gusts, kt
              </span>
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="h-0.5 w-4 rounded-full" style={{ background: seriesColor(2) }} /> Wind, kt
              </span>
            </p>
          </Card>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card id="impact" className="h-fit">
          <CardHeader title="Forecast impact" />
          <div className="space-y-3">
            {open.map((x) => (
              <Impact key={x.flight.id} x={x} />
            ))}
            {open.length === 0 && <EmptyState title="No flight to review">Send the strong wind or storm report to see its effect.</EmptyState>}
            {decided.map(({ flight, decision }) => (
              <div key={flight.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised px-3 py-2.5 text-sm">
                <Check aria-hidden className="size-4 text-success" />
                <span className="min-w-0 flex-1">
                  {flight.displayNo}: {decision?.decision === 'Raised' ? 'control room alerted' : 'dismissed'}
                  <span className="block text-xs text-muted">{decision?.reason}</span>
                </span>
                {decision?.alertId && <RecLink id={decision.alertId} />}
              </div>
            ))}
          </div>
        </Card>
        <Card id="limits" className="h-fit">
          <CardHeader title="Crosswind limits" />
          <ul className="mb-4 space-y-1.5 text-sm">
            {AIRCRAFT_SIZES.map((size) => (
              <li key={size} className="flex items-center gap-3 rounded-panel bg-raised px-3 py-2">
                <span className="min-w-0 flex-1">{size}</span>
                <span className="text-xs text-muted tabular">Limit {SIZES[size].windLimit} kt</span>
                <WindTag check={windCheck(state, size, state.clock)} />
              </li>
            ))}
          </ul>
          <TableWrap compact label="Flights to come against their crosswind limit">
            <thead>
              <tr>
                {['Flight', 'Time', 'Size', 'Crosswind', 'Gusts', 'Result'].map((h) => (
                  <th key={h} className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {impacts.map((x) => (
                <tr key={x.flight.id} className="tabular">
                  <td className={td}>
                    <Link className="font-medium whitespace-nowrap hover:underline" to={`/airside?id=${x.flight.id}`}>
                      {x.flight.displayNo}
                    </Link>
                  </td>
                  <td className={td}>{wita(x.flight.estimatedAt)}</td>
                  <td className={td}>{x.size}</td>
                  <td className={td}>{x.cross} kt</td>
                  <td className={td}>{x.gustCross} kt</td>
                  <td className={cn(td, 'whitespace-nowrap')}>
                    <Dot tone={STATE[x.state].tone} className="mr-1.5" />
                    {STATE[x.state].label}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <p className="mt-3 text-xs text-muted">Demo limits per size, not a flight manual.</p>
        </Card>
      </div>
    </>
  )
}
