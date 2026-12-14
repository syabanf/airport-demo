import type { ComponentType } from 'react'
import { createBrowserRouter } from 'react-router'
import { DashboardShell } from '@/presentation/layouts/DashboardShell'
import { FlowFrame, Home } from '@/presentation/layouts/FlowFrame'
import { GuestShell, StaffShell } from '@/presentation/layouts/apps'

/** Each module folder loads as its own chunk; `name` picks the page export. */
const page =
  <M extends Record<string, unknown>>(load: () => Promise<M>, name: keyof M) =>
  async () => ({ Component: (await load())[name] as ComponentType })

const ops = () => import('@/presentation/features/operations')
const pax = () => import('@/presentation/features/passengers')
const orders = () => import('@/presentation/features/orders')
const ground = () => import('@/presentation/features/ground')
const assets = () => import('@/presentation/features/assets')
const mobility = () => import('@/presentation/features/mobility')
const finance = () => import('@/presentation/features/finance')
const workspace = () => import('@/presentation/features/workspace')
const records = () => import('@/presentation/features/records')
const guest = () => import('@/presentation/features/guest')
const staff = () => import('@/presentation/features/staff')

export const router = createBrowserRouter([
  {
    element: <FlowFrame />,
    children: [
      { index: true, element: <Home /> },
      {
        element: <DashboardShell />,
        children: [
          { path: 'overview', lazy: page(workspace, 'Overview') },
          { path: 'orders', lazy: page(orders, 'Orders') },
          { path: 'orders/:orderId', lazy: page(orders, 'OrderDetail') },
          { path: 'activity', lazy: page(workspace, 'Activity') },
          { path: 'notifications', lazy: page(workspace, 'Notifications') },
          { path: 'demo', lazy: page(workspace, 'DemoStudio') },
          { path: 'coverage', lazy: page(workspace, 'Coverage') },

          { path: 'data', lazy: page(records, 'DataSummary') },
          { path: 'data/:type', lazy: page(records, 'RecordList') },

          { path: 'operations', lazy: page(ops, 'LiveOps') },
          { path: 'location', lazy: page(ops, 'Location') },
          { path: 'operations/twin', lazy: page(ops, 'Twin') },
          { path: 'operations/incidents', lazy: page(ops, 'Incidents') },
          { path: 'operations/simulator', lazy: page(ops, 'Simulator') },

          { path: 'passengers', lazy: page(pax, 'Journeys') },
          { path: 'passengers/lounge', lazy: page(pax, 'Lounge') },
          { path: 'passengers/fbo', lazy: page(pax, 'Fbo') },
          { path: 'passengers/concierge', lazy: page(pax, 'Concierge') },
          { path: 'passengers/experience', lazy: page(pax, 'Experience') },
          { path: 'passengers/:journeyId', lazy: page(pax, 'JourneyDetail') },

          { path: 'ground', lazy: page(ground, 'Dispatch') },
          { path: 'ground/roster', lazy: page(ground, 'Roster') },
          { path: 'ground/gse', lazy: page(ground, 'Gse') },
          { path: 'ground/performance', lazy: page(ground, 'Performance') },

          { path: 'assets', lazy: page(assets, 'AssetOverview') },
          { path: 'assets/registry', lazy: page(assets, 'AssetRegistry') },
          { path: 'assets/work-orders', lazy: page(assets, 'WorkOrders') },
          { path: 'assets/predictive', lazy: page(assets, 'Predictive') },
          { path: 'assets/energy', lazy: page(assets, 'Energy') },
          { path: 'assets/environment', lazy: page(assets, 'Environment') },
          { path: 'assets/:assetId', lazy: page(assets, 'AssetDetail') },

          { path: 'mobility', lazy: page(mobility, 'Transport') },
          { path: 'mobility/parking', lazy: page(mobility, 'Parking') },
          { path: 'mobility/connections', lazy: page(mobility, 'Connections') },

          { path: 'finance', lazy: page(finance, 'Revenue') },
          { path: 'finance/billing', lazy: page(finance, 'Billing') },
          { path: 'finance/invoices', lazy: page(finance, 'Invoices') },
          { path: 'finance/tariffs', lazy: page(finance, 'Tariffs') },
          { path: 'finance/tenants', lazy: page(finance, 'Tenants') },

          { path: '*', lazy: async () => ({ Component: (await import('@/presentation/features/NotFound')).default }) },
        ],
      },
      {
        path: 'guest',
        element: <GuestShell />,
        children: [
          { index: true, lazy: page(guest, 'GuestHome') },
          { path: 'itinerary', lazy: page(guest, 'GuestItinerary') },
          { path: 'services', lazy: page(guest, 'GuestServices') },
          { path: 'concierge', lazy: page(guest, 'GuestConcierge') },
          { path: 'profile', lazy: page(guest, 'GuestProfile') },
        ],
      },
      {
        path: 'staff',
        element: <StaffShell />,
        children: [
          { index: true, lazy: page(staff, 'StaffHome') },
          { path: 'tasks/:taskId', lazy: page(staff, 'StaffTask') },
          { path: 'messages', lazy: page(staff, 'StaffMessages') },
          { path: 'sync', lazy: page(staff, 'StaffSync') },
        ],
      },
    ],
  },
])
