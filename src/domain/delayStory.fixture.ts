import { ALL_CODES } from './catalogue'
import { ARRIVAL, closeIncident, type Step } from './scenario'
import { at } from './time'

/**
 * Test story: the delay hits after booking and planning, so shifted tasks and pickup wait for their owners.
 * The guided flow delays the jet before booking and never reaches those approvals. Index 0 is the baseline.
 */
export const DELAY_STORY: readonly (readonly Step[])[] = [
  [],
  [
    ['concierge', { type: 'quoteOrder', journeyId: 'JRN-001', codes: [...ALL_CODES] }],
    ['concierge', { type: 'confirmOrder', orderId: 'ORD-001', quoteVersion: 1 }],
  ],
  [
    ['supervisor', { type: 'generatePlan' }],
    ['supervisor', { type: 'approveProposal', proposalId: 'PRP-001' }],
    ['dispatcher', { type: 'confirmTrip', tripId: 'TRP-001' }],
  ],
  [
    ['system', { type: 'setClock', to: at('09:05') }],
    ['system', { type: 'updateFlightMock', flightId: 'FLT-001', newEta: at('10:30'), sourceVersion: 2 }],
    ['duty', { type: 'acknowledgeAlert', alertId: 'ALR-001' }],
    ['duty', { type: 'createIncident', alertId: 'ALR-001', playbookId: 'PB-ETA' }],
    ['duty', { type: 'approveCoordination', incidentId: 'INC-ETA-001' }],
  ],
  [
    ['system', { type: 'setClock', to: at('09:10') }],
    ['supervisor', { type: 'approveProposal', proposalId: 'PRP-002' }],
    ['dispatcher', { type: 'approveProposal', proposalId: 'PRP-003' }],
    ...closeIncident('INC-ETA-001'),
  ],
  [
    ['system', { type: 'raiseConditionMock', assetId: 'AST-GPU-001' }],
    ['engineer', { type: 'approveHold', assetId: 'AST-GPU-001', reason: 'Temperature and vibration above demo threshold' }],
  ],
  [
    ['system', { type: 'setClock', to: at('09:20') }],
    ['supervisor', { type: 'assignBackup', taskId: 'TSK-001', assetId: 'AST-GPU-002' }],
    ...closeIncident('INC-ASSET-001'),
    ...ARRIVAL,
  ],
  [
    ['system', { type: 'setClock', to: at('11:25') }],
    ['financeMaker', { type: 'generateDraft', accountId: 'ACC-001', lineIds: ['LINE-001', 'LINE-002', 'LINE-003', 'LINE-004', 'LINE-005'] }],
    ['financeMaker', { type: 'requestApproval', invoiceId: 'INV-001' }],
    ['financeChecker', { type: 'issueInvoice', invoiceId: 'INV-001' }],
    ['financeMaker', { type: 'recordPayment', invoiceId: 'INV-001', reference: 'PAY-REF-DEMO-001', amount: 14_250_000 }],
    ['financeMaker', { type: 'postErp', invoiceId: 'INV-001' }],
  ],
]
