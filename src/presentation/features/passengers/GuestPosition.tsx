import { MapPin } from 'lucide-react'
import type { Guest } from '@/domain/model'
import { guestPlace } from '@/domain/tracking'
import { useDemo } from '../../hooks/demo'

/** Where the guest is, for guests who share their position in the app. */
export function GuestPosition({ guest }: { guest: Guest }) {
  const { state } = useDemo()
  return (
    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
      <MapPin aria-hidden className="size-3.5 shrink-0" />
      {guest.sharesPosition ? `Position: ${guestPlace(state, guest.id).text}` : 'Position not shared'}
    </p>
  )
}
