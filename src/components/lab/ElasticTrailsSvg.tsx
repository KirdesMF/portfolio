import { useEffect, useMemo, useRef, useState } from 'react'
import { isLabCaptureActive, notifyLabCanvasFrame } from '../../lib/lab-capture'
import { vhsAudio } from '../../lib/vhs-audio'

type TrailMode = 'anchor' | 'echo' | 'pluck'

interface ModeSpec {
  id: TrailMode
  label: string
  stiffness: number
  damping: number
  releaseScale: number
  echoLag: number
}

const MODES: ReadonlyArray<ModeSpec> = [
  {
    id: 'anchor',
    label: 'ANCHOR',
    stiffness: 420,
    damping: 12,
    releaseScale: 0.88,
    echoLag: 0,
  },
  {
    id: 'echo',
    label: 'ECHO',
    stiffness: 360,
    damping: 11,
    releaseScale: 0.92,
    echoLag: 5.5,
  },
  {
    id: 'pluck',
    label: 'PLUCK',
    stiffness: 540,
    damping: 7.5,
    releaseScale: 0.96,
    echoLag: 0,
  },
]

const BAR_COUNTS = [6, 12, 18] as const

const VIEW_W = 480
const VIEW_H = 300
const BAR_TOP = 54
const BAR_BOTTOM = VIEW_H - 54

interface BarSpec {
  x: number
  width: number
  top: number
  bottom: number
}

interface BarState {
  offset: number
  vel: number
  lagOffset: number
  bendY: number
}

function createBars(count: number): Array<BarSpec> {
  const span = count === 6 ? 156 : count === 12 ? 248 : 304
  const width = count === 6 ? 5.6 : count === 12 ? 4.2 : 3.2
  const startX = (VIEW_W - span) / 2
  const step = count > 1 ? span / (count - 1) : 0
  return Array.from({ length: count }, (_, i) => ({
    x: startX + i * step,
    width,
    top: BAR_TOP,
    bottom: BAR_BOTTOM,
  }))
}

/**
 * Builds a closed, filled SVG rect path with rounded caps where only the
 * pulled side bows out as a quadratic Bezier while the opposite side stays
 * anchored straight (or follows with lag in ECHO mode), creating a solid
 * stretched trail.
 */
function buildFilledRectPath(
  bar: BarSpec,
  offset: number,
  lagOffset: number,
  bendY: number,
) {
  const r = bar.width * 0.5
  const xL = bar.x - r
  const xR = bar.x + r
  const top = bar.top + r
  const bottom = bar.bottom - r

  const rightOffset = offset >= 0 ? offset : lagOffset
  const leftOffset = offset <= 0 ? offset : lagOffset

  const rightCtrlX = xR + rightOffset * 2
  const leftCtrlX = xL + leftOffset * 2

  return [
    `M ${xL.toFixed(2)} ${top.toFixed(2)}`,
    `A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${xR.toFixed(2)} ${top.toFixed(2)}`,
    `Q ${rightCtrlX.toFixed(2)} ${bendY.toFixed(1)} ${xR.toFixed(2)} ${bottom.toFixed(2)}`,
    `A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${xL.toFixed(2)} ${bottom.toFixed(2)}`,
    `Q ${leftCtrlX.toFixed(2)} ${bendY.toFixed(1)} ${xL.toFixed(2)} ${top.toFixed(2)}`,
    'Z',
  ].join(' ')
}

