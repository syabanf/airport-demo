import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Sparkles } from 'lucide-react'
import { AREA_IDS, AREAS, capacityOf, deskProposal, desksOpen, forecast, isLounge, peakOf, type AreaId } from '@/domain/crowd'
import { occupiedIn } from '@/domain/lounge'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { LinkButton, ReasonDialog, RoleHint, SimTag } from '../../business/parts'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Switch } from '../../ui/Switch'
import { Tabs } from '../../ui/Tabs'

const OPTIONS = AREA_IDS.map((value) => ({ value, label: AREAS[value].name }))
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function Proposal({ id }: { id: AreaId }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [declining, setDeclining] = useState(false)
  const area = AREAS[id]
  const proposal = deskProposal(state, id)
  if (!proposal)
    return (
      <p className="rounded-panel bg-raised p-4 text-sm text-body">
        {peakOf(forecast(state, id)).wait > area.target ? `The wait passes ${area.target} minutes, but every ${area.desk} is open or you declined one more for this peak.` : `The longest wait stays within ${area.target} minutes. No extra ${area.desk} proposed.`}
      </p>
    )
  return (
    <div className="rounded-panel border border-line-strong bg-raised p-4 text-sm">
      <p className="flex items-center gap-2 font-semibold">
        <Sparkles aria-hidden className="size-4 text-info-text" /> Open one more {area.desk} at {area.name} from {wita(proposal.at)}
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        {(
          [
            ['Longest wait now', `${proposal.before} min`],
            [`With ${plural(proposal.desks, area.desk)}`, `${proposal.after} min`],
            ['People at the peak', proposal.people],
            ['Confidence', isLounge(id) ? 'High: booked seats' : 'Medium: sample flow'],
          ] as const
        ).map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="font-medium tabular">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-muted">
        Limits: one {area.desk} serves {area.perDesk} people in 30 minutes (demo rate). Late flights and groups change the result.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="accent" onClick={() => act({ type: 'openDesk', area: id }, `${area.name}: one more ${area.desk} open`)}>
          Open one more {area.desk}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setDeclining(true)}>
          Decline
        </Button>
        <RoleHint role={area.owner} />
      </div>
      <ReasonDialog
        open={declining}
        title={`Decline one more ${area.desk}?`}
        label="Reason"
        confirm="Decline"
        onClose={() => setDeclining(false)}
        onConfirm={(reason) => {
          if (act({ type: 'declineDesk', area: id, reason }, 'Proposal declined')) setDeclining(false)
        }}
      />
    </div>
  )
}

/** People and waiting time per area for the next four hours, with the desk decision beside it. */
export function Crowd() {
  const { state } = useDemo()
  const { act } = useAct()
  const navigate = useNavigate()
  const [param, setArea] = useParam('area')
  const id = AREA_IDS.find((x) => x === param) ?? 'LNG-A'
  const area = AREAS[id]
  const slots = forecast(state, id)
  const labels = slots.map((x) => wita(x.at))
  const open = desksOpen(state, id)
  const lounge = state.lounges.find((l) => l.id === id)
  const drill = () => navigate(lounge ? '/passengers/lounge/bookings' : '/ground/roster')
  return (
    <Card>
      <CardHeader title="Queue and occupancy forecast" action={<SimTag />} />
      <div className="no-scrollbar mb-4 overflow-x-auto">
        <Tabs label="Area" options={OPTIONS} value={id} onChange={setArea} />
      </div>
      <LineChart
        label={`${area.name} forecast, people per 30 minutes`}
        labels={labels}
        format={(v) => `${v} people`}
        onPick={drill}
        series={[
          { id: 'people', label: 'Expected', values: slots.map((x) => x.people), color: seriesColor(1), area: true },
          { id: 'high', label: 'High', values: slots.map((x) => x.high), color: seriesColor(0), muted: true },
          { id: 'low', label: lounge ? 'Booked' : 'Low', values: slots.map((x) => x.low), color: seriesColor(0), muted: true },
          { id: 'capacity', label: 'Capacity', values: slots.map(() => capacityOf(state, id)), color: seriesColor(2), muted: true },
        ]}
      />
      <p className="mt-2 text-xs text-muted">
        {lounge ? `${occupiedIn(state, lounge)} of ${lounge.capacity} seats taken now. The forecast counts every booking and expects walk-ins on 15% of the free seats.` : "Sample flow plus the guests of today's journeys. It moves when a flight moves."}
      </p>
      <h3 className="mt-5 mb-2 text-sm font-semibold">Waiting time in minutes</h3>
      <LineChart
        label={`${area.name} waiting time`}
        labels={labels}
        height={140}
        format={(v) => `${v} min`}
        onPick={drill}
        series={[
          { id: 'wait', label: 'Wait', values: slots.map((x) => x.wait), color: seriesColor(1), area: true },
          { id: 'target', label: 'Target', values: slots.map(() => area.target), color: seriesColor(2), muted: true },
        ]}
      />
      <div className="my-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-panel bg-raised p-3 text-sm">
        <span className="font-medium">
          {plural(open, area.desk)} of {area.max} open
        </span>
        {open > 1 && (
          <Button size="sm" variant="ghost" onClick={() => act({ type: 'closeDesk', area: id }, `${area.name}: one ${area.desk} closed`)}>
            Close one
          </Button>
        )}
        <LinkButton to="/ground/roster">Roster</LinkButton>
        <span className={cn('ml-auto flex items-center gap-2', !lounge && 'text-muted')}>
          {lounge ? 'Auto mode for lounge desks' : 'An officer decides here'}
          {lounge && <Switch label="Auto mode for lounge desks" checked={state.autoDesks} onChange={(on) => act({ type: 'setAutoDesks', on }, on ? 'Lounge desks follow the forecast' : 'You set the lounge desks')} />}
        </span>
      </div>
      <Proposal id={id} />
    </Card>
  )
}
