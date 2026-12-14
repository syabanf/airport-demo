import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { CircleCheck, CircleX, ScanLine } from 'lucide-react'
import { batteryOf, unitFix } from '@/domain/gse'
import type { Asset } from '@/domain/model'
import { wita } from '@/domain/time'
import { liveAssignment } from '@/domain/workforce'
import { PassScanner } from '../../business/PassScanner'
import { Status } from '../../business/parts'
import { ReportFault } from '../../business/ReportFault'
import { useAct, useDemo, useStore } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Input, Select } from '../../ui/Field'
import { QrCode } from '../../ui/QrCode'
import { PhoneCard, Screen } from '../phone'
import { SyncChip } from './parts'

const tagText = (a: Asset) => `BEA-AIMS/ASSET/${a.id}`

/** What the tag opens: state of the unit, its task, and the fault report. */
function UnitCard({ unit }: { unit: Asset }) {
  const { state } = useDemo()
  const { act } = useAct()
  const task = state.tasks.find((t) => (t.status === 'Scheduled' || t.status === 'Blocked' || t.status === 'InProgress') && liveAssignment(state, t.id)?.assetId === unit.id)
  const battery = batteryOf(state, unit)
  const fix = unitFix(state, unit)
  const usable = unit.availability === 'Available' || unit.availability === 'Assigned'
  const Icon = usable ? CircleCheck : CircleX
  const facts = [
    ['Battery', battery === undefined ? 'No battery' : `${battery}%`],
    ['Health', `${unit.healthScore} of 100`],
    ['Last position', `${{ yard: 'GSE yard', apron: 'Apron', outside: 'Outside the geofence' }[fix.zone]}, ${wita(fix.at)}`],
    ['Task', task ? `${task.name}, ${wita(task.startAt)}` : 'None'],
  ] as const
  return (
    <PhoneCard>
      <p className={`flex items-center gap-2 text-lg font-semibold ${usable ? 'text-success' : 'text-danger'}`}>
        <Icon aria-hidden className="size-6 shrink-0" /> {usable ? 'Ready to use' : 'Do not use'}
      </p>
      <p className="mt-2 flex items-center justify-between gap-2 text-sm font-semibold">
        {unit.name} <Status status={unit.availability} />
      </p>
      <p className="font-mono text-xs text-muted">{unit.id}</p>
      {unit.holdReason && <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-xs text-danger">{unit.holdReason}</p>}
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt className="text-xs text-muted">{name}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        {task?.status === 'Scheduled' && (
          <Button size="sm" variant="accent" onClick={() => act({ type: 'startTask', taskId: task.id }, `${task.id} started`)}>
            Start the task
          </Button>
        )}
        {task && (
          <Link to={`/staff/tasks/${task.id}`} className={buttonStyles({ size: 'sm' })}>
            Open {task.id}
          </Link>
        )}
        <ReportFault module="M5" location="Apron" assetId={unit.id} subject={`${unit.name} (${unit.id})`} />
      </div>
    </PhoneCard>
  )
}

function TagScanner() {
  const { state } = useDemo()
  const store = useStore()
  const { act } = useAct()
  const [assetId, setAssetId] = useParam('asset')
  const units = state.assets.filter((a) => a.category === 'GSE')
  const [near, setNear] = useState(assetId ?? units[0]?.id ?? '')
  const [code, setCode] = useState('')
  const [unknown, setUnknown] = useState<string>()
  const pointed = units.find((a) => a.id === near)
  const found = state.assets.find((a) => a.id === assetId)
  function scan(text: string) {
    if (!act({ type: 'scanTag', code: text }, 'Tag read')) return
    const read = store.get().state.tagScans.at(-1)
    setUnknown(read?.assetId ? undefined : read?.code)
    setAssetId(read?.assetId)
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    scan(code)
    setCode('')
  }
  return (
    <>
      <PhoneCard className="space-y-3">
        <div className="relative mx-auto grid aspect-square w-full max-w-52 place-items-center rounded-panel bg-ink">
          {pointed && <QrCode text={tagText(pointed)} label={`Tag on ${pointed.name}`} className="w-28" />}
          <span aria-hidden className="pointer-events-none absolute inset-5 rounded-2xl border-2 border-white/70" />
        </div>
        <Select aria-label="Unit in front of you" className="w-full" value={near} options={units.map((a) => ({ value: a.id, label: `${a.name} (${a.id.replace('AST-', '')})` }))} onChange={(e) => setNear(e.target.value)} />
        <Button variant="accent" className="h-12 w-full" disabled={!pointed} onClick={() => pointed && scan(tagText(pointed))}>
          <ScanLine aria-hidden className="size-4" /> Scan this tag
        </Button>
        <form onSubmit={onSubmit} className="flex gap-2">
          <Input aria-label="Equipment id" placeholder="Or type GPU-001" autoComplete="off" className="min-w-0 flex-1 font-mono" value={code} onChange={(e) => setCode(e.target.value)} />
          <Button type="submit" className="h-12" disabled={!code.trim()}>
            Find
          </Button>
        </form>
      </PhoneCard>
      <div role="status" className="space-y-4">
        {found && <UnitCard key={found.id} unit={found} />}
        {unknown && (
          <PhoneCard>
            <p className="flex items-center gap-2 text-lg font-semibold text-danger">
              <CircleX aria-hidden className="size-6" /> Unknown tag
            </p>
            <p className="mt-2 text-sm">No equipment has the id {unknown}. Check the plate and type it again.</p>
          </PhoneCard>
        )}
      </div>
      <section>
        <h2 className="mb-2 text-sm font-semibold">Last scans</h2>
        <ul className="space-y-1.5">
          {state.tagScans
            .slice(-4)
            .toReversed()
            .map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 rounded-xl bg-card px-4 py-3 text-sm">
                <span className={s.assetId ? 'font-mono text-xs' : 'font-mono text-xs text-danger'}>{s.code}</span>
                <span className="text-xs text-muted">
                  {s.by}, {wita(s.at)}
                </span>
              </li>
            ))}
        </ul>
      </section>
    </>
  )
}

export function StaffScan() {
  const { role } = useDemo()
  const lounge = role === 'concierge'
  return (
    <Screen title={lounge ? 'Lounge pass' : 'Equipment tag'} kicker={lounge ? 'Check a guest in' : 'Status, task and faults'} actions={<SyncChip />}>
      {lounge ? (
        <PhoneCard>
          <PassScanner />
        </PhoneCard>
      ) : (
        <TagScanner />
      )}
    </Screen>
  )
}
