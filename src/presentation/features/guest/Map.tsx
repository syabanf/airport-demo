import { Link } from 'react-router'
import { ROOMS, walk, walkMinutes, type RoomId } from '@/domain/terminal'
import { guestPlace } from '@/domain/tracking'
import { useDemo } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { buttonStyles } from '../../ui/buttonStyles'
import { PhoneCard, Screen } from '../phone'
import { TerminalView } from './TerminalPlan'
import { GUEST } from './useMyJourney'

/** What to do at the end of the walk. */
const ARRIVE: Partial<Record<RoomId, string>> = {
  'lounge-a': 'Show your pass at the door of Lounge A',
  'lounge-b': 'Show your pass at the door of Lounge B',
  help: 'The officer at the desk answers questions',
  curb: 'Your driver waits at the curb with your name',
  stand: 'Board at Stand 2',
}
const CHOICES = Object.keys(ARRIVE) as RoomId[]

export function GuestMap() {
  const { state } = useDemo()
  const [param, setPlace] = useParam('to')
  const here = guestPlace(state, GUEST)
  const from = here.room ?? 'stand'
  const choices = CHOICES.filter((id) => id !== from)
  const to = choices.find((id) => id === param) ?? choices[0]!
  const minutes = walkMinutes(from, to)
  return (
    <Screen title="Find your way" kicker="Demo terminal plan" back="/guest">
      <div role="group" aria-label="Where do you want to go" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
        {choices.map((id) => (
          <button key={id} type="button" aria-pressed={id === to} onClick={() => setPlace(id)} className={buttonStyles({ variant: id === to ? 'solid' : 'card', size: 'sm', className: 'shrink-0' })}>
            {ROOMS[id].name}
          </button>
        ))}
      </div>
      <PhoneCard className="p-3">
        <TerminalView label={`Walk from ${ROOMS[from].name} to ${ROOMS[to].name}, ${minutes} minutes`} active={to} here={from} route={walk(from, to)} />
      </PhoneCard>
      <PhoneCard>
        <p className="flex items-baseline justify-between font-semibold">
          To {ROOMS[to].name} <span className="text-sm text-muted">{minutes} min walk</span>
        </p>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm">
          <li>{here.room ? `You are here: ${here.text}` : `Start at ${ROOMS[from].name} after landing`}</li>
          <li>Follow the hall between the lounges</li>
          <li>{ARRIVE[to]}</li>
        </ol>
      </PhoneCard>
      <Link to="/guest/requests" className={buttonStyles({ variant: 'solid', className: 'w-full' })}>
        Ask for a buggy or wheelchair
      </Link>
    </Screen>
  )
}
