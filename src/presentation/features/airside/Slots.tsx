import { useState } from 'react'
import { Check, CircleAlert, Clock, FileText, Plus, X } from 'lucide-react'
import { AIRCRAFT_SIZES, CLOSES, flightFromSlot, movementsNear, OPENS, PURPOSES, RUNWAY_PER_10_MIN, SIZES, slotChecks, slotProposal, type AircraftSize, type SlotCheck, type SlotDecision, type SlotInput, type SlotRequest, type SlotStatus } from '@/domain/airsideRules'
import { nameIn } from '@/domain/recordKit'
import { addMin, at, isBefore, wita, witaDate } from '@/domain/time'
import { cn } from '@/lib/cn'
import { DocumentDialog, Paper } from '../../business/Document'
import { Kpi, KpiRow, LinkButton, PageIntro, ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { Modal } from '../../ui/Modal'
import { EmptyState } from '../../ui/States'
import { Facts, Labeled, Proposal, TimeDialog } from './parts'

const STATUSES: readonly SlotStatus[] = ['Requested', 'Waitlisted', 'Approved', 'Rejected']
const STAY_OPTIONS = [60, 120, 180, 240, 480].map((m) => ({ value: String(m), label: `${m / 60} hour${m > 60 ? 's' : ''}` }))
const same = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

const CHECK = {
  pass: { Icon: Check, tone: 'bg-success-soft text-success', label: 'Pass' },
  warn: { Icon: CircleAlert, tone: 'bg-warning-soft text-warning', label: 'Close to the limit' },
  fail: { Icon: X, tone: 'bg-danger-soft text-danger', label: 'Fail' },
} as const

function CheckRow({ check }: { check: SlotCheck }) {
  const { Icon, tone, label } = CHECK[check.state]
  return (
    <li className="flex items-start gap-3 rounded-panel bg-raised px-3 py-2.5 text-sm">
      <span className={cn('grid size-6 shrink-0 place-items-center rounded-full', tone)}>
        <Icon aria-label={label} className="size-3.5" />
      </span>
      <span className="min-w-0">
        <span className="block font-medium">{check.label}</span>
        <span className="text-xs text-muted">{check.detail}</span>
      </span>
    </li>
  )
}

/** Runway movements per ten minutes, an hour before and after the requested time. */
function RunwayWindows({ time }: { time: string }) {
  const { state } = useDemo()
  const start = addMin(at(`${wita(time).slice(0, 4)}0`), -60)
  const windows = Array.from({ length: 13 }, (_, i) => addMin(start, i * 10)).filter((t) => !isBefore(t, OPENS) && isBefore(t, CLOSES))
  if (!windows.length) return null
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-muted">Runway movements per 10 minutes, room for {RUNWAY_PER_10_MIN}</p>
      <ol className="flex gap-1">
        {windows.map((t) => {
          const n = movementsNear(state, t)
          const asked = !isBefore(time, t) && isBefore(time, addMin(t, 10))
          return (
            <li key={t} title={`${wita(t)}: ${n} of ${RUNWAY_PER_10_MIN}`} className={cn('flex h-9 min-w-0 flex-1 flex-col justify-end gap-0.5 rounded-md border p-0.5', asked ? 'border-accent' : 'border-line')}>
              {Array.from({ length: Math.min(n, RUNWAY_PER_10_MIN) }, (_, i) => (
                <span key={i} aria-hidden className="h-3 rounded-sm bg-fg" />
              ))}
              <span className="sr-only">
                {wita(t)}: {n} of {RUNWAY_PER_10_MIN} taken{asked ? ', requested window' : ''}
              </span>
            </li>
          )
        })}
      </ol>
      <p aria-hidden className="mt-1 flex justify-between text-[11px] text-subtle tabular">
        <span>{wita(windows[0] as string)}</span>
        <span>{wita(windows.at(-1) as string)}</span>
      </p>
    </div>
  )
}

const DECISIONS: readonly { decision: SlotDecision; label: string; title: string }[] = [
  { decision: 'Approved', label: 'Approve', title: 'Slot approved' },
  { decision: 'Waitlisted', label: 'Waitlist', title: 'Slot on the waiting list' },
  { decision: 'Rejected', label: 'Reject', title: 'Slot rejected' },
]

