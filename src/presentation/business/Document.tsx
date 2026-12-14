import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Printer } from 'lucide-react'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { QrCode } from '../ui/QrCode'

export interface PaperRow {
  label: string
  value: ReactNode
  /** Totals stand out. */
  strong?: boolean
}
interface PaperProps {
  kind: string
  number: string
  /** Facts under the letterhead: date, customer, place. */
  facts: readonly PaperRow[]
  children?: ReactNode
  rows?: readonly PaperRow[]
  qr?: { text: string; label: string }
  note?: string
}

function Rows({ rows }: { rows: readonly PaperRow[] }) {
  return (
    <dl className="space-y-1.5 text-sm">
      {rows.map((r) => (
        <div key={r.label} className={r.strong ? 'flex justify-between gap-4 border-t border-neutral-300 pt-2 font-semibold' : 'flex justify-between gap-4'}>
          <dt>{r.label}</dt>
          <dd className="text-right tabular">{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** One printed document: letterhead, number, facts, body, totals and QR. White paper in both themes. */
export function Paper({ kind, number, facts, children, rows, qr, note }: PaperProps) {
  return (
    <article className="space-y-5 rounded-xl bg-white p-6 text-neutral-900 ring-1 ring-neutral-200 print:p-0 print:ring-0">
      <header className="flex items-start justify-between gap-4 border-b-2 border-neutral-900 pb-4">
        <div>
          <p className="text-base font-bold">Bali Exclusive Airport</p>
          <p className="text-xs text-neutral-600">Pengambengan, Jembrana, Bali</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold">{kind}</p>
          <p className="font-mono text-xs">{number}</p>
        </div>
      </header>
      <Rows rows={facts} />
      {children}
      {rows && <Rows rows={rows} />}
      {qr && <QrCode {...qr} className="mx-auto w-36" />}
      <p className="text-center text-[11px] text-neutral-600">{note ? `${note} ` : ''}Demo document. All names and amounts are fictional.</p>
    </article>
  )
}

/** Shows a document on screen and prints only that document. */
export function DocumentDialog({ title, onClose, children, actions }: { title: string; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
  return (
    <Modal
      title={title}
      size="lg"
      onClose={onClose}
      footer={
        <>
          {actions}
          <Button variant="solid" onClick={() => window.print()}>
            <Printer aria-hidden className="size-4" /> Print or save as PDF
          </Button>
        </>
      }
    >
      {children}
      {createPortal(<div className="print-root">{children}</div>, document.body)}
    </Modal>
  )
}
