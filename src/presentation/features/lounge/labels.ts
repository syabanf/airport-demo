import type { Reservation } from '@/domain/model'

export const PAYMENT_LABEL: Record<Reservation['payment'], string> = { Order: 'On the order', Unpaid: 'Unpaid', Paid: 'Paid', Account: 'On account' }
export const SOURCE_LABEL: Record<Reservation['source'], string> = { order: 'Service order', app: 'Guest app', desk: 'Desk', 'walk-in': 'Walk-in' }
