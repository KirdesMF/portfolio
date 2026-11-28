import { flushSync } from 'react-dom'

export function runThemeTransition(commit: () => void) {
  const reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches

  window.dispatchEvent(new Event('vhs:burst'))
  window.dispatchEvent(new Event('vhs:theme-wave'))

  if (!reducedMotion && typeof document.startViewTransition === 'function') {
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
  } else {
    commit()
  }
}
