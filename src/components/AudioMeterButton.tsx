import { useEffect, useRef } from 'react'
import { useStore } from '@tanstack/react-store'
import { cycleAudioMode, desktopStore } from '../lib/desktop-store'
import type { VhsAudioMode } from '../lib/vhs-audio'

const BAR_COUNT = 5
const BAR_MAX_H = 10
const BAR_MIN_H = 1.6
const BAR_WEIGHTS = [0.65, 0.95, 1.0, 0.85, 0.55] as const
const BAR_PHASES = [0.2, 1.7, 3.1, 4.6, 5.8] as const

export function AudioMeterButton() {
  const mode = useStore(desktopStore, (s) => s.audioMode)
  const barsRef = useRef<Array<SVGRectElement | null>>([])
  const modeRef = useRef<VhsAudioMode>(mode)
  modeRef.current = mode

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let paused = document.documentElement.dataset.vhs === 'paused'
    let speed = Number(document.documentElement.dataset.vhsSpeed) || 1

    let rafId = 0
    let phase = 0
    let pulse = 0
    let pulseSeed = 0
    let lastNow = performance.now()
    const levels = new Float32Array(BAR_COUNT)

    const applyBars = () => {
      for (let i = 0; i < BAR_COUNT; i++) {
        const el = barsRef.current[i]
        if (!el) continue
        const h = BAR_MIN_H + levels[i] * (BAR_MAX_H - BAR_MIN_H)
        const y = 11 - h
        el.setAttribute('y', y.toFixed(2))
        el.setAttribute('height', h.toFixed(2))
      }
    }

    const flatten = () => {
      for (let i = 0; i < BAR_COUNT; i++) levels[i] = 0
      applyBars()
    }

    const stop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const shouldRun = () => {
      const m = modeRef.current
      if (reducedMotion.matches || document.hidden || m === 'off') return false
      if (m === 'all' && !paused) return true
      return pulse > 0.01 || levels.some((v) => v > 0.01)
    }

    const frame = (now: number) => {
      if (!shouldRun()) {
        rafId = 0
        flatten()
        return
      }
      rafId = window.requestAnimationFrame(frame)
      const dt = Math.min(0.06, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now

      phase += dt * 4.4 * speed
      pulse = Math.max(0, pulse - dt * 3.0)

      const ambientActive = modeRef.current === 'all' && !paused
      for (let i = 0; i < BAR_COUNT; i++) {
        let target = 0
        if (ambientActive) {
          const wave =
            0.5 +
            0.35 * Math.sin(phase * (0.9 + i * 0.22) + BAR_PHASES[i]) +
            0.15 * Math.cos(phase * 1.9 - BAR_PHASES[i])
          target = Math.max(0.12, wave * 0.52 * BAR_WEIGHTS[i])
        }
        if (pulse > 0.01) {
          const jitter = 0.58 + 0.42 * Math.sin(pulseSeed + i * 2.35)
          target = Math.max(target, pulse * BAR_WEIGHTS[i] * jitter)
        }
        const rate = target > levels[i] ? 26 : 9
        levels[i] += (target - levels[i]) * Math.min(1, dt * rate)
        if (levels[i] < 0.008 && target === 0) levels[i] = 0
      }

      applyBars()
    }

    const ensureRunning = () => {
      if (shouldRun()) {
        if (!rafId) {
          lastNow = performance.now()
          rafId = window.requestAnimationFrame(frame)
        }
      } else {
        stop()
        flatten()
      }
    }

    const onPulse = (e: Event) => {
      if (reducedMotion.matches) return
      const detail = (e as CustomEvent<number>).detail
      pulse = Math.min(1, Math.max(pulse, typeof detail === 'number' ? detail : 0.85))
      pulseSeed = Math.random() * 12
      ensureRunning()
    }

    const sync = () => {
      paused = document.documentElement.dataset.vhs === 'paused'
      speed = Number(document.documentElement.dataset.vhsSpeed) || 1
      ensureRunning()
    }

    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-vhs', 'data-vhs-speed'],
    })
    window.addEventListener('vhs:audio-pulse', onPulse)
    reducedMotion.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)

    flatten()
    sync()

    return () => {
      stop()
      observer.disconnect()
      window.removeEventListener('vhs:audio-pulse', onPulse)
      reducedMotion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  // Kick sync whenever mode prop changes without tearing down listeners
  useEffect(() => {
    if (mode === 'all') {
      window.dispatchEvent(new CustomEvent('vhs:audio-pulse', { detail: 0.7 }))
    } else if (mode === 'off') {
      for (let i = 0; i < BAR_COUNT; i++) {
        const el = barsRef.current[i]
        if (!el) continue
        el.setAttribute('y', (11 - BAR_MIN_H).toFixed(2))
        el.setAttribute('height', BAR_MIN_H.toFixed(2))
      }
    }
  }, [mode])

  return (
    <button
      type="button"
      aria-label={`Audio mode: ${mode}`}
      onClick={cycleAudioMode}
      className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch flex cursor-pointer select-none items-center gap-1.5 text-[11px] uppercase tabular-nums tracking-wider text-foreground/45 transition-colors hover:text-foreground"
    >
      <span className="text-foreground/35">AUDIO</span>
      <span
        className={
          mode === 'off'
            ? 'text-foreground/30'
            : mode === 'sfx'
              ? 'text-foreground/55'
              : 'text-foreground/75'
        }
      >
        {mode}
      </span>
      <svg
        width="17"
        height="12"
        viewBox="0 0 17 12"
        fill="currentColor"
        aria-hidden="true"
        className={
          mode === 'off'
            ? 'text-foreground/25'
            : mode === 'sfx'
              ? 'text-foreground/55'
              : 'text-foreground/75'
        }
      >
        {BAR_WEIGHTS.map((_, i) => (
          <rect
            key={i}
            ref={(el) => {
              barsRef.current[i] = el
            }}
            x={i * 3.6 + 0.5}
            y={11 - BAR_MIN_H}
            width="1.8"
            height={BAR_MIN_H}
            rx="0.6"
          />
        ))}
      </svg>
    </button>
  )
}
