import { useState } from 'react'
import { UserRoundCog, Wrench } from 'lucide-react'
import type { DemoState, Task } from '@/domain/model'
import { staffBlocker } from '@/domain/rules'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { menuItem, Popover } from '../../ui/Popover'

export const staffName = (s: DemoState, id?: string) => (id ? (s.staff.find((x) => x.id === id)?.name ?? id) : 'Unassigned')

/** The live (approved or at-risk) assignment of a task. */
export const liveAssignment = (s: DemoState, taskId: string) => s.assignments.find((a) => a.taskId === taskId && (a.state === 'Approved' || a.state === 'AtRisk'))

/** Staff picker that lists every person with the reason they can or cannot take the task. */
export function ReassignPicker({ task }: { task: Task }) {
  const { state } = useDemo()
  const { act } = useAct()
  const started = task.status === 'InProgress' || task.status === 'Submitted' || task.status === 'Verified'
  if (task.mirrorsTripId || started) return null
  const candidates = state.staff.filter((s) => s.skills.includes(task.requiredSkill) || s.role.toLowerCase().includes('ground'))
  return (
    <Popover
      width="w-80"
      align="left"
      trigger={(props) => (
        <Button {...props} size="sm" variant="ghost">
          <UserRoundCog aria-hidden className="size-3.5" /> Reassign
        </Button>
      )}
    >
      {(close) => (
        <div>
          <p className="px-3 pt-1 pb-2 text-[11px] font-semibold tracking-wider text-subtle uppercase">Eligible for {task.id}</p>
          {candidates.map((s) => {
            const blocker = staffBlocker(state, s, task)
            return (
              <button
                key={s.id}
                type="button"
                className={menuItem}
                aria-disabled={!!blocker}
                onClick={() => {
                  close()
                  act({ type: 'reassignTask', taskId: task.id, staffId: s.id }, `${task.id} reassigned to ${s.name}`)
                }}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-fg">
                    {s.name} <span className="font-mono text-xs text-muted">{s.id}</span>
                  </span>
                  <span className={blocker ? 'block text-xs text-danger' : 'block text-xs text-success'}>{blocker ?? 'Eligible: skill, certificate, shift and no overlap'}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </Popover>
  )
}

/** Assign an available GPU to a task blocked by a held one. Confirms first because it changes equipment state. */
export function BackupButton({ task, size = 'sm' }: { task: Task; size?: 'sm' | 'md' }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [pick, setPick] = useState<string | null>(null)
  if (task.status !== 'Blocked' || !task.assetType) return null
  const options = state.assets.filter((a) => a.type === task.assetType && a.availability === 'Available')
  return (
    <>
      <Popover
        width="w-72"
        align="left"
        trigger={(props) => (
          <Button {...props} size={size} variant="accent">
            <Wrench aria-hidden className="size-3.5" /> Assign backup
          </Button>
        )}
      >
        {(close) => (
          <div>
            <p className="px-3 pt-1 pb-2 text-[11px] font-semibold tracking-wider text-subtle uppercase">Available {task.assetType}</p>
            {options.length === 0 && <p className="px-3 pb-2 text-sm text-body">No {task.assetType} is available. Ask engineering to release one.</p>}
            {options.map((a) => (
              <button
                key={a.id}
                type="button"
                className={menuItem}
                onClick={() => {
                  close()
                  setPick(a.id)
                }}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-fg">{a.name}</span>
                  <span className="block text-xs text-muted">
                    {a.id} · health {a.healthScore}/100 · battery {a.battery ?? '—'}%
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </Popover>
      <ConfirmDialog
        open={!!pick}
        title={`Assign ${pick} to ${task.id}?`}
        confirm="Assign backup"
        onClose={() => setPick(null)}
        onConfirm={() => {
          if (pick && act({ type: 'assignBackup', taskId: task.id, assetId: pick }, `${pick} assigned to ${task.id}`)) setPick(null)
        }}
      >
        The held equipment stays on hold. Its old assignment is kept in history as replaced.
      </ConfirmDialog>
    </>
  )
}
