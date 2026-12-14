import { useState } from 'react'
import { fastTrackPrice } from '@/domain/commerce'
import { CATALOGUE, item } from '@/domain/catalogue'
import type { ServiceCode, TariffVersion } from '@/domain/model'
import { PARKING_BASE } from '@/domain/parking'
import { wita, witaDate } from '@/domain/time'
import { cn } from '@/lib/cn'
import { idr } from '@/lib/format'
import { PageIntro, RecLink, RoleHint, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { Tabs } from '../../ui/Tabs'
import { ParkingRates } from './ParkingRates'
import { FieldLabel, Num, rupiah } from './parts'
import { TariffDraft } from './TariffDraft'

const TABS = [
  { value: 'services', label: 'Services' },
  { value: 'parking', label: 'Parking and fast track' },
] as const

function Versions() {
  const { state } = useDemo()
  const rows: { label: string; code: string; of: (t: TariffVersion) => number }[] = [
    ...CATALOGUE.map((c) => ({ label: c.name, code: c.code, of: (t: TariffVersion) => t.prices[c.code] })),
    { label: 'Fast track per passenger', code: 'FAST', of: fastTrackPrice },
    { label: 'Parking, first hour', code: 'PRK', of: (t) => (t.parking ?? PARKING_BASE).firstHour },
  ]
  return (
    <Card className="xl:col-span-2">
      <CardHeader title="Tariff versions" />
      <TableWrap label="Tariff versions by service">
        <thead>
          <tr>
            <th className={th}>Service</th>
            {state.tariffs.map((t) => (
              <th key={t.id} className={`${th} pr-3 text-right`}>
                <span className="font-mono">{t.id}</span> <Status status={t.status} className="ml-1" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code}>
              <td className={td}>
                {r.label} <span className="font-mono text-xs text-muted">{r.code}</span>
              </td>
              {state.tariffs.map((t, i) => {
                const before = state.tariffs[i - 1]
                return <Num key={t.id} strong={!!before && r.of(before) !== r.of(t)}>{idr(r.of(t))}</Num>
              })}
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <h3 className="mt-4 mb-2 text-xs font-semibold text-muted">History</h3>
      <ol className="space-y-1.5 text-xs">
        {state.tariffs.toReversed().map((t) => (
          <li key={t.id} className={cn('rounded-xl bg-raised px-3 py-2', t.status === 'Rejected' && 'text-muted')}>
            <span className="font-mono">{t.id}</span> from {witaDate(t.validFrom)} {wita(t.validFrom)}: {t.note}
            {t.rejectReason && <span className="text-danger"> Rejected: {t.rejectReason}</span>}
          </li>
        ))}
      </ol>
    </Card>
  )
}

function Propose({ active }: { active?: TariffVersion }) {
  const { state } = useDemo()
  const { act } = useAct()
  const [code, setCode] = useState<ServiceCode>('SVC-LNG')
  const [typed, setTyped] = useState<number>()
  const now = active?.prices[code] ?? 0
  const price = typed ?? now
  const draft = state.tariffs.find((t) => t.status === 'Draft')
  const units = state.lines.filter((l) => l.serviceCode === code && l.status !== 'Cancelled' && l.status !== 'Rejected').reduce((n, l) => n + l.qty, 0)
  return (
    <Card>
      <CardHeader title="Propose a price" />
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (act({ type: 'proposeTariff', code, price }, 'Tariff draft proposed')) setTyped(undefined)
        }}
      >
        <Select
          aria-label="Service"
          value={code}
          onChange={(e) => {
            setCode(e.target.value as ServiceCode)
            setTyped(undefined)
          }}
          options={CATALOGUE.map((c) => ({ value: c.code, label: c.name }))}
        />
        <FieldLabel label={`New price (Rp), now ${idr(now)}`}>
          <Input type="number" min={1} step={25000} value={price} onChange={(e) => setTyped(rupiah(e.target.value))} className="h-11" />
        </FieldLabel>
        <p className="rounded-panel bg-raised p-3 text-xs text-body">
          {price === now
            ? 'Change the price to see the effect.'
            : `${price > now ? '+' : ''}${idr(price - now)} per unit. The ${units} units ordered today would bring ${price > now ? '+' : ''}${idr((price - now) * units)} at the new price. Their own price stays.`}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="solid" size="sm" disabled={!!draft || price === now || price <= 0} title={draft ? `${draft.id} is already waiting` : undefined}>
            Propose new version
          </Button>
          <RoleHint role="financeMaker" />
        </div>
      </form>
      {draft && <TariffDraft draft={draft} />}
    </Card>
  )
}

function Contract({ active }: { active?: TariffVersion }) {
  const { state } = useDemo()
  const account = state.accounts.find((a) => a.id === 'ACC-001')
  const orders = state.orders.filter((o) => o.confirmedAt && o.accountId === 'ACC-001')
  return (
    <Card>
      <CardHeader title="Contract · ACC-001" />
      <p className="text-sm text-body">
        {account?.name}. Account contract on {active?.id ?? 'the active tariff'}, invoiced per journey, 14 days to pay.
      </p>
      <ul className="mt-3 space-y-1.5">
        {orders.length === 0 && <li className="text-xs text-muted">No confirmed order yet.</li>}
        {orders.map((o) => {
          const lines = state.lines.filter((l) => l.orderId === o.id)
          return (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-raised px-3 py-2 text-xs">
              <RecLink id={o.id} />
              <span className="text-muted">
                priced on <span className="font-mono">{[...new Set(lines.map((l) => l.tariffVersionId))].join(', ')}</span>
                {lines[0] && `, ${item(lines[0].serviceCode).short} ${idr(lines[0].unitPrice)}`}
              </span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export function Tariffs() {
  const { state } = useDemo()
  const [tab, setTab] = useParam('tab')
  const active = state.tariffs.find((t) => t.status === 'Active')
  const parking = tab === 'parking'
  return (
    <>
      <PageIntro>Tariffs are versioned. A new version prices new quotations only. Confirmed orders and issued invoices keep theirs.</PageIntro>
      <div className="mb-4 max-w-full overflow-x-auto">
        <Tabs label="Tariff groups" options={TABS} value={parking ? 'parking' : 'services'} onChange={(t) => setTab(t === 'parking' ? t : undefined)} />
      </div>
      {parking ? (
        <ParkingRates key={active?.id} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
          <Versions />
          <div className="min-w-0 space-y-4">
            <Propose key={active?.id} active={active} />
            <Contract active={active} />
          </div>
        </div>
      )}
    </>
  )
}
