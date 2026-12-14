import { DEMO_THRESHOLD } from '@/domain/rules'
import { wita } from '@/domain/time'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { useDemo } from '../../hooks/demo'

const THRESHOLD = { id: 'limit', label: 'Demo threshold, not OEM limit', color: 'var(--color-subtle)', muted: true }

/** Temperature and vibration for one asset, each against the demo rule threshold. */
export function GpuTrend({ assetId }: { assetId: string }) {
  const { state } = useDemo()
  const points = state.telemetry.filter((t) => t.assetId === assetId)
  if (points.length === 0) return <p className="text-sm text-muted">No telemetry stream is bound to this asset in the demo.</p>
  const labels = points.map((p) => wita(p.at))
  const trigger = points.find((p) => p.temperature >= DEMO_THRESHOLD.temperature && p.vibration >= DEMO_THRESHOLD.vibration)
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-medium text-muted">Temperature °C</p>
          <LineChart
            label="Temperature trend"
            height={180}
            labels={labels}
            format={(v) => `${v} °C`}
            series={[
              { id: 'temp', label: 'Temperature', values: points.map((p) => p.temperature), color: seriesColor(1), area: true },
              { ...THRESHOLD, values: points.map(() => DEMO_THRESHOLD.temperature) },
            ]}
          />
        </div>
        <div>
          <p className="mb-1 text-xs font-medium text-muted">Vibration index (arbitrary units)</p>
          <LineChart
            label="Vibration trend"
            height={180}
            labels={labels}
            format={(v) => v.toFixed(1)}
            series={[
              { id: 'vib', label: 'Vibration', values: points.map((p) => p.vibration), color: seriesColor(2), area: true },
              { ...THRESHOLD, values: points.map(() => DEMO_THRESHOLD.vibration) },
            ]}
          />
        </div>
      </div>
      <p className="text-xs text-muted">
        Rule: temperature ≥ {DEMO_THRESHOLD.temperature} °C and vibration ≥ {DEMO_THRESHOLD.vibration}. Grey line is the demo threshold, not an OEM limit.
        {trigger ? ` Trigger sample at ${wita(trigger.at)} WITA: ${trigger.temperature} °C, ${trigger.vibration}.` : ' No sample has crossed it yet.'}
      </p>
    </div>
  )
}
