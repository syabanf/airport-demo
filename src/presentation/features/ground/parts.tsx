import { useState } from 'react'
import { Forklift, UserRoundCog, Wrench } from 'lucide-react'
import { batteryOf } from '@/domain/gse'
import type { Asset, DemoState, Task } from '@/domain/model'
import { staffBlocker } from '@/domain/rules'
import { wita } from '@/domain/time'
import { liveAssignment } from '@/domain/workforce'
import { cn } from '@/lib/cn'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { menuItem, Popover } from '../../ui/Popover'

export const staffName = (s: DemoState, id?: string) => (id ? (s.staff.find((x) => x.id === id)?.name ?? id) : 'Unassigned')
export const windowText = (t: Pick<Task, 'startAt' | 'endAt'>) => `${wita(t.startAt)} to ${wita(t.endAt)}`
/** Work that has not started and belongs to the ground team, so its people and units can still change. */
export const canPlan = (t: Task) => !t.mirrorsTripId && (t.status === 'Unassigned' || t.status === 'Scheduled' || t.status === 'Blocked')
const unitFacts = (s: DemoState, a: Asset) => `${a.id} · health ${a.healthScore}/100${a.battery === undefined ? '' : ` · battery ${batteryOf(s, a)}%`}`

const heading = 'px-3 pt-1 pb-2 text-[11px] font-semibold tracking-wider text-subtle uppercase'
const row = cn(menuItem, 'disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent')

/** Everyone who could take the task, free people first. A person with a blocker stays in the list with the reason. */
export function CandidateList({ task, onPick }: { task: Task; onPick?: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const current = liveAssignment(state, task.id)?.staffId
  const people = state.staff
    .filter((s) => s.skills.includes(task.requiredSkill))
    .map((s) => ({ ...s, reason: s.id === current ? 'Has this task now' : staffBlocker(state, s, task) }))
    .toSorted((a, b) => Number(!!a.reason) - Number(!!b.reason))
  return (
    <ul className="max-h-80 overflow-y-auto">
      {people.map((s) => (
        <li key={s.id}>
          <button
            type="button"
            className={row}
            disabled={!!s.reason}
            onClick={() => {
              onPick?.()
              act({ type: 'assignTask', taskId: task.id, staffId: s.id }, `${s.name} takes ${task.id}`)
            }}
          >
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-fg">
                {s.name} <span className="font-mono text-xs text-muted">{s.id}</span>
              </span>
              <span className={cn('block text-xs', s.reason ? 'text-muted' : 'text-success')}>{s.reason ?? 'Free: skill, certificate and shift fit'}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function ReassignPicker({ task }: { task: Task }) {
  const { state } = useDemo()
  if (!canPlan(task)) return null
  return (
    <Popover
      width="w-80"
      align="left"
      trigger={(props) => (
        <Button {...props} size="sm">
          <UserRoundCog aria-hidden className="size-3.5" /> {liveAssignment(state, task.id) ? 'Change person' : 'Assign person'}
        </Button>
      )}
    >
      {(close) => (
        <>
          <p className={heading}>People for {task.id}</p>
          <CandidateList task={task} onPick={close} />
        </>
      )}
    </Popover>
  )
}

/** Swaps or adds the unit of a task that is not blocked. Blocked tasks use the backup flow, which asks for a confirmation. */
export function UnitPicker({ task }: { task: Task }) {
  const { state } = useDemo()
  const { act } = useAct()
  if (!canPlan(task) || task.status === 'Blocked') return null
  const units = state.assets.filter((a) => a.category === 'GSE' && (!task.assetType || a.type === task.assetType))
  return (
    <Popover
      width="w-72"
      align="left"
      trigger={(props) => (
        <Button {...props} size="sm">
          <Forklift aria-hidden className="size-3.5" /> {liveAssignment(state, task.id)?.assetId ? 'Change equipment' : 'Add equipment'}
        </Button>
      )}
    >
      {(close) => (
        <>
          <p className={heading}>Equipment for {task.id}</p>
          {units.map((a) => (
            <button
              key={a.id}
              type="button"
              className={row}
              disabled={a.availability !== 'Available'}
              onClick={() => {
                close()
                act({ type: 'assignTask', taskId: task.id, assetId: a.id }, `${a.id} set for ${task.id}`)
              }}
            >
              <span>
                <span className="block font-medium text-fg">{a.name}</span>
                <span className="block text-xs text-muted">{a.availability === 'Available' ? unitFacts(state, a) : `${a.id} is ${a.availability === 'Assigned' ? 'on another task' : 'held by engineering'}`}</span>
              </span>
            </button>
          ))}
        </>
      )}
    </Popover>
  )
}

/** Assign an available unit to a task blocked by a held one. Confirms first because it changes equipment state. */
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
            <p className={heading}>Available {task.assetType}</p>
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
                  <span className="block text-xs text-muted">{unitFacts(state, a)}</span>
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
        The first unit keeps its status. Its old assignment stays in the history as replaced.
      </ConfirmDialog>
    </>
  )
}
