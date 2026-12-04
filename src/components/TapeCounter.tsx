import { useStore } from '@tanstack/react-store'
import { useEffect, useState } from 'react'
import { desktopStore } from '../lib/desktop-store'

function formatTapeCounter(totalSeconds: number) {
  const hrs = Math.floor(totalSeconds / 3600)
  const mins = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':')
}

let persistedElapsed = 0

export function TapeCounter() {
  const paused = useStore(desktopStore, (s) => s.paused)
  const speed = useStore(desktopStore, (s) => s.speed)
  const [elapsed, setElapsed] = useState(
    typeof window === 'undefined' ? 0 : persistedElapsed,
  )

  useEffect(() => {
    if (paused) return
    const id = window.setInterval(() => {
      persistedElapsed += 1
      setElapsed(persistedElapsed)
    }, 1000 / speed)
    return () => window.clearInterval(id)
  }, [paused, speed])

  return (
    <div
      aria-hidden="true"
      className="flex select-none items-center gap-1.5 text-2xs tabular-nums tracking-widest text-foreground/45 sm:gap-2"
    >
      <span className="flex items-center gap-1.5 text-foreground/65">
        <span className="animate-vhs-rec inline-block h-1.5 w-1.5 rounded-full bg-current" />
        <span>REC</span>
      </span>
      <span>{formatTapeCounter(elapsed)}</span>
    </div>
  )
}
