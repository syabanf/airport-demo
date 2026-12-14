import { CloudOff, PenLine, StickyNote } from 'lucide-react'
import type { Task } from '@/domain/model'
import { wita } from '@/domain/time'
import { evidenceOf, type TaskEvidence } from '@/domain/workforce'
import { cn } from '@/lib/cn'
import { useDemo } from '../../hooks/demo'

/** A drawn stand-in for the photo, so no picture of a real place is needed. */
export function EvidencePhoto({ task, label }: { task: Task; label: string }) {
  return (
    <svg viewBox="0 0 64 48" role="img" aria-label={`Simulated photo: ${label}`} className="block w-full rounded-lg bg-info-soft">
      {task.requiredSkill === 'ground' ? (
        <>
          <path d="M0 34h64v14H0z" fill="var(--color-control)" />
          <path d="M4 41h10M20 41h10M36 41h10M52 41h10" stroke="var(--color-warning)" strokeWidth="1.2" />
          <path d="M10 27q0-6 8-6h24l7-11h5l-2 13q2 8-6 8H16q-6 0-6-4Z" fill="var(--color-card)" stroke="var(--color-muted)" strokeWidth=".8" />
          <path d="M26 27h14l-9 8h-5Z" fill="var(--color-info)" />
          <path d="M16 24h2M21 24h2M26 24h2M31 24h2M36 24h2" stroke="var(--color-muted)" strokeWidth="1.4" />
          <path d="M18 31v4M40 31v4" stroke="var(--color-fg)" strokeWidth="1.6" />
        </>
      ) : (
        <>
          <path d="M0 37h64v11H0z" fill="var(--color-control)" />
          <path d="M6 6h22v20H6zM34 6h22v20H34z" fill="var(--color-card)" stroke="var(--color-muted)" strokeWidth=".8" />
          <path d="M14 20h18v14H14zM11 26h5v13h-5zM30 26h5v13h-5z" fill="var(--color-accent)" />
          <path d="M42 30h14M49 30v10M44 40h10" stroke="var(--color-fg)" strokeWidth="1.6" />
        </>
      )}
    </svg>
  )
}

function Item({ entry, task }: { entry: TaskEvidence; task: Task }) {
  return (
    <li className={cn('rounded-panel bg-raised p-2.5 text-xs', entry.kind === 'note' && 'col-span-2')}>
      {entry.kind === 'photo' && <EvidencePhoto task={task} label={entry.text} />}
      {entry.kind === 'signature' && (
        <svg viewBox="0 0 300 120" role="img" aria-label={`Signature of ${entry.text}`} className="block w-full rounded-lg bg-card">
          {entry.path ? <path d={entry.path} fill="none" stroke="var(--color-fg)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /> : <text x="150" y="66" textAnchor="middle" fontSize="18" fill="var(--color-muted)">Confirmed in person</text>}
        </svg>
      )}
      <p className={cn('flex items-start gap-1.5 font-medium', entry.kind !== 'note' && 'mt-2')}>
        {entry.kind === 'note' && <StickyNote aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted" />}
        {entry.kind === 'signature' && <PenLine aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted" />}
        <span className="min-w-0 [overflow-wrap:anywhere]">{entry.text}</span>
      </p>
      <p className="mt-0.5 text-muted">
        {wita(entry.at)} · {entry.by}
      </p>
      {entry.onDevice && (
        <p className="mt-1 flex items-center gap-1 font-medium text-warning">
          <CloudOff aria-hidden className="size-3" /> On this phone, not sent yet
        </p>
      )}
    </li>
  )
}

/** Photos, notes and signatures of one task, as the phone shows them and as the supervisor checks them. */
export function EvidenceList({ task }: { task: Task }) {
  const { state } = useDemo()
  const list = evidenceOf(state, task.id)
  if (!list.length) return <p className="text-xs text-muted">No photos, notes or signatures yet.</p>
  return (
    <ul className="grid grid-cols-2 gap-2">
      {list.map((e) => (
        <Item key={e.id} entry={e} task={task} />
      ))}
    </ul>
  )
}
