import { useState } from 'react'
import { CATALOGUE, item } from '@/domain/catalogue'
import type { ServiceCode } from '@/domain/model'
import { witaDate } from '@/domain/time'
import { idr } from '@/lib/format'
import { PageIntro, RecLink, RoleHint, Status, TableWrap, td, th } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Input, Select } from '../../ui/Field'

export function Tariffs() {
  const { state } = useDemo()
  const { act } = useAct()
  const active = state.tariffs.find((t) => t.status === 'Active')
  const draft = state.tariffs.find((t) => t.status === 'Draft')
  const [code, setCode] = useState<ServiceCode>('SVC-LNG')
  const [price, setPrice] = useState(900_000)
  const [approving, setApproving] = useState(false)
  const orders = state.orders.filter((o) => o.confirmedAt)

  return (
    <>
      <PageIntro>Tariffs are versioned. A new version prices new quotations only; confirmed orders and issued invoices keep theirs.</PageIntro>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Tariff versions" />
          <TableWrap label="Tariff versions by service">
            <thead>
              <tr>
                <th className={th}>Service</th>
                {state.tariffs.map((t) => (
                  <th key={t.id} className={`${th} text-right`}>
                    <span className="font-mono">{t.id}</span> <Status status={t.status} className="ml-1" />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CATALOGUE.map((c) => (
                <tr key={c.code}>
                  <td className={td}>
                    {c.name} <span className="font-mono text-xs text-muted">{c.code}</span>
                  </td>
                  {state.tariffs.map((t) => (
                    <td key={t.id} className={`${td} text-right tabular`}>
                      {idr(t.prices[c.code])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <ul className="mt-3 space-y-1 text-xs text-muted">
            {state.tariffs.map((t) => (
              <li key={t.id}>
                <span className="font-mono">{t.id}</span> valid from {witaDate(t.validFrom)}: {t.note}
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Propose a price" />
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault()
                act({ type: 'proposeTariff', code, price }, 'Tariff draft proposed')
              }}
            >
              <Select aria-label="Service" value={code} onChange={(e) => setCode(e.target.value as ServiceCode)} options={CATALOGUE.map((c) => ({ value: c.code, label: c.name }))} />
              <label className="block text-xs font-medium text-muted">
                New price (Rp), now {active ? idr(active.prices[code]) : '—'}
                <Input type="number" min={1} step={50000} value={price} onChange={(e) => setPrice(Math.round(Number(e.target.value)))} className="mt-1 h-10" />
              </label>
              <RoleHint role="financeMaker" />
              <Button type="submit" variant="solid" size="sm" disabled={!!draft} title={draft ? `${draft.id} is already waiting` : undefined}>
                Propose new version
              </Button>
            </form>
            {draft && (
              <div className="mt-4 rounded-panel bg-raised p-3 text-sm">
                <p>
                  <span className="font-mono text-xs">{draft.id}</span> waiting: {draft.note}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="accent" onClick={() => setApproving(true)}>
                    Approve {draft.id}
                  </Button>
                  <RoleHint role="financeChecker" />
                </div>
              </div>
            )}
          </Card>
          <Card>
            <CardHeader title="Contract · ACC-001" />
            <p className="text-sm text-body">Nusantara Executive Charter. Illustrative account contract on {active?.id ?? 'the active tariff'}, invoiced per journey, 14-day terms.</p>
            <ul className="mt-3 space-y-1.5">
              {orders.length === 0 && <li className="text-xs text-muted">No confirmed orders yet.</li>}
              {orders.map((o) => {
                const lines = state.lines.filter((l) => l.orderId === o.id)
                return (
                  <li key={o.id} className="flex items-center justify-between rounded-xl bg-raised px-3 py-2 text-xs">
                    <RecLink id={o.id} />
                    <span className="text-muted">
                      priced on <span className="font-mono">{[...new Set(lines.map((l) => l.tariffVersionId))].join(', ')}</span>
                      {lines[0] && ` · ${item(lines[0].serviceCode).short} ${idr(lines[0].unitPrice)}`}
                    </span>
                  </li>
                )
              })}
            </ul>
          </Card>
        </div>
      </div>
      <ConfirmDialog
        open={approving}
        title={`Approve ${draft?.id}?`}
        confirm="Approve tariff"
        onClose={() => setApproving(false)}
        onConfirm={() => {
          if (draft && act({ type: 'approveTariff', tariffId: draft.id }, `${draft.id} active`)) setApproving(false)
        }}
      >
        It applies to new quotations from now. {active?.id} stays on every confirmed order and invoice. Regulated charges never change here.
      </ConfirmDialog>
    </>
  )
}
