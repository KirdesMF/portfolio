import { flushSync } from 'react-dom'

let transitionInFlight = false
let safetyTimer = 0

export function runThemeTransition(commit: () => void) {
  const reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches

  window.dispatchEvent(new Event('vhs:burst'))
  window.dispatchEvent(new Event('vhs:theme-wave'))

  // Never overlap View Transitions on a page with an active WebGPU canvas:
  // rapid overlapping startViewTransition() calls can crash Chromium's compositor (Error code 5).
  if (
    transitionInFlight ||
    reducedMotion ||
    typeof document.startViewTransition !== 'function'
  ) {
    commit()
    return
  }

  transitionInFlight = true
  window.clearTimeout(safetyTimer)
  safetyTimer = window.setTimeout(() => {
    transitionInFlight = false
  }, 800)

  const cx = window.innerWidth / 2
  const cy = window.innerHeight / 2
  const endRadius = Math.hypot(cx, cy)

  const transition = document.startViewTransition(() => {
    flushSync(() => {
      commit()
    })
  })

  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            'circle(0px at 50% 50%)',
            `circle(${endRadius}px at 50% 50%)`,
          ],
        },
        {
          duration: 620,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      )
    })
    .catch(() => {})

  void transition.finished
    .catch(() => {})
    .finally(() => {
      window.clearTimeout(safetyTimer)
      transitionInFlight = false
    })
}