export function ElasticTrailsSvg() {
  const svgRef = useRef<SVGSVGElement>(null)
  const pathRefs = useRef<Array<SVGPathElement | null>>([])
  const [modeIdx, setModeIdx] = useState(0)
  const [barCount, setBarCount] = useState<(typeof BAR_COUNTS)[number]>(6)

  const bars = useMemo(() => createBars(barCount), [barCount])
  const strumRef = useRef<(() => void) | null>(null)
  const modeRef = useRef<ModeSpec>(MODES[0])

  const selectMode = (idx: number) => {
    const m = MODES[idx]
    if (!m) return
    setModeIdx(idx)
    modeRef.current = m
    vhsAudio.playClick(940 + idx * 65)
  }

  const cycleBarCount = (count: (typeof BAR_COUNTS)[number]) => {
    setBarCount(count)
    vhsAudio.playClick(860 + count * 12)
  }

  const triggerStrum = () => {
    strumRef.current?.()
  }

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const spacing = bars.length > 1 ? bars[1].x - bars[0].x : 32
    const maxStretch = Math.max(4, spacing - (bars[0]?.width ?? 5))
    const engageRadius = Math.max(8, spacing * 0.4)
    const midY = (BAR_TOP + BAR_BOTTOM) / 2

    const states: Array<BarState> = bars.map(() => ({
      offset: 0,
      vel: 0,
      lagOffset: 0,
      bendY: midY,
    }))

    let rafId = 0
    let lastNow = 0
    let pointerInside = false
    let pointerX = VIEW_W / 2
    let pointerY = midY
    let grabbedIndex: number | null = null
    let strumActive = false
    let strumT = 0
    let strumDir = 1
    let strumNextBar = 0

    // Optional offscreen canvas mirrored ONLY while DEV recorder is actively capturing
    let captureCanvas: HTMLCanvasElement | null = null
    let captureCtx: CanvasRenderingContext2D | null = null

    const renderBar = (i: number) => {
      const el = pathRefs.current[i]
      if (!el) return
      const s = states[i]
      el.setAttribute(
        'd',
        buildFilledRectPath(bars[i], s.offset, s.lagOffset, s.bendY),
      )
    }

    const mirrorToCaptureCanvas = () => {
      if (!isLabCaptureActive()) return
      if (!captureCanvas) {
        captureCanvas = document.createElement('canvas')
        captureCanvas.width = 640
        captureCanvas.height = 360
        captureCtx = captureCanvas.getContext('2d')
      }
      if (!captureCtx || !captureCanvas) return

      const styles = getComputedStyle(svg)
      const ink = styles.color || '#ffffff'
      const bgProbe = document.createElement('span')
      bgProbe.style.color = 'var(--background)'
      bgProbe.style.display = 'none'
      document.body.appendChild(bgProbe)
      const bg = getComputedStyle(bgProbe).color || '#1c1c1c'
      bgProbe.remove()

      captureCtx.fillStyle = bg
      captureCtx.fillRect(0, 0, captureCanvas.width, captureCanvas.height)
      captureCtx.save()
      const scale = Math.min(
        captureCanvas.width / VIEW_W,
        captureCanvas.height / VIEW_H,
      )
      const ox = (captureCanvas.width - VIEW_W * scale) * 0.5
      const oy = (captureCanvas.height - VIEW_H * scale) * 0.5
      captureCtx.translate(ox, oy)
      captureCtx.scale(scale, scale)
      captureCtx.fillStyle = ink
      for (let i = 0; i < bars.length; i++) {
        const s = states[i]
        const dStr = buildFilledRectPath(bars[i], s.offset, s.lagOffset, s.bendY)
        captureCtx.fill(new Path2D(dStr))
      }
      captureCtx.restore()
      notifyLabCanvasFrame(captureCanvas)
    }

    // Initialize clean rest paths
    for (let i = 0; i < bars.length; i++) {
      renderBar(i)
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

      const mode = modeRef.current
      const releaseRadius = maxStretch * mode.releaseScale

      // Automated harp-strum sweep across bars
      if (strumActive && !reducedMotion.matches) {
        strumT += dt
        const interval = 0.065
        while (strumNextBar < bars.length && strumT >= strumNextBar * interval) {
          const idx =
            strumDir > 0 ? strumNextBar : bars.length - 1 - strumNextBar
          const s = states[idx]
          s.offset = strumDir * maxStretch * 0.72
          s.vel = strumDir * maxStretch * 5.2
          s.bendY = midY + Math.sin(idx * 0.9) * 38
          vhsAudio.playClick(780 + idx * 38)
          strumNextBar++
        }
        if (strumNextBar >= bars.length) {
          strumActive = false
        }
      }

      // Release currently grabbed bar if pointer left or stretched past releaseRadius
      if (grabbedIndex !== null) {
        const grabbedBar = bars[grabbedIndex]
        if (
          !pointerInside ||
          reducedMotion.matches ||
          Math.abs(pointerX - grabbedBar.x) > releaseRadius
        ) {
          if (Math.abs(states[grabbedIndex].offset) > 6) {
            vhsAudio.playClick(820 + grabbedIndex * 42)
          }
          grabbedIndex = null
        }
      }

      // Grab nearest bar when pointer approaches it
      if (grabbedIndex === null && pointerInside && !reducedMotion.matches) {
        let bestIdx = -1
        let bestDist = Infinity
        for (let i = 0; i < bars.length; i++) {
          const dist = Math.abs(pointerX - bars[i].x)
          const threshold = bars[i].width * 0.5 + engageRadius
          if (dist <= threshold && dist < bestDist) {
            bestDist = dist
            bestIdx = i
          }
        }
        if (bestIdx !== -1) {
          grabbedIndex = bestIdx
        }
      }

      let active = strumActive || isLabCaptureActive()

      for (let i = 0; i < bars.length; i++) {
        const bar = bars[i]
        const s = states[i]

        if (i === grabbedIndex) {
          s.offset = Math.max(
            -maxStretch,
            Math.min(maxStretch, pointerX - bar.x),
          )
          s.vel = 0
          if (mode.echoLag > 0) {
            s.lagOffset += (s.offset - s.lagOffset) * Math.min(1, dt * mode.echoLag)
          } else {
            s.lagOffset = 0
          }
          s.bendY = Math.max(bar.top + 14, Math.min(bar.bottom - 14, pointerY))
          renderBar(i)
          active = true
          continue
        }

        if (
          Math.abs(s.offset) > 0.04 ||
          Math.abs(s.vel) > 0.04 ||
          Math.abs(s.lagOffset) > 0.04
        ) {
          const accel = -mode.stiffness * s.offset - mode.damping * s.vel
          s.vel += accel * dt
          s.offset = Math.max(
            -maxStretch,
            Math.min(maxStretch, s.offset + s.vel * dt),
          )
          if (mode.echoLag > 0) {
            s.lagOffset += (s.offset - s.lagOffset) * Math.min(1, dt * mode.echoLag)
          } else {
            s.lagOffset = 0
          }
          s.bendY += (midY - s.bendY) * Math.min(1, dt * 8)
          renderBar(i)
          active = true
        } else if (s.offset !== 0 || s.vel !== 0 || s.lagOffset !== 0) {
          s.offset = 0
          s.vel = 0
          s.lagOffset = 0
          s.bendY = midY
          renderBar(i)
        }
      }

      mirrorToCaptureCanvas()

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

    strumRef.current = () => {
      strumActive = true
      strumT = 0
      strumNextBar = 0
      strumDir = -strumDir
      wake()
    }

    const updatePointer = (e: PointerEvent) => {
      if (reducedMotion.matches) return
      const rect = svg.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return

      // Map client coordinates accurately into preserveAspectRatio="xMidYMid meet" viewBox
      const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H)
      const renderedW = VIEW_W * scale
      const renderedH = VIEW_H * scale
      const offsetX = rect.left + (rect.width - renderedW) * 0.5
      const offsetY = rect.top + (rect.height - renderedH) * 0.5

      pointerX = (e.clientX - offsetX) / scale
      pointerY = (e.clientY - offsetY) / scale
      pointerInside =
        pointerX >= 0 &&
        pointerX <= VIEW_W &&
        pointerY >= BAR_TOP - 24 &&
        pointerY <= BAR_BOTTOM + 24
      wake()
    }

    const handleLeave = () => {
      pointerInside = false
      wake()
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'r' || e.key === 'R') {
        e.preventDefault()
        strumRef.current?.()
      }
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
    window.addEventListener('keydown', onKeyDown)

    // Gentle intro strum so the effect is immediately discoverable
    const introTimer = window.setTimeout(() => {
      if (!reducedMotion.matches) {
        strumRef.current?.()
      }
    }, 280)

    return () => {
      window.clearTimeout(introTimer)
      if (rafId) window.cancelAnimationFrame(rafId)
      observer.disconnect()
      svg.removeEventListener('pointerenter', updatePointer)
      svg.removeEventListener('pointermove', updatePointer)
      svg.removeEventListener('pointerleave', handleLeave)
      window.removeEventListener('keydown', onKeyDown)
      strumRef.current = null
    }
  }, [bars])

  return (
    <div
      role="group"
      aria-label="Elastic Filled-Rect Trails SVG experiment"
      className="relative flex h-full w-full flex-col items-center justify-center select-none"
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        fill="currentColor"
        className="h-full w-full cursor-crosshair touch-none text-foreground"
      >
        {bars.map((bar, i) => (
          <path
            key={`${barCount}-${i}`}
            ref={(el) => {
              pathRefs.current[i] = el
            }}
            d={buildFilledRectPath(bar, 0, 0, (BAR_TOP + BAR_BOTTOM) / 2)}
          />
        ))}
      </svg>

      {/* Minimal CRT mode, bar count & strum controls */}
      <div className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-3 gap-y-1 border border-foreground/15 bg-background/75 px-3 py-1.5 text-3xs uppercase tracking-[0.18em] backdrop-blur-[2px]">
        {MODES.map((m, i) => (
          <button
            key={m.id}
            type="button"
            onClick={() => selectMode(i)}
            className={[
              'hover:animate-vhs-glitch cursor-pointer transition-colors',
              i === modeIdx
                ? 'text-foreground'
                : 'text-foreground/40 hover:text-foreground',
            ].join(' ')}
          >
            {i === modeIdx ? `[${m.label}]` : m.label}
          </button>
        ))}
        <span className="text-foreground/20">|</span>
        {BAR_COUNTS.map((count) => (
          <button
            key={count}
            type="button"
            onClick={() => cycleBarCount(count)}
            className={[
              'hover:animate-vhs-glitch cursor-pointer tabular-nums transition-colors',
              barCount === count
                ? 'text-foreground'
                : 'text-foreground/40 hover:text-foreground',
            ].join(' ')}
          >
            {barCount === count ? `[${count}]` : count}
          </button>
        ))}
        <span className="text-foreground/20">|</span>
        <button
          type="button"
          onClick={triggerStrum}
          className="hover:animate-vhs-glitch cursor-pointer text-foreground/60 transition-colors hover:text-foreground"
        >
          STRUM
        </button>
      </div>
    </div>
  )
}
