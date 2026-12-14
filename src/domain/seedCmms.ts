import type { AssetDoc, CmmsState, PmPlan, SparePart } from './cmms'
import { addDays, onDay } from './days'
import type { Asset, WorkOrder } from './model'
import { addMin, at } from './time'

/** The maintenance side of the fictional day: parts, plans, three months of finished jobs and asset documents. */

const part = (n: number, name: string, fits: string[], stock: number, minimum: number, price: number, bin: string, leadDays: number): SparePart => ({ id: `PRT-${n}`, name, fits, stock, minimum, price, bin, leadDays, receipts: [] })
const PARTS: readonly SparePart[] = [
  part(901, 'Air filter set', ['HVAC'], 4, 2, 850_000, 'A-01', 3),
  part(902, 'Compressor bearing kit', ['HVAC'], 2, 1, 6_400_000, 'A-02', 14),
  part(903, 'GPU cooling fan', ['GPU'], 2, 1, 2_750_000, 'B-01', 7),
  part(904, 'GPU output cable', ['GPU'], 1, 1, 4_900_000, 'B-02', 10),
  part(905, 'Loader drive belt', ['Belt loader'], 1, 1, 3_100_000, 'B-03', 7),
  part(906, 'Water hose reel', ['Service truck'], 2, 1, 1_650_000, 'B-04', 5),
  part(907, 'Pump seal kit', ['Pump'], 5, 2, 720_000, 'C-01', 5),
  part(908, 'Generator fuel filter', ['Generator'], 3, 2, 540_000, 'C-02', 5),
  part(909, 'Receipt paper, box of 10', ['Receipt printer', 'Pay station', 'Check-in kiosk'], 6, 8, 180_000, 'D-01', 2),
  part(910, 'Power supply 24 V', ['Pay station', 'Parking barrier', 'Access reader'], 3, 2, 950_000, 'D-02', 6),
  part(911, 'PV connector set', ['PV inverter', 'Solar PV'], 8, 4, 210_000, 'E-01', 4),
  part(912, 'Zinc anode', ['Corrosion', 'Seawall'], 10, 4, 460_000, 'E-02', 12),
  part(913, 'Airfield lamp', ['AFL'], 24, 12, 390_000, 'F-01', 9),
  part(914, 'UPS battery block', ['UPS'], 2, 2, 3_800_000, 'C-03', 21),
]

/** `late` lists how many days late each of the last three runs was, oldest first. */
const plan = (n: number, title: string, target: Pick<PmPlan, 'assetId' | 'deviceId'>, intervalDays: number, lastDone: string, estMin: number, checklist: string[], late: [number, number, number] = [0, 0, 0], partId?: string): PmPlan => ({
  id: `PM-${n}`,
  title,
  ...target,
  intervalDays,
  estMin,
  checklist,
  partId,
  runs: late.map((days, i) => {
    const done = addDays(lastDone, (i - 2) * intervalDays)
    return { due: addDays(done, -days), done }
  }),
})
const PLANS: readonly PmPlan[] = [
  plan(901, 'Chiller monthly service', { assetId: 'AST-HVAC-001' }, 30, '2027-06-14', 90, ['Isolate and tag the chiller', 'Clean the condenser coil', 'Check the refrigerant pressure', 'Record the compressor vibration'], [0, 0, 2], 'PRT-901'),
  plan(902, 'Generator test run under load', { assetId: 'AST-GEN-001' }, 14, '2027-07-03', 60, ['Check fuel, oil and coolant', 'Run 30 minutes at half load', 'Record the start battery voltage', 'Return to automatic']),
  plan(903, 'GPU weekly safety check', { assetId: 'AST-GPU-002' }, 7, '2027-07-08', 30, ['Inspect the output cable', 'Test the emergency stop', 'Check the cooling fan'], [0, 1, 0]),
  plan(904, 'GPU weekly safety check', { assetId: 'AST-GPU-001' }, 7, '2027-07-13', 30, ['Inspect the output cable', 'Test the emergency stop', 'Check the cooling fan']),
  plan(905, 'Belt tension and rollers', { assetId: 'AST-BELT-001' }, 14, '2027-07-06', 45, ['Isolate and tag the loader', 'Measure the belt tension', 'Grease the rollers', 'Run the belt empty'], [0, 0, 0], 'PRT-905'),
  plan(906, 'Brakes and tyres', { assetId: 'AST-TUG-001' }, 14, '2027-07-09', 45, ['Measure the brake pads', 'Check tyre pressure', 'Drive test']),
  plan(907, 'Fire pump weekly run', { assetId: 'AST-PUMP-001' }, 7, '2027-07-06', 20, ['Run the pump for 10 minutes', 'Record the discharge pressure', 'Return to automatic'], [0, 0, 1]),
  plan(908, 'Battery cell balance', { assetId: 'AST-BESS-001' }, 30, '2027-06-21', 120, ['Read the cell spread', 'Run the balancing charge', 'Read the cell spread again']),
  plan(909, 'Panel cleaning', { assetId: 'AST-PV-001' }, 28, '2027-06-27', 180, ['Rinse the panels with fresh water', 'Check the frame bolts', 'Compare string output'], [0, 3, 0], 'PRT-911'),
  plan(910, 'Coastal probe cleaning', { assetId: 'AST-COR-001' }, 14, '2027-07-04', 40, ['Clean the probe head', 'Check the cable gland', 'Compare with the hand gauge']),
  plan(911, 'ANPR lens cleaning', { deviceId: 'DEV-047' }, 14, '2027-07-12', 20, ['Clean the lens', 'Check the read rate on ten plates']),
  plan(912, 'Fire alarm loop test', { deviceId: 'DEV-030' }, 30, '2027-06-18', 60, ['Tell the control room', 'Test one detector per loop', 'Reset the panel']),
]

