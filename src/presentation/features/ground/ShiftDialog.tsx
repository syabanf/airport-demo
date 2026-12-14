import { useState } from 'react'
import type { Staff } from '@/domain/model'
import { shiftText } from '@/domain/roster'
import { at, wita } from '@/domain/time'
import { attendanceOf, openTasksOf } from '@/domain/workforce'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Input } from '../../ui/Field'
import { Modal } from '../../ui/Modal'

const label = 'block text-xs font-medium text-muted'

/** Opens from a shift bar: change the hours, or mark the person sick or on leave. */
export function ShiftDialog({ staff, onClose }: { staff: Staff; onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [start, setStart] = useState(wita(staff.shiftStart))
  const [end, setEnd] = useState(wita(staff.shiftEnd))
  const [note, setNote] = useState('')
  const absence = state.absences.find((a) => a.staffId === staff.id)
  const clock = attendanceOf(state, staff.id)
  const tasks = openTasksOf(state, staff.id)
  const absent = (kind: 'Sick' | 'Leave') => act({ type: 'markAbsent', staffId: staff.id, kind, note }, `${staff.name} marked ${kind === 'Sick' ? 'sick' : 'on leave'}`) && onClose()
  return (
    <Modal title={staff.name} kicker={`${staff.id} · ${staff.role}`} onClose={onClose}>
      <p className="text-sm text-body">
        Shift {shiftText(staff)} WITA. {clock ? (clock.outAt ? `Clocked out at ${wita(clock.outAt)}.` : `Clocked in at ${wita(clock.inAt)}.`) : 'Not clocked in yet.'} {tasks.length ? `Open tasks: ${tasks.map((t) => t.id).join(', ')}.` : 'No open tasks.'}
      </p>
      <form
        className="mt-4 grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (act({ type: 'changeShift', staffId: staff.id, shiftStart: at(start), shiftEnd: at(end) }, 'Shift changed')) onClose()
        }}
      >
        <label className={label}>
          Start (WITA)
          <Input type="time" required className="mt-1.5 h-11" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className={label}>
          End (WITA)
          <Input type="time" required className="mt-1.5 h-11" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <Button type="submit" variant="accent" className="col-span-2">
          Save shift
        </Button>
      </form>
      <div className="mt-5 border-t border-line pt-4">
        {absence ? (
          <>
            <p className="text-sm">
              {absence.kind === 'Sick' ? 'Sick' : 'On leave'} since {wita(absence.at)}: {absence.note}
            </p>
            <Button className="mt-3 w-full" onClick={() => act({ type: 'endAbsence', staffId: staff.id }, `${staff.name} is back`) && onClose()}>
              Back at work
            </Button>
          </>
        ) : (
          <>
            <label className={label}>
              Cannot work today
              <Input className="mt-1.5 h-11" placeholder="Short note, for example: called at 08:40" value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button disabled={!note.trim()} onClick={() => absent('Sick')}>
                Mark sick
              </Button>
              <Button disabled={!note.trim()} onClick={() => absent('Leave')}>
                Mark on leave
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