function Decide({ slot }: { slot: SlotRequest }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [deciding, setDeciding] = useState<(typeof DECISIONS)[number]>()
  const [moving, setMoving] = useState(false)
  const [permit, setPermit] = useState('')
  const proposal = slotProposal(state, slot)
  const { otherTime } = proposal
  return (
    <>
      <Proposal
        title={`AI proposes: ${DECISIONS.find((d) => d.decision === proposal.decision)?.label.toLowerCase()}`}
        confidence={proposal.confidence}
        limits="Made from the five checks above. It does not know diplomatic or crew matters, so the controller decides."
        actions={
          <>
            {DECISIONS.filter((d) => d.decision !== slot.status).map((d) => (
              <Button key={d.decision} size="sm" variant={d.decision === proposal.decision ? 'accent' : 'soft'} onClick={() => setDeciding(d)}>
                {d.label}
              </Button>
            ))}
            <RoleHint role="airside" />
          </>
        }
      >
        {proposal.reason}.
      </Proposal>
      <div className="flex flex-wrap items-center gap-2">
        {otherTime && (
          <Button size="sm" variant="solid" onClick={() => act({ type: 'moveSlot', slotId: slot.id, time: otherTime }, `Operator agreed to ${wita(otherTime)}`)}>
            <Clock aria-hidden className="size-3.5" /> Offer {wita(otherTime)}
          </Button>
        )}
        <Button size="sm" onClick={() => setMoving(true)}>
          <Clock aria-hidden className="size-3.5" /> Move to another time
        </Button>
      </div>
      {!slot.permitNo && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            act({ type: 'setSlotPermit', slotId: slot.id, permitNo: permit }, 'Permit added')
          }}
        >
          <Input className="h-10 min-w-0 flex-1" aria-label="Landing permit number" placeholder="Permit, e.g. LP-2715" value={permit} onChange={(e) => setPermit(e.target.value)} />
          <Button type="submit" variant="solid" disabled={!permit.trim()}>
            Add permit
          </Button>
        </form>
      )}
      {moving && (
        <TimeDialog title={`Move ${slot.id}`} kicker={`Requested ${wita(slot.time)}`} label="Time agreed with the operator (WITA)" initial={otherTime ?? slot.time} earliest={state.clock} confirm="Move slot" onClose={() => setMoving(false)} onSubmit={(time) => act({ type: 'moveSlot', slotId: slot.id, time }, 'Slot moved')}>
          The checks run again for the new time.
        </TimeDialog>
      )}
      <ReasonDialog
        open={!!deciding}
        title={`${deciding?.label} ${slot.id}`}
        label="Reason, sent to the operator"
        confirm={deciding?.label ?? ''}
        initial={deciding?.decision === proposal.decision ? proposal.reason : ''}
        onClose={() => setDeciding(undefined)}
        onConfirm={(reason) => {
          if (deciding && act({ type: 'decideSlot', slotId: slot.id, decision: deciding.decision, reason }, deciding.title)) setDeciding(undefined)
        }}
      />
    </>
  )
}

function Clearance({ slot, onClose }: { slot: SlotRequest; onClose: () => void }) {
  const { state } = useDemo()
  const flight = state.flights.find((f) => f.id === slot.flightId) ?? flightFromSlot(state, slot, slot.id)
  return (
    <DocumentDialog title="Slot and landing clearance" onClose={onClose}>
      <Paper
        kind="Slot and landing clearance"
        number={`CLR-${slot.id}`}
        facts={[
          { label: 'Operator', value: nameIn(state.accounts, slot.accountId) },
          { label: 'Flight', value: flight.displayNo },
          { label: 'Aircraft', value: `${SIZES[slot.size].aircraft}, ${slot.registration}` },
          { label: slot.direction === 'arrival' ? 'Arrival from' : 'Departure to', value: slot.place },
          { label: 'Slot', value: `${witaDate(slot.time)}, ${wita(slot.time)} WITA` },
          { label: 'Stand', value: flight.stand ?? 'Sent before arrival' },
          { label: 'Passengers', value: slot.pax },
          { label: 'Purpose', value: slot.purpose },
          { label: 'Landing permit', value: slot.permitNo },
          { label: 'Approved by', value: `Airside controller, ${wita(slot.decidedAt ?? slot.requestedAt)} WITA` },
        ]}
        qr={{ text: `BEA-AIMS/SLOT/${slot.id}`, label: `QR code of clearance ${slot.id}` }}
        note="Valid 10 minutes before and after the slot. Report a change to flight operations."
      />
    </DocumentDialog>
  )
}

