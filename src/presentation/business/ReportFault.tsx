import { useState } from 'react'
import { Wrench } from 'lucide-react'
import { PRIORITIES, type Priority } from '@/domain/cmms'
import type { ModuleId } from '@/domain/devices'
import { useAct } from '../hooks/demo'
import { Button } from '../ui/Button'
import { areaClass, Input, Select } from '../ui/Field'
import { Modal } from '../ui/Modal'

interface ReportFaultProps {
  module: ModuleId
  location: string
  assetId?: string
  deviceId?: string
  /** What the report is about, shown in the dialog. */
  subject: string
  label?: string
}

/** Button that sends a fault to the maintenance inbox from any page. */
export function ReportFault({ subject, label = 'Report a fault', ...target }: ReportFaultProps) {
  const { act } = useAct()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [priority, setPriority] = useState<Priority>('Medium')
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Wrench aria-hidden className="size-3.5" /> {label}
      </Button>
      {open && (
        <Modal title="Report a fault" kicker={subject} onClose={() => setOpen(false)}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (!act({ type: 'raiseRequest', title, detail, priority, ...target }, 'Fault reported')) return
              setOpen(false)
              setTitle('')
              setDetail('')
            }}
          >
            <label className="block text-xs font-medium text-muted">
              What is wrong
              <Input className="mt-1.5 h-11 w-full" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} required />
            </label>
            <label className="block text-xs font-medium text-muted">
              Details
              <textarea rows={3} className={`${areaClass} mt-1.5`} value={detail} onChange={(e) => setDetail(e.target.value)} />
            </label>
            <label className="block text-xs font-medium text-muted">
              Priority
              <Select className="mt-1.5 w-full" value={priority} options={PRIORITIES.map((p) => ({ value: p, label: p }))} onChange={(e) => setPriority(e.target.value as Priority)} />
            </label>
            <Button type="submit" variant="accent" className="w-full" disabled={!title.trim()}>
              Send to the engineers
            </Button>
          </form>
        </Modal>
      )}
    </>
  )
}
