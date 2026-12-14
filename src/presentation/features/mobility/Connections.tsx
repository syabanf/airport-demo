import { useState } from 'react'
import { Car, Clock, Plane, Ship } from 'lucide-react'
import { FERRY, TRAFFIC } from '@/domain/samples'
import { addMin, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { PageIntro, RecLink, SimTag, TableWrap, td, th } from '../../business/parts'
import { useDemo } from '../../hooks/demo'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { Card, CardHeader } from '../../ui/Card'

export function Connections() {
  const { state } = useDemo()
  const [hour, setHour] = useState<number | null>(null)
  const flight = state.flights.find((f) => f.id === 'FLT-001')
  const trip = state.trips.find((t) => t.journeyId === 'JRN-001')
  const eta = flight?.estimatedAt ?? state.clock
  const pickup = trip?.pickupAt ?? addMin(eta, 20)
  const pickupHour = Number(wita(pickup).slice(0, 2))
  const index = Math.max(0, TRAFFIC.hours.findIndex((h) => Number(h) === pickupHour))
  const drive = TRAFFIC.minutes[index] ?? TRAFFIC.free
  const arrive = addMin(pickup, drive + 50)
  const ferry = FERRY.find((f) => f.depart > wita(arrive)) ?? FERRY[FERRY.length - 1]
  const picked = hour === null ? null : { hour: TRAFFIC.hours[hour], minutes: TRAFFIC.minutes[hour] }
  const segments = [
    { icon: Plane, label: `${flight?.displayNo ?? 'Flight'} arrives`, time: wita(eta), note: 'AODB mock ETA' },
    { icon: Clock, label: 'Pickup at the curb', time: wita(pickup), note: trip ? trip.id : 'No trip booked' },
    { icon: Car, label: 'Drive to Gilimanuk', time: wita(arrive), note: `${drive + 50} min incl. ${drive} min access road (simulated)` },
    { icon: Ship, label: `Ferry ${ferry?.id ?? ''} to Ketapang`, time: ferry?.depart ?? '—', note: ferry?.status ?? '' },
  ]
  return (
    <>
      <PageIntro>Intermodal and traffic information for planning. Information only: no ferry booking or live travel advice.</PageIntro>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Indicative onward journey" action={<SimTag />} />
          <ol className="space-y-2">
            {segments.map((s, i) => (
              <li key={s.label} className="flex items-center gap-3 rounded-panel bg-raised p-3 text-sm">
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', i === 0 ? 'bg-invert text-on-invert' : 'bg-control')}>
                  <s.icon aria-hidden className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{s.label}</span>
                  <span className="block truncate text-xs text-muted">{s.note}</span>
                </span>
                <span className="font-mono text-sm tabular">{s.time}</span>
              </li>
            ))}
          </ol>
          {trip && (
            <p className="mt-3 text-xs text-muted">
              Pickup comes from <RecLink id={trip.id} />, which follows the approved flight ETA.
            </p>
          )}
        </Card>
        <Card>
          <CardHeader title="Access-road travel time" action={<SimTag />} />
          <LineChart
            label="Negara to BEA curb travel time by hour"
            labels={TRAFFIC.hours.map((h) => `${h}:00`)}
            format={(v) => `${v} min`}
            onPick={setHour}
            series={[
              { id: 'forecast', label: 'Forecast', values: TRAFFIC.minutes, color: seriesColor(1), area: true },
              { id: 'free', label: 'Free flow', values: TRAFFIC.minutes.map(() => TRAFFIC.free), color: seriesColor(0), muted: true },
            ]}
          />
          <p className="mt-3 rounded-panel bg-info-soft p-3 text-sm text-info-text">
            {picked
              ? `${picked.hour}:00 forecast ${picked.minutes} min, ${(picked.minutes ?? 0) - TRAFFIC.free} min above free flow.`
              : `Pickup recommendation: leave the hotel ${drive} min before ${wita(pickup)} WITA, at ${wita(addMin(pickup, -drive))}. Forecast ${drive} min vs ${TRAFFIC.free} min free flow.`}
          </p>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Ferry Gilimanuk–Ketapang" action={<SimTag>Mock partner feed</SimTag>} />
          <TableWrap label="Ferry timetable">
            <thead>
              <tr>
                {['Sailing', 'From', 'To', 'Departs', 'Arrives', 'Status'].map((h) => (
                  <th key={h} className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FERRY.map((f) => (
                <tr key={f.id} className={cn(f.id === ferry?.id && 'bg-accent-soft')}>
                  <td className={`${td} font-mono text-xs`}>{f.id}</td>
                  <td className={td}>{f.from}</td>
                  <td className={td}>{f.to}</td>
                  <td className={`${td} tabular`}>{f.depart}</td>
                  <td className={`${td} tabular`}>{f.arrive}</td>
                  <td className={td}>{f.status}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <p className="mt-2 text-xs text-muted">Highlighted: the first sailing after the indicative arrival at Gilimanuk. Times are WITA.</p>
        </Card>
      </div>
    </>
  )
}
