import { useState } from 'react'
import { Camera, CameraOff, ScanLine } from 'lucide-react'
import { cameraDown, cameraOf, parkedCars, stayFee, waitingAtExit, type GateSide } from '@/domain/parking'
import { wita } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { RecLink, RoleHint, SimTag, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'

const NAME: Record<GateSide, string> = { entry: 'Entry gate', exit: 'Exit gate' }

function GateCard({ side, onPay }: { side: GateSide; onPay: (stayId: string) => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const down = cameraDown(state, side)
  const camera = cameraOf(state, side)
  const booked = state.parkingReservations.filter((r) => r.status === 'Reserved').map((r) => r.plate)
  const walkIn = `DEMO-${500 + state.parkingReservations.length}`
  const expected = side === 'entry' ? [...booked, walkIn] : parkedCars(state).filter((r) => !r.exitAt).map((r) => r.plate)
  const [typed, setTyped] = useState<string>()
  const plate = typed ?? expected[0] ?? ''
  const read = state.gateLog.findLast((g) => g.side === side)
  const waiting = side === 'exit' ? waitingAtExit(state) : []
  return (
    <div className="min-w-0 rounded-panel bg-raised p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        {down ? <CameraOff aria-hidden className="size-4 text-danger" /> : <Camera aria-hidden className="size-4 text-muted" />}
        {NAME[side]}
        {camera && <Status status={camera.status} className="ml-auto" />}
      </p>
      <p className={cn('mt-3 rounded-xl border-2 border-line-strong bg-card py-2 text-center font-mono text-lg font-semibold tracking-widest', !read && 'text-muted')}>{read?.plate ?? 'NO READ'}</p>
      {read && (
        <p className="mt-1.5 text-xs text-muted">
          {wita(read.at)} · {read.reason}
        </p>
      )}
      <form
        className="mt-3 space-y-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (act({ type: 'gateRead', side, plate, via: down ? 'typed' : 'camera' }, `${NAME[side]}: ${plate}`)) setTyped(undefined)
        }}
      >
        <Input list={`plates-${side}`} value={plate} onChange={(e) => setTyped(e.target.value.toUpperCase())} aria-label={`Plate at the ${side} gate`} icon={<ScanLine aria-hidden className="size-4" />} className="h-10" />
        <datalist id={`plates-${side}`}>
          {expected.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        {down && <p className="text-xs text-warning">The camera is offline. Compare the plate with your own eyes.</p>}
        <Button type="submit" size="sm" variant={down ? 'solid' : 'soft'} className="w-full" disabled={!plate.trim()}>
          {down ? 'Plate checked by hand' : 'Simulate read'}
        </Button>
      </form>
      {waiting.length > 0 && (
        <ul className="mt-3 space-y-2" aria-label="Cars waiting at the exit">
          {waiting.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-warning-soft p-2.5 text-sm">
              <span className="font-mono font-semibold">{r.plate}</span>
              <span className="text-xs text-warning">barrier closed</span>
              <Button size="sm" variant="accent" className="ml-auto" onClick={() => onPay(r.id)}>
                Take {idr(stayFee(state, r).due)}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function GatePanel({ onPay }: { onPay: (stayId: string) => void }) {
  const { state } = useDemo()
  return (
    <Card>
      <CardHeader title="Gates" action={<SimTag>Simulated cameras</SimTag>} />
      <div className="grid gap-3 sm:grid-cols-2">
        <GateCard side="entry" onPay={onPay} />
        <GateCard side="exit" onPay={onPay} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">The barrier opens for a booking, a walk-in with a free bay, or a paid stay.</p>
        <RoleHint role="dispatcher" />
      </div>
      <h3 className="mt-4 mb-2 text-xs font-semibold text-muted">Gate log</h3>
      <ul className="max-h-56 space-y-1.5 overflow-y-auto">
        {state.gateLog.toReversed().map((g) => (
          <li key={g.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-raised px-3 py-2 text-xs">
            <span className="font-mono text-muted tabular">{wita(g.at)}</span>
            <span className="font-medium">{g.side === 'entry' ? 'In' : 'Out'}</span>
            <span className="font-mono">{g.plate}</span>
            {g.reservationId && <RecLink id={g.reservationId} />}
            <Status status={g.result} className="ml-auto" />
            <span className="w-full text-muted">{g.reason}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
