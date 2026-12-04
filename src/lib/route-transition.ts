import { Store } from '@tanstack/store'

export type TransitionPhase = 'idle' | 'entering' | 'exiting'

export interface RouteTransitionState {
  phase: TransitionPhase
  startedAt: number
}

export const EXIT_DURATION_MS = 220
export const ENTER_DURATION_MS = 620

export const routeTransitionStore = new Store<RouteTransitionState>({
  phase: 'entering',
  startedAt: typeof performance !== 'undefined' ? performance.now() : 0,
})

let exitTimerId = 0
let enterTimerId = 0
let initialDone = false

export function initInitialEnterTransition() {
  if (typeof window === 'undefined' || initialDone) return
  initialDone = true
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced || document.documentElement.dataset.vhs === 'paused') {
    routeTransitionStore.setState(() => ({ phase: 'idle', startedAt: 0 }))
    return
  }
  routeTransitionStore.setState(() => ({
    phase: 'entering',
    startedAt: performance.now(),
  }))
  window.clearTimeout(enterTimerId)
  enterTimerId = window.setTimeout(() => {
    routeTransitionStore.setState((s) =>
      s.phase === 'entering' ? { phase: 'idle', startedAt: 0 } : s,
    )
  }, ENTER_DURATION_MS)
}

export function isRouteTransitionActive() {
  const { phase } = routeTransitionStore.state
  return phase === 'entering' || phase === 'exiting'
}

export function triggerRouteTransition(navigate: () => void) {
  if (typeof window === 'undefined') {
    navigate()
    return
  }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const paused = document.documentElement.dataset.vhs === 'paused'
  if (reduced || paused) {
    navigate()
    return
  }

  window.clearTimeout(exitTimerId)
  window.clearTimeout(enterTimerId)

  routeTransitionStore.setState(() => ({
    phase: 'exiting',
    startedAt: performance.now(),
  }))

  // Quick VHS channel-switch burst on exit
  window.dispatchEvent(new CustomEvent('vhs:burst', { detail: { strength: 0.45 } }))

  exitTimerId = window.setTimeout(() => {
    navigate()
    routeTransitionStore.setState(() => ({
      phase: 'entering',
      startedAt: performance.now(),
    }))
    enterTimerId = window.setTimeout(() => {
      routeTransitionStore.setState((s) =>
        s.phase === 'entering' ? { phase: 'idle', startedAt: 0 } : s,
      )
    }, ENTER_DURATION_MS)
  }, EXIT_DURATION_MS)
}
