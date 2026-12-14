import { useState } from 'react'
import { Aperture } from 'lucide-react'
import type { Task } from '@/domain/model'
import { liveAssignment, PROBLEMS, type ProblemKind } from '@/domain/workforce'
import { cn } from '@/lib/cn'
import { SimTag } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { areaClass, Input } from '../../ui/Field'
import { Modal } from '../../ui/Modal'
import { Switch } from '../../ui/Switch'
import { EvidencePhoto } from './Evidence'
import { label } from './parts'
import { SignaturePad } from './SignaturePad'

interface DialogProps {
  task: Task
  onClose: () => void
}
const SHOTS = { ground: ['Before the work', 'Equipment connected', 'Area clear', 'Damage found'], concierge: ['Seat ready', 'Guest bags', 'Car at the door', 'Damage found'] }

export function PhotoDialog({ task, onClose }: DialogProps) {
  const { act } = useAct()
  const shots = SHOTS[task.requiredSkill === 'concierge' ? 'concierge' : 'ground']
  const [text, setText] = useState(shots[0] ?? '')
  return (
    <Modal title="Take a photo" kicker={task.id} onClose={onClose}>
      <div className="relative rounded-panel bg-ink p-3">
        <EvidencePhoto task={task} label={text} />
        <span className="absolute top-5 left-5">
          <SimTag>Simulated camera</SimTag>
        </span>
      </div>
      <div role="group" aria-label="What the photo shows" className="mt-4 flex flex-wrap gap-1.5">
        {shots.map((s) => (
          <Button key={s} size="sm" variant={text === s ? 'solid' : 'soft'} aria-pressed={text === s} onClick={() => setText(s)}>
            {s}
          </Button>
        ))}
      </div>
      <label className={cn(label, 'mt-4')}>
        Label
        <Input className="mt-1.5 h-11" value={text} maxLength={60} onChange={(e) => setText(e.target.value)} />
      </label>
      <Button variant="accent" className="mt-4 w-full" disabled={!text.trim()} onClick={() => act({ type: 'addEvidence', taskId: task.id, kind: 'photo', text }, 'Photo saved') && onClose()}>
        <Aperture aria-hidden className="size-4" /> Take photo
      </Button>
    </Modal>
  )
}

export function SignatureDialog({ task, onClose }: DialogProps) {
  const { state } = useDemo()
  const { act } = useAct()
  const order = state.orders.find((o) => o.id === state.lines.find((l) => l.id === task.lineId)?.orderId)
  const guestId = state.journeys.find((j) => j.id === order?.journeyId)?.guestIds[0]
  const [name, setName] = useState(state.guests.find((g) => g.id === guestId)?.name ?? '')
  const [path, setPath] = useState('')
  return (
    <Modal title="Signature" kicker={`${task.id} ${task.name}`} onClose={onClose}>
      <p className="text-sm text-body">Hand the phone to the guest or the crew. They can sign, or confirm in person without a drawing.</p>
      <label className={cn(label, 'mt-4')}>
        Name
        <Input className="mt-1.5 h-11" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      </label>
      <p className={cn(label, 'mt-4 mb-1.5')}>Sign here</p>
      <SignaturePad path={path} onChange={setPath} />
      <Button variant="accent" className="mt-4 w-full" disabled={!name.trim()} onClick={() => act({ type: 'addEvidence', taskId: task.id, kind: 'signature', text: name, path: path || undefined }, 'Confirmation saved') && onClose()}>
        {path ? 'Save signature' : 'Confirmed in person'}
      </Button>
    </Modal>
  )
}

/** Stops the task and tells the supervisor. Broken equipment can go to the engineers in the same step. */
export function ProblemDialog({ task, onClose }: DialogProps) {
  const { state } = useDemo()
  const { act } = useAct()
  const unit = liveAssignment(state, task.id)?.assetId
  const [kind, setKind] = useState<ProblemKind>(unit ? 'equipment' : 'place')
  const [detail, setDetail] = useState('')
  const [repair, setRepair] = useState(true)
  const faulty = kind === 'equipment' ? unit : undefined
  function send() {
    if (!act({ type: 'reportProblem', taskId: task.id, kind, detail }, 'Problem reported')) return
    if (faulty && repair) act({ type: 'raiseRequest', title: `${faulty} failed during ${task.id}`, detail, priority: 'High', module: 'M5', location: 'Apron', assetId: faulty }, 'Repair request sent')
    onClose()
  }
  return (
    <Modal title="Report a problem" kicker={`${task.id} ${task.name}`} onClose={onClose}>
      <p className="text-sm text-body">The task stops and the supervisor gets your report at once.</p>
      <div role="group" aria-label="Kind of problem" className="mt-4 space-y-1.5">
        {(Object.keys(PROBLEMS) as ProblemKind[]).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={cn('block min-h-11 w-full cursor-pointer rounded-panel border px-4 py-2.5 text-left text-sm font-medium', kind === k ? 'border-accent bg-accent-soft' : 'border-line-strong bg-raised')}>
            {PROBLEMS[k]}
          </button>
        ))}
      </div>
      <label className={cn(label, 'mt-4')}>
        What happened
        <textarea rows={3} className={`${areaClass} mt-1.5`} value={detail} onChange={(e) => setDetail(e.target.value)} />
      </label>
      {faulty && (
        <div className="mt-3 flex items-center justify-between gap-3 text-sm">
          <span>Ask the engineers to repair {faulty}</span>
          <Switch checked={repair} onChange={setRepair} label={`Ask the engineers to repair ${faulty}`} />
        </div>
      )}
      <Button variant="accent" className="mt-4 w-full" disabled={!detail.trim()} onClick={send}>
        Stop the task and report
      </Button>
    </Modal>
  )
}
