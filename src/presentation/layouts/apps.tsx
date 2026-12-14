import { Bell, CalendarClock, Car, ConciergeBell, HandHelping, House, ListChecks, LocateFixed, MapPin, MessagesSquare, QrCode, ReceiptText, RefreshCw, Sofa, UserRound } from 'lucide-react'
import { MobileShell } from './MobileShell'

const GUEST_TABS = [
  { to: '/guest', label: 'Home', icon: House },
  { to: '/guest/lounge', label: 'Lounge', icon: Sofa },
  { to: '/guest/requests', label: 'Ask for help', icon: HandHelping },
  { to: '/guest/concierge', label: 'AI concierge', icon: MessagesSquare },
  { to: '/guest/profile', label: 'Profile & consent', icon: UserRound },
] as const
const GUEST_MORE = [
  { to: '/guest/track', label: 'Live tracking', icon: LocateFixed },
  { to: '/guest/itinerary', label: 'Journey', icon: CalendarClock },
  { to: '/guest/services', label: 'Services', icon: ConciergeBell },
  { to: '/guest/ride', label: 'Car & valet', icon: Car },
  { to: '/guest/bills', label: 'Bills', icon: ReceiptText },
  { to: '/guest/map', label: 'Map', icon: MapPin },
  { to: '/guest/inbox', label: 'Inbox', icon: Bell },
] as const

const STAFF_TABS = [
  { to: '/staff', label: 'Today', icon: ListChecks },
  { to: '/staff/requests', label: 'Requests', icon: ConciergeBell },
  { to: '/staff/scan', label: 'Scan', icon: QrCode },
  { to: '/staff/messages', label: 'Messages', icon: MessagesSquare },
  { to: '/staff/sync', label: 'Sync', icon: RefreshCw },
] as const

export function GuestShell() {
  return <MobileShell title="Private experience" intro="The VIP passenger portal for Guest A on JRN-001. It shows their own journey only: no cost, staff or operations data." tabs={GUEST_TABS} more={GUEST_MORE} roles={['guest']} />
}

export function StaffShell() {
  return <MobileShell title="Staff mobile" intro="Frontline tasks for ground staff and concierge: start, checklist, submit, and work offline when the network drops." tabs={STAFF_TABS} roles={['staff', 'concierge']} />
}
