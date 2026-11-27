import { useEffect, useRef } from 'react'

export function RadarReticle() {
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    const syncPause = () => {
      const shouldPause =
        reducedMotion.matches ||
        document.documentElement.dataset.vhs === 'paused'
      if (shouldPause) {
        svg.pauseAnimations()
      } else {
        svg.unpauseAnimations()
      }
    }

    syncPause()

    const observer = new MutationObserver(syncPause)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-vhs'],
    })
    reducedMotion.addEventListener('change', syncPause)

    return () => {
      observer.disconnect()
      reducedMotion.removeEventListener('change', syncPause)
    }
  }, [])

  return (
    <svg
      ref={svgRef}
      width="16"
      height="16"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      aria-hidden="true"
      className="shrink-0 text-foreground/45"
    >
      <circle cx="9" cy="9" r="7" strokeOpacity="0.45" />
      <circle cx="9" cy="9" r="3.2" strokeOpacity="0.25" />
      <line x1="9" y1="1" x2="9" y2="3" strokeOpacity="0.6" />
      <line x1="9" y1="15" x2="9" y2="17" strokeOpacity="0.6" />
      <line x1="1" y1="9" x2="3" y2="9" strokeOpacity="0.6" />
      <line x1="15" y1="9" x2="17" y2="9" strokeOpacity="0.6" />
      <line x1="9" y1="9" x2="9" y2="2.5" strokeOpacity="0.9">
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 9 9"
          to="360 9 9"
          dur="4.5s"
          repeatCount="indefinite"
        />
      </line>
      <circle cx="9" cy="9" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}
