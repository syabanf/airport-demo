import { airfieldStatus, flightInfo, weatherNow } from '@/domain/airside'
import { FOD_KINDS, isOpenFinding, metar, milestones, onStandNow, placeOf, predict, RUNWAY, stays, stayWith } from '@/domain/airsideRules'
import { allOrders, docsOf, docStatus, nextDue, planStatus } from '@/domain/cmms'
import { batteryOf, unitFix } from '@/domain/gse'
import { flightReadiness } from '@/domain/kpi'
import { arrivals, packageOf } from '@/domain/lounge'
import type { Asset, DemoState, Flight, Lounge } from '@/domain/model'
import { entryOf, stayAt, stayFee } from '@/domain/parking'
import { wita } from '@/domain/time'
import { rideInfo } from '@/domain/transport'
import { idr } from '@/lib/format'
import type { TwinObject } from '../../business/twinModel'
import { tasksOf } from './flightRecords'

type Fact = readonly [string, string]
interface RecordRow {
  id: string
  text: string
  status: string
}
/** One block of the inspector: facts, records that open, or both. */
export interface DetailSection {
  title: string
  facts?: readonly Fact[]
  records?: readonly RecordRow[]
  empty?: string
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const guestsOf = (s: DemoState, ids: readonly string[]) => ids.flatMap((id) => s.guests.find((g) => g.id === id) ?? [])

function flightDetails(s: DemoState, f: Flight): DetailSection[] {
  const info = flightInfo(f)
  const stay = stayWith(s, f.id)
  const guests = guestsOf(s, s.journeys.filter((j) => j.flightId === f.id).flatMap((j) => j.guestIds))
  const turnaround: Fact[] = stay
    ? [
        ['On the ground', `${wita(stay.from)} to ${wita(stay.to)} WITA`],
        ...milestones(s, stay).map((m): Fact => [m.label, `${m.target} ${wita(m.targetAt)} · ${m.actualAt ? `${m.actual} ${wita(m.actualAt)}` : `${m.actual} pending`}`]),
      ]
    : []
  if (stay?.departure && stay.departure.status !== 'departed') {
    const p = predict(s, stay)
    turnaround.push(['Predicted off-block', `${wita(p.at)} (${wita(p.low)} to ${wita(p.high)}), ${Math.round(p.confidence * 100)}% confidence`], ...p.drivers.map((d): Fact => [`+${d.minutes} min`, d.label]))
  }
  return [
    {
      title: 'Aircraft and flight',
      facts: [
        ['Aircraft', `${info.aircraft} · ${info.size}`],
        ['Registration', info.registration],
        ['MTOW', `${info.mtowTon} t`],
        [f.direction === 'arrival' ? 'From' : 'To', info.place],
        ['Passengers', String(info.pax)],
        ['Scheduled', `${wita(f.scheduledAt)} WITA`],
        ['Flight status', f.status],
        ['Service readiness', flightReadiness(s, f)],
      ],
    },
    { title: 'Turnaround (A-CDM)', facts: turnaround, empty: 'No stand plan for this flight.' },
    { title: 'Guests on board', facts: guests.map((g): Fact => [g.name, `${g.tier} · ${g.language} · ${g.preference}`]), empty: 'No named guests on this flight.' },
    {
      title: 'Ground services',
      records: tasksOf(s, f).map((t) => {
        const people = s.assignments.filter((a) => a.taskId === t.id && a.state === 'Approved').map((a) => s.staff.find((x) => x.id === a.staffId)?.name ?? a.assetId)
        return { id: t.id, text: `${t.name} · ${wita(t.startAt)} to ${wita(t.endAt)}${people.length ? ` · ${people.join(', ')}` : ''}`, status: t.status }
      }),
      empty: 'No service order for this flight.',
    },
  ]
}

function loungeDetails(s: DemoState, l: Lounge): DetailSection[] {
  const tickets = s.tickets.filter((t) => t.loungeId === l.id && t.status !== 'Void')
  const inside = s.reservations.filter((r) => r.loungeId === l.id && r.status === 'CheckedIn')
  return [
    {
      title: 'Seats and sales today',
      facts: [
        ['Seats blocked', String(l.blocked)],
        ['POS tickets', plural(tickets.length, 'ticket')],
        ['POS sales', idr(tickets.reduce((t, x) => t + x.total, 0))],
        ['Waiting in the kitchen', plural(tickets.filter((t) => t.status === 'Sent' || t.status === 'Preparing').length, 'ticket')],
        ['Unpaid', plural(tickets.filter((t) => !t.receiptId).length, 'ticket')],
      ],
    },
    { title: 'Guests inside', records: inside.map((r) => ({ id: r.id, text: `${r.guestName} · ${plural(r.quantity, 'guest')}${r.seats.length ? ` · seats ${r.seats.join(', ')}` : ''}`, status: r.status })), empty: 'Nobody is checked in.' },
    {
      title: 'Arriving in the next 2 hours',
      records: arrivals(s)
        .filter((r) => r.loungeId === l.id)
        .map((r) => ({ id: r.id, text: `${wita(r.startAt)} · ${r.guestName} · ${plural(r.quantity, 'guest')} · ${packageOf(r.packageId).name}`, status: r.status })),
      empty: 'No booking in the next 2 hours.',
    },
  ]
}

function assetDetails(s: DemoState, a: Asset): DetailSection[] {
  const battery = a.category === 'GSE' ? batteryOf(s, a) : a.battery
  const facts: Fact[] = [
    ['Type', `${a.type} · ${a.system}`],
    ['Make', a.oem],
    ['In service since', a.commissioned],
    ['Criticality', a.criticality],
    ['Utilisation today', `${Math.round(a.utilisation * 100)}%`],
  ]
  if (battery !== undefined) facts.push(['Battery', `${battery}%`])
  if (a.holdReason) facts.push(['Hold reason', a.holdReason])
  if (a.category === 'GSE') {
    const fix = unitFix(s, a)
    facts.push(['Position', `${fix.zone[0]?.toUpperCase()}${fix.zone.slice(1)} · ${fix.source}, ${fix.live ? 'live' : 'last known'} at ${wita(fix.at)}`])
  }
  const plans = s.pmPlans.filter((p) => p.assetId === a.id)
  const lastJob = allOrders(s)
    .filter((w) => w.assetId === a.id && w.closedAt)
    .toSorted((x, y) => Date.parse(y.closedAt ?? '') - Date.parse(x.closedAt ?? ''))[0]
  const docs = docsOf(s, a)
  const tasks = s.assignments
    .filter((x) => x.assetId === a.id && x.state === 'Approved')
    .flatMap((x) => s.tasks.find((t) => t.id === x.taskId && t.status !== 'Verified' && t.status !== 'Cancelled') ?? [])
  return [
    { title: 'Equipment', facts },
    { title: 'Work today', records: tasks.map((t) => ({ id: t.id, text: `${t.name} · ${wita(t.startAt)} to ${wita(t.endAt)}`, status: t.status })), empty: 'Not assigned to a task today.' },
    {
      title: 'Maintenance',
      facts: [
        ...plans.map((p): Fact => [p.title, `due ${nextDue(p)} · ${planStatus(s, p) === 'Overdue' ? 'overdue' : 'every ' + plural(p.intervalDays, 'day')}`]),
        ['Last job', lastJob ? `${lastJob.title}, closed ${lastJob.closedAt?.slice(0, 10)}` : 'None on record'],
        ['Documents', `${plural(docs.length, 'document')}, ${docs.filter((d) => docStatus(d, s.clock) !== 'Valid').length} expiring or expired`],
      ],
    },
  ]
}

function tripDetails(s: DemoState, id: string): DetailSection[] {
  const trip = s.trips.find((t) => t.id === id)
  if (!trip) return []
  const ride = rideInfo(s, trip)
  const guests = guestsOf(s, s.journeys.find((j) => j.id === trip.journeyId)?.guestIds ?? [])
  const facts: Fact[] = [
    ['Vehicle', `${ride.vehicle} · ${ride.plate}`],
    ['Driver', ride.driver],
    ['Destination', trip.destination],
    ['Drop-off', `${wita(trip.dropoffAt)} WITA`],
  ]
  if (ride.minutesAway !== null) facts.push(['Minutes away', String(ride.minutesAway)])
  if (guests.length) facts.push(['Guests', guests.map((g) => g.name).join(', ')])
  if (trip.passengers) facts.push(['Passengers', String(trip.passengers)])
  if (trip.fare) facts.push(['Fare', idr(trip.fare)])
  return [{ title: 'Ride', facts }]
}

function slotDetails(s: DemoState, id: string): DetailSection[] {
  const slot = s.parking.find((p) => p.id === id)
  const stay = slot && stayAt(s, slot)
  if (!stay) return [{ title: 'Car', facts: [], empty: slot?.status === 'reserved' ? 'Reserved, the car has not arrived.' : 'The bay is free.' }]
  const fee = stayFee(s, stay)
  const facts: Fact[] = [
    ['Plate', `${stay.plate} · ${stay.anpr === 'manual' ? 'typed by staff' : 'read by camera'}`],
    ['Booked by', stay.lineId ? 'Valet service order' : stay.walkIn ? 'Walk-in' : stay.guestId ? 'Guest app' : 'Desk'],
    ['Entered', `${wita(entryOf(stay))} WITA`],
    ['Time parked', plural(fee.hours, 'hour')],
    ['Fee so far', idr(fee.amount)],
    ['Still due', idr(fee.due)],
  ]
  if (fee.kwh) facts.push(['EV charging', `${fee.kwh} kWh`])
  return [{ title: 'Car', facts }]
}

function zoneDetails(s: DemoState, id: string): DetailSection[] {
  const weather = weatherNow(s)
  const sky: Fact[] = [
    ['Weather', `${weather.label} · ${weather.detail}`],
    ['METAR', metar(s)],
  ]
  if (id === 'Z-RWY') {
    const field = airfieldStatus(s)
    return [
      { title: 'Airfield', facts: [['Runway', `${RUNWAY.name} · ${RUNWAY.lengthM} × ${RUNWAY.widthM} m`], ['Status', `${field.label} · ${field.detail}`], ...sky] },
      { title: 'Open FOD findings', records: s.findings.filter(isOpenFinding).map((f) => ({ id: f.id, text: `${FOD_KINDS[f.kind]}, ${placeOf(f)}`, status: f.status })), empty: 'The runway is clear.' },
    ]
  }
  if (id === 'Z-TWR') return [{ title: 'Weather', facts: sky }]
  if (id === 'Z-APRON') {
    const yard = s.assets.filter((a) => a.category === 'GSE' && a.availability === 'Available').length
    return [
      { title: 'On stand now', records: onStandNow(stays(s), s.clock).map((x) => ({ id: x.lead.id, text: `${x.stand} · ${x.lead.displayNo} · ${x.registration} · until ${wita(x.to)}`, status: x.lead.status })), empty: 'All stands are free.' },
      { title: 'Ground equipment', facts: [['Ready in the yard', plural(yard, 'unit')]] },
    ]
  }
  return []
}

/** Extra detail for the selected twin object, read from live state: what a client asks after the first glance. */
export function twinDetails(s: DemoState, object: TwinObject | undefined, asset: Asset | undefined): DetailSection[] {
  if (asset) return assetDetails(s, asset)
  if (!object) return []
  switch (object.kind) {
    case 'aircraft': {
      const f = s.flights.find((x) => x.id === object.id)
      return f ? flightDetails(s, f) : []
    }
    case 'lounge': {
      const l = s.lounges.find((x) => x.id === object.id)
      return l ? loungeDetails(s, l) : []
    }
    case 'vehicle':
      return tripDetails(s, object.id)
    case 'slot':
      return slotDetails(s, object.id)
    default:
      return zoneDetails(s, object.id)
  }
}
