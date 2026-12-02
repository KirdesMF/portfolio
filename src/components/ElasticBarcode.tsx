import { useEffect, useRef } from 'react'

interface BarSpec {
  x: number
  width: number
  top: number
  bottom: number
}

// Deterministic VHS-style barcode pattern (weights: 1 = thin, 2 = medium, 3 = thick)
const PATTERN: ReadonlyArray<
  [gap: number, weight: 1 | 2 | 3, guard?: boolean]
> = [
  [0, 1, true],
  [3, 1, true],
  [5, 2],
  [4, 1],
  [3, 3],
  [5, 1],
  [4, 2],
  [3, 1],
  [5, 1],
  [3, 3],
  [5, 2],
  [4, 1],
  [4, 1, true],
  [3, 1, true],
  [4, 2],
  [5, 1],
  [3, 3],
  [5, 1],
  [3, 2],
  [5, 1],
  [4, 2],
  [4, 1],
  [3, 3],
  [5, 1],
  [4, 2],
  [4, 1],
  [5, 1, true],
  [3, 1, true],
]

const WIDTH_MAP = { 1: 1.05, 2: 1.8, 3: 2.65 } as const

const BARS: Array<BarSpec> = (() => {
  const result: Array<BarSpec> = []
  let cursor = 10
  for (const [gap, weight] of PATTERN) {
    cursor += gap
    const width = WIDTH_MAP[weight]
    result.push({
      x: cursor + width / 2,
      width,
      top: 2,
      bottom: 24,
    })
    cursor += width
  }
  return result
})()

const VIEW_WIDTH = Math.ceil(BARS[BARS.length - 1].x + 12)
const VIEW_HEIGHT = 26
const ENGAGE_RADIUS = 2.2
const RELEASE_RADIUS = 8
const STIFFNESS = 520
const DAMPING = 14

interface BarState {
  offset: number
  vel: number
  bendY: number
}

function buildPath(bar: BarSpec, offset: number, bendY: number) {
  const ctrlX = bar.x + offset * 2
  return `M ${bar.x} ${bar.top} Q ${ctrlX.toFixed(2)} ${bendY.toFixed(1)} ${bar.x} ${bar.bottom}`
}

export function ElasticBarcode() {
  const svgRef = useRef<SVGSVGElement>(null)
  const pathRefs = useRef<Array<SVGPathElement | null>>([])

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const states: Array<BarState> = BARS.map((bar) => ({
      offset: 0,
      vel: 0,
      bendY: (bar.top + bar.bottom) / 2,
    }))

    let rafId = 0
    let lastNow = 0
    let pointerInside = false
    let pointerX = 0
    let pointerY = VIEW_HEIGHT / 2
    let grabbedIndex: number | null = null

    const renderBar = (i: number) => {
      const el = pathRefs.current[i]
      if (!el) return
      el.setAttribute(
        'd',
        buildPath(BARS[i], states[i].offset, states[i].bendY),
      )
    }

    const step = (now: number) => {
      rafId = 0
      const dt = lastNow
        ? Math.min(0.032, Math.max(0.001, (now - lastNow) / 1000))
        : 0.016
      lastNow = now

      const paused = document.documentElement.dataset.vhs === 'paused'
      if (paused) {
        lastNow = 0
        return
      }

      // Release currently grabbed bar if pointer left or stretched past RELEASE_RADIUS
      if (grabbedIndex !== null) {
        const grabbedBar = BARS[grabbedIndex]
        if (
          !pointerInside ||
          reducedMotion.matches ||
          Math.abs(pointerX - grabbedBar.x) > RELEASE_RADIUS
        ) {
          grabbedIndex = null
        }
      }

      // Only grab a single bar when pointer is very close to it
      if (grabbedIndex === null && pointerInside && !reducedMotion.matches) {
        let bestIdx = -1
        let bestDist = Infinity
        for (let i = 0; i < BARS.length; i++) {
          const dist = Math.abs(pointerX - BARS[i].x)
          const threshold = BARS[i].width / 2 + ENGAGE_RADIUS
          if (dist <= threshold && dist < bestDist) {
            bestDist = dist
            bestIdx = i
          }
        }
        if (bestIdx !== -1) {
          grabbedIndex = bestIdx
        }
      }

      let active = false

      for (let i = 0; i < BARS.length; i++) {
        const bar = BARS[i]
        const s = states[i]
        const midY = (bar.top + bar.bottom) / 2

        if (i === grabbedIndex) {
          s.offset = pointerX - bar.x
          s.vel = 0
          s.bendY = Math.max(bar.top + 2, Math.min(bar.bottom - 2, pointerY))
          renderBar(i)
          active = true
          continue
        }

        if (Math.abs(s.offset) > 0.03 || Math.abs(s.vel) > 0.03) {
          // Damped harmonic spring (elastic release)
          const accel = -STIFFNESS * s.offset - DAMPING * s.vel
          s.vel += accel * dt
          s.offset += s.vel * dt
          s.bendY += (midY - s.bendY) * Math.min(1, dt * 10)
          renderBar(i)
          active = true
        } else if (s.offset !== 0 || s.vel !== 0) {
          s.offset = 0
          s.vel = 0
          s.bendY = midY
          renderBar(i)
        }
      }

      if (active) {
        rafId = window.requestAnimationFrame(step)
      } else {
        lastNow = 0
      }
    }

    const wake = () => {
      if (!rafId) {
        lastNow = performance.now()
        rafId = window.requestAnimationFrame(step)
      }
    }

    const updatePointer = (e: PointerEvent) => {
      if (reducedMotion.matches) return
      const rect = svg.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      pointerX = ((e.clientX - rect.left) / rect.width) * VIEW_WIDTH
      pointerY = ((e.clientY - rect.top) / rect.height) * VIEW_HEIGHT
      pointerInside = true
      wake()
    }

    const handleLeave = () => {
      pointerInside = false
      wake()
    }

    const observer = new MutationObserver(() => {
      if (document.documentElement.dataset.vhs !== 'paused') {
        wake()
      }
    })
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-vhs'],
    })

    svg.addEventListener('pointerenter', updatePointer)
    svg.addEventListener('pointermove', updatePointer)
    svg.addEventListener('pointerleave', handleLeave)

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      observer.disconnect()
      svg.removeEventListener('pointerenter', updatePointer)
      svg.removeEventListener('pointermove', updatePointer)
      svg.removeEventListener('pointerleave', handleLeave)
    }
  }, [])

  return (
    <svg
      ref={svgRef}
      width={VIEW_WIDTH}
      height={VIEW_HEIGHT}
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="square"
      aria-hidden="true"
      className="mt-1 cursor-crosshair select-none overflow-visible text-foreground/45 transition-colors hover:text-foreground/75"
    >
      {BARS.map((bar, i) => (
        <path
          key={bar.x}
          ref={(el) => {
            pathRefs.current[i] = el
          }}
          d={buildPath(bar, 0, (bar.top + bar.bottom) / 2)}
          strokeWidth={bar.width}
        />
      ))}
    </svg>
  )
}
