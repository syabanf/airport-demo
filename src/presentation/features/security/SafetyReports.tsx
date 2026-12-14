import { useState } from 'react'
import { Check, Plus, Search } from 'lucide-react'
import { isOverdue, riskLevel, riskScore, type Hazard, type HazardCategory, type Risk } from '@/domain/avsecModel'
import { HAZARD_HISTORY, HAZARD_MONTHS } from '@/domain/seedAvsec'
import { addMin, witaDate } from '@/domain/time'
import { cn } from '@/lib/cn'
import { Kpi, KpiRow, PageIntro, RoleHint, Status } from '../../business/parts'
import { ColumnChart } from '../../charts/ColumnChart'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Tag } from '../../ui/Badge'
import { BarList } from '../../ui/BarList'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { areaClass, Input, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { asOptions, countBy, DetailPane, Facts, Field, FormModal, Row, stamp } from './parts'

const CATEGORIES = Object.keys(HAZARD_HISTORY) as HazardCategory[]
const STATUSES = [
  { value: 'New', label: 'New' },
  { value: 'ActionAssigned', label: 'Action assigned' },
  { value: 'Closed', label: 'Closed' },
] as const
const LIKELIHOOD = ['Very rare', 'Rare', 'Possible', 'Likely', 'Often']
const SEVERITY = ['No harm', 'Minor', 'Injury', 'Serious', 'Fatal']
const LEVEL = { Low: 'success', Medium: 'warning', High: 'danger' } as const
const CELL = { Low: 'bg-success-soft text-success', Medium: 'bg-warning-soft text-warning', High: 'bg-danger-soft text-danger' } as const
const DUE = [
  { value: '60', label: 'In 1 hour' },
  { value: '240', label: 'In 4 hours' },
  { value: '1440', label: 'Tomorrow' },
  { value: '4320', label: 'In 3 days' },
  { value: '10080', label: 'In 7 days' },
]
const numbered = (names: readonly string[]) => names.map((n, i) => ({ value: String(i + 1), label: `${i + 1} ${n}` }))
const riskNow = (h: Hazard) => h.residual ?? h.risk
const cellOf = (r: Risk) => `${r.likelihood}-${r.severity}`
const riskText = (r: Risk) => `${riskLevel(r)}, score ${riskScore(r)}`

function RiskFields({ value, onChange }: { value: Risk; onChange: (r: Risk) => void }) {
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="How likely">
          <Select className="w-full" options={numbered(LIKELIHOOD)} value={String(value.likelihood)} onChange={(e) => onChange({ ...value, likelihood: Number(e.target.value) })} />
        </Field>
        <Field label="How bad">
          <Select className="w-full" options={numbered(SEVERITY)} value={String(value.severity)} onChange={(e) => onChange({ ...value, severity: Number(e.target.value) })} />
        </Field>
      </div>
      <p className="mt-2 text-sm">
        Risk <Tag tone={LEVEL[riskLevel(value)]}>{riskText(value)}</Tag>
      </p>
    </div>
  )
}

function StaffField({ label, value, onChange }: { label: string; value: string; onChange: (id: string) => void }) {
  const { state } = useDemo()
  return (
    <Field label={label}>
      <Select className="w-full" options={state.staff.map((x) => ({ value: x.id, label: `${x.name}, ${x.role}` }))} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

function ReportForm({ onClose }: { onClose: () => void }) {
  const { act } = useAct()
  const [form, setForm] = useState({ title: '', detail: '', category: CATEGORIES[0]!, location: '', anonymous: false })
  const [risk, setRisk] = useState<Risk>({ likelihood: 3, severity: 3 })
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch })
  return (
    <FormModal title="Report a hazard" submit="Send the report" onClose={onClose} onSubmit={() => act({ type: 'reportHazard', ...form, risk }, 'Report sent')}>
      <Field label="What is dangerous">
        <Input className="h-11 w-full" maxLength={80} placeholder="Oil on the service road" value={form.title} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Category">
          <Select className="w-full" options={asOptions(CATEGORIES)} value={form.category} onChange={(e) => set({ category: e.target.value as HazardCategory })} />
        </Field>
        <Field label="Place">
          <Input className="h-10 w-full" placeholder="Service road" value={form.location} onChange={(e) => set({ location: e.target.value })} />
        </Field>
      </div>
      <Field label="Details">
        <textarea rows={3} className={areaClass} value={form.detail} onChange={(e) => set({ detail: e.target.value })} />
      </Field>
      <RiskFields value={risk} onChange={setRisk} />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-accent)]" checked={form.anonymous} onChange={(e) => set({ anonymous: e.target.checked })} />
        Send without my role. The report and the activity log then show no sender.
      </label>
    </FormModal>
  )
}

