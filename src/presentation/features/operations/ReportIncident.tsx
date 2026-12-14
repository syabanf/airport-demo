import { useState, type FormEvent } from 'react'
import { PLAYBOOKS, ROLES } from '@/domain/catalogue'
import type { DemoState, Incident } from '@/domain/model'
import { useAct, useDemo, useStore } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { areaClass, Input, Select } from '../../ui/Field'
import { Modal } from '../../ui/Modal'
import { Tabs } from '../../ui/Tabs'

const SEVERITIES = [
  { value: 'warning', label: 'Warning' },
  { value: 'critical', label: 'Critical' },
] as const

/** Playbook and place that fit the record the form was opened from. */
function startFrom(s: DemoState, ref?: string) {
  const device = s.devices.find((d) => d.id === ref)
  if (device) return { playbook: 'PB-DEV', location: device.location }
  const asset = s.assets.find((a) => a.id === ref)
  if (asset) return { playbook: 'PB-ASSET', location: asset.category === 'GSE' ? 'GSE yard' : asset.name }
  const flight = s.flights.find((f) => f.id === ref)
  return { playbook: flight ? 'PB-ETA' : 'PB-WX', location: flight?.stand ?? '' }
}

/** Opens an incident that no alert raised: somebody saw it or called it in. */
export function ReportIncident({ refId, onClose, onOpened }: { refId?: string; onClose: () => void; onOpened: (id: string) => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const store = useStore()
  const start = startFrom(state, refId)
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [location, setLocation] = useState(start.location)
  const [playbookId, setPlaybook] = useState(start.playbook)
  const [severity, setSeverity] = useState<Incident['severity']>('warning')
  const [ref, setRef] = useState(refId ?? '')
  const records = [
    ...state.flights.map((f) => ({ value: f.id, label: `${f.displayNo} ${f.direction}` })),
    ...state.assets.map((a) => ({ value: a.id, label: a.name })),
    ...state.devices.map((d) => ({ value: d.id, label: `${d.name} (${d.id})` })),
  ]
  if (refId && !records.some((r) => r.value === refId)) records.unshift({ value: refId, label: refId })

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!act({ type: 'reportIncident', playbookId, title, detail, location, severity, refs: ref ? [ref] : [] }, 'Incident opened')) return
    const opened = store.get().state.incidents.at(-1)
    if (opened) onOpened(opened.id)
  }
  return (
    <Modal title="Report an incident" size="lg" onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-xs font-medium text-muted">
          What happened
          <Input className="mt-1.5 h-11 w-full" maxLength={90} value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-medium text-muted">
            Where
            <Input className="mt-1.5 h-11 w-full" value={location} onChange={(e) => setLocation(e.target.value)} required />
          </label>
          <label className="block text-xs font-medium text-muted">
            Linked record
            <Select className="mt-1.5 w-full" value={ref} onChange={(e) => setRef(e.target.value)} options={[{ value: '', label: 'None' }, ...records]} />
          </label>
          <label className="block text-xs font-medium text-muted">
            Playbook
            <Select className="mt-1.5 w-full" value={playbookId} onChange={(e) => setPlaybook(e.target.value)} options={Object.entries(PLAYBOOKS).map(([id, p]) => ({ value: id, label: p.name }))} />
          </label>
          <div className="text-xs font-medium text-muted">
            <p className="mb-1.5">Severity</p>
            <Tabs label="Severity" value={severity} onChange={setSeverity} options={SEVERITIES} />
          </div>
        </div>
        <label className="block text-xs font-medium text-muted">
          Details
          <textarea rows={3} className={`${areaClass} mt-1.5`} value={detail} onChange={(e) => setDetail(e.target.value)} />
        </label>
        <div className="rounded-panel bg-raised p-3 text-sm">
          <p className="mb-1.5 text-xs font-semibold text-muted">The playbook starts these actions</p>
          <ol className="list-decimal space-y-1 pl-5">
            {PLAYBOOKS[playbookId]?.actions.map((a) => (
              <li key={a.label}>
                {a.label} <span className="text-xs text-muted">({ROLES[a.owner].name})</span>
              </li>
            ))}
          </ol>
        </div>
        <Button type="submit" variant="accent" className="w-full" disabled={!title.trim() || !location.trim()}>
          Open the incident
        </Button>
      </form>
    </Modal>
  )
}
