import { toCsv } from '@/lib/csv'

/** Saves rows as a CSV file on the viewer's device. The first row is the header. */
export function downloadCsv(name: string, rows: ReadonlyArray<ReadonlyArray<string | number>>) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }))
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  URL.revokeObjectURL(url)
}
