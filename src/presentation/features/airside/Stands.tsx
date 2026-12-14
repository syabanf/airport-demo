import { lazy, useState } from 'react'
import { Check, Sparkles, X } from 'lucide-react'
import { openStandProposals } from '@/domain/airside'
import { CLOSES, flightInfo, onStandNow, OPENS, standProblem, STANDS, stayConflict, stays, stayWith, type Stand, type StandProposal, type Stay } from '@/domain/airsideRules'
import { addMin, diffMin, isBefore, overlaps, wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { Kpi, KpiRow, LinkButton, PageIntro, ReasonDialog, RoleHint, SimTag, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { EmptyState } from '../../ui/States'
import { View3D } from '../../three/View3D'
import { Facts, Proposal, stayName } from './parts'

const StandScene = lazy(() => import('./StandScene'))

const DAY = diffMin(CLOSES, OPENS)
const left = (iso: string) => Math.min(100, Math.max(0, (diffMin(iso, OPENS) / DAY) * 100))
const HOURS = Array.from({ length: DAY / 120 + 1 }, (_, i) => addMin(OPENS, i * 120))

/** The bar of one aircraft. Two that overlap share the height of the row. */
function Bar({ stay, all, active, onPick }: { stay: Stay; all: readonly Stay[]; active: boolean; onPick: () => void }) {
  const { state } = useDemo()
  const conflict = stayConflict(stay, all)
  const others = all.filter((o) => o.stand === stay.stand && o.lead.id !== stay.lead.id && overlaps(o.from, o.to, stay.from, stay.to))
  const lower = others.some((o) => all.indexOf(o) < all.indexOf(stay))
  const gone = !isBefore(state.clock, stay.to)
  return (
    <button
      type="button"
      aria-pressed={active}
      title={conflict ?? `${stayName(stay)}, ${wita(stay.from)} to ${wita(stay.to)}`}
      onClick={onPick}
      style={{ left: `${left(stay.from)}%`, width: `${left(stay.to) - left(stay.from)}%` }}
      className={cn(
        'absolute flex cursor-pointer items-center overflow-hidden rounded-lg border px-2 text-left text-xs font-medium whitespace-nowrap',
        others.length ? (lower ? 'top-1/2 bottom-1' : 'top-1 bottom-1/2') : 'inset-y-1.5',
        conflict ? 'border-danger bg-danger-soft text-danger' : stay.tentative ? 'border-dashed border-info-text bg-info-soft text-info-text' : gone ? 'border-line-strong bg-control text-muted' : 'border-info bg-info-soft text-info-text',
        active && 'ring-2 ring-fg',
      )}
    >
      <span className="truncate">{stayName(stay)}</span>
      <span className="sr-only">
        , {stay.stand}, {wita(stay.from)} to {wita(stay.to)}
        {conflict && `, conflict: ${conflict}`}
      </span>
    </button>
  )
}

function Gantt({ all, selected, onPick }: { all: readonly Stay[]; selected?: Stay; onPick: (flightId: string) => void }) {
  const { state } = useDemo()
  return (
    <div role="region" aria-label="Stand plan from 06:00 to 22:00" tabIndex={0} className="-mx-5 overflow-x-auto px-5 outline-none">
      <div className="grid min-w-[840px] grid-cols-[156px_minmax(0,1fr)]">
        <span />
        <div aria-hidden className="relative h-6 text-[11px] text-muted tabular">
          {HOURS.map((h) => (
            <span key={h} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: `${left(h)}%` }}>
              {wita(h)}
            </span>
          ))}
        </div>
        {STANDS.map((stand) => (
          <div key={stand.id} className="contents">
            <div className="flex flex-col justify-center border-t border-line py-1 pr-3">
              <span className="text-sm font-medium">{stand.id}</span>
              <span className="text-[11px] text-muted">
                {stand.maxSize === 'Helicopter' ? 'Helicopters' : `Up to ${stand.maxSize}`}, {stand.loungeM} m
              </span>
            </div>
            <div className="relative h-14 border-t border-line">
              {HOURS.map((h) => (
                <span key={h} aria-hidden className="absolute inset-y-0 w-px bg-line" style={{ left: `${left(h)}%` }} />
              ))}
              {all.filter((x) => x.stand === stand.id).map((x) => (
                <Bar key={x.lead.id} stay={x} all={all} active={x.lead.id === selected?.lead.id} onPick={() => onPick(x.lead.id)} />
              ))}
              <span aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 bg-accent" style={{ left: `${left(state.clock)}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** The AI proposal for one aircraft. Approving runs the same conflict check as a manual choice. */
function StandDecision({ proposal }: { proposal: StandProposal }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [rejecting, setRejecting] = useState(false)
  const flight = state.flights.find((f) => f.id === proposal.flightId)
  if (!flight) return null
  return (
    <>
      <Proposal
        title={`${flight.displayNo}: ${proposal.from ? `${proposal.from} → ` : ''}${proposal.stand}`}
        confidence={proposal.confidence}
        limits="Ranks free stands by walk to the lounge and by size. It does not know towing or crew wishes."
        actions={
          <>
            <Button size="sm" variant="accent" onClick={() => act({ type: 'allocateStand', flightId: flight.id, stand: proposal.stand, reason: '' }, `${flight.displayNo} gets ${proposal.stand}`)}>
              <Check aria-hidden className="size-3.5" /> Approve
            </Button>
            <LinkButton to={`/airside/stands?id=${flight.id}`}>Pick another stand</LinkButton>
            <Button size="sm" variant="ghost" onClick={() => setRejecting(true)}>
              <X aria-hidden className="size-3.5" /> Reject
            </Button>
            <RoleHint role="airside" />
          </>
        }
      >
        {proposal.reason}
      </Proposal>
      <ReasonDialog
        open={rejecting}
        title={`Reject ${proposal.stand} for ${flight.displayNo}`}
        label="Why does the proposal not fit?"
        confirm="Reject"
        onClose={() => setRejecting(false)}
        onConfirm={(reason) => {
          if (act({ type: 'rejectStandProposal', proposalId: proposal.id, reason }, 'Proposal rejected')) setRejecting(false)
        }}
      />
    </>
  )
}

function StandPicker({ stay, all }: { stay: Stay; all: readonly Stay[] }) {
  const { act } = useAct()
  const [picked, setPicked] = useState<Stand>()
  if (stay.departure?.status === 'departed') return <p className="text-sm text-muted">This aircraft has left. Its stand stays in the record.</p>
  return (
    <section>
      <h3 className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold">
        Pick a stand <RoleHint role="airside" />
      </h3>
      <ul className="space-y-1.5">
        {STANDS.map((x) => {
          const now = x.id === stay.lead.stand
          const problem = standProblem(stay, x.id, all)
          return (
            <li key={x.id} className="flex items-center gap-3 rounded-panel bg-raised px-3 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="font-medium">{x.id}</span> <span className="text-xs text-muted">{x.loungeM} m to the lounge</span>
                {problem && <span className="block text-xs text-danger">{problem}</span>}
              </span>
              {now ? (
                <Tag tone="info">Now</Tag>
              ) : (
                <Button size="sm" variant={problem ? 'ghost' : 'soft'} aria-label={`Move to ${x.id}`} onClick={() => setPicked(x)}>
                  Move here
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      <ReasonDialog
        open={!!picked}
        title={`Move ${stayName(stay)} to ${picked?.id}`}
        label="Reason for this stand"
        confirm="Move aircraft"
        onClose={() => setPicked(undefined)}
        onConfirm={(reason) => {
          if (picked && act({ type: 'allocateStand', flightId: stay.lead.id, stand: picked.id, reason }, `${stay.lead.displayNo} gets ${picked.id}`)) setPicked(undefined)
        }}
      />
    </section>
  )
}

export function Stands() {
  const { state } = useDemo()
  const { act } = useAct()
  const [id, setId] = useParam('id')
  const all = stays(state)
  const selected = id ? stayWith(state, id) : undefined
  const open = openStandProposals(state)
  const decided = state.standProposals.filter((p) => p.status !== 'Pending').toReversed()
  const conflicts = all.filter((x) => stayConflict(x, all))
  const homeless = all.filter((x) => !x.lead.stand)
  const onStand = onStandNow(all, state.clock)
  const conflict = selected && stayConflict(selected, all)
  return (
    <>
      <PageIntro
        action={
          <>
            <RoleHint role="airside" />
            <Button variant="solid" onClick={() => act({ type: 'proposeStands' }, 'Stand plan checked')}>
              <Sparkles aria-hidden className="size-4" /> Check the plan
            </Button>
          </>
        }
      >
        Each bar is one aircraft on its stand, built from the flight schedule. Red bars clash or do not fit. Click a bar to move the aircraft.
      </PageIntro>
      <KpiRow>
        <Kpi label="On a stand now" value={`${onStand.length} of ${STANDS.length}`} basis="Stands that hold an aircraft at the demo clock" to="/airside/stands" />
        <Kpi label="Conflicts" value={conflicts.length} tone={conflicts.length ? 'danger' : 'success'} basis="Aircraft that overlap another one or exceed the stand size" to={conflicts[0] ? `/airside/stands?id=${conflicts[0].lead.id}` : '/airside/stands'} />
        <Kpi label="Without a stand" value={homeless.length} tone={homeless.length ? 'warning' : undefined} basis="Aircraft that still need a stand" to={homeless[0] ? `/airside/stands?id=${homeless[0].lead.id}` : '/airside/stands'} />
        <Kpi label="Proposals to decide" value={open.length} basis="AI proposals that wait for the airside controller" to={open[0] ? `/airside/stands?id=${open[0].flightId}` : '/airside/stands'} />
      </KpiRow>
      <Card className="mb-4">
        <CardHeader title={`Apron at ${wita(state.clock)} WITA`} action={<SimTag>Example layout</SimTag>} />
        <View3D
          className="aspect-[4/3] md:aspect-[21/9]"
          plan={
            <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              {STANDS.map(({ id: stand }) => (
                <li key={stand} className="rounded-panel bg-raised px-3 py-2">
                  <span className="block font-medium">{stand}</span>
                  <span className="text-xs text-muted">{onStand.find((x) => x.lead.stand === stand)?.lead.displayNo ?? 'Free'}</span>
                </li>
              ))}
            </ul>
          }
          scene={(full) => <StandScene parked={onStand} selected={selected?.lead.id} full={full} onPick={setId} />}
        />
      </Card>
      <Card className="mb-4">
        <CardHeader title="Stand plan" action={<span className="text-xs text-muted">Red line: {wita(state.clock)} WITA. Dashed: proposed.</span>} />
        <Gantt all={all} selected={selected} onPick={setId} />
        {homeless.length > 0 && (
          <p className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            Without a stand:
            {homeless.map((x) => (
              <Button key={x.lead.id} size="sm" onClick={() => setId(x.lead.id)}>
                {x.lead.displayNo}, {wita(x.from)}
              </Button>
            ))}
          </p>
        )}
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="h-fit">
          <CardHeader title="Proposals" />
          <div className="space-y-3">
            {open.length === 0 && <EmptyState title="No open proposal">Check the plan to look for clashes and closer stands.</EmptyState>}
            {open.map((p) => (
              <StandDecision key={p.id} proposal={p} />
            ))}
            {decided.slice(0, 5).map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised px-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  {state.flights.find((f) => f.id === p.flightId)?.displayNo ?? p.flightId}: {p.stand}
                  <span className="block text-xs text-muted">{p.note}</span>
                </span>
                <Status status={p.status} />
              </div>
            ))}
          </div>
        </Card>
        <Card className="h-fit">
          {selected ? (
            <>
              <CardHeader title={stayName(selected)} action={<LinkButton to={`/airside?id=${selected.lead.id}`}>Open flight</LinkButton>} />
              <div className="space-y-4">
                {conflict && <p className="rounded-panel bg-danger-soft px-3 py-2.5 text-sm text-danger">{conflict}. Move one of the two.</p>}
                <Facts
                  rows={[
                    ['Aircraft', `${flightInfo(selected.lead).aircraft}, ${selected.registration}`],
                    ['Size', selected.size],
                    ['Stand', selected.lead.stand ?? (selected.stand ? `${selected.stand}, proposed` : 'None')],
                    ['On stand', `${wita(selected.from)} to ${wita(selected.to)}`],
                  ]}
                />
                <StandPicker key={selected.lead.id} stay={selected} all={all} />
              </div>
            </>
          ) : (
            <EmptyState title="Pick an aircraft">Click a bar in the plan to see its stand, its window and the other stands.</EmptyState>
          )}
        </Card>
      </div>
    </>
  )
}