type Past = Pick<WorkOrder, 'labourMin' | 'downtimeMin' | 'parts' | 'failureCode' | 'rootCause'>
const past = (n: number, assetId: string, type: WorkOrder['type'], title: string, day: string, start: string, ownerId: string, done: Past): WorkOrder => {
  const createdAt = onDay(day, start)
  const closedAt = addMin(createdAt, (done.downtimeMin ?? done.labourMin ?? 60) + 20)
  return {
    id: `WO-H${String(n).padStart(2, '0')}`, assetId, type, title, ownerId, status: 'Closed', priority: type === 'Corrective' ? 'High' : 'Medium', createdAt, dueAt: addMin(createdAt, 480), closedAt, inspectionResult: 'pass', verifiedBy: 'engineer', ...done,
    evidence: [{ label: 'After the repair', at: addMin(closedAt, -10) }],
    history: [{ at: createdAt, text: 'Created' }, { at: addMin(createdAt, 10), text: 'Work started' }, { at: closedAt, text: 'Closed after a passed inspection' }],
  }
}
const PAST: readonly WorkOrder[] = [
  past(1, 'AST-GPU-001', 'Corrective', 'Cooling fan seized', '2027-05-06', '09:20', 'ST-005', { downtimeMin: 190, labourMin: 120, parts: [{ partId: 'PRT-903', qty: 1, price: 2_750_000 }], failureCode: 'WEAR', rootCause: 'Fan bearing ran dry after 900 hours near the sea' }),
  past(2, 'AST-PUMP-002', 'Corrective', 'Water leak at the shaft seal', '2027-05-14', '13:10', 'ST-020', { downtimeMin: 150, labourMin: 90, parts: [{ partId: 'PRT-907', qty: 1, price: 720_000 }], failureCode: 'LEAK', rootCause: 'Seal ring cracked' }),
  past(3, 'AST-HVAC-001', 'Corrective', 'High condenser temperature', '2027-05-21', '11:00', 'ST-019', { downtimeMin: 130, labourMin: 100, parts: [{ partId: 'PRT-901', qty: 1, price: 850_000 }], failureCode: 'DIRT', rootCause: 'Salt and dust blocked the condenser coil' }),
  past(4, 'AST-BELT-001', 'Corrective', 'Belt slips under load', '2027-06-02', '07:40', 'ST-005', { downtimeMin: 170, labourMin: 130, parts: [{ partId: 'PRT-905', qty: 1, price: 3_100_000 }], failureCode: 'WEAR', rootCause: 'Belt worn at the splice' }),
  past(5, 'AST-GEN-001', 'Preventive', 'Change fuel filter', '2027-06-05', '10:00', 'ST-019', { labourMin: 45, parts: [{ partId: 'PRT-908', qty: 1, price: 540_000 }] }),
  past(6, 'AST-COR-001', 'Condition-based', 'Replace anodes at the seawall', '2027-06-12', '08:30', 'ST-020', { labourMin: 180, parts: [{ partId: 'PRT-912', qty: 4, price: 460_000 }], failureCode: 'CORR', rootCause: 'Anodes used up in the splash zone' }),
  past(7, 'AST-EVC-001', 'Corrective', 'Charger 1 trips on start', '2027-06-18', '15:30', 'ST-020', { downtimeMin: 95, labourMin: 60, failureCode: 'ELEC', rootCause: 'Loose neutral in the junction box' }),
  past(8, 'AST-UPS-001', 'Corrective', 'Battery block fails the test', '2027-06-24', '09:00', 'ST-019', { downtimeMin: 120, labourMin: 75, parts: [{ partId: 'PRT-914', qty: 1, price: 3_800_000 }], failureCode: 'ELEC', rootCause: 'One block lost capacity' }),
  past(9, 'AST-PV-001', 'Preventive', 'Replace three connectors', '2027-06-27', '08:00', 'ST-019', { labourMin: 70, parts: [{ partId: 'PRT-911', qty: 3, price: 210_000 }] }),
  past(10, 'AST-TUG-001', 'Corrective', 'Brake pedal goes soft', '2027-07-04', '06:50', 'ST-005', { downtimeMin: 110, labourMin: 80, failureCode: 'LEAK', rootCause: 'Brake line fitting was loose' }),
  past(11, 'AST-HVAC-002', 'Corrective', 'Lounge fan makes noise', '2027-07-08', '16:00', 'ST-020', { downtimeMin: 85, labourMin: 60, parts: [{ partId: 'PRT-901', qty: 1, price: 850_000 }], failureCode: 'DIRT', rootCause: 'Clogged filter pushed the fan off balance' }),
  past(12, 'AST-GPU-002', 'Preventive', 'Replace the output cable', '2027-07-10', '10:30', 'ST-005', { labourMin: 50, parts: [{ partId: 'PRT-904', qty: 1, price: 4_900_000 }] }),
]

