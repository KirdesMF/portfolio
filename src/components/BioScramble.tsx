import { useStore } from '@tanstack/react-store'
import { useEffect, useRef, useState } from 'react'
import { desktopStore } from '../lib/desktop-store'
import { gpuTextStore, notifyGpuTextDirty } from '../lib/gpu-text-layer'
import { m } from '../paraglide/messages.js'

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'
const FRAME_MS = 26
const DECODE_HEAD = 6
// Matches GpuBackdrop's intro zoom-in window (~1.2s)
const TOTAL_TICKS = 46

function randomGlyph() {
  return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
}

function blankMask(text: string) {
  let out = ''
  for (const ch of text) {
    out += ch === ' ' ? ' ' : '\u00A0'
  }
  return out
}

export function BioScramble() {
  const gpuActive = useStore(gpuTextStore, (s) => s.active)
  const target: string = m.bio_intro()

  const [display, setDisplay] = useState<string>(target)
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
      setDisplay(target)
      notifyGpuTextDirty()
      return
    }

    let tick = 0
    // Start blank-masked with exact word spaces so wrapped line breaks never jump
    setDisplay(blankMask(target))

    scrambleIdRef.current = window.setInterval(() => {
      if (
        document.hidden ||
        document.documentElement.dataset.vhs === 'paused'
      ) {
        return
      }

      tick += 1
      const progress = Math.min(1, tick / TOTAL_TICKS)
      const revealed = Math.min(
        target.length,
        Math.ceil(progress * (target.length + DECODE_HEAD)),
      )
      const resolved = Math.max(0, revealed - DECODE_HEAD)

      let out = ''
      for (let i = 0; i < target.length; i++) {
        if (target[i] === ' ') {
          out += ' '
        } else if (i >= revealed) {
          out += '\u00A0'
        } else if (i < resolved) {
          out += target[i]
        } else {
          out += randomGlyph()
        }
      }

      setDisplay(out)

      if (tick >= TOTAL_TICKS) {
        if (scrambleIdRef.current !== null) {
          window.clearInterval(scrambleIdRef.current)
          scrambleIdRef.current = null
        }
        setDisplay(target)
      }
    }, FRAME_MS)

    return () => {
      if (scrambleIdRef.current !== null) {
        window.clearInterval(scrambleIdRef.current)
        scrambleIdRef.current = null
      }
    }
  }, [target])

  useEffect(() => {
    notifyGpuTextDirty()
  }, [display])

  return (
    <>
      <p className="sr-only">{target}</p>
      <p
        aria-hidden="true"
        data-gpu-text="block"
        data-gpu-ink=""
        className={[
          gpuActive ? '' : 'animate-boil',
          'select-none text-2xs uppercase leading-relaxed tracking-wider text-ink sm:text-xs',
        ].join(' ')}
      >
        {display}
      </p>
    </>
  )
}
