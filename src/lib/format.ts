const plain = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** Integer rupiah: 14250000 → "Rp14,250,000". */
export const idr = (value: number) => `${value < 0 ? '-' : ''}Rp${whole.format(Math.abs(Math.round(value)))}`
/** Short rupiah for chart ticks: "Rp14.3M", "Rp850K". */
export function idrShort(value: number) {
  const abs = Math.abs(value)
  if (abs >= 1e9) return `Rp${plain.format(value / 1e9)}B`
  if (abs >= 1e6) return `Rp${plain.format(value / 1e6)}M`
  if (abs >= 1e3) return `Rp${plain.format(value / 1e3)}K`
  return `Rp${whole.format(value)}`
}
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })
/** Axis text: 600000000 → "600M". Small numbers stay as they are. */
export const tickText = (value: number) => compact.format(value)
export const count = (value: number) => plain.format(value)
/** "1 guest", "3 guests". */
export const guests = (n: number) => `${n} guest${n === 1 ? '' : 's'}`

/** 0.083 -> "8.3%". Pass `signed` for "+8.3%" / "-2.1%". */
export function percent(ratio: number, { signed = false, digits = 1 } = {}): string {
  const text = `${Math.abs(ratio * 100).toFixed(digits)}%`
  if (!signed) return ratio < 0 ? `-${text}` : text
  return `${ratio < 0 ? '-' : '+'}${text}`
}

/** A ratio with an empty denominator shows "No data", never 100%. */
export const ratioText = (num: number, den: number, digits = 0) => (den === 0 ? 'No data' : percent(num / den, { digits }))
