import { Bell, CalendarClock, ConciergeBell, House, ListChecks, MessagesSquare, RefreshCw, UserRound } from 'lucide-react'
import { MobileShell } from './MobileShell'

const GUEST_TABS = [
  { to: '/guest', label: 'Home', icon: House },
  { to: '/guest/itinerary', label: 'Journey', icon: CalendarClock },
  { to: '/guest/services', label: 'Services', icon: ConciergeBell },
  { to: '/guest/concierge', label: 'AI concierge', icon: MessagesSquare },
  { to: '/guest/profile', label: 'Profile & consent', icon: UserRound },
] as const

const STAFF_TABS = [
  { to: '/staff', label: 'My tasks', icon: ListChecks },
  { to: '/staff/messages', label: 'AOCC messages', icon: Bell },
  { to: '/staff/sync', label: 'Sync status', icon: RefreshCw },
] as const

export function GuestShell() {
  return <MobileShell title="Private experience" intro="The VIP passenger portal for Guest A on JRN-001. It shows their own journey only: no cost, staff or operations data." tabs={GUEST_TABS} roles={['guest']} />
}

export function StaffShell() {
  return <MobileShell title="Staff mobile" intro="Frontline tasks for ground staff and concierge: start, checklist, submit, and work offline when the network drops." tabs={STAFF_TABS} roles={['staff', 'concierge']} />
}
