import { useEffect, useRef } from 'react'

export function VhsReels({ speed = 1 }: { speed?: number }) {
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

    if (
      !reducedMotion.matches &&
      document.documentElement.dataset.vhs !== 'paused'
    ) {
      svg.setCurrentTime(0)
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
  }, [speed])

  const dur = `${(2.8 / speed).toFixed(2)}s`

  return (
    <svg
      key={speed}
      ref={svgRef}
      width="28"
      height="12"
      viewBox="0 0 28 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      aria-hidden="true"
      className="shrink-0 text-foreground/45"
    >
      {/* Tape bridge line */}
      <line x1="6" y1="10.5" x2="22" y2="10.5" strokeOpacity="0.45" />

      {/* Left reel */}
      <g>
        <circle cx="6" cy="6" r="4.5" strokeOpacity="0.75" />
        <g>
          <line x1="6" y1="2.5" x2="6" y2="9.5" strokeOpacity="0.7" />
          <line x1="2.5" y1="6" x2="9.5" y2="6" strokeOpacity="0.7" />
          <animateTransform
            attributeName="transform"
            type="rotate"
            from="0 6 6"
            to="360 6 6"
            dur={dur}
            repeatCount="indefinite"
          />
        </g>
        <circle cx="6" cy="6" r="1.2" fill="currentColor" stroke="none" />
      </g>

      {/* Right reel */}
      <g>
        <circle cx="22" cy="6" r="4.5" strokeOpacity="0.75" />
        <g>
          <line x1="22" y1="2.5" x2="22" y2="9.5" strokeOpacity="0.7" />
          <line x1="18.5" y1="6" x2="25.5" y2="6" strokeOpacity="0.7" />
          <animateTransform
            attributeName="transform"
            type="rotate"
            from="0 22 6"
            to="360 22 6"
            dur={dur}
            repeatCount="indefinite"
          />
        </g>
        <circle cx="22" cy="6" r="1.2" fill="currentColor" stroke="none" />
      </g>
    </svg>
  )
}
