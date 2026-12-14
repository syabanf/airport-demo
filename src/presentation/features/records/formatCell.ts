import { count, idr, percent } from '@/lib/format'

/** Numbers get their unit; text passes through. */
export function formatCell(value: string | number, kind?: 'money' | 'percent' | 'status'): string {
  if (typeof value === 'string') return value
  if (kind === 'money') return idr(value)
  return kind === 'percent' ? percent(value, { digits: 0 }) : count(value)
}
