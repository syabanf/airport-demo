import { Link } from 'react-router'
import { Radio } from 'lucide-react'
import { isOpen } from '@/domain/cmms'
import { conditionAdvice, conditionClass, conditionOf } from '@/domain/condition'
import { addMin } from '@/domain/time'
import { PageIntro, RecLink, RecommendationCard, RoleHint, SimTag, Status } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { BarList } from '../../ui/BarList'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { FactGrid } from '../../ui/Headline'
import { ConditionTrend } from './ConditionTrend'
import { AdviceCard } from './shared'

/** One asset per class, shown as quick picks. */
const PICKS = ['AST-GPU-001', 'AST-HVAC-001', 'AST-GEN-001', 'AST-AFL-001', 'AST-BELT-001']

export function Predictive() {
  const { state } = useDemo()
  const { act, actAs } = useAct()
  const [assetId = PICKS[0], setAssetId] = useParam('asset')
  const asset = state.assets.find((a) => a.id === assetId) ?? state.assets[0]
  if (!asset) return null
  const condition = conditionOf(state, asset)
  const live = state.telemetry.some((t) => t.assetId === asset.id)
  const recs = state.recommendations.filter((r) => r.domain === 'M6' && r.targetId === asset.id && r.targetId.startsWith('AST-GPU'))
  // The live rule raises its own recommendation, so a unit with live readings gets no second proposal.
  const advice = live ? undefined : conditionAdvice(state, asset)
  const order = state.workOrders.findLast((w) => w.assetId === asset.id && w.type === 'Condition-based' && isOpen(w))
  const ranking = state.assets.map((a) => ({ a, c: conditionOf(state, a) })).sort((x, y) => y.c.score - x.c.score)

  return (
    <>
      <PageIntro
        action={
          <Button variant="soft" onClick={() => actAs('system', { type: 'raiseConditionMock', assetId: 'AST-GPU-001' }, 'GPU-001 sample received')}>
            <Radio aria-hidden className="size-4" /> Send the 09:15 GPU-001 sample
          </Button>
        }
      >
        Two signals per asset against their limits. The score, the remaining life and the proposal come from fixed rules, so each result can be checked by hand.
      </PageIntro>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {PICKS.map((id) => {
          const a = state.assets.find((x) => x.id === id)
          return (
            a && (
              <Button key={id} size="sm" variant={id === asset.id ? 'solid' : 'card'} aria-pressed={id === asset.id} onClick={() => setAssetId(id)}>
                {conditionClass(a)}
              </Button>
            )
          )
        })}
        <Select aria-label="All assets" className="max-w-full" value={asset.id} tone="card" options={state.assets.map((a) => ({ value: a.id, label: `${a.name} (${a.id})` }))} onChange={(e) => setAssetId(e.target.value)} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={asset.name} action={<><SimTag /><Link to={`/assets/${asset.id}`} className={buttonStyles({ size: 'sm' })}>Asset</Link></>} />
          <ConditionTrend asset={asset} />
        </Card>
        <Card>
          <CardHeader title="Assessment" action={<Status status={condition.state} />} />
          <FactGrid
            className="grid-cols-2"
            facts={[
              ['Anomaly score', `${condition.score} of 100`],
              ['Remaining life', condition.life],
              ['Likely failure', condition.failure],
              ['Data', condition.source],
            ]}
          />
          <ul className="mt-4 space-y-1.5 text-xs text-muted">
            <li>Score: how far the worst signal moved from normal to its limit.</li>
            <li>Remaining life: the slope of the last four samples, drawn to the limit.</li>
            <li>Watch starts at 60, warning at 90.</li>
          </ul>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Proposal" action={<RoleHint role="engineer" />} />
          {order && (
            <p className="mb-3 flex flex-wrap items-center gap-2 rounded-panel bg-info-soft p-3 text-sm text-info-text">
              <RecLink id={order.id} /> is open for this asset <Status status={order.status} />
            </p>
          )}
          {recs.map((r) => (
            <RecommendationCard key={r.id} rec={r} accept={<Link to={`/assets/${r.targetId}`} className={buttonStyles({ variant: 'solid', size: 'sm' })}>Review on asset page</Link>} />
          ))}
          {advice && !order && (
            <AdviceCard
              advice={advice}
              accept={
                <Button
                  size="sm"
                  variant="solid"
                  onClick={() =>
                    act(
                      { type: 'createWorkOrder', workType: 'Condition-based', priority: condition.state === 'Warning' ? 'High' : 'Medium', title: condition.action, assetId: asset.id, dueAt: addMin(state.clock, 360), note: `${advice.why} ${advice.evidence.join('. ')}.` },
                      'Condition-based work order opened',
                    )
                  }
                >
                  Create condition-based work order
                </Button>
              }
            />
          )}
          {!recs.length && !advice && !order && (
            <p className="text-sm text-muted">{live ? 'This unit sends live readings. A proposal appears when both cross their limits.' : 'All signals are in the normal band. Pick another asset from the list on the right.'}</p>
          )}
        </Card>
        <Card className="lg:row-span-2">
          <CardHeader title="Highest anomaly scores" action={<SimTag />} />
          <BarList items={ranking.slice(0, 10).map(({ a, c }) => ({ key: a.id, label: a.name, value: c.score, text: `${c.score}`, to: `?asset=${a.id}`, alert: c.state === 'Warning' }))} />
        </Card>
      </div>
    </>
  )
}
