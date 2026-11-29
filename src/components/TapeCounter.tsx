import { useEffect, useState } from 'react'
import { useStore } from '@tanstack/react-store'
import { desktopStore } from '../lib/desktop-store'

function formatTapeCounter(totalSeconds: number) {
  const hrs = Math.floor(totalSeconds / 3600)
  const mins = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':')
}

export function TapeCounter() {
  const paused = useStore(desktopStore, (s) => s.paused)
  const speed = useStore(desktopStore, (s) => s.speed)
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    if (paused) return
    const id = window.setInterval(() => {
      setElapsed((s) => s + 1)
    }, 1000 / speed)
    return () => window.clearInterval(id)
  }, [paused, speed])

  return (
    <div
      aria-hidden="true"
      className="flex select-none items-center gap-1.5 text-[11px] tabular-nums tracking-widest text-foreground/45 sm:gap-2 sm:text-xs"
    >
      <span className="flex items-center gap-1.5 text-foreground/65">
        <span className="animate-vhs-rec inline-block h-1.5 w-1.5 rounded-full bg-current" />
        <span>REC</span>
      </span>
      <span>{formatTapeCounter(elapsed)}</span>
    </div>
  )
}
