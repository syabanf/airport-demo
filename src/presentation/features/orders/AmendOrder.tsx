import { useState } from 'react'
import { CATALOGUE, item, MAX_QTY } from '@/domain/catalogue'
import type { ServiceCode, ServiceOrder } from '@/domain/model'
import { idr } from '@/lib/format'
import { RoleHint } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { areaClass, Select } from '../../ui/Field'
import { Modal } from '../../ui/Modal'
import { useLoungeRoom } from './ConfirmOrder'
import { lineAmount, orderSummary } from './lineInfo'
import { Stepper } from './Stepper'

/** Changes one service of a confirmed order: a new quantity, or a service that was not on it. The reason stays in the activity list. */
export function AmendOrder({ order }: { order: ServiceOrder }) {
  const { state } = useDemo()
  const [open, setOpen] = useState(false)
  const { live } = orderSummary(state, order)
  const options = CATALOGUE.filter((c) => {
    const line = live.find((l) => l.serviceCode === c.code)
    return !line || (MAX_QTY[c.code] > 1 && (line.status === 'Confirmed' || line.status === 'Scheduled'))
  }).map((c) => c.code)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Amend order</Button>
      {open && (
        <Modal title={`Amend ${order.id}`} kicker={order.journeyId} onClose={() => setOpen(false)}>
          {options.length ? <AmendForm order={order} options={options} onDone={() => setOpen(false)} /> : <p className="text-sm text-body">Every service has started or is at its limit. Send a service request for anything extra.</p>}
        </Modal>
      )}
    </>
  )
}

function AmendForm({ order, options, onDone }: { order: ServiceOrder; options: readonly ServiceCode[]; onDone: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const { live, total } = orderSummary(state, order)
  const lineFor = (code: ServiceCode) => live.find((l) => l.serviceCode === code)
  const startQty = (code: ServiceCode) => lineFor(code)?.qty ?? item(code).defaultQty
  const [code, setCode] = useState<ServiceCode>(options[0]!)
  const [qty, setQty] = useState(() => startQty(code))
  const [reason, setReason] = useState('')
  const rooms = useLoungeRoom(state.journeys.find((j) => j.id === order.journeyId)?.flightId)
  const [loungeId, setLoungeId] = useState(rooms[0]?.id)
  const line = lineFor(code)
  const price = line?.unitPrice ?? state.tariffs.find((t) => t.status === 'Active')?.prices[code] ?? 0
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (act({ type: 'amendOrder', orderId: order.id, code, qty, reason, loungeId: code === 'SVC-LNG' && !line ? loungeId : undefined }, `${order.id} amended`)) onDone()
      }}
    >
      <label className="block text-xs font-medium text-muted">
        Service
        <Select
          className="mt-1.5 w-full"
          value={code}
          options={options.map((c) => ({ value: c, label: `${item(c).name} (${lineFor(c) ? `${lineFor(c)?.qty} on the order` : 'add'})` }))}
          onChange={(e) => {
            const next = e.target.value as ServiceCode
            setCode(next)
            setQty(startQty(next))
          }}
        />
      </label>
      {code === 'SVC-LNG' && !line && (
        <label className="block text-xs font-medium text-muted">
          Lounge
          <Select className="mt-1.5 w-full" value={loungeId} onChange={(e) => setLoungeId(e.target.value)} options={rooms.map((r) => ({ value: r.id, label: `${r.name}, ${r.free} seats free` }))} />
        </label>
      )}
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm">
          Quantity <span className="text-muted">at {idr(price)}</span>
        </span>
        <Stepper label={item(code).name} value={qty} max={MAX_QTY[code]} onChange={setQty} />
      </div>
      <label className="block text-xs font-medium text-muted">
        Reason for the change
        <textarea rows={2} className={`${areaClass} mt-1.5`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Two more guests joined the flight" />
      </label>
      <p className="flex justify-between rounded-panel bg-raised p-3 text-sm">
        <span>Order total</span>
        <span className="tabular">
          {idr(total)} → <span className="font-semibold">{idr(total - (line ? lineAmount(line) : 0) + qty * price)}</span>
        </span>
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <RoleHint role="concierge" />
        <Button type="submit" variant="accent" disabled={!reason.trim() || line?.qty === qty}>
          Save amendment
        </Button>
      </div>
    </form>
  )
}
