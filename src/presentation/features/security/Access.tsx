import { useState } from 'react'
import { DoorClosed, DoorOpen, Plus, Printer, ScanLine, Search } from 'lucide-react'
import { AREAS, deviceSilent, FACE_MIN, passEnd, passStatus, type AccessDoor, type AccessRead, type Area, type SecurityPass } from '@/domain/avsecModel'
import { diffMin, wita, witaDate } from '@/domain/time'
import { DocumentDialog, Paper } from '../../business/Document'
import { Kpi, KpiRow, PageIntro, ReasonDialog, RecLink, RoleHint, SimTag, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { asOptions, countBy, DeviceLink, Facts, Field, FormModal } from './parts'

const PASS_STATUSES = asOptions(['Active', 'Suspended', 'Expired'] as const)
const READ_STATUSES = [
  { value: 'Granted', label: 'Granted' },
  { value: 'Pending', label: 'Pending' },
  { value: 'GrantedOnce', label: 'Granted once' },
  { value: 'Refused', label: 'Refused' },
] as const
const MONTHS = [3, 6, 12].map((m) => ({ value: String(m), label: `${m} months` }))

function DoorTile({ door }: { door: AccessDoor }) {
  const { act } = useAct()
  const [unlocking, setUnlocking] = useState(false)
  const Icon = door.locked ? DoorClosed : DoorOpen
  return (
    <li className="min-w-0 rounded-panel bg-raised p-3">
      <p className="flex items-center justify-between gap-2 text-sm font-medium">
        <span className="flex min-w-0 items-center gap-2">
          <Icon aria-hidden className="size-4 shrink-0 text-muted" />
          <span className="truncate">{door.name}</span>
        </span>
        <Status status={door.locked ? 'Locked' : 'Unlocked'} />
      </p>
      <p className="mt-1 truncate text-xs text-muted">{door.unlockReason ?? `Area: ${door.area}`}</p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <DeviceLink deviceId={door.deviceId} />
        <Button size="sm" onClick={() => (door.locked ? setUnlocking(true) : act({ type: 'setDoorLock', doorId: door.id, locked: true, reason: '' }, `${door.name} locked`))}>
          {door.locked ? 'Unlock' : 'Lock'}
        </Button>
      </div>
      <ReasonDialog open={unlocking} title={`Unlock ${door.name}`} label="Reason" confirm="Unlock" onClose={() => setUnlocking(false)} onConfirm={(reason) => act({ type: 'setDoorLock', doorId: door.id, locked: false, reason }, `${door.name} unlocked`) && setUnlocking(false)}>
        Anyone can walk through until you lock it again.
      </ReasonDialog>
    </li>
  )
}

function BadgeReader() {
  const { state } = useDemo()
  const { act, actAs } = useAct()
  const [staffId, setStaff] = useState('ST-002')
  const [doorId, setDoor] = useState('DOOR-1')
  const [faceMatches, setFace] = useState(true)
  const door = state.accessDoors.find((d) => d.id === doorId)
  const silent = !!door && deviceSilent(state, door.deviceId)
  return (
    <Card>
      <CardHeader title="Badge read" action={<SimTag />} />
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (silent) act({ type: 'readBadge', staffId, doorId, via: 'manual', faceMatches })
          else actAs('system', { type: 'readBadge', staffId, doorId, via: 'reader', faceMatches })
        }}
      >
        <Field label="Staff member">
          <Select className="w-full" value={staffId} onChange={(e) => setStaff(e.target.value)} options={state.staff.map((x) => ({ value: x.id, label: `${x.name} (${x.id})` }))} />
        </Field>
        <Field label="Door">
          <Select className="w-full" value={doorId} onChange={(e) => setDoor(e.target.value)} options={state.accessDoors.map((d) => ({ value: d.id, label: d.name }))} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={faceMatches} onChange={(e) => setFace(e.target.checked)} />
          The face matches the pass photo
        </label>
        <Button type="submit" variant="solid" className="w-full">
          <ScanLine aria-hidden className="size-4" /> {silent ? 'Save the check by hand' : 'Simulate a badge read'}
        </Button>
        {silent ? (
          <p className="flex flex-wrap items-center gap-2 text-xs text-warning">
            The reader is offline. An officer compares the photo at the door. <RoleHint role="avsec" />
          </p>
        ) : (
          <p className="text-xs text-muted">The reader compares one face with one pass and wants {FACE_MIN}% or more. It keeps the score and no picture.</p>
        )}
      </form>
    </Card>
  )
}

