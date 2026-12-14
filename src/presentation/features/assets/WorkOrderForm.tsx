import { useState } from 'react'
import { useNavigate } from 'react-router'
import { engineers, PRIORITIES, technicianProblem, type Priority } from '@/domain/cmms'
import type { WorkOrder } from '@/domain/model'
import { addMin, at, wita } from '@/domain/time'
import { RoleHint } from '../../business/parts'
import { useAct, useDemo, useStore } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { areaClass, Input, Select } from '../../ui/Field'
import { Modal } from '../../ui/Modal'

const TYPES: ReadonlyArray<WorkOrder['type']> = ['Corrective', 'Preventive', 'Condition-based']
const label = 'block text-xs font-medium text-muted'

/** New work order for one asset or device. A saved order opens on its own page as a draft. */
export function WorkOrderForm({ target: initial, onClose }: { target?: string; onClose: () => void }) {
  const store = useStore()
  const { state } = useDemo()
  const { act } = useAct()
  const navigate = useNavigate()
  const [target, setTarget] = useState(initial ?? '')
  const [title, setTitle] = useState('')
  const [workType, setWorkType] = useState<WorkOrder['type']>('Corrective')
  const [priority, setPriority] = useState<Priority>('Medium')
  const [ownerId, setOwnerId] = useState('')
  const [due, setDue] = useState(() => wita(addMin(state.clock, 180)))
  const [note, setNote] = useState('')
  const targets = [
    { value: '', label: 'Pick an asset or device' },
    ...state.assets.map((a) => ({ value: a.id, label: `Asset: ${a.name} (${a.id})` })),
    ...state.devices.map((d) => ({ value: d.id, label: `Device: ${d.name} (${d.id})` })),
  ]
  const technicians = [
    { value: '', label: 'Assign later' },
    ...engineers(state).map((x) => ({ value: x.id, label: `${x.name}, ${wita(x.shiftStart)}–${wita(x.shiftEnd)}${due && technicianProblem(state, x, { dueAt: at(due) }) ? ' (not free)' : ''}` })),
  ]

  function submit() {
    const on = target.startsWith('DEV-') ? { deviceId: target } : { assetId: target || undefined }
    if (!act({ type: 'createWorkOrder', workType, priority, title, note, dueAt: at(due), ownerId: ownerId || undefined, ...on }, 'Work order opened')) return
    const id = store.get().state.workOrders.at(-1)?.id
    void navigate(`/assets/work-orders/${id}`)
  }

  return (
    <Modal title="New work order" kicker={target || undefined} size="lg" onClose={onClose}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <label className={`${label} sm:col-span-2`}>
          Asset or device
          <Select className="mt-1.5 w-full" value={target} options={targets} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <label className={`${label} sm:col-span-2`}>
          Job
          <Input className="mt-1.5 h-11" value={title} maxLength={80} placeholder="Replace the power supply" required onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className={label}>
          Type
          <Select className="mt-1.5 w-full" value={workType} options={TYPES.map((t) => ({ value: t, label: t }))} onChange={(e) => setWorkType(e.target.value as WorkOrder['type'])} />
        </label>
        <label className={label}>
          Priority
          <Select className="mt-1.5 w-full" value={priority} options={PRIORITIES.map((p) => ({ value: p, label: p }))} onChange={(e) => setPriority(e.target.value as Priority)} />
        </label>
        <label className={label}>
          Technician
          <Select className="mt-1.5 w-full" value={ownerId} options={technicians} onChange={(e) => setOwnerId(e.target.value)} />
        </label>
        <label className={label}>
          Due today (WITA)
          <Input type="time" className="mt-1.5 h-10" value={due} required onChange={(e) => setDue(e.target.value)} />
        </label>
        <label className={`${label} sm:col-span-2`}>
          What to do
          <textarea rows={3} className={`${areaClass} mt-1.5`} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-2">
          <RoleHint role="engineer" />
          <Button variant="soft" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="accent" disabled={!title.trim() || !target || !due}>
            Open as draft
          </Button>
        </div>
      </form>
    </Modal>
  )
}
