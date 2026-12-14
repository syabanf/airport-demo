import type { AdSpace, Lease, OpenItem } from './commerce'
import type { CategoryId } from './commerceRules'
import { addMin, at } from './time'

const daysAgo = (n: number) => addMin(at('09:00'), -n * 1440)

const lease = (tenant: number, unit: string, areaM2: number, from: string, to: string, rent: number): Lease => ({ tenantId: `TEN-00${tenant}`, unit, areaM2, from, to, rent })
export const LEASES: readonly Lease[] = [
  lease(1, 'T-01', 42, '2026-09-01', '2028-08-31', 18_000_000),
  lease(2, 'T-02', 65, '2026-09-01', '2028-08-31', 24_500_000),
  lease(3, 'T-05', 28, '2026-08-01', '2027-07-31', 11_200_000),
  lease(4, 'L-03', 54, '2026-10-01', '2027-09-30', 21_000_000),
  lease(5, 'A-01', 16, '2027-01-01', '2027-12-31', 9_600_000),
  lease(6, 'A-02', 12, '2027-01-01', '2028-12-31', 8_400_000),
  lease(7, 'T-07', 18, '2026-12-01', '2027-11-30', 7_900_000),
  lease(8, 'T-08', 36, '2026-11-01', '2028-10-31', 15_300_000),
]

export const AD_SPACES: readonly AdSpace[] = [
  { id: 'ADV-01', place: 'Arrival curb lightbox', size: '3 × 2 m', monthly: 12_500_000, tenantId: 'TEN-005', until: '2027-10-31' },
  { id: 'ADV-02', place: 'Terminal entrance screen', size: '1.9 × 1.1 m', monthly: 18_000_000 },
  { id: 'ADV-03', place: 'Lounge corridor panel', size: '1.2 × 1.8 m', monthly: 9_000_000, tenantId: 'TEN-004', until: '2027-08-15' },
  { id: 'ADV-04', place: 'Car park gate banner', size: '4 × 1 m', monthly: 6_500_000 },
]

/** Receivables from before today. They age in the same table as the day's invoices. */
export const OPEN_ITEMS: readonly OpenItem[] = [
  { id: 'OPN-901', accountId: 'ACC-004', label: 'Landing and parking, June 2027', issuedAt: daysAgo(10), amount: 18_400_000 },
  { id: 'OPN-902', accountId: 'ACC-007', label: 'Premium services, June 2027', issuedAt: daysAgo(32), amount: 41_250_000 },
  { id: 'OPN-903', accountId: 'ACC-009', label: 'Event transfer service, May 2027', issuedAt: daysAgo(58), amount: 9_800_000 },
  { id: 'OPN-904', accountId: 'ACC-005', label: 'Helipad use, April 2027', issuedAt: daysAgo(84), amount: 5_700_000 },
]

/** Closed periods for the reports. Fictional totals per category, tax left out. */
export const PAST: Record<'jul' | 'jun', Record<CategoryId, number>> = {
  jul: { aircraft: 61_800_000, passenger: 14_250_000, fuel: 4_320_000, services: 171_000_000, lounge: 38_400_000, parking: 9_240_000, transport: 22_600_000, tenants: 96_500_000, advertising: 21_500_000 },
  jun: { aircraft: 118_900_000, passenger: 27_600_000, fuel: 8_450_000, services: 342_000_000, lounge: 74_900_000, parking: 18_350_000, transport: 43_100_000, tenants: 181_200_000, advertising: 39_500_000 },
}