function ReadLine({ r }: { r: AccessRead }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [deciding, setDeciding] = useState<'grant' | 'refuse' | null>(null)
  const staff = state.staff.find((x) => x.id === r.staffId)
  const pass = state.securityPasses.find((p) => p.staffId === r.staffId)
  const door = state.accessDoors.find((d) => d.id === r.doorId)
  return (
    <li className="rounded-panel bg-raised p-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-mono text-xs text-muted tabular">{wita(r.at)}</span>
        <span className="font-medium">{staff?.name ?? r.staffId}</span>
        <span className="text-body">{door?.name}</span>
        {pass && <RecLink id={pass.id} />}
        <Status status={r.status} className="ml-auto" />
      </div>
      <p className="mt-1 text-xs text-muted">
        {r.reason}
        {r.faceScore !== undefined && !r.reason.startsWith('Face') && ` · face score ${r.faceScore}%`}
        {r.via === 'manual' && ' · checked by hand'}
        {r.decision && ` · officer: ${r.decision}`}
      </p>
      {r.status === 'Pending' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="solid" onClick={() => setDeciding('grant')}>
            Let in once
          </Button>
          <Button size="sm" onClick={() => setDeciding('refuse')}>
            Refuse
          </Button>
          <RoleHint role="avsec" />
        </div>
      )}
      <ReasonDialog
        open={deciding !== null}
        title={deciding === 'grant' ? `Let ${staff?.name} in once` : `Refuse ${staff?.name}`}
        label="Reason for the log"
        confirm={deciding === 'grant' ? 'Let in once' : 'Refuse'}
        onClose={() => setDeciding(null)}
        onConfirm={(reason) => act({ type: 'decideAccess', readId: r.id, grant: deciding === 'grant', reason }, deciding === 'grant' ? 'Let in once' : 'Access refused') && setDeciding(null)}
      >
        {r.reason}. The pass stays as it is.
      </ReasonDialog>
    </li>
  )
}

function ReadLog() {
  const { state } = useDemo()
  const [status, setStatus] = useParam('read')
  const all = state.accessReads.toReversed()
  const rows = all.filter((r) => !status || r.status === status)
  return (
    <Card>
      <CardHeader title="Verification log" action={<SimTag>Simulated match</SimTag>} />
      <FilterChips label="Result" className="mb-3" options={READ_STATUSES} value={READ_STATUSES.find((s) => s.value === status)?.value} counts={countBy(all.map((r) => r.status))} total={all.length} onChange={setStatus} />
      {rows.length === 0 ? (
        <EmptyState title="No reads with this result">Show all results, or simulate a badge read.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <ReadLine key={r.id} r={r} />
          ))}
        </ul>
      )}
    </Card>
  )
}

function Exceptions() {
  const { state } = useDemo()
  const rows = state.accessReads.filter((r) => r.status === 'Pending')
  return (
    <Card>
      <CardHeader title="Exceptions" />
      {rows.length === 0 ? (
        <EmptyState title="Nobody is waiting at a door">A read with a problem lands here. Try Ground operator A at the data room.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <ReadLine key={r.id} r={r} />
          ))}
        </ul>
      )}
    </Card>
  )
}

