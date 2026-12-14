import { airsideWork } from './airside'
import { avsecWork } from './avsec'
import { careWork } from './care'
import { item } from './catalogue'
import { cmmsWork } from './cmms'
import { commerceWork } from './commerce'
import { controlWork } from './control'
import { devicesWork } from './devices'
import { landsideWork } from './landside'
import type { DemoState, RoleId } from './model'
import { wita } from './time'
import { workforceWork } from './workforce'

/** One thing a role can act on now, with where to do it. */
export interface WorkItem {
  id: string
  title: string
  detail: string
  to: string
  urgent?: boolean
}

const MODULE_WORK = [airsideWork, avsecWork, careWork, cmmsWork, commerceWork, controlWork, devicesWork, landsideWork, workforceWork]

const verifier = (s: DemoState, taskId: string) => {
  const line = s.lines.find((l) => l.id === s.tasks.find((t) => t.id === taskId)?.lineId)
  return line ? item(line.serviceCode).verifierRole : undefined
}

/** The queue behind "Your work": every open decision or step the current role owns, most urgent first. */
export function workFor(s: DemoState, role: RoleId): WorkItem[] {
  const out: WorkItem[] = []
  const add = (w: WorkItem) => out.push(w)
  const pending = (kind: string) => s.proposals.filter((p) => p.status === 'Pending' && p.kind === kind)
  const submittedFor = (r: RoleId) => s.tasks.filter((t) => t.status === 'Submitted' && !t.mirrorsTripId && verifier(s, t.id) === r)

  switch (role) {
    case 'duty':
      for (const a of s.alerts.filter((x) => x.status === 'New')) add({ id: a.id, title: `Acknowledge: ${a.title}`, detail: a.detail, to: `/operations/incidents?alert=${a.id}`, urgent: true })
      for (const a of s.alerts.filter((x) => x.status === 'Acknowledged' && !x.incidentId && x.severity !== 'info')) add({ id: `${a.id}-inc`, title: `Open an incident for ${a.title}`, detail: 'Acknowledged, no incident yet', to: `/operations/incidents?alert=${a.id}` })
      for (const i of s.incidents.filter((x) => x.status !== 'Closed')) {
        if (!i.coordinationApproved && i.playbookId === 'PB-ETA') add({ id: `${i.id}-coord`, title: `Approve the coordination plan for ${i.id}`, detail: i.title, to: `/operations/incidents?id=${i.id}` })
        const verify = i.actions.filter((a) => a.done && !a.verified).length + i.actions.filter((a) => !a.linkedId && !a.verified).length
        if (verify) add({ id: `${i.id}-verify`, title: `Verify ${verify} action${verify > 1 ? 's' : ''} on ${i.id}`, detail: i.title, to: `/operations/incidents?id=${i.id}` })
        else if (i.actions.every((a) => a.verified)) add({ id: `${i.id}-close`, title: `Close ${i.id}`, detail: 'All actions verified', to: `/operations/incidents?id=${i.id}` })
      }
      break
    case 'concierge':
      for (const j of s.journeys.filter((x) => x.id === 'JRN-001' && !s.orders.some((o) => o.journeyId === x.id))) add({ id: `${j.id}-quote`, title: `Quote services for ${j.id}`, detail: 'Guest arrival booked, no services yet', to: `/passengers/${j.id}` })
      for (const o of s.orders.filter((x) => !x.confirmedAt)) add({ id: `${o.id}-confirm`, title: `Confirm ${o.id}`, detail: `Quotation v${o.quoteVersion} waits for confirmation`, to: `/passengers/${o.journeyId}` })
      for (const t of submittedFor('concierge')) add({ id: t.id, title: `Verify ${t.id} ${t.name}`, detail: 'Submitted by staff', to: '/passengers/fbo' })
      for (const r of s.reservations.filter((x) => x.status === 'Reserved' && Date.parse(x.startAt) <= Date.parse(s.clock))) add({ id: r.id, title: `Check in ${r.quantity} guests (${r.id})`, detail: `Lounge window starts ${wita(r.startAt)}`, to: `/passengers/lounge/check-in?id=${r.id}` })
      for (const f of s.feedback.filter((x) => x.followUp === 'open')) add({ id: f.id, title: `Recover service for ${f.id}`, detail: `"${f.text}"`, to: '/passengers/experience', urgent: true })
      break
    case 'supervisor':
      for (const p of pending('assignment')) add({ id: p.id, title: `Approve assignment plan ${p.id}`, detail: `${p.items.length} tasks`, to: '/ground' })
      for (const p of pending('task-reschedule')) add({ id: p.id, title: `Approve shifted task plan ${p.id}`, detail: p.reason, to: '/ground', urgent: true })
      for (const t of s.tasks.filter((x) => x.status === 'Blocked')) add({ id: t.id, title: `Unblock ${t.id} ${t.name}`, detail: t.blockedReason ?? 'Blocked', to: `/ground?task=${t.id}`, urgent: true })
      if (s.tasks.some((t) => t.status === 'Unassigned' && !t.mirrorsTripId) && pending('assignment').length === 0) add({ id: 'plan', title: 'Generate the assignment plan', detail: 'Confirmed tasks have no people or equipment yet', to: '/ground' })
      for (const t of submittedFor('supervisor')) add({ id: t.id, title: `Verify ${t.id} ${t.name}`, detail: 'Submitted by staff', to: `/ground?task=${t.id}` })
      break
    case 'staff':
      for (const t of s.tasks.filter((x) => x.requiredSkill === 'ground' && (x.status === 'Scheduled' || x.status === 'InProgress'))) add({ id: t.id, title: `${t.status === 'InProgress' ? 'Finish' : 'Start'} ${t.id} ${t.name}`, detail: `${wita(t.startAt)}–${wita(t.endAt)}`, to: `/staff/tasks/${t.id}` })
      break
    case 'engineer':
      for (const r of s.recommendations.filter((x) => x.state === 'Pending' && x.targetId.startsWith('AST-GPU'))) add({ id: r.id, title: r.title, detail: r.why, to: `/assets/${r.targetId}`, urgent: true })
      for (const w of s.workOrders.filter((x) => x.status !== 'Closed')) add({ id: w.id, title: `Progress ${w.id}`, detail: `${w.title} · ${w.status}`, to: `/assets/work-orders/${w.id}` })
      for (const a of s.assets.filter((x) => x.availability === 'MaintenanceHold' && s.workOrders.some((w) => w.assetId === x.id && w.status === 'Closed' && w.inspectionResult === 'pass') && !s.workOrders.some((w) => w.assetId === x.id && w.status !== 'Closed'))) add({ id: `${a.id}-release`, title: `Release ${a.id} to service`, detail: 'Work order closed with a passed inspection', to: `/assets/${a.id}` })
      for (const r of s.recommendations.filter((x) => x.state === 'Pending' && x.domain === 'M6' && !x.targetId.startsWith('AST-GPU'))) add({ id: r.id, title: r.title, detail: 'Energy proposal', to: '/assets/energy' })
      break
    case 'dispatcher':
      for (const p of pending('trip-reschedule')) add({ id: p.id, title: `Approve revised pickup ${p.items[0] ? wita(p.items[0].newStart ?? s.clock) : ''}`, detail: p.reason, to: `/mobility?trip=${p.items[0]?.targetId ?? ''}`, urgent: true })
      for (const t of s.trips.filter((x) => x.status === 'Confirmed')) add({ id: t.id, title: `Confirm ${t.id}`, detail: `Pickup ${wita(t.pickupAt)} with ${t.vehicleId}`, to: `/mobility?trip=${t.id}` })
      for (const t of s.trips.filter((x) => ['Scheduled', 'Dispatched', 'Arrived', 'InProgress'].includes(x.status) && x.journeyId && !x.proposedPickupAt)) add({ id: `${t.id}-adv`, title: `Move ${t.id} on (${t.status})`, detail: `Pickup ${wita(t.pickupAt)}`, to: `/mobility?trip=${t.id}` })
      for (const t of s.trips.filter((x) => x.status === 'Completed')) add({ id: `${t.id}-verify`, title: `Verify ${t.id}`, detail: 'Trip completed', to: `/mobility?trip=${t.id}` })
      break
    case 'financeMaker': {
      const unbilled = s.charges.filter((c) => c.status === 'Eligible' && c.sourceType === 'serviceLine')
      if (unbilled.length) add({ id: 'draft', title: `Draft an invoice for ${unbilled.length} verified line${unbilled.length > 1 ? 's' : ''}`, detail: 'Verified services not billed yet', to: '/finance/billing' })
      for (const i of s.invoices.filter((x) => x.status === 'Draft')) add({ id: i.id, title: `Send ${i.id} for approval`, detail: i.rejectReason ? `Returned: ${i.rejectReason}` : 'Draft ready', to: `/finance/invoices?id=${i.id}`, urgent: !!i.rejectReason })
      for (const i of s.invoices.filter((x) => x.status === 'Issued' || x.status === 'PartiallyPaid')) add({ id: `${i.id}-pay`, title: `Record payment for ${i.id}`, detail: i.status === 'PartiallyPaid' ? 'Partially paid' : 'Issued, unpaid', to: `/finance/invoices?id=${i.id}` })
      for (const i of s.invoices.filter((x) => x.status === 'Paid' && x.erpStatus !== 'Posted')) add({ id: `${i.id}-erp`, title: `${i.erpStatus === 'Error' ? 'Retry' : 'Post'} ${i.id} to ERP`, detail: i.erpStatus === 'Error' ? 'Last posting failed' : 'Paid, not posted', to: `/finance/invoices?id=${i.id}`, urgent: i.erpStatus === 'Error' })
      break
    }
    case 'financeChecker':
      for (const i of s.invoices.filter((x) => x.status === 'PendingApproval')) add({ id: i.id, title: `Approve ${i.id}`, detail: 'Waiting for the checker', to: `/finance/invoices?id=${i.id}`, urgent: true })
      for (const t of s.tariffs.filter((x) => x.status === 'Draft')) add({ id: t.id, title: `Decide tariff ${t.id}`, detail: t.note, to: '/finance/tariffs' })
      break
    case 'guest': {
      const order = s.orders.find((o) => o.journeyId === 'JRN-001')
      if (!order) add({ id: 'book', title: 'Book services for your arrival', detail: 'Lounge, transfer and valet', to: '/guest/services' })
      break
    }
    case 'executive':
      for (const i of s.incidents.filter((x) => x.status !== 'Closed')) add({ id: i.id, title: `Follow ${i.id}`, detail: i.title, to: `/operations/incidents?id=${i.id}` })
      break
  }
  return [...out, ...MODULE_WORK.flatMap((work) => work(s, role))].sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent))
}
