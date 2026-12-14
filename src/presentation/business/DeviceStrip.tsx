import { Link } from 'react-router'
import { ArrowUpRight, Radio } from 'lucide-react'
import type { Device, ModuleId } from '@/domain/devices'
import { useDemo } from '../hooks/demo'
import { Dot } from '../ui/Badge'

const working = (d: Device) => d.status === 'online' || d.status === 'degraded'

/** The devices one module depends on, counted per kind. Each entry opens the device list. */
export function DeviceStrip({ module }: { module: ModuleId }) {
  const { state } = useDemo()
  const devices = state.devices.filter((d) => d.module === module)
  const kinds = [...new Set(devices.map((d) => d.kind))]
  return (
    <section aria-label="Devices" className="mb-4 flex flex-wrap items-center gap-2 rounded-card border border-line bg-card px-4 py-3 shadow-card">
      <Link to={`/devices?module=${module}`} className="mr-1 inline-flex items-center gap-1.5 text-sm font-semibold hover:underline">
        <Radio aria-hidden className="size-4 text-muted" /> Devices <ArrowUpRight aria-hidden className="size-3.5 text-muted" />
      </Link>
      {kinds.map((kind) => {
        const all = devices.filter((d) => d.kind === kind)
        const up = all.filter(working).length
        const tone = up < all.length ? 'danger' : all.some((d) => d.status === 'degraded') ? 'warning' : 'success'
        return (
          <Link key={kind} to={`/devices?module=${module}&kind=${encodeURIComponent(kind)}`} className="inline-flex h-7 items-center gap-1.5 rounded-full bg-raised px-2.5 text-xs text-body hover:bg-control">
            <Dot tone={tone} /> {kind}
            <span className="font-semibold tabular">
              {up}/{all.length}
            </span>
          </Link>
        )
      })}
    </section>
  )
}
