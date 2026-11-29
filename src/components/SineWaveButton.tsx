import { useEffect, useRef } from 'react'
import { readVhsSignal } from '../lib/vhs-signal'

interface SineWaveButtonProps {
  open: boolean
  onToggle: () => void
  onHoverChange?: (hovered: boolean) => void
}

const W = 28
const H = 14
const MID_Y = H / 2
const SAMPLES = 24
const FRAME_MS = 1000 / 30

function buildWavePath(phase: number, amplitude: number, cycles: number) {
  let d = ''
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES
    const x = 1 + t * (W - 2)
    // Gentle edge taper so the ends sit cleanly on the center line
    const env = Math.sin(t * Math.PI)
    const y = MID_Y - Math.sin(t * Math.PI * 2 * cycles - phase) * amplitude * env
    d += i === 0 ? `M ${x.toFixed(1)} ${y.toFixed(2)}` : ` L ${x.toFixed(1)} ${y.toFixed(2)}`
  }
  return d
}

export function SineWaveButton({
  open,
  onToggle,
  onHoverChange,
}: SineWaveButtonProps) {
  const pathRef = useRef<SVGPathElement>(null)

  useEffect(() => {
    const pathEl = pathRef.current
    if (!pathEl) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    let paused = document.documentElement.dataset.vhs === 'paused'
    let speed = Number(document.documentElement.dataset.vhsSpeed) || 1
    let signal = readVhsSignal()

    let phase = 0
    // Smoothly animated amplitude factor (1 when playing, decays progressively to 0 when paused)
    let envAmp = paused ? 0 : 1
    let rafId = 0
    let lastNow = performance.now()
    let lastDraw = 0

    const renderWave = () => {
      const targetAmp = 4.6 * Math.min(1.25, 0.55 + signal.amp * 0.45)
      const cycles = 1.25 + signal.freq * 0.45
      pathEl.setAttribute('d', buildWavePath(phase, targetAmp * envAmp, cycles))
    }

    const needsAnimation = () => {
      if (document.hidden || reducedMotion.matches) return false
      if (!paused) return true
      // Keep animating while decaying progressively to a flat line
      return envAmp > 0.005
    }

    const frame = (now: number) => {
      if (!needsAnimation()) {
        rafId = 0
        return
      }
      rafId = window.requestAnimationFrame(frame)
      if (now - lastDraw < FRAME_MS) return
      lastDraw = now

      const dt = Math.min(0.06, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now

      const target = paused ? 0 : 1
      const rate = paused ? 4.8 : 6.2
      envAmp += (target - envAmp) * Math.min(1, dt * rate)
      if (paused && envAmp <= 0.005) {
        envAmp = 0
      } else if (!paused && envAmp >= 0.995) {
        envAmp = 1
      }

      // Slow phase smoothly as the wave flattens
      const effectiveSpeed = (0.35 + 0.65 * envAmp) * speed
      phase += dt * (2.6 + signal.freq * 1.8) * effectiveSpeed
      renderWave()
    }

    const sync = () => {
      paused = document.documentElement.dataset.vhs === 'paused'
      speed = Number(document.documentElement.dataset.vhsSpeed) || 1
      signal = readVhsSignal()

      if (reducedMotion.matches) {
        envAmp = paused ? 0 : 1
        if (rafId) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
        renderWave()
        return
      }

      if (needsAnimation()) {
        if (!rafId) {
          lastNow = performance.now()
          lastDraw = 0
          rafId = window.requestAnimationFrame(frame)
        }
      } else {
        if (rafId) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
        renderWave()
      }
    }

    renderWave()
    sync()

    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-vhs', 'data-vhs-speed'],
    })
    window.addEventListener('vhs:signal', sync)
    reducedMotion.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      observer.disconnect()
      window.removeEventListener('vhs:signal', sync)
      reducedMotion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  return (
    <button
      type="button"
      onClick={onToggle}
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseLeave={() => onHoverChange?.(false)}
      onFocus={() => onHoverChange?.(true)}
      onBlur={() => onHoverChange?.(false)}
      aria-label="Oscilloscope"
      aria-expanded={open}
      aria-keyshortcuts="s"
      className={
        open
          ? 'hover:animate-vhs-glitch focus-visible:animate-vhs-glitch flex cursor-pointer items-center text-foreground focus-visible:outline-none'
          : 'hover:animate-vhs-glitch focus-visible:animate-vhs-glitch flex cursor-pointer items-center text-foreground/55 transition-colors hover:text-foreground focus-visible:outline-none'
      }
    >
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0"
      >
        <path ref={pathRef} d={buildWavePath(0, 4.6, 1.7)} />
      </svg>
    </button>
  )
}
