import { useStore } from '@tanstack/react-store'
import { useCallback, useEffect, useRef, useState } from 'react'
import { desktopStore } from '../lib/desktop-store'
import { gpuTextStore, notifyGpuTextDirty } from '../lib/gpu-text-layer'
import { m } from '../paraglide/messages.js'

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'
const FRAME_MS = 26
const LINE_STAGGER_TICKS = 5
const DECODE_HEAD = 4
const INITIAL_DELAY_MS = 1400
const HOLD_MS = 5200
const IDLE_MIN_MS = 6500
const IDLE_JITTER_MS = 5500

function randomGlyph() {
  return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
}

function renderScrambledLine(
  startText: string,
  targetText: string,
  localTick: number,
  lineTicks: number,
) {
  if (localTick <= 0) {
    return targetText.length > startText.length
      ? '\u00A0'.repeat(targetText.length)
      : startText
  }
  if (localTick >= lineTicks) {
    return targetText.length === 0
      ? '\u00A0'.repeat(startText.length)
      : targetText
  }

  const progress = localTick / lineTicks

  if (targetText.length >= startText.length) {
    const revealed = Math.min(
      targetText.length,
      Math.ceil(progress * (targetText.length + DECODE_HEAD)),
    )
    const resolved = Math.max(0, revealed - DECODE_HEAD)
    let out = ''
    for (let i = 0; i < targetText.length; i++) {
      if (i >= revealed) {
        out += '\u00A0'
      } else if (i < resolved || targetText[i] === ' ') {
        out += targetText[i]
      } else {
        out += randomGlyph()
      }
    }
    return out
  }

  const remaining = Math.max(0, Math.round(startText.length * (1 - progress)))
  const stableCount = Math.max(0, remaining - DECODE_HEAD)
  let out = ''
  for (let i = 0; i < startText.length; i++) {
    if (i >= remaining) {
      out += '\u00A0'
    } else if (i < stableCount || startText[i] === ' ') {
      out += startText[i]
    } else {
      out += randomGlyph()
    }
  }
  return out
}

export function StatusScramble() {
  const paused = useStore(desktopStore, (s) => s.paused)
  const gpuActive = useStore(gpuTextStore, (s) => s.active)
  const [lines, setLines] = useState<Array<string>>(['', '', ''])

  const currentLinesRef = useRef<Array<string>>([])
  const phaseRef = useRef<'init' | 'idle' | 'showing'>('init')
  const scrambleIdRef = useRef<number | null>(null)
  const timerIdRef = useRef<number | null>(null)

  const phrases: Array<string> = [
    m.status_open(),
    m.status_contract(),
    m.status_remote(),
  ]
  const phrasesRef = useRef(phrases)
  phrasesRef.current = phrases

  const clearScramble = useCallback(() => {
    if (scrambleIdRef.current !== null) {
      window.clearInterval(scrambleIdRef.current)
      scrambleIdRef.current = null
    }
  }, [])

  const scrambleTo = useCallback(
    (targetLines: Array<string>, onDone?: () => void) => {
      clearScramble()

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        currentLinesRef.current = targetLines
        setLines(targetLines.length > 0 ? targetLines : ['', '', ''])
        onDone?.()
        return
      }

      const startSnapshot = [...currentLinesRef.current]
      const lineCount = Math.max(startSnapshot.length, targetLines.length)
      if (lineCount === 0) {
        currentLinesRef.current = []
        setLines(['', '', ''])
        onDone?.()
        return
      }

      const lineDurations = Array.from({ length: lineCount }, (_, idx) => {
        const fromLen = (startSnapshot[idx] ?? '').length
        const toLen = (targetLines[idx] ?? '').length
        return Math.max(fromLen, toLen) + DECODE_HEAD + 2
      })
      const totalTicks = Math.max(
        ...lineDurations.map((d, idx) => d + idx * LINE_STAGGER_TICKS),
      )

      let tick = 0
      scrambleIdRef.current = window.setInterval(() => {
        if (
          document.hidden ||
          document.documentElement.dataset.vhs === 'paused'
        ) {
          return
        }

        tick += 1
        const nextLines = Array.from({ length: lineCount }, (_, idx) =>
          renderScrambledLine(
            startSnapshot[idx] ?? '',
            targetLines[idx] ?? '',
            tick - idx * LINE_STAGGER_TICKS,
            lineDurations[idx],
          ),
        )

        currentLinesRef.current = nextLines
        setLines(nextLines)

        if (tick >= totalTicks) {
          clearScramble()
          currentLinesRef.current = targetLines
          setLines(targetLines.length === 0 ? nextLines : targetLines)
          onDone?.()
        }
      }, FRAME_MS)
    },
    [clearScramble],
  )

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reducedMotion.matches) {
      const staticLines = [...phrasesRef.current]
      currentLinesRef.current = staticLines
      setLines(staticLines)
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

    const schedule = (delay: number) => {
      timerIdRef.current = window.setTimeout(() => {
        if (cancelled) return
        if (
          document.hidden ||
          document.documentElement.dataset.vhs === 'paused'
        ) {
          schedule(1000)
          return
        }

        if (phaseRef.current !== 'showing') {
          phaseRef.current = 'showing'
          scrambleTo([...phrasesRef.current], () => {
            if (!cancelled) {
              schedule(HOLD_MS)
            }
          })
        } else {
          phaseRef.current = 'idle'
          scrambleTo([], () => {
            if (!cancelled) {
              schedule(IDLE_MIN_MS + Math.random() * IDLE_JITTER_MS)
            }
          })
        }
      }, delay)
    }

    const initialDelay =
      phaseRef.current === 'init'
        ? INITIAL_DELAY_MS
        : phaseRef.current === 'showing'
          ? 2000
          : 1400
    schedule(initialDelay)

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
  }, [lines])

  const isVisible = lines.some(
    (line) => line.replace(/\u00A0/g, '').trim().length > 0,
  )

  return (
    <div className={gpuActive ? 'opacity-0' : 'animate-boil'}>
      <a
        href="mailto:hello@kirdes.dev"
        data-gpu-text="status"
        data-gpu-opacity={isVisible ? '1' : '0'}
        aria-label={`${m.status_open()} — ${m.status_contract()}, ${m.status_remote()}`}
        tabIndex={isVisible ? 0 : -1}
        className={[
          'hover:animate-vhs-glitch focus-visible:animate-vhs-glitch inline-flex items-start gap-1.5 select-none text-left text-3xs uppercase leading-relaxed tabular-nums tracking-wider text-foreground/60 transition-opacity duration-200 hover:text-foreground sm:text-2xs',
          isVisible
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0',
        ].join(' ')}
      >
        <span
          data-gpu-dot
          aria-hidden="true"
          className="animate-vhs-rec mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-accent/85"
        />
        <span className="flex flex-col items-start">
          {lines.map((line, idx) => (
            <span
              key={idx}
              data-gpu-line
              className="block min-h-[1.2em] whitespace-pre"
            >
              {line}
            </span>
          ))}
        </span>
      </a>
    </div>
  )
}
