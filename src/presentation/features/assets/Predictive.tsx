import { Link } from 'react-router'
import { Info, Radio } from 'lucide-react'
import { wita } from '@/domain/time'
import { PageIntro, RecommendationCard, SimTag } from '../../business/parts'
import { useAct, useDemo } from '../../hooks/demo'
import { BarList } from '../../ui/BarList'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { GpuTrend } from './GpuTrend'

export function Predictive() {
  const { state } = useDemo()
  const { actAs } = useAct()
  const gpu = state.assets.find((a) => a.id === 'AST-GPU-001')
  const task = state.assignments.find((a) => a.assetId === 'AST-GPU-001' && (a.state === 'Approved' || a.state === 'AtRisk'))
  const next = task && state.tasks.find((t) => t.id === task.taskId)
  const recs = state.recommendations.filter((r) => r.domain === 'M6' && r.targetId.startsWith('AST-GPU'))
  return (
    <>
      <PageIntro
        action={
          <Button variant="soft" onClick={() => actAs('system', { type: 'raiseConditionMock', assetId: 'AST-GPU-001' }, 'Telemetry sample received')}>
            <Radio aria-hidden className="size-4" /> Inject 09:15 sample (Demo Studio)
          </Button>
        }
      >
        Early condition monitoring with a documented demo rule. It is not a trained model and makes no 72-hour or RUL claim.
      </PageIntro>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="GPU-001 condition trend" action={<><SimTag /><Link to="/assets/AST-GPU-001" className={buttonStyles({ size: 'sm' })}>Asset</Link></>} />
          <GpuTrend assetId="AST-GPU-001" />
        </Card>
        <Card>
          <CardHeader title="Explanation" />
          <div className="space-y-3 text-sm text-body">
            <p>
              Status: <span className="font-semibold">{gpu?.health ?? 'Unknown'}</span>, health {gpu?.healthScore ?? '—'}/100 (illustrative display score).
            </p>
            <p>Both readings must cross the rule at the latest sample. One high reading alone does not raise a warning.</p>
            <p className="rounded-panel bg-raised p-3">
              Recommended inspection window: before {next ? `${next.id} at ${wita(next.startAt)} WITA` : 'the next assignment'}.
            </p>
            <p className="flex gap-2 text-xs text-muted">
              <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" /> Confidence is not claimed. Predictive and RUL models need commissioning data, per failure-mode validation and AI committee approval first.
            </p>
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Recommendations" />
          {recs.length === 0 ? (
            <p className="text-sm text-muted">No condition recommendation yet. Inject the 09:15 sample to raise one.</p>
          ) : (
            <div className="space-y-3">
              {recs.map((r) => (
                <RecommendationCard key={r.id} rec={r} accept={<Link to={`/assets/${r.targetId}`} className={buttonStyles({ variant: 'solid', size: 'sm' })}>Review on asset page</Link>} />
              ))}
            </div>
          )}
        </Card>
        <Card>
          <CardHeader title="Health scores" action={<SimTag />} />
          <BarList items={[...state.assets].sort((a, b) => a.healthScore - b.healthScore).map((a) => ({ key: a.id, label: a.name, value: a.healthScore, text: `${a.healthScore}`, to: `/assets/${a.id}`, alert: a.healthScore < 70 }))} />
        </Card>
      </div>
    </>
  )
}
