import { useState } from 'react'
import { Link } from 'react-router'
import { CircleCheck, Circle, ExternalLink, MessageSquare, X } from 'lucide-react'
import type { Task } from '@/domain/model'
import { wita } from '@/domain/time'
import { flightOf, liveAssignment, openProblem, PROBLEMS, unreadFor, verifierFor } from '@/domain/workforce'
import { ReasonDialog, RecLink, RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { Thread } from '../staff/Chat'
import { EvidenceList } from '../staff/Evidence'
import { BackupButton, canPlan, ReassignPicker, staffName, UnitPicker, windowText } from './parts'
import { DESK_REPLIES } from './StaffChat'

type Ask = 'return' | 'cancel' | 'resolve'

/** Verify or return submitted work. Shown on the board card and in the side panel. */
export function VerifyButtons({ task, onReturn }: { task: Task; onReturn: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  if (task.status !== 'Submitted' || task.mirrorsTripId) return null
  return (
    <>
      <Button size="sm" variant="solid" onClick={() => act({ type: 'verifyTask', taskId: task.id }, `${task.id} verified`)}>
        Verify
      </Button>
      <Button size="sm" variant="ghost" onClick={onReturn}>
        Return
      </Button>
      <RoleHint role={verifierFor(state, task)} />
    </>
  )
}

export function ReturnDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const { act } = useAct()
  return (
    <ReasonDialog
      open
      title={`Return ${task.id} for correction`}
      label="What is missing?"
      confirm="Return task"
      onClose={onClose}
      onConfirm={(reason) => {
        if (act({ type: 'returnTask', taskId: task.id, reason }, `${task.id} returned`)) onClose()
      }}
    />
  )
}

export function TaskPanel({ task, onClose }: { task: Task; onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [ask, setAsk] = useState<Ask>()
  const [chat, setChat] = useState(false)
  const live = liveAssignment(state, task.id)
  const flight = flightOf(state, task)
  const problem = openProblem(state, task.id)
  const unread = unreadFor(state, 'desk', live?.staffId).length
  const close = () => setAsk(undefined)
  const facts = [
    ['Window', `${windowText(task)} WITA`],
    ['Flight', flight ? <RecLink key="f" id={flight.id}>{`${flight.displayNo}, ${flight.stand}`}</RecLink> : 'None'],
    ['Person', staffName(state, live?.staffId)],
    ['Equipment', live?.assetId ? <RecLink key="a" id={live.assetId} /> : task.assetType ? `Needs a ${task.assetType}` : 'None needed'],
    ['From', task.lineId ? <RecLink key="l" id={task.lineId} /> : 'Added by the supervisor'],
    ['Actual', task.actualStart ? `${wita(task.actualStart)} to ${task.actualEnd ? wita(task.actualEnd) : 'now'}` : 'Not started'],
  ] as const
  return (
    <Card aria-label={`Task ${task.id}`} className="space-y-4 self-start xl:sticky xl:top-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-xs text-muted">{task.id}</p>
          <h2 className="text-lg font-semibold">{task.name}</h2>
          <Status status={task.status} className="mt-1" />
        </div>
        <Button size="icon-sm" aria-label="Close the task panel" onClick={onClose}>
          <X aria-hidden className="size-4" />
        </Button>
      </header>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        {facts.map(([name, value]) => (
          <div key={name} className="min-w-0">
            <dt className="text-xs text-muted">{name}</dt>
            <dd className="font-medium [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      {problem ? (
        <div className="rounded-panel bg-danger-soft p-3 text-sm">
          <p className="font-semibold text-danger">{PROBLEMS[problem.kind]}</p>
          <p className="mt-0.5">{problem.detail}</p>
          <p className="mt-1 text-xs text-muted">
            {problem.id} · {problem.by} · {wita(problem.at)} WITA
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="solid" onClick={() => setAsk('resolve')}>
              Resolve
            </Button>
            <RoleHint role="supervisor" />
          </div>
        </div>
      ) : (
        task.blockedReason && <p className="rounded-panel bg-danger-soft p-3 text-sm text-danger">{task.blockedReason}</p>
      )}
      {task.mirrorsTripId && (
        <p className="text-sm text-body">
          This task follows <RecLink id={task.mirrorsTripId} /> in Mobility.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
        <VerifyButtons task={task} onReturn={() => setAsk('return')} />
        <BackupButton task={task} />
        <ReassignPicker task={task} />
        <UnitPicker task={task} />
        {!task.lineId && !task.actualStart && canPlan(task) && (
          <Button size="sm" variant="ghost" onClick={() => setAsk('cancel')}>
            Cancel task
          </Button>
        )}
      </div>
      <section>
        <h3 className="mb-2 text-sm font-semibold">Checklist</h3>
        <ul className="space-y-1.5 text-sm">
          {task.checklist.map((c) => {
            const Icon = c.done ? CircleCheck : Circle
            return (
              <li key={c.label} className="flex items-center gap-2">
                <Icon aria-hidden className={c.done ? 'size-4 text-success' : 'size-4 text-subtle'} />
                {c.label} <span className="sr-only">{c.done ? 'done' : 'open'}</span>
              </li>
            )
          })}
        </ul>
      </section>
      <section>
        <h3 className="mb-2 text-sm font-semibold">Evidence and notes</h3>
        <EvidenceList task={task} />
      </section>
      <div className="flex flex-wrap gap-2">
        {live?.staffId && !task.mirrorsTripId && (
          <Button size="sm" aria-expanded={chat} onClick={() => setChat(!chat)}>
            <MessageSquare aria-hidden className="size-3.5" /> Message {staffName(state, live.staffId)}
            {unread > 0 && ` (${unread} new)`}
          </Button>
        )}
        {!task.mirrorsTripId && (
          <Link to={`/staff/tasks/${task.id}`} className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
            <ExternalLink aria-hidden className="size-3.5" /> Staff app
          </Link>
        )}
      </div>
      {chat && live?.staffId && <Thread staffId={live.staffId} side="desk" quick={DESK_REPLIES} className="max-h-72" />}

      {ask === 'return' && <ReturnDialog task={task} onClose={close} />}
      <ReasonDialog
        open={ask === 'cancel'}
        title={`Cancel ${task.id}?`}
        label="Reason"
        confirm="Cancel task"
        onClose={close}
        onConfirm={(reason) => {
          if (!act({ type: 'cancelTask', taskId: task.id, reason }, `${task.id} cancelled`)) return
          close()
          onClose()
        }}
      />
      <ReasonDialog
        open={ask === 'resolve' && !!problem}
        title={`Resolve ${problem?.id}`}
        label="What did you do about it?"
        confirm="Resolve and continue"
        onClose={close}
        onConfirm={(resolution) => {
          if (problem && act({ type: 'resolveProblem', problemId: problem.id, resolution }, `${problem.id} resolved`)) close()
        }}
      />
    </Card>
  )
}