function SlotPanel({ slot }: { slot: SlotRequest }) {
  const { state } = useDemo()
  const [paper, setPaper] = useState(false)
  const open = slot.status === 'Requested' || slot.status === 'Waitlisted'
  const flight = state.flights.find((f) => f.id === slot.flightId)
  return (
    <Card className="h-fit">
      <CardHeader title={slot.id} action={<Status status={slot.status} />} />
      <div className="space-y-4">
        <Facts
          rows={[
            ['Operator', nameIn(state.accounts, slot.accountId)],
            ['Aircraft', `${slot.size}, ${slot.registration}`],
            [slot.direction === 'arrival' ? 'Arrival from' : 'Departure to', slot.place],
            ['Time', `${wita(slot.time)} WITA`],
            ['Passengers', slot.pax],
            ['Time on stand', `${slot.groundMin / 60} h`],
            ['Purpose', slot.purpose],
            ['Landing permit', slot.permitNo || 'Missing'],
          ]}
        />
        {open && (
          <>
            <section>
              <h3 className="mb-2 text-sm font-semibold">Automatic checks</h3>
              <ul className="space-y-1.5">
                {slotChecks(state, slot).map((c) => (
                  <CheckRow key={c.label} check={c} />
                ))}
              </ul>
            </section>
            <RunwayWindows time={slot.time} />
            <Decide key={`${slot.id}-${slot.status}`} slot={slot} />
          </>
        )}
        {slot.decidedAt && (
          <p className="rounded-panel bg-raised px-3 py-2.5 text-sm">
            {slot.status === 'Requested' ? 'Last decision' : slot.status} at {wita(slot.decidedAt)}: {slot.reason}
            {slot.overrode && <span className="block text-xs text-muted">The controller decided against the AI proposal.</span>}
          </p>
        )}
        {slot.status === 'Approved' && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="solid" onClick={() => setPaper(true)}>
              <FileText aria-hidden className="size-3.5" /> Clearance document
            </Button>
            {flight && <LinkButton to={`/airside?id=${flight.id}`}>Flight {flight.displayNo}</LinkButton>}
            {flight && <LinkButton to={`/airside/stands?id=${flight.id}`}>{flight.stand ?? 'Decide the stand'}</LinkButton>}
          </div>
        )}
      </div>
      {paper && <Clearance slot={slot} onClose={() => setPaper(false)} />}
    </Card>
  )
}

function RequestForm({ onClose }: { onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [form, setForm] = useState<SlotInput>({ accountId: state.accounts[0]?.id ?? '', size: 'Light', registration: '', direction: 'arrival', time: addMin(state.clock, 120), groundMin: 120, pax: 2, place: '', purpose: PURPOSES[0], permitNo: '' })
  const set = (change: Partial<SlotInput>) => setForm((f) => ({ ...f, ...change }))
  return (
    <Modal title="Request a slot" kicker="Operator request, entered at the desk" size="lg" onClose={onClose}>
      <form
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (act({ type: 'requestSlot', ...form }, 'Slot requested')) onClose()
        }}
      >
        <Labeled label="Operator">
          <Select className="w-full" value={form.accountId} options={state.accounts.map((a) => ({ value: a.id, label: a.name }))} onChange={(e) => set({ accountId: e.target.value })} />
        </Labeled>
        <Labeled label="Aircraft size">
          <Select className="w-full" value={form.size} options={same(AIRCRAFT_SIZES)} onChange={(e) => set({ size: e.target.value as AircraftSize })} />
        </Labeled>
        <Labeled label="Registration">
          <Input required value={form.registration} placeholder="PK-X21" maxLength={8} onChange={(e) => set({ registration: e.target.value.toUpperCase() })} />
        </Labeled>
        <Labeled label="Movement">
          <Select className="w-full" value={form.direction} options={[{ value: 'arrival', label: 'Arrival' }, { value: 'departure', label: 'Departure' }]} onChange={(e) => set({ direction: e.target.value as SlotInput['direction'] })} />
        </Labeled>
        <Labeled label="Time (WITA)">
          <Input type="time" required value={wita(form.time)} onChange={(e) => e.target.value && set({ time: at(e.target.value) })} />
        </Labeled>
        <Labeled label={form.direction === 'arrival' ? 'Time on stand after arrival' : 'Time on stand before departure'}>
          <Select className="w-full" value={String(form.groundMin)} options={STAY_OPTIONS} onChange={(e) => set({ groundMin: Number(e.target.value) })} />
        </Labeled>
        <Labeled label={form.direction === 'arrival' ? 'Origin' : 'Destination'}>
          <Input required value={form.place} placeholder="Jakarta" maxLength={30} onChange={(e) => set({ place: e.target.value })} />
        </Labeled>
        <Labeled label={`Passengers, up to ${SIZES[form.size].seats}`}>
          <Input type="number" required min={0} max={SIZES[form.size].seats} value={form.pax} onChange={(e) => set({ pax: Number(e.target.value) })} />
        </Labeled>
        <Labeled label="Purpose">
          <Select className="w-full" value={form.purpose} options={same(PURPOSES)} onChange={(e) => set({ purpose: e.target.value })} />
        </Labeled>
        <Labeled label="Landing permit number, if issued">
          <Input value={form.permitNo} placeholder="LP-2715" maxLength={12} onChange={(e) => set({ permitNo: e.target.value })} />
        </Labeled>
        <Button type="submit" variant="accent" className="sm:col-span-2" disabled={!form.registration.trim() || !form.place.trim()}>
          Send request
        </Button>
      </form>
    </Modal>
  )
}

