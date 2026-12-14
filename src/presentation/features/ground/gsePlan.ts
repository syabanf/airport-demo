import type { Asset } from '@/domain/model'

/** The line the fleet may not cross, on the 100 × 60 plan. */
export const GEOFENCE = { x: 3.5, y: 16.5, w: 64, h: 41 }

/** Status colour of a unit, the same on the flat plan and in the scene. */
export function unitColor(a: Asset, outside: boolean) {
  if (outside || a.availability === 'MaintenanceHold' || a.availability === 'UnderMaintenance' || a.availability === 'OutOfService') return 'var(--color-danger)'
  if (a.health === 'Warning') return 'var(--color-warning)'
  return a.availability === 'Assigned' ? 'var(--color-info)' : 'var(--color-success)'
}
