import {
  Bird,
  CalendarCheck,
  CalendarClock,
  Cctv,
  CloudSun,
  ConciergeBell,
  Fence,
  IdCard,
  Inbox,
  Package,
  PlaneTakeoff,
  QrCode,
  Radio,
  ScanLine,
  ShieldAlert,
  Siren,
  SquareParking,
  Timer,
  UtensilsCrossed,
  Activity,
  BadgePercent,
  Bell,
  Boxes,
  Building2,
  Car,
  CircleParking,
  ClipboardCheck,
  ClipboardList,
  Cpu,
  Database,
  FileText,
  Gauge,
  Leaf,
  MapPin,
  LayoutDashboard,
  List,
  ListChecks,
  MessagesSquare,
  Plane,
  PlayCircle,
  Radar,
  ReceiptText,
  Route,
  Smile,
  Smartphone,
  Sofa,
  Store,
  TableProperties,
  TriangleAlert,
  Truck,
  UserRound,
  Users,
  Wallet,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** SRS requirements this screen represents, shown small as metadata. */
  fr?: string
}
export interface NavSection {
  label: string
  code?: string
  items: readonly NavItem[]
}

/** Blueprint §2.2. Domain names first, module codes as small metadata. */
export const NAV: readonly NavSection[] = [
  {
    label: 'Workspace',
    items: [
      { to: '/overview', label: 'Overview', icon: LayoutDashboard },
      { to: '/data', label: 'Data & summary', icon: Database },
      { to: '/orders', label: 'Service orders', icon: ClipboardList },
      { to: '/devices', label: 'Device monitoring', icon: Radio },
      { to: '/activity', label: 'Activity & audit', icon: Activity },
      { to: '/notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    label: 'Operations Center',
    code: 'M1',
    items: [
      { to: '/operations', label: 'Live operations', icon: Radar, fr: 'FR-M1-01' },
      { to: '/operations/twin', label: 'Digital twin', icon: Boxes, fr: 'FR-M1-02' },
      { to: '/location', label: 'Site location', icon: MapPin },
      { to: '/data/flights', label: 'Flight list', icon: List },
      { to: '/operations/incidents', label: 'Alerts & incidents', icon: TriangleAlert, fr: 'FR-M1-03 · 05' },
      { to: '/operations/simulator', label: 'Scenario simulator', icon: Gauge, fr: 'FR-M1-04' },
    ],
  },
  {
    label: 'Flight Ops & Airside',
    code: 'M2',
    items: [
      { to: '/airside', label: 'Flight schedule', icon: PlaneTakeoff, fr: 'FR-M2-01' },
      { to: '/airside/slots', label: 'Slots & permits', icon: CalendarCheck, fr: 'FR-M2-02' },
      { to: '/airside/stands', label: 'Stand allocation', icon: SquareParking, fr: 'FR-M2-03' },
      { to: '/airside/acdm', label: 'A-CDM & turnaround', icon: Timer, fr: 'FR-M2-04 · 05' },
      { to: '/airside/safety', label: 'Runway, FOD & wildlife', icon: Bird, fr: 'FR-M2-06 · 07' },
      { to: '/airside/weather', label: 'Aviation weather', icon: CloudSun, fr: 'FR-M2-08' },
    ],
  },
  {
    label: 'Passenger & FBO',
    code: 'M3',
    items: [
      { to: '/passengers', label: 'Passenger journeys', icon: Plane, fr: 'FR-M3-01 · 02' },
      { to: '/data/guests', label: 'Guest list', icon: List },
      { to: '/passengers/requests', label: 'Guest requests', icon: ConciergeBell, fr: 'FR-M3-03' },
      { to: '/passengers/lounge', label: 'Lounge & VIP', icon: Sofa, fr: 'FR-M3-04' },
      { to: '/passengers/lounge/bookings', label: 'Lounge bookings', icon: CalendarCheck, fr: 'FR-M3-04' },
      { to: '/passengers/lounge/check-in', label: 'Lounge check-in', icon: QrCode, fr: 'FR-M3-04' },
      { to: '/passengers/lounge/pos', label: 'Lounge POS', icon: UtensilsCrossed, fr: 'FR-M3-04' },
      { to: '/passengers/fbo', label: 'FBO service orders', icon: ClipboardCheck, fr: 'FR-M3-05' },
      { to: '/passengers/concierge', label: 'AI concierge', icon: MessagesSquare, fr: 'FR-M3-03' },
      { to: '/passengers/experience', label: 'Experience analytics', icon: Smile, fr: 'FR-M3-06 · 07' },
    ],
  },
  {
    label: 'Security & Safety',
    code: 'M4',
    items: [
      { to: '/security', label: 'Video surveillance', icon: Cctv, fr: 'FR-M4-01' },
      { to: '/security/perimeter', label: 'Perimeter', icon: Fence, fr: 'FR-M4-02' },
      { to: '/security/access', label: 'Access control', icon: IdCard, fr: 'FR-M4-03' },
      { to: '/security/screening', label: 'Screening lanes', icon: ScanLine, fr: 'FR-M4-04' },
      { to: '/security/emergency', label: 'Emergency response', icon: Siren, fr: 'FR-M4-05' },
      { to: '/security/sms', label: 'Safety reports', icon: ShieldAlert, fr: 'FR-M4-06' },
    ],
  },
  {
    label: 'Ground Operations',
    code: 'M5',
    items: [
      { to: '/ground', label: 'Dispatch board', icon: ListChecks, fr: 'FR-M5-03' },
      { to: '/ground/roster', label: 'Workforce & roster', icon: Users, fr: 'FR-M5-01' },
      { to: '/data/staff', label: 'Staff list', icon: List },
      { to: '/ground/gse', label: 'Equipment fleet', icon: Truck, fr: 'FR-M5-02' },
      { to: '/ground/performance', label: 'SLA & vendors', icon: Gauge, fr: 'FR-M5-04' },
    ],
  },
  {
    label: 'Asset & Energy',
    code: 'M6',
    items: [
      { to: '/assets', label: 'Asset overview', icon: Building2, fr: 'FR-M6-01' },
      { to: '/assets/registry', label: 'Asset registry', icon: TableProperties, fr: 'FR-M6-01' },
      { to: '/data/assets', label: 'Asset list', icon: List },
      { to: '/assets/work-orders', label: 'Work orders', icon: Wrench, fr: 'FR-M6-01' },
      { to: '/assets/requests', label: 'Maintenance requests', icon: Inbox, fr: 'FR-M6-01' },
      { to: '/assets/pm', label: 'Preventive plans', icon: CalendarClock, fr: 'FR-M6-01' },
      { to: '/assets/parts', label: 'Spare parts', icon: Package, fr: 'FR-M6-01' },
      { to: '/data/workOrders', label: 'Work order list', icon: List },
      { to: '/assets/predictive', label: 'Predictive maintenance', icon: Cpu, fr: 'FR-M6-02' },
      { to: '/assets/energy', label: 'Energy & BMS', icon: Zap, fr: 'FR-M6-03' },
      { to: '/assets/environment', label: 'Coastal & renewable', icon: Leaf, fr: 'FR-M6-04 · 05' },
    ],
  },
  {
    label: 'Mobility',
    code: 'M7',
    items: [
      { to: '/mobility', label: 'Transport dispatch', icon: Car, fr: 'FR-M7-02' },
      { to: '/data/trips', label: 'Trip list', icon: List },
      { to: '/data/vehicles', label: 'Vehicle list', icon: List },
      { to: '/mobility/parking', label: 'Parking & valet', icon: CircleParking, fr: 'FR-M7-01' },
      { to: '/data/parking', label: 'Parking bookings', icon: List },
      { to: '/mobility/connections', label: 'Intermodal & traffic', icon: Route, fr: 'FR-M7-03 · 04' },
    ],
  },
  {
    label: 'Commercial & Finance',
    code: 'M8',
    items: [
      { to: '/finance', label: 'Revenue overview', icon: Wallet, fr: 'FR-M8-03' },
      { to: '/data/customers', label: 'Customer list', icon: List },
      { to: '/finance/billing', label: 'Billing & assurance', icon: ReceiptText, fr: 'FR-M8-01' },
      { to: '/finance/invoices', label: 'Invoices & payments', icon: FileText, fr: 'FR-M8-04' },
      { to: '/finance/tariffs', label: 'Tariff & contract', icon: BadgePercent, fr: 'FR-M8-03' },
      { to: '/finance/tenants', label: 'Tenant & concession', icon: Store, fr: 'FR-M8-02' },
      { to: '/data/tenants', label: 'Tenant list', icon: List },
    ],
  },
  {
    label: 'Demo',
    items: [
      { to: '/demo', label: 'Demo Studio', icon: PlayCircle },
      { to: '/coverage', label: 'FR coverage', icon: ListChecks },
      { to: '/guest', label: 'Passenger portal', icon: Smartphone, fr: 'FR-M3-01' },
      { to: '/staff', label: 'Staff mobile', icon: UserRound, fr: 'FR-M5-03' },
    ],
  },
]

const ALL = NAV.flatMap((s) => s.items.map((item) => ({ section: s, item })))

/** Section, page and whether the path is a record below the page, for the breadcrumb and the h1. */
export function locate(pathname: string) {
  const exact = ALL.find(({ item }) => item.to === pathname)
  if (exact) return { section: exact.section, page: exact.item, detail: false }
  const parent = ALL.filter(({ item }) => pathname.startsWith(`${item.to}/`)).sort((a, b) => b.item.to.length - a.item.to.length)[0]
  return parent ? { section: parent.section, page: parent.item, detail: true } : null
}
