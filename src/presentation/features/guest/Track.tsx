import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Car, KeyRound, Pause, PersonStanding, Plane, Play, type LucideIcon } from 'lucide-react'
import { crewSteps, guestPlace, trackedFor, type Tracked } from '@/domain/tracking'
import { addMin, isBefore, wita } from '@/domain/time'
import { SimTag } from '../../business/parts'
import { RoadMap, TICK } from '../../business/RoadMap'
import { useAct, useDemo, useStore } from '../../hooks/demo'
import { useParam } from '../../hooks/useParam'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Meter } from '../../ui/Meter'
import { EmptyState } from '../../ui/States'
import { Switch } from '../../ui/Switch'
import { PhoneCard, Screen } from '../phone'
import { TerminalView } from './TerminalPlan'
import { GUEST } from './useMyJourney'

const ICON: Record<Tracked['kind'], LucideIcon> = { flight: Plane, car: Car, valet: KeyRound, officer: PersonStanding }
/** Minutes before the first movement at which "Play" starts. */
const LEAD = 2

/** Moves the demo clock a minute per tick while on, with the driver and officers doing their steps. */
function usePlay(on: boolean, stop: () => void) {
  const store = useStore()
  useEffect(() => {
    if (!on) return
    const timer = setInterval(() => {
      for (const [actor, body] of crewSteps(store.get().state, GUEST)) if (!store.execAs(actor, body).ok) return stop()
      store.execAs('system', { type: 'setClock', to: addMin(store.get().state.clock, 1) })
    }, TICK)
    return () => clearInterval(timer)
  }, [on, stop, store])
}

/** Every person and vehicle on the way to this guest, on one map at a time. */
export function GuestTrack() {
  const { state } = useDemo()
  const store = useStore()
  const { act } = useAct()
  const [id, setId] = useParam('id')
  const [playing, setPlaying] = useState(false)
  const [stop] = useState(() => () => setPlaying(false))
  const items = trackedFor(state, GUEST)
  const shown = items.find((t) => t.id === id) ?? items.find((t) => t.minutes !== null && t.share < 1 && t.kind !== 'flight') ?? items[0]
  const arrived = !!shown && shown.share >= 1 && (shown.kind !== 'car' || shown.minutes === null)
  usePlay(playing && !arrived, stop)

  const me = guestPlace(state, GUEST)
  const sharing = !!state.guests.find((g) => g.id === GUEST)?.sharesPosition
  const from = shown && addMin(shown.movesAt, -LEAD)
  const jumps = !!from && isBefore(state.clock, from)
  function toggle() {
    if (!playing && jumps) store.execAs('system', { type: 'setClock', to: from })
    setPlaying(!playing)
  }
  return (
    <Screen title="Live tracking" kicker={<span className="inline-flex items-center gap-2">{wita(state.clock)} WITA <SimTag /></span>} back="/guest">
      {!shown ? (
        <EmptyState title="Nothing to follow yet" />
      ) : (
        <>
          <div role="group" aria-label="What to follow" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            {items.map((t) => {
              const Icon = ICON[t.kind]
              return (
                <button key={t.id} type="button" aria-pressed={t.id === shown.id} onClick={() => setId(t.id)} className={buttonStyles({ variant: t.id === shown.id ? 'solid' : 'card', size: 'sm', className: 'shrink-0' })}>
                  <Icon aria-hidden className="size-4" /> {t.label}
                </button>
              )
            })}
          </div>
          {shown.map === 'road' ? (
            <div data-look="Live position" className="rounded-[22px] bg-card p-3 shadow-card">
              <RoadMap key={shown.id + shown.route.length} route={shown.route} share={shown.share} kind={shown.kind} name={shown.label} label={`${shown.headline}. ${shown.detail}`} />
            </div>
          ) : (
            <PhoneCard className="p-3">
              <TerminalView label={`${shown.headline}. ${shown.detail}`} active={me.room} here={me.room} live={shown} />
            </PhoneCard>
          )}
          <PhoneCard>
            <p className="flex items-start justify-between gap-3">
              <span>
                <span className="block font-semibold" aria-live="polite">
                  {shown.headline}
                </span>
                <span className="text-sm text-muted">{shown.detail}</span>
              </span>
              {!!shown.minutes && (
                <span className="shrink-0 text-right text-[34px] leading-none font-semibold tabular">
                  {shown.minutes}
                  <span className="block text-xs font-medium text-muted">min</span>
                </span>
              )}
            </p>
            <Meter className="mt-3" label={`${shown.label} progress`} value={shown.share} tone="accent" />
            {arrived ? (
              <p className="mt-3 text-center text-sm font-medium text-success">Arrived</p>
            ) : (
              <>
                <Button variant="accent" className="mt-4 w-full" onClick={toggle}>
                  {playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
                  {playing ? 'Pause' : jumps ? `Play from ${wita(from)}` : 'Play live'}
                </Button>
                <p className="mt-2 text-center text-xs text-muted">Play moves the demo clock one minute per second.</p>
              </>
            )}
          </PhoneCard>
        </>
      )}
      <PhoneCard>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Share my position</p>
            <p className="mt-0.5 text-xs text-muted">{sharing ? `The concierge sees: ${me.text}` : 'Off. The concierge sees only your bookings.'}</p>
          </div>
          <Switch label="Share my position with the concierge" checked={sharing} onChange={(on) => act({ type: 'sharePosition', guestId: GUEST, on }, on ? 'Position shared' : 'Sharing stopped')} />
        </div>
        <Link to="/guest/map" className={buttonStyles({ variant: 'soft', size: 'sm', className: 'mt-3 w-full' })}>
          Find my way in the terminal
        </Link>
      </PhoneCard>
    </Screen>
  )
}