export const seedCmmsRecords = (): Omit<CmmsState, 'bmsZones' | 'bess'> => ({
  requests: [
    { id: 'MR-901', title: 'Printer paper runs out', detail: 'The receipt printer at the Lounge A bar shows a low-paper warning.', priority: 'Low', module: 'M3', location: 'Lounge A bar', deviceId: 'DEV-016', raisedBy: 'concierge', raisedAt: at('08:15'), status: 'New' },
    { id: 'MR-902', title: 'Pay station does not start', detail: 'Pay station 2 went dark after a restart. Guests pay at station 1 for now.', priority: 'High', module: 'M7', location: 'Car park P3', deviceId: 'DEV-052', raisedBy: 'dispatcher', raisedAt: at('08:24'), status: 'New' },
    { id: 'MR-903', title: 'Stairs lamp flickers', detail: 'The step light on the left side goes off when the stairs move.', priority: 'Medium', module: 'M5', location: 'GSE yard', assetId: 'AST-STAIR-001', raisedBy: 'supervisor', raisedAt: at('08:41'), status: 'New' },
  ],
  spareParts: structuredClone(PARTS) as SparePart[],
  pmPlans: structuredClone(PLANS) as PmPlan[],
  pastJobs: structuredClone(PAST) as WorkOrder[],
  assetDocs: [],
  rejectedAdvice: [],
})

const CERTIFICATE: Record<Asset['category'], string> = { GSE: 'Equipment safety certificate', Facility: 'Electrical safety certificate', Energy: 'Grid connection certificate', Structure: 'Structural certificate' }
const CERTIFICATE_ENDS: Record<string, string> = { 'AST-AMBU-001': '2027-07-28', 'AST-WATER-001': '2027-07-10', 'AST-TUG-001': '2027-08-06' }
/** The papers every asset is handed over with. */
export function handoverDocs(a: Asset): AssetDoc[] {
  const base = { assetId: a.id, issuedOn: a.commissioned }
  const key = a.id.slice(4)
  return [
    { ...base, id: `DOC-${key}-M`, kind: 'Manual', title: `${a.type} maintenance manual`, version: '1.2', note: `Service intervals, fault codes and spare parts for the ${a.type} model.` },
    { ...base, id: `DOC-${key}-C`, kind: 'Certificate', title: CERTIFICATE[a.category], version: '1.0', expiresOn: CERTIFICATE_ENDS[a.id] ?? addDays(a.commissioned, 365), note: 'Tested at handover. All safety functions passed.' },
    { ...base, id: `DOC-${key}-D`, kind: 'Drawing', title: 'General arrangement drawing', version: 'B', note: `Position, isolation point and service access of ${a.name}.` },
  ]
}
