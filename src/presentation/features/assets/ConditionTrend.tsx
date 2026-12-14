import { conditionOf } from '@/domain/condition'
import type { Asset } from '@/domain/model'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { useDemo } from '../../hooks/demo'

/** The two signals that tell most about an asset, each against its demo limit. */
export function ConditionTrend({ asset }: { asset: Asset }) {
  const { state } = useDemo()
  const { labels, signals, source } = conditionOf(state, asset)
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        {signals.map((s, i) => (
          <div key={s.label} className="min-w-0">
            <p className="mb-1 flex justify-between gap-2 text-xs font-medium text-muted">
              <span>
                {s.label} {s.unit}
              </span>
              <span className="tabular">
                now {s.values.at(-1)}, limit {s.limit}
              </span>
            </p>
            <LineChart
              label={`${s.label} trend for ${asset.name}`}
              height={180}
              labels={labels}
              format={(v) => `${v} ${s.unit}`}
              series={[
                { id: 'value', label: s.label, values: s.values, color: seriesColor(i + 1), area: true },
                { id: 'limit', label: 'Demo limit', values: labels.map(() => s.limit), color: 'var(--color-subtle)', muted: true },
              ]}
            />
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">
        {source}. The grey line is the demo limit.
        {signals.some((s) => s.limit < s.normal) && ' A signal whose limit is below its normal value must not drop under it.'}
      </p>
    </div>
  )
}