export function Slots() {
  const { state } = useDemo()
  const [status, setStatus] = useParam('status')
  const [id, setId] = useParam('id')
  const [asking, setAsking] = useState(false)
  const { slots } = state
  const counts = Object.fromEntries(STATUSES.map((x) => [x, slots.filter((r) => r.status === x).length]))
  const rows = slots.filter((r) => !status || r.status === status).toSorted((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || Date.parse(a.time) - Date.parse(b.time))
  const selected = slots.find((r) => r.id === id) ?? rows[0]
  return (
    <>
      <PageIntro
        action={
          <Button variant="accent" onClick={() => setAsking(true)}>
            <Plus aria-hidden className="size-4" /> Request a slot
          </Button>
        }
      >
        Operators ask for a landing or take-off time. The checks run on live records, and the airside controller decides.
      </PageIntro>
      <KpiRow>
        <Kpi label="To decide" value={counts.Requested} tone={counts.Requested ? 'warning' : undefined} basis="Requests without a decision" to="/airside/slots?status=Requested" />
        <Kpi label="Waiting list" value={counts.Waitlisted} basis="Requests that wait for room or a permit" to="/airside/slots?status=Waitlisted" />
        <Kpi label="Approved" value={counts.Approved} basis="Requests with a clearance and a flight in the schedule" to="/airside/slots?status=Approved" />
        <Kpi label="Rejected" value={counts.Rejected} basis="Requests closed with a reason" to="/airside/slots?status=Rejected" />
      </KpiRow>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
        <Card className="h-fit">
          <CardHeader title="Requests" />
          <FilterChips className="mb-4" label="Filter by status" options={STATUSES.map((value) => ({ value, label: value }))} value={STATUSES.find((x) => x === status)} counts={counts} total={slots.length} onChange={setStatus} />
          {rows.length === 0 ? (
            <EmptyState title="No request has this status" action={<Button size="sm" onClick={() => setStatus(undefined)}>Show all requests</Button>} />
          ) : (
            <ul className="space-y-2">
              {rows.map((r) => (
                <li key={r.id}>
                  <button type="button" aria-pressed={r.id === selected?.id} onClick={() => setId(r.id)} className={cn('flex w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 rounded-panel border px-3 py-3 text-left text-sm hover:bg-control', r.id === selected?.id ? 'border-fg bg-raised' : 'border-transparent bg-raised')}>
                    <span className="w-12 font-semibold tabular">{wita(r.time)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{nameIn(state.accounts, r.accountId)}</span>
                      <span className="text-xs text-muted">
                        {r.size} {r.direction}, {r.registration}, {r.pax} pax
                      </span>
                    </span>
                    <Status status={r.status} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {selected?.flightId && (
            <p className="mt-3 text-xs text-muted">
              {selected.id} became flight <RecLink id={selected.flightId} />.
            </p>
          )}
        </Card>
        {selected && <SlotPanel key={selected.id} slot={selected} />}
      </div>
      {asking && <RequestForm onClose={() => setAsking(false)} />}
    </>
  )
}
