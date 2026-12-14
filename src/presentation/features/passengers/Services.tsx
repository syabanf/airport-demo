import { Link, useNavigate } from 'react-router'
import { BedDouble, Briefcase, Car, ChefHat, ConciergeBell, KeyRound, Plane, Sofa, UsersRound, type LucideIcon } from 'lucide-react'
import { CATALOGUE, item, ROLES } from '@/domain/catalogue'
import type { ServiceCode } from '@/domain/model'
import { loungeAvailable, orderStatus } from '@/domain/rules'
import { wita } from '@/domain/time'
import { idr } from '@/lib/format'
import { LinkButton, PageIntro, RecLink, SimTag, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Meter } from '../../ui/Meter'
import { EmptyState } from '../../ui/States'
import { maskedGuest } from './Journeys'

export function Lounge() {
  const { state } = useDemo()
  const { act } = useAct()
  const navigate = useNavigate()
  const transfers = state.trips.filter((t) => t.journeyId)
  return (
    <>
      <PageIntro action={<LinkButton to="/passengers/JRN-001" variant="accent" size="md">Reserve for JRN-001</LinkButton>}>
        Lounge seats are checked on confirmation, so a full lounge refuses the booking and names the alternative instead of overbooking.
      </PageIntro>
      <div className="mb-4 grid gap-4 md:grid-cols-2">
        {state.lounges.map((l) => {
          const reserved = state.reservations.filter((r) => r.loungeId === l.id && r.status === 'Reserved').reduce((t, r) => t + r.quantity, 0)
          const free = loungeAvailable(state, l.id)
          return (
            <Card key={l.id}>
              <CardHeader title={l.name} icon={<Sofa aria-hidden className="size-5 text-muted" />} action={<span className="font-mono text-xs text-muted">{l.locationId}</span>} />
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  ['Occupied', l.occupied],
                  ['Reserved', reserved],
                  ['Available', free],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-panel bg-raised p-3">
                    <p className="text-xs text-muted">{label}</p>
                    <p className="text-[28px] font-medium tabular">{value}</p>
                  </div>
                ))}
              </div>
              <Meter value={(l.occupied + reserved) / l.capacity} tone={free <= 1 ? 'accent' : 'fg'} label={`${l.name} load`} className="mt-4" />
              <p className="mt-1.5 text-xs text-muted">Capacity {l.capacity} seats. Reserved seats count until check-in.</p>
            </Card>
          )
        })}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Reservations" />
          {state.reservations.length === 0 ? (
            <EmptyState title="No reservations yet" action={<LinkButton to="/passengers/JRN-001">Quote and confirm JRN-001</LinkButton>}>
              Confirming a lounge line reserves the seats here.
            </EmptyState>
          ) : (
            <ul className="space-y-2">
              {state.reservations.map((r) => {
                const line = state.lines.find((x) => x.id === r.lineId)
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3 text-sm">
                    <RecLink id={r.id} />
                    <span>
                      {state.lounges.find((x) => x.id === r.loungeId)?.name} · {r.quantity} seats · {wita(r.startAt)}–{wita(r.endAt)} WITA
                    </span>
                    {line && <RecLink id={line.id} />}
                    <Status status={r.status} className="ml-auto" />
                    {(r.status === 'Reserved' || r.status === 'CheckedIn') && (
                      <Button size="sm" variant="solid" onClick={() => act({ type: 'loungeStep', reservationId: r.id }, r.status === 'Reserved' ? 'Guests checked in' : 'Lounge visit completed')}>
                        {r.status === 'Reserved' ? 'Check in' : 'Complete'}
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="VIP and CIP guests" action={<LinkButton to="/data/guests">All {state.guests.length} guests</LinkButton>} />
          <ul className="space-y-2">
            {state.guests.slice(0, 6).map((g) => {
              const journey = state.journeys.find((j) => j.guestIds.includes(g.id))
              return (
                <li key={g.id}>
                  <button type="button" onClick={() => journey && navigate(`/passengers/${journey.id}?tab=preferences`)} className="w-full cursor-pointer rounded-panel bg-raised p-3 text-left text-sm hover:bg-control">
                    <span className="flex flex-wrap items-center gap-2 font-medium">
                      {maskedGuest(g)}
                      <Tag tone={g.tier === 'VIP' ? 'accent' : 'info'} className="ml-auto">
                        {g.tier}
                      </Tag>
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      {g.preference} · {journey?.id ?? 'no journey'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Tarmac transfer board" icon={<Car aria-hidden className="size-5 text-muted" />} />
          {transfers.length === 0 ? (
            <EmptyState title="No transfers booked">A confirmed transfer line creates the trip.</EmptyState>
          ) : (
            <TableWrap label="Transfers">
              <thead>
                <tr>
                  {['Trip', 'Journey', 'Pickup (WITA)', 'Vehicle', 'Status'].map((h) => (
                    <th key={h} className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {transfers.map((t) => (
                  <tr key={t.id} onClick={() => navigate(`/mobility?trip=${t.id}`)} className="cursor-pointer hover:bg-raised">
                    <td className={td}>
                      <RecLink id={t.id} />
                    </td>
                    <td className={td}>{t.journeyId}</td>
                    <td className={`${td} tabular`}>
                      {wita(t.pickupAt)}
                      {t.proposedPickupAt && <span className="text-warning"> → {wita(t.proposedPickupAt)} proposed</span>}
                    </td>
                    <td className={td}>{state.vehicles.find((v) => v.id === t.vehicleId)?.name}</td>
                    <td className={td}>
                      <Status status={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>
      </div>
    </>
  )
}

const ICON: Record<ServiceCode, LucideIcon> = { 'SVC-GH': Plane, 'SVC-LNG': Sofa, 'SVC-CAT': ChefHat, 'SVC-TRP': Car, 'SVC-VLT': KeyRound }
const CONCEPTS: Array<{ name: string; icon: LucideIcon; note: string }> = [
  { name: 'Crew request', icon: UsersRound, note: 'Crew rest, transport and meals for the operator. Catalogue concept in this demo.' },
  { name: 'Hotel booking', icon: BedDouble, note: 'Partner hotel reservation. Concept only, no partner booking is made.' },
  { name: 'Baggage handling', icon: Briefcase, note: 'Included in the ground handling package line.' },
]

export function Fbo() {
  const { state } = useDemo()
  const { act } = useAct()
  const navigate = useNavigate()
  const tariff = state.tariffs.find((t) => t.status === 'Active')
  const conciergeTasks = state.tasks.filter((t) => t.requiredSkill === 'concierge')
  return (
    <>
      <PageIntro action={<LinkButton to="/passengers/JRN-001" variant="accent" size="md">Create service order</LinkButton>}>
        Aircraft and operator requests become one service order whose lines drive ground, lounge and mobility work.
      </PageIntro>
      <Card className="mb-4">
        <CardHeader title="Aircraft and operator reference" action={<SimTag>AODB mock</SimTag>} />
        <TableWrap label="Flights">
          <thead>
            <tr>
              {['Flight', 'Direction', 'Aircraft', 'Time (WITA)', 'Operator', 'Stand', 'Order'].map((h) => (
                <th key={h} className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {state.flights.map((f) => {
              const journey = state.journeys.find((j) => j.flightId === f.id)
              const order = journey && state.orders.find((o) => o.journeyId === journey.id)
              return (
                <tr key={f.id} onClick={() => navigate(journey ? `/passengers/${journey.id}` : `/operations?flight=${f.id}`)} className="cursor-pointer hover:bg-raised">
                  <td className={td}>
                    <span className="font-medium">{f.displayNo}</span>
                  </td>
                  <td className={td}>{f.direction}</td>
                  <td className={td}>{f.category}</td>
                  <td className={`${td} tabular`}>{wita(f.estimatedAt)}</td>
                  <td className={td}>{state.accounts.find((a) => a.id === f.accountId)?.name ?? '—'}</td>
                  <td className={td}>{f.stand}</td>
                  <td className={td}>{order ? <Status status={orderStatus(state.lines.filter((l) => l.orderId === order.id))} /> : <span className="text-muted">None</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </TableWrap>
      </Card>
      <Card className="mb-4">
        <CardHeader title="FBO service catalogue" icon={<ConciergeBell aria-hidden className="size-5 text-muted" />} />
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {CATALOGUE.map((c) => {
            const Icon = ICON[c.code]
            return (
              <li key={c.code} className="rounded-panel bg-raised p-4 text-sm">
                <Icon aria-hidden className="size-5 text-muted" />
                <p className="mt-2 font-semibold">{c.name}</p>
                <p className="text-xs text-muted">
                  {tariff ? idr(tariff.prices[c.code]) : '—'} per unit · {tariff?.id}
                </p>
                <p className="mt-1 text-xs text-muted">
                  Delivered by {ROLES[c.ownerRole].name}, verified by {ROLES[c.verifierRole].name}
                </p>
              </li>
            )
          })}
          {CONCEPTS.map((c) => (
            <li key={c.name} className="rounded-panel border border-dashed border-line-strong p-4 text-sm">
              <c.icon aria-hidden className="size-5 text-muted" />
              <p className="mt-2 font-semibold">{c.name}</p>
              <p className="mt-1 text-xs text-muted">{c.note}</p>
            </li>
          ))}
        </ul>
      </Card>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Service orders" action={<LinkButton to="/orders">All orders</LinkButton>} />
          {state.orders.length === 0 ? (
            <EmptyState title="No service orders yet" action={<LinkButton to="/passengers/JRN-001">Quote JRN-001</LinkButton>} />
          ) : (
            <ul className="space-y-3">
              {state.orders.map((o) => (
                <li key={o.id} className="rounded-panel bg-raised p-3 text-sm">
                  <p className="flex flex-wrap items-center gap-2">
                    <RecLink id={o.id} /> <span className="text-muted">for {o.journeyId}</span>
                    <Status status={orderStatus(state.lines.filter((l) => l.orderId === o.id))} className="ml-auto" />
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {state.lines
                      .filter((l) => l.orderId === o.id)
                      .map((l) => (
                        <li key={l.id}>
                          <Status status={l.status} className="h-6" />
                          <span className="sr-only">{item(l.serviceCode).short}</span>
                          <span className="ml-1 text-xs text-muted">{item(l.serviceCode).short}</span>
                        </li>
                      ))}
                  </ul>
                  <p className="mt-2 flex flex-wrap gap-3 text-xs">
                    <Link to="/ground" className="text-accent-text hover:underline">
                      Ground work (M5)
                    </Link>
                    <Link to="/mobility" className="text-accent-text hover:underline">
                      Mobility (M7)
                    </Link>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Concierge-managed tasks" />
          {conciergeTasks.length === 0 ? (
            <EmptyState title="No concierge tasks yet">Lounge and valet lines create them on confirmation.</EmptyState>
          ) : (
            <ul className="space-y-2">
              {conciergeTasks.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-panel bg-raised p-3 text-sm">
                  <RecLink id={t.id} />
                  <span>
                    {t.name} · {wita(t.startAt)}–{wita(t.endAt)} WITA
                  </span>
                  <Status status={t.status} className="ml-auto" />
                  {t.status === 'Submitted' ? (
                    <Button size="sm" variant="solid" onClick={() => act({ type: 'verifyTask', taskId: t.id }, `${t.id} verified`)}>
                      Verify
                    </Button>
                  ) : (
                    <LinkButton to={`/staff/tasks/${t.id}`} variant="ghost">
                      Open in staff app
                    </LinkButton>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
