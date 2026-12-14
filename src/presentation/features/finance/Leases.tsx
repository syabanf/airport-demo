import { useState } from 'react'
import type { Lease } from '@/domain/commerce'
import { customerName, daysUntil, EXPIRING_DAYS } from '@/domain/commerceRules'
import { idr } from '@/lib/format'
import { RecLink, RoleHint, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { EmptyState } from '../../ui/States'
import { Modal } from '../../ui/Modal'
import { FieldLabel, Num, rupiah } from './parts'

function LeaseDialog({ lease, onClose }: { lease: Lease; onClose: () => void }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [draft, setDraft] = useState(lease)
  const set = (patch: Partial<Lease>) => setDraft((d) => ({ ...d, ...patch }))
  return (
    <Modal
      title={`Lease of ${customerName(state, lease.tenantId)}`}
      kicker={lease.tenantId}
      onClose={onClose}
      footer={
        <>
          <RoleHint role="financeMaker" />
          <Button variant="accent" onClick={() => act({ type: 'saveLease', lease: draft }, 'Lease saved') && onClose()}>
            Save lease
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FieldLabel label="Unit">
          <Input value={draft.unit} onChange={(e) => set({ unit: e.target.value })} className="h-11" />
        </FieldLabel>
        <FieldLabel label="Area (m²)">
          <Input type="number" min={1} value={draft.areaM2} onChange={(e) => set({ areaM2: Math.round(Number(e.target.value)) })} className="h-11" />
        </FieldLabel>
        <FieldLabel label="Start">
          <Input type="date" value={draft.from} onChange={(e) => set({ from: e.target.value })} className="h-11" />
        </FieldLabel>
        <FieldLabel label="End">
          <Input type="date" value={draft.to} onChange={(e) => set({ to: e.target.value })} className="h-11" />
        </FieldLabel>
        <FieldLabel label="Rent per month (Rp)">
          <Input type="number" min={1} step={100000} value={draft.rent} onChange={(e) => set({ rent: rupiah(e.target.value) })} className="h-11" />
        </FieldLabel>
      </div>
    </Modal>
  )
}

export function Leases() {
  const { state } = useDemo()
  const [view, setView] = useParam('view')
  const [editing, setEditing] = useState<Lease>()
  const all = state.tenants.map((t) => state.leases.find((l) => l.tenantId === t.id) ?? { tenantId: t.id, unit: '', areaM2: 20, from: '2027-08-01', to: '2028-07-31', rent: 10_000_000 })
  const expiring = all.filter((l) => l.unit && daysUntil(state, l.to) <= EXPIRING_DAYS)
  const rows = view === 'expiring' ? expiring : all
  return (
    <Card>
      <CardHeader title="Leases" action={<RoleHint role="financeMaker" />} />
      <FilterChips label="Lease end" className="mb-3" options={[{ value: 'expiring', label: `Ends within ${EXPIRING_DAYS} days` }]} value={view} counts={{ expiring: expiring.length }} total={all.length} onChange={setView} />
      {rows.length === 0 ? (
        <EmptyState title="No lease ends soon" />
      ) : (
        <TableWrap label="Leases by tenant">
          <thead>
            <tr>
              <th className={th}>Tenant</th>
              <th className={th}>Unit</th>
              <th className={`${th} pr-3 text-right`}>Area</th>
              <th className={th}>Period</th>
              <th className={`${th} pr-3 text-right`}>Rent per month</th>
              <th className={`${th} pr-3 text-right`}>Per m²</th>
              <th className={th}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.tenantId}>
                <td className={td}>
                  <span className="block font-medium">{customerName(state, l.tenantId)}</span>
                  <RecLink id={l.tenantId} />
                </td>
                {l.unit ? (
                  <>
                    <td className={`${td} font-mono text-xs`}>{l.unit}</td>
                    <Num>{l.areaM2} m²</Num>
                    <td className={td}>
                      <span className="tabular">
                        {l.from} to {l.to}
                      </span>
                      {expiring.includes(l) && (
                        <span className="mt-1 block">
                          <Status status="Expires soon" />
                        </span>
                      )}
                    </td>
                    <Num>{idr(l.rent)}</Num>
                    <Num>{idr(l.rent / l.areaM2)}</Num>
                  </>
                ) : (
                  <td className={`${td} text-muted`} colSpan={5}>
                    No lease yet
                  </td>
                )}
                <td className={`${td} text-right`}>
                  <Button size="sm" onClick={() => setEditing(l)}>
                    {l.unit ? 'Change or renew' : 'Add lease'}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
      {editing && <LeaseDialog lease={editing} onClose={() => setEditing(undefined)} />}
    </Card>
  )
}

export function Advertising() {
  const { state } = useDemo()
  const { act } = useAct()
  const [tenantId, setTenant] = useState(state.tenants[0]?.id ?? '')
  const [until, setUntil] = useState('2027-12-31')
  const free = state.adSpaces.filter((a) => !a.tenantId)
  return (
    <Card>
      <CardHeader title="Advertising spaces" action={<RoleHint role="financeMaker" />} />
      {free.length > 0 && (
        <div className="mb-4 grid gap-3 rounded-panel bg-raised p-4 sm:grid-cols-2">
          <FieldLabel label="Book a free space for">
            <Select value={tenantId} onChange={(e) => setTenant(e.target.value)} options={state.tenants.map((t) => ({ value: t.id, label: t.name }))} />
          </FieldLabel>
          <FieldLabel label="Until">
            <Input type="date" value={until} onChange={(e) => setUntil(e.target.value)} className="h-11" />
          </FieldLabel>
        </div>
      )}
      <ul className="grid gap-3 sm:grid-cols-2">
        {state.adSpaces.map((a) => (
          <li key={a.id} className="rounded-panel bg-raised p-4 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted">{a.id}</span>
              <span className="font-semibold">{a.place}</span>
              <Status status={a.tenantId ? 'Reserved' : 'Available'} className="ml-auto" />
            </p>
            <p className="mt-1 text-xs text-muted">
              {a.size}, {idr(a.monthly)} per month
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs">{a.tenantId ? `${customerName(state, a.tenantId)} until ${a.until}` : 'Free now'}</span>
              {a.tenantId ? (
                <Button size="sm" variant="ghost" onClick={() => act({ type: 'releaseAdSpace', spaceId: a.id }, 'Space released')}>
                  End booking
                </Button>
              ) : (
                <Button size="sm" variant="solid" onClick={() => act({ type: 'bookAdSpace', spaceId: a.id, tenantId, until }, 'Space booked')}>
                  Book
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
