import { useStore } from '@tanstack/react-store'
import { useEffect, useMemo, useRef, useState } from 'react'
import { desktopStore } from '../lib/desktop-store'
import { gpuTextStore, notifyGpuTextDirty } from '../lib/gpu-text-layer'
import { m } from '../paraglide/messages.js'

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'
const FRAME_MS = 26
const DECODE_HEAD = 4
const LINE_STAGGER_TICKS = 5

function randomGlyph() {
  return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
}

function renderStepWord(target: string, localTick: number, lineTicks: number) {
  if (localTick <= 0) return '\u00A0'.repeat(target.length)
  if (localTick >= lineTicks) return target

  const progress = localTick / lineTicks
  const revealed = Math.min(
    target.length,
    Math.ceil(progress * (target.length + DECODE_HEAD)),
  )
  const resolved = Math.max(0, revealed - DECODE_HEAD)

  let out = ''
  for (let i = 0; i < target.length; i++) {
    if (i >= revealed) {
      out += '\u00A0'
    } else if (i < resolved || target[i] === ' ') {
      out += target[i]
    } else {
      out += randomGlyph()
    }
  }
  return out
}

export function ProcessScramble() {
  const gpuActive = useStore(gpuTextStore, (s) => s.active)
  const s1 = m.process_1()
  const s2 = m.process_2()
  const s3 = m.process_3()
  const s4 = m.process_4()
  const s5 = m.process_5()
  const tagline = m.process_tagline()
  const steps = useMemo(() => [s1, s2, s3, s4, s5], [s1, s2, s3, s4, s5])
  const allLines = useMemo(() => [...steps, tagline], [steps, tagline])

  const [display, setDisplay] = useState<Array<string>>(allLines)
  const scrambleIdRef = useRef<number | null>(null)

  useEffect(() => {
    if (scrambleIdRef.current !== null) {
      window.clearInterval(scrambleIdRef.current)
      scrambleIdRef.current = null
    }

    if (
      desktopStore.state.paused ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDisplay(allLines)
      notifyGpuTextDirty()
      return
    }

    const lineDurations = allLines.map((line) => line.length + DECODE_HEAD + 4)
    const totalTicks = Math.max(
      ...lineDurations.map((d, idx) => d + idx * LINE_STAGGER_TICKS),
    )

    let tick = 0
    setDisplay(allLines.map((line) => '\u00A0'.repeat(line.length)))

    scrambleIdRef.current = window.setInterval(() => {
      if (
        document.hidden ||
        document.documentElement.dataset.vhs === 'paused'
      ) {
        return
      }

      tick += 1
      setDisplay(
        allLines.map((line, idx) =>
          renderStepWord(
            line,
            tick - idx * LINE_STAGGER_TICKS,
            lineDurations[idx],
          ),
        ),
      )

      if (tick >= totalTicks) {
        if (scrambleIdRef.current !== null) {
          window.clearInterval(scrambleIdRef.current)
          scrambleIdRef.current = null
        }
        setDisplay(allLines)
      }
    }, FRAME_MS)

    return () => {
      if (scrambleIdRef.current !== null) {
        window.clearInterval(scrambleIdRef.current)
        scrambleIdRef.current = null
      }
    }
  }, [allLines])

  useEffect(() => {
    notifyGpuTextDirty()
  }, [display])

  return (
    <>
      <div className="sr-only">
        <ol>
          {steps.map((word, idx) => (
            <li key={idx}>
              {String(idx + 1).padStart(2, '0')}. {word}
            </li>
          ))}
        </ol>
        <p>{tagline}</p>
      </div>
      <div
        aria-hidden="true"
        className={[
          gpuActive ? '' : 'animate-boil',
          'flex select-none flex-col items-start gap-2.5 text-left',
        ].join(' ')}
      >
        <ol className="flex flex-col items-start gap-1 text-2xs uppercase leading-relaxed tabular-nums tracking-wider sm:text-xs">
          {steps.map((_, idx) => (
            <li key={idx} className="flex items-baseline gap-2 whitespace-nowrap">
              <span data-gpu-text="block" className="text-foreground/40">
                {String(idx + 1).padStart(2, '0')}.
              </span>
              <span
                data-gpu-text="block"
                data-gpu-ink=""
                className="whitespace-pre text-ink"
              >
                {display[idx]}
              </span>
            </li>
          ))}
        </ol>
        <p
          data-gpu-text="block"
          className="whitespace-pre text-2xs uppercase tracking-wider text-foreground/60 sm:text-xs"
        >
          {display[steps.length]}
        </p>
      </div>
    </>
  )
}
