import { useStore } from '@tanstack/react-store'
import { useEffect, useRef, useState } from 'react'
import { desktopStore } from '../lib/desktop-store'
import { gpuTextStore, notifyGpuTextDirty } from '../lib/gpu-text-layer'
import { getLocale } from '../paraglide/runtime.js'

const WELCOMES = [
  'WELCOME',
  'BIENVENUE',
  'ようこそ',
  'BIENVENIDO',
  'BENVENUTO',
  'WILLKOMMEN',
  '환영합니다',
  'BEM-VINDO',
  'WELKOM',
  'VÄLKOMMEN',
] as const

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'
const FRAME_MS = 32
const TOTAL_TICKS = 18
const HOLD_MS = 3400

function randomGlyph() {
  return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
}

export function WelcomeScramble() {
  const gpuActive = useStore(gpuTextStore, (s) => s.active)
  const paused = useStore(desktopStore, (s) => s.paused)
  const initialIndex = getLocale() === 'fr' ? 1 : 0

  const [display, setDisplay] = useState<string>(WELCOMES[initialIndex])
  const indexRef = useRef(initialIndex)
  const currentTextRef = useRef<string>(WELCOMES[initialIndex])

  useEffect(() => {
    const startIdx = getLocale() === 'fr' ? 1 : 0
    indexRef.current = startIdx
    currentTextRef.current = WELCOMES[startIdx]
    setDisplay(WELCOMES[startIdx])
  }, [])

  useEffect(() => {
    if (
      paused ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const staticWord = WELCOMES[indexRef.current]
      currentTextRef.current = staticWord
      setDisplay(staticWord)
      notifyGpuTextDirty()
      return
    }

    let holdTimer = 0
    let scrambleTimer = 0
    let disposed = false

    const scheduleNext = () => {
      holdTimer = window.setTimeout(() => {
        if (disposed) return
        if (
          document.hidden ||
          document.documentElement.dataset.vhs === 'paused'
        ) {
          scheduleNext()
          return
        }

        const fromText = currentTextRef.current
        const nextIdx = (indexRef.current + 1) % WELCOMES.length
        indexRef.current = nextIdx
        const toText = WELCOMES[nextIdx]

        let tick = 0
        scrambleTimer = window.setInterval(() => {
          if (disposed) return
          if (
            document.hidden ||
            document.documentElement.dataset.vhs === 'paused'
          ) {
            return
          }

          tick += 1
          const progress = Math.min(1, tick / TOTAL_TICKS)
          const len = Math.max(
            1,
            Math.round(fromText.length + (toText.length - fromText.length) * progress),
          )
          const settled = Math.floor(progress * toText.length)

          let out = ''
          for (let i = 0; i < len; i++) {
            if (i < settled && i < toText.length) {
              out += toText[i]
            } else {
              out += randomGlyph()
            }
          }

          currentTextRef.current = out
          setDisplay(out)

          if (tick >= TOTAL_TICKS) {
            window.clearInterval(scrambleTimer)
            scrambleTimer = 0
            currentTextRef.current = toText
            setDisplay(toText)
            scheduleNext()
          }
        }, FRAME_MS)
      }, HOLD_MS)
    }

    scheduleNext()

    return () => {
      disposed = true
      window.clearTimeout(holdTimer)
      window.clearInterval(scrambleTimer)
    }
  }, [paused])

  useEffect(() => {
    notifyGpuTextDirty()
  }, [display])

  return (
    <>
      <p className="sr-only">{WELCOMES[initialIndex]}</p>
      <p
        aria-hidden="true"
        data-gpu-text="block"
        className={[
          gpuActive ? '' : 'animate-boil',
          'w-full select-none whitespace-nowrap text-center text-2xs uppercase tracking-[0.26em] text-foreground/60 sm:text-right sm:text-xs',
        ].join(' ')}
      >
        {display}
      </p>
    </>
  )
}
