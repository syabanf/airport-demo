import { useState } from 'react'
import { FileText, Paperclip } from 'lucide-react'
import { DOC_KINDS, docsOf, docStatus, type AssetDoc, type DocKind } from '@/domain/cmms'
import { conditionOf } from '@/domain/condition'
import type { Asset } from '@/domain/model'
import { DocumentDialog, Paper } from '../../business/Document'
import { RoleHint, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { areaClass, Input, Select } from '../../ui/Field'
import { Modal } from '../../ui/Modal'

const label = 'block text-xs font-medium text-muted'

/** General arrangement: plan view with the isolation point and the service side. Printed, so it stays black on white. */
function Arrangement({ asset }: { asset: Asset }) {
  return (
    <svg viewBox="0 0 320 180" role="img" aria-label={`Plan view of ${asset.name} with isolation point and service access`} className="w-full border border-neutral-300">
      <path d="M0 150h320M40 0v180" className="stroke-neutral-300" strokeDasharray="4 4" />
      <rect x="90" y="50" width="140" height="70" fill="none" stroke="currentColor" strokeWidth="2" />
      <rect x="104" y="64" width="44" height="42" fill="none" stroke="currentColor" />
      <circle cx="194" cy="85" r="20" fill="none" stroke="currentColor" />
      <circle cx="90" cy="85" r="6" fill="currentColor" />
      <path d="M90 136h140M90 131v10M230 131v10M246 50v70M241 50h10M241 120h10" stroke="currentColor" />
      <g fontSize="9" fill="currentColor">
        <text x="160" y="146" textAnchor="middle">2,400</text>
        <text x="252" y="88">1,200</text>
        <text x="34" y="74">Isolation point</text>
        <text x="160" y="42" textAnchor="middle">Service access, keep 1 m free</text>
        <text x="160" y="172" textAnchor="middle">{asset.id}, dimensions in mm, not to scale</text>
      </g>
    </svg>
  )
}

function DocBody({ doc, asset }: { doc: AssetDoc; asset: Asset }) {
  const { state } = useDemo()
  const { signals, action } = conditionOf(state, asset)
  if (doc.kind === 'Drawing') return <Arrangement asset={asset} />
  if (doc.kind === 'Manual')
    return (
      <div className="space-y-3 text-sm">
        <p className="font-semibold">1. Before you start</p>
        <p>Isolate the unit at the marked point, hang the tag and test that it is off.</p>
        <p className="font-semibold">2. Limits</p>
        <ul className="list-disc space-y-1 pl-5">
          {signals.map((s) => (
            <li key={s.label}>
              {s.label}: normal {s.normal} {s.unit}, act at {s.limit} {s.unit}
            </li>
          ))}
        </ul>
        <p className="font-semibold">3. First action at a limit</p>
        <p>{action}. Record the readings on the job card.</p>
      </div>
    )
  return (
    <p className="rounded-lg border border-neutral-300 p-4 text-sm">
      {doc.kind === 'Certificate' ? `This certifies that ${asset.name} passed its test and may be used until ${doc.expiresOn ?? 'the next test'}.` : `${asset.name} passed the inspection after this job.`}
    </p>
  )
}

function AttachForm({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const { act } = useAct()
  const [kind, setKind] = useState<DocKind>('Certificate')
  const [title, setTitle] = useState('')
  const [expiresOn, setExpiresOn] = useState('')
  const [note, setNote] = useState('')
  return (
    <Modal title="Attach a document" kicker={asset.id} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (act({ type: 'attachDocument', assetId: asset.id, kind, title, note, expiresOn: expiresOn || undefined }, 'Document attached')) onClose()
        }}
      >
        <label className={label}>
          Kind
          <Select className="mt-1.5 w-full" value={kind} options={DOC_KINDS.map((k) => ({ value: k, label: k }))} onChange={(e) => setKind(e.target.value as DocKind)} />
        </label>
        <label className={label}>
          Title
          <Input className="mt-1.5 h-11" value={title} maxLength={80} required onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className={label}>
          Valid until {kind === 'Certificate' ? '' : '(optional)'}
          <Input type="date" className="mt-1.5 h-11" value={expiresOn} required={kind === 'Certificate'} onChange={(e) => setExpiresOn(e.target.value)} />
        </label>
        <label className={label}>
          Note
          <textarea rows={2} className={`${areaClass} mt-1.5`} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <p className="text-xs text-muted">The same kind and title becomes the next version.</p>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <RoleHint role="engineer" />
          <Button type="submit" variant="accent" disabled={!title.trim()}>
            Attach
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function AssetDocuments({ asset }: { asset: Asset }) {
  const { state } = useDemo()
  const [openId, setOpenId] = useState<string>()
  const [attaching, setAttaching] = useState(false)
  const docs = docsOf(state, asset)
  const doc = docs.find((d) => d.id === openId)
  // The newest version comes first, so a later match of the same paper is an older version.
  const replaced = (d: AssetDoc) => d.kind !== 'Inspection report' && docs.find((x) => x.kind === d.kind && x.title === d.title) !== d
  return (
    <Card>
      <CardHeader
        title="Documents"
        action={
          <Button size="sm" onClick={() => setAttaching(true)}>
            <Paperclip aria-hidden className="size-3.5" /> Attach
          </Button>
        }
      />
      <ul className="space-y-1.5">
        {docs.map((d) => (
          <li key={d.id}>
            <button type="button" onClick={() => setOpenId(d.id)} className="flex w-full cursor-pointer items-center gap-3 rounded-panel bg-raised px-3 py-2 text-left text-sm hover:bg-control">
              <FileText aria-hidden className="size-4 shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{d.title}</span>
                <span className="block text-xs text-muted">
                  {d.kind}, version {d.version}
                  {d.expiresOn && `, valid until ${d.expiresOn}`}
                </span>
              </span>
              {replaced(d) ? <Status status="Replaced" /> : d.expiresOn && <Status status={docStatus(d, state.clock)} />}
            </button>
          </li>
        ))}
      </ul>
      {doc && (
        <DocumentDialog title={doc.title} onClose={() => setOpenId(undefined)}>
          <Paper
            kind={doc.kind}
            number={doc.id}
            facts={[
              { label: 'Asset', value: `${asset.name} (${asset.id})` },
              { label: 'Maker', value: asset.oem },
              { label: 'Version', value: doc.version },
              { label: 'Issued', value: doc.issuedOn },
              ...(doc.expiresOn ? [{ label: 'Valid until', value: doc.expiresOn }] : []),
              ...(doc.workOrderId ? [{ label: 'Work order', value: doc.workOrderId }] : []),
              { label: 'Note', value: doc.note },
            ]}
            qr={{ text: `BEA-AIMS/DOC/${doc.id}`, label: `QR code for ${doc.id}` }}
          >
            <DocBody doc={doc} asset={asset} />
          </Paper>
        </DocumentDialog>
      )}
      {attaching && <AttachForm asset={asset} onClose={() => setAttaching(false)} />}
    </Card>
  )
}
