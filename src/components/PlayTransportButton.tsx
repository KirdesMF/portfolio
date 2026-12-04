import { useStore } from '@tanstack/react-store'
import { useEffect, useRef, useState } from 'react'
import { desktopStore, togglePaused } from '../lib/desktop-store'

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'

export function PlayTransportButton() {
  const paused = useStore(desktopStore, (s) => s.paused)
  const speed = useStore(desktopStore, (s) => s.speed)

  const targetPlayWord = paused ? 'PAUSE' : speed > 1 ? 'FF' : 'PLAY'
  const [playWord, setPlayWord] = useState(targetPlayWord)
  const playWordRef = useRef(targetPlayWord)

  useEffect(() => {
    if (playWordRef.current === targetPlayWord) return

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      playWordRef.current = targetPlayWord
      setPlayWord(targetPlayWord)
      return
    }

    const startLen = playWordRef.current.length
    const endLen = targetPlayWord.length
    const totalTicks = Math.max(startLen, endLen) + 5
    let tick = 0

    const id = window.setInterval(() => {
      tick += 1
      const progress = Math.min(1, tick / totalTicks)
      const resolvedCount = Math.floor(progress * endLen)
      const currentLen = Math.round(startLen + (endLen - startLen) * progress)

      let next = ''
      for (let i = 0; i < currentLen; i++) {
        if (i < resolvedCount && i < endLen) {
          next += targetPlayWord[i]
        } else {
          next +=
            SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
        }
      }

      playWordRef.current = next
      setPlayWord(next)

      if (tick >= totalTicks) {
        window.clearInterval(id)
        playWordRef.current = targetPlayWord
        setPlayWord(targetPlayWord)
      }
    }, 28)

    return () => window.clearInterval(id)
  }, [targetPlayWord])

  return (
    <button
      type="button"
      aria-pressed={paused}
      onClick={togglePaused}
      className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer text-2xs uppercase tabular-nums tracking-widest text-foreground/75 transition-colors hover:text-foreground"
    >
      {playWord} {paused ? '❚❚' : speed > 1 ? '▶▶' : '▶'}{' '}
      <span className="ml-1.5 text-foreground/45">
        {speed === 1 ? 'SP' : `x${speed}`}
      </span>
    </button>
  )
}
