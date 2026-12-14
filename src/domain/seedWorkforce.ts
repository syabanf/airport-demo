import type { SlaBreach } from './sla'
import { at } from './time'
import type { Attendance, StaffMessage, WorkforceState } from './workforce'

const present = (staffId: string, time: string): Attendance => ({ staffId, inAt: at(time) })
const message = (n: number, staffId: string, from: StaffMessage['from'], author: string, time: string, text: string, more: Partial<StaffMessage> = {}): StaffMessage => ({ id: `MSG-${n}`, staffId, from, author, text, at: at(time), read: true, ...more })
const breach = (n: number, vendorId: SlaBreach['vendorId'], day: string, service: string, minutes: number, cause: SlaBreach['cause'], reason: string): SlaBreach => ({ id: `SLA-${n}`, vendorId, day, service, minutes, cause, reason })

export const seedWorkforce = (): WorkforceState => ({
  taskEvidence: [],
  taskProblems: [],
  staffMessages: [
    message(901, 'ST-002', 'desk', 'Ground supervisor', '06:05', 'Good morning. Please check the battery of GPU 1 before the first arrival.'),
    message(902, 'ST-002', 'staff', 'Ground operator A', '06:20', 'Checked. 84 percent, cable is fine.'),
    message(903, 'ST-002', 'desk', 'Duty manager', '08:50', 'DEMO-101 is on time. Be at Stand 2 fifteen minutes before it lands.', { read: false }),
    message(904, 'ST-001', 'desk', 'Duty manager', '08:40', 'Two guests on DEMO-101 use Lounge A. Please keep the quiet corner free.', { read: false }),
    message(905, 'ST-003', 'staff', 'Ground operator B', '08:55', 'Catering trolley 2 has a flat wheel. I use trolley 1.', { read: false, voice: 6 }),
  ],
  attendance: [
    present('ST-001', '06:52'), present('ST-002', '05:54'), present('ST-003', '05:58'), present('ST-004', '06:57'), present('ST-005', '06:49'), present('ST-006', '05:45'),
    present('ST-007', '05:40'), present('ST-008', '07:55'), present('ST-009', '07:58'), present('ST-016', '05:56'), present('ST-019', '05:57'), present('ST-023', '05:50'),
    present('ST-024', '05:48'), present('ST-025', '05:55'), present('ST-027', '05:59'), present('ST-028', '05:51'),
  ],
  absences: [],
  rosterPlans: [],
  gseMoves: [],
  tagScans: [
    { id: 'TAG-901', at: at('07:35'), code: 'AST-STAIR-001', assetId: 'AST-STAIR-001', by: 'Ground operator B' },
    { id: 'TAG-902', at: at('08:05'), code: 'AST-CART-001', assetId: 'AST-CART-001', by: 'Ground operator A' },
    { id: 'TAG-903', at: at('08:25'), code: 'AST-AMBU-001', assetId: 'AST-AMBU-001', by: 'Ground operator A' },
  ],
  slaBreaches: [
    breach(901, 'VEN-001', '12 Jul', 'Ground handling', 7, 'partner', 'One operator started late'),
    breach(902, 'VEN-002', '13 Jul', 'Transfer', 12, 'flight', 'The flight landed 20 minutes early'),
    breach(903, 'VEN-001', '13 Jul', 'Catering', 9, 'access', 'Service road closed for an inspection'),
    breach(904, 'VEN-002', '14 Jul', 'Transfer', 4, 'partner', 'The driver waited at the wrong door'),
  ],
})
