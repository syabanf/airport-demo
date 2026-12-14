import { useState, type FormEvent } from 'react'
import { addMin, at, isBefore, wita } from '@/domain/time'
import type { NewTask } from '@/domain/workforce'
import { useAct, useDemo, useStore } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { areaClass, Input, Select } from '../../ui/Field'
import { Modal } from '../../ui/Modal'

type Skill = NewTask['skill']
const PRESETS: Array<{ name: string; skill: Skill; asset: string; steps: string[] }> = [
  { name: 'Water service', skill: 'ground', asset: '', steps: ['Connect the hose', 'Fill the tank', 'Close the panel'] },
  { name: 'Baggage loading', skill: 'ground', asset: 'Belt loader', steps: ['Count the bags', 'Load the hold', 'Close the hold door'] },
  { name: 'Pushback', skill: 'ground', asset: 'Tug', steps: ['Connect the tow bar', 'Clear the area', 'Release the aircraft'] },
  { name: 'Guest escort', skill: 'concierge', asset: '', steps: ['Meet the guest', 'Walk to the door', 'Confirm the handover'] },
]
const SKILLS = [
  { value: 'ground', label: 'Ground handling' },
  { value: 'concierge', label: 'Concierge' },
]
const LENGTHS = [10, 15, 20, 30, 45, 60].map((m) => ({ value: String(m), label: `${m} minutes` }))
const label = 'block text-xs font-medium text-muted'

/** A task the supervisor adds by hand, outside a service order. */
export function AddTask({ flightId, onClose, onAdded }: { flightId?: string; onClose: () => void; onAdded: (taskId: string) => void }) {
  const { state } = useDemo()
  const store = useStore()
  const { act } = useAct()
  const startFor = (id: string) => {
    const eta = state.flights.find((f) => f.id === id)?.estimatedAt ?? state.clock
    const soon = addMin(state.clock, 15)
    return wita(isBefore(eta, soon) ? soon : eta)
  }
  const [flight, setFlight] = useState(flightId ?? state.flights.find((f) => !isBefore(f.estimatedAt, state.clock))?.id ?? state.flights[0]?.id ?? '')
  const [name, setName] = useState('')
  const [start, setStart] = useState(() => startFor(flight))
  const [length, setLength] = useState('20')
  const [skill, setSkill] = useState<Skill>('ground')
  const [asset, setAsset] = useState('')
  const [steps, setSteps] = useState('')
  const types = [...new Set(state.assets.filter((a) => a.category === 'GSE').map((a) => a.type))].toSorted()
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const startAt = at(start)
    const added = act({ type: 'addTask', name, flightId: flight, startAt, endAt: addMin(startAt, Number(length)), skill, assetType: asset || undefined, checklist: steps.split('\n') }, 'Task added')
    if (added) onAdded(store.get().state.tasks.at(-1)!.id)
  }
  return (
    <Modal title="Add task" size="lg" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div role="group" aria-label="Common tasks" className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <Button
              key={p.name}
              size="sm"
              aria-pressed={name === p.name}
              variant={name === p.name ? 'solid' : 'soft'}
              onClick={() => {
                setName(p.name)
                setSkill(p.skill)
                setAsset(p.asset)
                setSteps(p.steps.join('\n'))
              }}
            >
              {p.name}
            </Button>
          ))}
        </div>
        <label className={label}>
          Name
          <Input className="mt-1.5 h-11" value={name} maxLength={60} required onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className={label}>
            Flight
            <Select
              className="mt-1.5 w-full"
              value={flight}
              options={state.flights.map((f) => ({ value: f.id, label: `${f.displayNo}, ${wita(f.estimatedAt)}, ${f.stand}` }))}
              onChange={(e) => {
                setFlight(e.target.value)
                setStart(startFor(e.target.value))
              }}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              Start (WITA)
              <Input type="time" className="mt-1.5 h-10" value={start} required onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className={label}>
              Length
              <Select className="mt-1.5 w-full" value={length} options={LENGTHS} onChange={(e) => setLength(e.target.value)} />
            </label>
          </div>
          <label className={label}>
            Skill
            <Select className="mt-1.5 w-full" value={skill} options={SKILLS} onChange={(e) => setSkill(e.target.value as Skill)} />
          </label>
          <label className={label}>
            Equipment
            <Select className="mt-1.5 w-full" value={asset} options={[{ value: '', label: 'None' }, ...types.map((t) => ({ value: t, label: t }))]} onChange={(e) => setAsset(e.target.value)} />
          </label>
        </div>
        <label className={label}>
          Checklist, one step per line
          <textarea rows={4} required className={`${areaClass} mt-1.5`} value={steps} onChange={(e) => setSteps(e.target.value)} />
        </label>
        <Button type="submit" variant="accent" className="w-full" disabled={!name.trim() || !steps.trim()}>
          Add task
        </Button>
      </form>
    </Modal>
  )
}
