import { useStore } from '@tanstack/react-store'
import { useCallback, useEffect, useRef, useState } from 'react'
import { desktopStore } from '../lib/desktop-store'
import { gpuTextStore, notifyGpuTextDirty } from '../lib/gpu-text-layer'
import { m } from '../paraglide/messages.js'

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'
const FRAME_MS = 28
const INITIAL_DELAY_MS = 1400
const HOLD_MS = [2600, 2800, 2200] as const
const IDLE_MIN_MS = 6500
const IDLE_JITTER_MS = 5500

export function StatusScramble() {
  const paused = useStore(desktopStore, (s) => s.paused)
  const gpuActive = useStore(gpuTextStore, (s) => s.active)
  const [display, setDisplay] = useState('')
  const currentRef = useRef('')
  const stepRef = useRef(-1)
  const scrambleIdRef = useRef<number | null>(null)
  const timerIdRef = useRef<number | null>(null)

  const phrases = [m.status_open(), m.status_contract(), m.status_remote()]
  const phrasesRef = useRef(phrases)
  phrasesRef.current = phrases

  const clearScramble = useCallback(() => {
    if (scrambleIdRef.current !== null) {
      window.clearInterval(scrambleIdRef.current)
      scrambleIdRef.current = null
    }
  }, [])

  const scrambleTo = useCallback(
    (target: string, onDone?: () => void) => {
      clearScramble()

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        currentRef.current = target
        setDisplay(target)
        onDone?.()
        return
      }

      const startLen = currentRef.current.length
      const endLen = target.length
      const totalTicks = Math.max(startLen, endLen) + 6
      let tick = 0

      scrambleIdRef.current = window.setInterval(() => {
        if (
          document.hidden ||
          document.documentElement.dataset.vhs === 'paused'
        ) {
          return
        }

        tick += 1
        const progress = Math.min(1, tick / totalTicks)
        const resolvedCount = Math.floor(progress * endLen)
        const currentLen = Math.round(startLen + (endLen - startLen) * progress)

        let next = ''
        for (let i = 0; i < currentLen; i++) {
          if (i < resolvedCount && i < endLen) {
            next += target[i]
          } else if (i < endLen && target[i] === ' ') {
            next += ' '
          } else {
            next +=
              SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
          }
        }

        currentRef.current = next
        setDisplay(next)

        if (tick >= totalTicks) {
          clearScramble()
          currentRef.current = target
          setDisplay(target)
          onDone?.()
        }
      }, FRAME_MS)
    },
    [clearScramble],
  )

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reducedMotion.matches) {
      const staticText = phrasesRef.current[0]
      currentRef.current = staticText
      setDisplay(staticText)
      return
    }

    if (paused) {
      if (timerIdRef.current !== null) {
        window.clearTimeout(timerIdRef.current)
        timerIdRef.current = null
      }
      clearScramble()
      return
    }

    let cancelled = false

    const scheduleStep = (delay: number) => {
      timerIdRef.current = window.setTimeout(() => {
        if (cancelled) return
        if (
          document.hidden ||
          document.documentElement.dataset.vhs === 'paused'
        ) {
          scheduleStep(1000)
          return
        }

        const nextStep = (stepRef.current + 1) % 4
        stepRef.current = nextStep

        if (nextStep < 3) {
          const target = phrasesRef.current[nextStep]
          scrambleTo(target, () => {
            if (!cancelled) {
              scheduleStep(HOLD_MS[nextStep])
            }
          })
        } else {
          scrambleTo('', () => {
            if (!cancelled) {
              scheduleStep(IDLE_MIN_MS + Math.random() * IDLE_JITTER_MS)
            }
          })
        }
      }, delay)
    }

    const initialDelay = stepRef.current === -1 ? INITIAL_DELAY_MS : 1200
    scheduleStep(initialDelay)

    return () => {
      cancelled = true
      if (timerIdRef.current !== null) {
        window.clearTimeout(timerIdRef.current)
        timerIdRef.current = null
      }
      clearScramble()
    }
  }, [paused, scrambleTo, clearScramble])

  useEffect(() => {
    notifyGpuTextDirty()
  }, [display])

  const isVisible = display.length > 0

  return (
    <div className={gpuActive ? 'min-h-4 opacity-0' : 'animate-boil min-h-4'}>
      <a
        href="mailto:hello@kirdes.me"
        data-gpu-text="status"
        data-gpu-opacity={isVisible ? '1' : '0'}
        aria-label={`${m.status_open()} — ${m.status_contract()}, ${m.status_remote()}`}
        tabIndex={isVisible ? 0 : -1}
        className={[
          'hover:animate-vhs-glitch focus-visible:animate-vhs-glitch inline-flex items-center gap-1.5 select-none text-2xs uppercase tabular-nums tracking-wider text-foreground/60 transition-opacity duration-200 hover:text-foreground',
          isVisible
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0',
        ].join(' ')}
      >
        <span
          data-gpu-dot
          aria-hidden="true"
          className="animate-vhs-rec inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-foreground/75"
        />
        <span data-gpu-line className="whitespace-nowrap">
          {display}
        </span>
      </a>
    </div>
  )
}