function AssessForm({ h, onClose }: { h: Hazard; onClose: () => void }) {
  const { act } = useAct()
  const [ownerId, setOwner] = useState(h.ownerId ?? 'ST-024')
  const [risk, setRisk] = useState(h.risk)
  return (
    <FormModal title="Assess the risk" kicker={h.id} submit="Save the owner and the risk" onClose={onClose} onSubmit={() => act({ type: 'assignHazard', hazardId: h.id, ownerId, risk }, 'Risk owner named')}>
      <StaffField label="Risk owner" value={ownerId} onChange={setOwner} />
      <RiskFields value={risk} onChange={setRisk} />
    </FormModal>
  )
}

function ActionForm({ h, onClose }: { h: Hazard; onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [label, setLabel] = useState('')
  const [ownerId, setOwner] = useState(h.ownerId ?? 'ST-024')
  const [due, setDue] = useState('240')
  return (
    <FormModal title="Add an action" kicker={h.id} submit="Add the action" onClose={onClose} onSubmit={() => act({ type: 'addHazardAction', hazardId: h.id, label, ownerId, dueAt: addMin(state.clock, Number(due)) }, 'Action added')}>
      <Field label="What has to happen">
        <Input className="h-11 w-full" value={label} onChange={(e) => setLabel(e.target.value)} />
      </Field>
      <StaffField label="Who does it" value={ownerId} onChange={setOwner} />
      <Field label="Due">
        <Select className="w-full" options={DUE} value={due} onChange={(e) => setDue(e.target.value)} />
      </Field>
    </FormModal>
  )
}

function CloseForm({ h, onClose }: { h: Hazard; onClose: () => void }) {
  const { act } = useAct()
  const [residual, setResidual] = useState<Risk>({ likelihood: Math.max(1, h.risk.likelihood - 1), severity: h.risk.severity })
  const [evidence, setEvidence] = useState('')
  return (
    <FormModal title="Close the report" kicker={h.id} submit="Close the report" onClose={onClose} onSubmit={() => act({ type: 'closeHazard', hazardId: h.id, residual, evidence }, `${h.id} closed`)}>
      <p className="text-sm text-body">First score: {riskText(h.risk)}. Now set the risk that is left.</p>
      <RiskFields value={residual} onChange={setResidual} />
      <Field label="Evidence">
        <textarea rows={3} className={areaClass} placeholder="What was checked, by whom, with which result" value={evidence} onChange={(e) => setEvidence(e.target.value)} />
      </Field>
    </FormModal>
  )
}

function HazardDetail({ h }: { h: Hazard }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [dialog, setDialog] = useState<'assess' | 'action' | 'close' | null>(null)
  const nameOf = (id?: string) => state.staff.find((x) => x.id === id)?.name ?? 'Nobody yet'
  const open = h.status !== 'Closed'
  const ready = h.actions.length > 0 && h.actions.every((a) => a.doneAt)
  const close = () => setDialog(null)
  return (
    <Card>
      <CardHeader title={h.title} action={<Status status={h.status} />} />
      {h.detail && <p className="mb-3 text-sm text-body">{h.detail}</p>}
      <Facts
        rows={[
          ['Report', `${h.id}, ${stamp(h.reportedAt)}`],
          ['Sent by', h.reporter],
          ['Place', `${h.location} (${h.category})`],
          ['Risk owner', nameOf(h.ownerId)],
          ['Risk', <Tag key="r" tone={LEVEL[riskLevel(h.risk)]}>{riskText(h.risk)}</Tag>],
          ['Residual risk', h.residual ? <Tag key="s" tone={LEVEL[riskLevel(h.residual)]}>{riskText(h.residual)}</Tag> : 'Set when you close it'],
          ...(h.evidence ? ([['Evidence', h.evidence]] as const) : []),
          ...(h.closedAt ? ([['Closed', stamp(h.closedAt)]] as const) : []),
        ]}
      />
      <h3 className="mt-4 mb-2 text-sm font-semibold">Actions</h3>
      {h.actions.length === 0 ? (
        <p className="text-sm text-muted">{h.ownerId ? 'No action yet. Add the first one.' : 'Name a risk owner, then add actions.'}</p>
      ) : (
        <ul className="space-y-2">
          {h.actions.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3 text-sm">
              <span className="min-w-0 flex-1 basis-40">
                <span className="block font-medium">{a.label}</span>
                <span className="block text-xs text-muted">
                  {nameOf(a.ownerId)} · {a.doneAt ? `done ${stamp(a.doneAt)}` : `due ${stamp(a.dueAt)}`}
                </span>
              </span>
              {a.doneAt ? (
                <Status status="Done" />
              ) : (
                <>
                  {isOverdue(a, state.clock) && <Status status="Overdue" />}
                  <Button size="sm" onClick={() => act({ type: 'completeHazardAction', hazardId: h.id, actionId: a.id }, 'Action done')}>
                    <Check aria-hidden className="size-3.5" /> Done
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant={h.ownerId ? 'soft' : 'accent'} onClick={() => setDialog('assess')}>
            {h.ownerId ? 'Assess again' : 'Name an owner'}
          </Button>
          {h.ownerId && (
            <Button variant={ready ? 'soft' : 'solid'} onClick={() => setDialog('action')}>
              <Plus aria-hidden className="size-4" /> Add an action
            </Button>
          )}
          {ready && (
            <Button variant="accent" onClick={() => setDialog('close')}>
              Close with evidence
            </Button>
          )}
          <RoleHint role="avsec" />
        </div>
      )}
      {dialog === 'assess' && <AssessForm h={h} onClose={close} />}
      {dialog === 'action' && <ActionForm h={h} onClose={close} />}
      {dialog === 'close' && <CloseForm h={h} onClose={close} />}
    </Card>
  )
}

const SCALE = [1, 2, 3, 4, 5] as const
function RiskMatrix({ hazards, cell, onPick }: { hazards: readonly Hazard[]; cell?: string; onPick: (cell?: string) => void }) {
  const counts = countBy(hazards.map((h) => cellOf(riskNow(h))))
  return (
    <Card>
      <CardHeader title="Risk matrix" action={cell && <Button size="sm" onClick={() => onPick(undefined)}>Show all</Button>} />
      <div role="group" aria-label="Risk matrix, pick a cell to filter the list" className="grid grid-cols-[2.5rem_repeat(5,minmax(0,1fr))] gap-1 text-xs">
        {SCALE.toReversed().map((likelihood) => [
          <span key={`l${likelihood}`} title={LIKELIHOOD[likelihood - 1]} className="grid place-items-center font-medium text-muted">
            {likelihood}
          </span>,
          ...SCALE.map((severity) => {
            const r = { likelihood, severity }
            const key = cellOf(r)
            const n = counts[key] ?? 0
            return (
              <button key={key} type="button" aria-pressed={cell === key} aria-label={`${LIKELIHOOD[likelihood - 1]} and ${SEVERITY[severity - 1]}, ${riskText(r)}: ${n} reports`} onClick={() => onPick(cell === key ? undefined : key)} className={cn('h-11 cursor-pointer rounded-lg text-sm font-semibold tabular', CELL[riskLevel(r)], cell === key && 'ring-2 ring-fg')}>
                {n || ''}
              </button>
            )
          }),
        ])}
        <span />
        {SCALE.map((severity) => (
          <span key={severity} className="truncate text-center text-muted">
            {SEVERITY[severity - 1]}
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">Up: how likely, from very rare (1) to often (5). Across: how bad. Closed reports sit at their residual risk.</p>
    </Card>
  )
}

function Trend({ category, onCategory }: { category?: HazardCategory; onCategory: (c?: string) => void }) {
  const { state } = useDemo()
  const [month, setMonth] = useState('Jul')
  const thisMonth = countBy(state.hazards.map((h) => h.category))
  const shown = category ? [category] : CATEGORIES
  const data = [
    ...HAZARD_MONTHS.map((m, i) => ({ key: m, label: m, value: shown.reduce((t, c) => t + (HAZARD_HISTORY[c][i] ?? 0), 0) })),
    { key: 'Jul', label: 'Jul', value: shown.reduce((t, c) => t + (thisMonth[c] ?? 0), 0) },
  ]
  const inMonth = (c: HazardCategory) => (month === 'Jul' ? (thisMonth[c] ?? 0) : (HAZARD_HISTORY[c][HAZARD_MONTHS.findIndex((m) => m === month)] ?? 0))
  return (
    <Card>
      <CardHeader title={category ? `Reports per month: ${category}` : 'Reports per month'} action={category && <Button size="sm" onClick={() => onCategory(undefined)}>All categories</Button>} />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ColumnChart data={data} selected={month} onSelect={setMonth} format={(v) => `${v}`} className="h-56" label="Safety reports per month" />
        <div>
          <p className="mb-3 text-sm font-medium">By category in {month}</p>
          <BarList items={CATEGORIES.map((c) => ({ key: c, label: c, value: inMonth(c), to: `/security/sms?cat=${encodeURIComponent(c)}`, alert: c === category }))} />
        </div>
      </div>
    </Card>
  )
}

export function SafetyReports() {
  const { state } = useDemo()
  const [id, setId] = useParam('id')
  const [status, setStatus] = useParam('status')
  const [cell, setCell] = useParam('cell')
  const [cat, setCat] = useParam('cat')
  const [level, setLevel] = useParam('level')
  const [q, setQ] = useState('')
  const [reporting, setReporting] = useState(false)
  const category = CATEGORIES.find((c) => c === cat)
  const all = state.hazards.toReversed().toSorted((a, b) => Date.parse(b.reportedAt) - Date.parse(a.reportedAt))
  const match = all.filter((h) => (!cell || cellOf(riskNow(h)) === cell) && (!category || h.category === category) && (!level || (h.status !== 'Closed' && riskLevel(h.risk) === level)) && `${h.id} ${h.title} ${h.location} ${h.category}`.toLowerCase().includes(q.trim().toLowerCase()))
  const rows = match.filter((h) => !status || h.status === status)
  const selected = all.find((h) => h.id === id) ?? rows[0]
  const open = all.filter((h) => h.status !== 'Closed')
  const actions = open.flatMap((h) => h.actions.filter((a) => !a.doneAt))
  const overdue = actions.filter((a) => isOverdue(a, state.clock)).length
  const next = actions.toSorted((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))[0]
  return (
    <>
      <PageIntro
        action={
          <Button variant="accent" onClick={() => setReporting(true)}>
            <Plus aria-hidden className="size-4" /> Report a hazard
          </Button>
        }
      >
        Anyone on the staff can report a hazard, with or without their role. Each report gets an owner, actions and a residual risk.
      </PageIntro>
      <KpiRow>
        <Kpi label="Open reports" value={open.length} sub={`${all.filter((h) => h.status === 'New').length} without an owner`} basis="Reports that are not closed" to="/security/sms" />
        <Kpi label="High risk" value={open.filter((h) => riskLevel(h.risk) === 'High').length} tone={open.some((h) => riskLevel(h.risk) === 'High') ? 'danger' : 'success'} sub="Score 15 or more" basis="Open reports with likelihood × severity of 15 or more" to="/security/sms?level=High" />
        <Kpi label="Actions overdue" value={overdue} tone={overdue ? 'danger' : 'success'} sub={next ? `Next due ${witaDate(next.dueAt)}` : 'No open actions'} basis="Open actions past their due time" to="/security/sms?status=ActionAssigned" />
        <Kpi label="Closed this month" value={all.filter((h) => h.status === 'Closed').length} sub="With evidence" basis="Reports closed in July with a residual risk" to="/security/sms?status=Closed" />
      </KpiRow>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <RiskMatrix hazards={all} cell={cell} onPick={setCell} />
        <Trend category={category} onCategory={setCat} />
        <Card>
          <CardHeader
            title="Reports"
            action={
              <>
                {cell && <Tag tone="neutral">Likelihood and severity {cell.replace('-', ' × ')}</Tag>}
                {level && (
                  <Button size="sm" onClick={() => setLevel(undefined)}>
                    {level} risk only, show all
                  </Button>
                )}
              </>
            }
          />
          <Input aria-label="Search reports" placeholder="Title, place or number" icon={<Search className="size-4" />} className="mb-2 h-10" value={q} onChange={(e) => setQ(e.target.value)} />
          <FilterChips label="Status" className="mb-3" options={STATUSES} value={STATUSES.find((s) => s.value === status)?.value} counts={countBy(match.map((h) => h.status))} total={match.length} onChange={setStatus} />
          {rows.length === 0 ? (
            <EmptyState title="No report matches">Clear the search, the matrix cell or the status.</EmptyState>
          ) : (
            <ul className="space-y-2">
              {rows.map((h) => (
                <Row key={h.id} active={selected?.id === h.id} onClick={() => setId(h.id)}>
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 font-medium">{h.title}</span>
                    <Tag tone={LEVEL[riskLevel(riskNow(h))]}>{riskScore(riskNow(h))}</Tag>
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                    <Status status={h.status} /> {h.id} · {h.location} · {witaDate(h.reportedAt)}
                  </span>
                </Row>
              ))}
            </ul>
          )}
        </Card>
        {selected && (
          <DetailPane id={selected.id}>
            <HazardDetail key={selected.id} h={selected} />
          </DetailPane>
        )}
      </div>
      {reporting && <ReportForm onClose={() => setReporting(false)} />}
    </>
  )
}
