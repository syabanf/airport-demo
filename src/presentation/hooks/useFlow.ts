import { useNavigate } from 'react-router'
import type { Flow } from '@/domain/model'
import { nextStop, previousStop, targetAt } from '@/domain/scenario'
import { useDemo, useStore } from './demo'
import { usePreference } from './usePreference'

/** Whether the guided flow panel is open. The console is the default. */
export const useGuided = () => usePreference('bea-guided', false)

/** The guided flow: one main button moves it, and every move opens the matching page. `guided` hides the full console. */
export function useFlow() {
  const { flow } = useDemo().state
  const store = useStore()
  const navigate = useNavigate()
  const [guided, setGuided] = useGuided()

  function goTo(stop: Flow | undefined) {
    store.goTo(stop)
    navigate(targetAt(stop).screen)
  }
  return {
    flow,
    guided,
    target: targetAt(flow),
    goTo,
    next: () => goTo(nextStop(flow)),
    back: () => flow && goTo(previousStop(flow)),
    enter: () => {
      setGuided(true)
      goTo(flow)
    },
    leave: () => setGuided(false),
  }
}