function AreaPicker({ value, onChange }: { value: Area[]; onChange: (areas: Area[]) => void }) {
  return (
    <fieldset>
      <legend className="text-xs font-medium text-muted">Areas the pass opens</legend>
      <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
        {AREAS.map((a) => (
          <label key={a} className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={value.includes(a)} onChange={(e) => onChange(e.target.checked ? [...value, a] : value.filter((x) => x !== a))} />
            {a}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function IssueForm({ onClose }: { onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const without = state.staff.filter((x) => !state.securityPasses.some((p) => p.staffId === x.id))
  const [staffId, setStaff] = useState(without[0]?.id ?? '')
  const [areas, setAreas] = useState<Area[]>(['Apron'])
  const [months, setMonths] = useState('12')
  const staff = without.find((x) => x.id === staffId)
  if (!staff)
    return (
      <FormModal title="Issue a pass" submit="Close" onClose={onClose} onSubmit={() => true}>
        <p className="text-sm text-body">Everyone on the staff list already holds a pass. Open a pass to renew it.</p>
      </FormModal>
    )
  return (
    <FormModal title="Issue a pass" submit="Issue the pass" onClose={onClose} onSubmit={() => act({ type: 'issuePass', staffId, areas, months: Number(months) }, 'Pass issued')}>
      <Field label="Staff member without a pass">
        <Select className="w-full" value={staffId} onChange={(e) => setStaff(e.target.value)} options={without.map((x) => ({ value: x.id, label: `${x.name}, ${x.role}` }))} />
      </Field>
      <AreaPicker value={areas} onChange={setAreas} />
      <Field label="Period">
        <Select className="w-full" value={months} onChange={(e) => setMonths(e.target.value)} options={MONTHS} />
      </Field>
      <p className="text-xs text-muted">
        Valid until {witaDate(passEnd(state.clock, Number(months), staff))}. The staff certificate runs until {witaDate(staff.certificationValidUntil)}, and a pass never outlives it.
      </p>
    </FormModal>
  )
}

function RenewForm({ p, onClose }: { p: SecurityPass; onClose: () => void }) {
  const { act } = useAct()
  const [months, setMonths] = useState('12')
  return (
    <FormModal title={`Renew ${p.id}`} submit="Renew" onClose={onClose} onSubmit={() => act({ type: 'renewPass', passId: p.id, months: Number(months) }, `${p.id} renewed`)}>
      <Field label="Period from today">
        <Select className="w-full" value={months} onChange={(e) => setMonths(e.target.value)} options={MONTHS} />
      </Field>
      <p className="text-xs text-muted">Now valid until {witaDate(p.validUntil)}. The new date stops at the end of the staff certificate.</p>
    </FormModal>
  )
}

function AreasForm({ p, onClose }: { p: SecurityPass; onClose: () => void }) {
  const { act } = useAct()
  const [areas, setAreas] = useState(p.areas)
  return (
    <FormModal title={`Areas of ${p.id}`} submit="Save" onClose={onClose} onSubmit={() => act({ type: 'changePassAreas', passId: p.id, areas }, 'Areas saved')}>
      <AreaPicker value={areas} onChange={setAreas} />
    </FormModal>
  )
}

function PassDetail({ p, onClose }: { p: SecurityPass; onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [dialog, setDialog] = useState<'renew' | 'areas' | 'suspend' | 'print' | null>(null)
  const staff = state.staff.find((x) => x.id === p.staffId)
  const close = () => setDialog(null)
  return (
    <Card>
      <CardHeader
        title={staff?.name ?? p.staffId}
        action={
          <>
            <Status status={passStatus(p, state.clock)} />
            <Button size="sm" variant="ghost" onClick={onClose}>
              Back to the list
            </Button>
          </>
        }
      />
      <Facts
        rows={[
          ['Pass', p.id],
          ['Holder', <RecLink key="s" id={p.staffId}>{staff ? `${staff.role}, ${staff.id}` : p.staffId}</RecLink>],
          ['Areas', p.areas.join(', ')],
          ['Valid until', witaDate(p.validUntil)],
          ...(p.suspended ? ([['Suspended because', p.suspended]] as const) : []),
        ]}
      />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="solid" onClick={() => setDialog('print')}>
          <Printer aria-hidden className="size-4" /> Pass card
        </Button>
        <Button onClick={() => setDialog('renew')}>Renew</Button>
        <Button onClick={() => setDialog('areas')}>Change areas</Button>
        <Button onClick={() => setDialog('suspend')}>{p.suspended ? 'Lift the suspension' : 'Suspend'}</Button>
        <RoleHint role="avsec" />
      </div>
      <div className="mt-4 border-t border-line pt-3">
        <ul className="space-y-1.5 text-sm text-body">
          {p.log.map((l, i) => (
            <li key={i}>
              <span className="text-xs text-muted">{witaDate(l.at)}</span> {l.text}
            </li>
          ))}
        </ul>
      </div>
      {dialog === 'renew' && <RenewForm p={p} onClose={close} />}
      {dialog === 'areas' && <AreasForm p={p} onClose={close} />}
      <ReasonDialog open={dialog === 'suspend'} title={p.suspended ? `Lift the suspension of ${p.id}` : `Suspend ${p.id}`} label="Reason" confirm={p.suspended ? 'Lift' : 'Suspend'} onClose={close} onConfirm={(reason) => act({ type: 'setPassSuspended', passId: p.id, suspended: !p.suspended, reason }, p.suspended ? 'Pass active again' : 'Pass suspended') && close()}>
        {p.suspended ? undefined : 'No door opens for this pass until you lift the suspension.'}
      </ReasonDialog>
      {dialog === 'print' && (
        <DocumentDialog title="Pass card" onClose={close}>
          <Paper
            kind="Security pass"
            number={p.id}
            facts={[
              { label: 'Holder', value: staff?.name ?? p.staffId },
              { label: 'Position', value: staff?.role ?? '' },
              { label: 'Staff number', value: p.staffId },
              { label: 'Areas', value: p.areas.join(', ') },
              { label: 'Valid until', value: witaDate(p.validUntil), strong: true },
            ]}
            qr={{ text: `BEA-PASS:${p.id}`, label: `QR code of pass ${p.id}` }}
            note="Wear the pass where others can see it. Report a lost pass at once."
          />
        </DocumentDialog>
      )}
    </Card>
  )
}

function Passes() {
  const { state } = useDemo()
  const [id, setId] = useParam('id')
  const [status, setStatus] = useParam('pass')
  const [q, setQ] = useState('')
  const [issuing, setIssuing] = useState(false)
  const all = state.securityPasses.map((p) => ({ p, staff: state.staff.find((x) => x.id === p.staffId), status: passStatus(p, state.clock) }))
  const match = all.filter(({ p, staff }) => `${p.id} ${p.staffId} ${staff?.name} ${staff?.role} ${p.areas.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()))
  const rows = match.filter((x) => !status || x.status === status)
  const selected = state.securityPasses.find((p) => p.id === id)
  if (selected) return <PassDetail key={selected.id} p={selected} onClose={() => setId(undefined)} />
  return (
    <Card>
      <CardHeader
        title="Pass registry"
        action={
          <>
            <RoleHint role="avsec" />
            <Button variant="accent" onClick={() => setIssuing(true)}>
              <Plus aria-hidden className="size-4" /> Issue a pass
            </Button>
          </>
        }
      />
      <div className="mb-3 flex flex-col gap-2 md:flex-row md:items-center">
        <Input aria-label="Search passes" placeholder="Name, number or area" icon={<Search className="size-4" />} className="h-10 md:w-64" value={q} onChange={(e) => setQ(e.target.value)} />
        <FilterChips label="Pass status" options={PASS_STATUSES} value={PASS_STATUSES.find((s) => s.value === status)?.value} counts={countBy(match.map((x) => x.status))} total={match.length} onChange={setStatus} />
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No pass matches">Clear the search or pick another status.</EmptyState>
      ) : (
        <TableWrap label="Security passes">
          <thead>
            <tr>
              {['Pass', 'Holder', 'Areas', 'Valid until', 'Status'].map((h) => (
                <th key={h} className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, staff, status: current }) => (
              <tr key={p.id}>
                <td className={td}>
                  <button type="button" className="cursor-pointer font-mono text-xs font-medium text-accent-text hover:underline" onClick={() => setId(p.id)}>
                    {p.id}
                  </button>
                </td>
                <td className={td}>
                  <span className="font-medium">{staff?.name ?? p.staffId}</span>
                  <span className="block text-xs text-muted">{staff?.role}</span>
                </td>
                <td className={`${td} text-xs text-body`}>{p.areas.length === AREAS.length ? 'All areas' : p.areas.join(', ')}</td>
                <td className={`${td} tabular`}>{witaDate(p.validUntil)}</td>
                <td className={td}>
                  <Status status={current} />
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
      {issuing && <IssueForm onClose={() => setIssuing(false)} />}
    </Card>
  )
}

const TABS = ['log', 'exceptions', 'passes'] as const
export function Access() {
  const { state } = useDemo()
  const [param, setTab] = useParam('tab')
  const [id] = useParam('id')
  const pending = state.accessReads.filter((r) => r.status === 'Pending').length
  const tab = TABS.find((t) => t === param) ?? (id ? 'passes' : 'log')
  const unlocked = state.accessDoors.filter((d) => !d.locked).length
  const active = state.securityPasses.filter((p) => passStatus(p, state.clock) === 'Active')
  const ending = active.filter((p) => diffMin(p.validUntil, state.clock) < 30 * 1440).length
  return (
    <>
      <PageIntro>A door opens when the pass is valid, covers the area and the face matches. Every other read waits for an officer.</PageIntro>
      <KpiRow>
        <Kpi label="Waiting at a door" value={pending} tone={pending ? 'warning' : 'success'} basis="Reads with a problem and no decision" to="/security/access?tab=exceptions" />
        <Kpi label="Reads today" value={state.accessReads.length} sub={`${state.accessReads.filter((r) => r.status === 'Granted').length} opened the door`} basis="Every badge read and check by hand in the log" to="/security/access?tab=log" />
        <Kpi label="Active passes" value={active.length} sub={`${ending} end within 30 days`} basis="Passes that are not suspended and not expired" to="/security/access?tab=passes&pass=Active" />
        <Kpi label="Doors unlocked" value={unlocked} tone={unlocked ? 'warning' : 'success'} sub={`of ${state.accessDoors.length}`} basis="Doors an officer unlocked by hand" to="/security/access" />
      </KpiRow>
      <Card className="mb-4">
        <CardHeader title="Restricted doors" action={<RoleHint role="avsec" />} />
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {state.accessDoors.map((d) => (
            <DoorTile key={d.id} door={d} />
          ))}
        </ul>
      </Card>
      <div className="no-scrollbar mb-4 overflow-x-auto">
        <Tabs
          label="Access sections"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'log', label: 'Log' },
            { value: 'exceptions', label: `Exceptions (${pending})` },
            { value: 'passes', label: 'Passes' },
          ]}
        />
      </div>
      {tab === 'passes' ? (
        <Passes />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          {tab === 'log' ? <ReadLog /> : <Exceptions />}
          <div className="min-w-0">
            <BadgeReader />
          </div>
        </div>
      )}
    </>
  )
}
