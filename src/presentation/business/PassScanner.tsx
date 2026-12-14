import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Camera, CircleCheck, CircleX, ScanLine, Search } from 'lucide-react'
import { passText, preferenceOf, type ScanResult, type ScanVia } from '@/domain/lounge'
import { wita } from '@/domain/time'
import { guests } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useAct, useDemo, useStore } from '../hooks/demo'
import { Button } from '../ui/Button'
import { Input, Select } from '../ui/Field'
import { QrCode } from '../ui/QrCode'
import { Tabs } from '../ui/Tabs'
import { PaymentDialog } from './Payment'
import { Status } from './parts'

type Mode = 'qr' | 'code' | 'list'
const MODES = [
  { value: 'qr', label: 'Scan QR' },
  { value: 'code', label: 'Type code' },
  { value: 'list', label: 'Guest list' },
] as const

interface QrDetector {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>
}
/** Chrome and Android ship a QR reader. Other browsers use the code or the list. */
const Detector = (globalThis as { BarcodeDetector?: new (options: { formats: string[] }) => QrDetector }).BarcodeDetector

function CameraView({ onCode, onFail }: { onCode: (text: string) => void; onFail: (reason: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const handlers = useRef({ onCode, onFail })
  useEffect(() => {
    handlers.current = { onCode, onFail }
  })
  useEffect(() => {
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setInterval> | undefined
    let live = true
    async function start() {
      if (!Detector || !video.current) return
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      if (!live) return stream.getTracks().forEach((t) => t.stop())
      const reader = new Detector({ formats: ['qr_code'] })
      video.current.srcObject = stream
      await video.current.play()
      timer = setInterval(() => {
        if (!video.current) return
        reader.detect(video.current).then(
          ([hit]) => hit && live && handlers.current.onCode(hit.rawValue),
          () => undefined, // A frame that cannot be read is followed by the next one.
        )
      }, 300)
    }
    start().catch(() => live && handlers.current.onFail('The camera did not open. Allow it in the browser, or type the code.'))
    return () => {
      live = false
      clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])
  return <video ref={video} muted playsInline aria-label="Camera view" className="size-full object-cover" />
}

function Result({ scan }: { scan: ScanResult }) {
  const { state } = useDemo()
  const [paying, setPaying] = useState(false)
  const booking = state.reservations.find((r) => r.id === scan.reservationId)
  const Icon = scan.accepted ? CircleCheck : CircleX
  return (
    <div role="status" className={cn('rounded-card p-5', scan.accepted ? 'bg-success-soft' : 'bg-danger-soft')}>
      <p className={cn('flex items-center gap-2 text-lg font-semibold', scan.accepted ? 'text-success' : 'text-danger')}>
        <Icon aria-hidden className="size-6 shrink-0" /> {scan.accepted ? `Welcome, ${booking?.guestName}` : 'Do not admit yet'}
      </p>
      {scan.accepted && booking ? (
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          {[
            ['Seats', booking.seats.join(', ')],
            ['Guests', booking.quantity],
            ['Until', `${wita(booking.endAt)} WITA`],
            ['Preference', preferenceOf(state, booking)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-sm text-body">
          <span className="font-mono">{scan.code}</span>: {scan.reason}
        </p>
      )}
      {!scan.accepted && booking?.payment === 'Unpaid' && booking.status === 'Reserved' && (
        <Button size="sm" variant="solid" className="mt-3" onClick={() => setPaying(true)}>
          Take the payment
        </Button>
      )}
      {paying && booking && <PaymentDialog target={booking.id} onClose={() => setPaying(false)} />}
    </div>
  )
}

/** Checks a lounge pass by QR, typed code or guest list, and shows whether the door opens. Used at the desk and on the concierge's phone. */
export function PassScanner({ bookingId }: { bookingId?: string }) {
  const { state } = useDemo()
  const store = useStore()
  const { act } = useAct()
  const [mode, setMode] = useState<Mode>('qr')
  const [camera, setCamera] = useState(false)
  const [problem, setProblem] = useState<string>()
  const [scanId, setScanId] = useState<string>()
  const [code, setCode] = useState('')
  const [q, setQ] = useState('')
  const bookings = state.reservations.toSorted((a, b) => Number(b.status === 'Reserved') - Number(a.status === 'Reserved') || a.startAt.localeCompare(b.startAt))
  const [phone, setPhone] = useState(bookingId ?? bookings[0]?.id ?? '')
  const shown = state.reservations.find((r) => r.id === phone)
  const result = state.scans.find((x) => x.id === scanId)

  function scan(text: string, via: ScanVia) {
    setCamera(false)
    if (act({ type: 'scanPass', code: text, via })) setScanId(store.get().state.scans.at(-1)?.id)
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    scan(code, 'typed')
    setCode('')
  }
  return (
    <div className="space-y-4">
      <Tabs label="How to check the pass" options={MODES} value={mode} onChange={setMode} className="max-w-full" />
      {mode === 'qr' && (
        <div className="space-y-3">
          <div className="relative mx-auto grid aspect-square w-full max-w-72 place-items-center overflow-hidden rounded-card bg-ink">
            {camera ? (
              <CameraView
                onCode={(text) => scan(text, 'scanner')}
                onFail={(reason) => {
                  setCamera(false)
                  setProblem(reason)
                }}
              />
            ) : (
              shown && <QrCode text={passText(shown)} label={`Pass on the guest's phone: ${shown.guestName}`} className="w-40" />
            )}
            <span aria-hidden className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-white/70" />
          </div>
          {problem && <p className="text-center text-xs text-warning">{problem}</p>}
          {!camera && (
            <label className="block text-xs font-medium text-muted">
              Guest at the scanner
              <Select className="mt-1.5 w-full" value={phone} options={bookings.map((r) => ({ value: r.id, label: `${r.guestName}, ${wita(r.startAt)}, ${r.code}` }))} onChange={(e) => setPhone(e.target.value)} />
            </label>
          )}
          <div className="flex gap-2">
            {!camera && (
              <Button variant="accent" className="flex-1" disabled={!shown} onClick={() => shown && scan(passText(shown), 'scanner')}>
                <ScanLine aria-hidden className="size-4" /> Scan this pass
              </Button>
            )}
            {Detector && (
              <Button className={cn(camera && 'flex-1')} onClick={() => setCamera(!camera)}>
                <Camera aria-hidden className="size-4" /> {camera ? 'Stop the camera' : 'Camera'}
              </Button>
            )}
          </div>
        </div>
      )}
      {mode === 'code' && (
        <form onSubmit={onSubmit} className="flex gap-2">
          <Input aria-label="Pass code" placeholder="LNG-0000" autoComplete="off" className="min-w-0 flex-1 font-mono" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <Button type="submit" variant="accent" className="h-12" disabled={!code.trim()}>
            Check
          </Button>
        </form>
      )}
      {mode === 'list' && (
        <div className="space-y-2">
          <Input type="search" aria-label="Search guest or booking" placeholder="Guest name or booking" icon={<Search aria-hidden className="size-4" />} className="h-11" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {bookings
              .filter((r) => `${r.guestName} ${r.id} ${r.code}`.toLowerCase().includes(q.toLowerCase()))
              .map((r) => (
                <li key={r.id} className="flex items-center gap-3 rounded-panel bg-raised p-3 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{r.guestName}</span>
                    <span className="text-xs text-muted">
                      {wita(r.startAt)} · {guests(r.quantity)} · {r.id}
                    </span>
                  </span>
                  {r.status === 'Reserved' ? (
                    <Button size="sm" variant="solid" onClick={() => scan(r.code, 'list')}>
                      Check in
                    </Button>
                  ) : (
                    <Status status={r.status} />
                  )}
                </li>
              ))}
          </ul>
        </div>
      )}
      {result && <Result key={result.id} scan={result} />}
    </div>
  )
}
