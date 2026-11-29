import { useEffect, useRef, useState } from 'react'

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'
const FRAME_MS = 28

export function CopyrightScramble() {
  const year = new Date().getFullYear()
  const baseName = 'KIRDES.ME'
  const hoverName = 'CEDRIC GOURVILLE'

  const [display, setDisplay] = useState(baseName)
  const intervalRef = useRef<number | null>(null)
  const currentRef = useRef(baseName)

  useEffect(() => {
    return () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current)
      }
    }
  }, [])

  const scrambleTo = (target: string) => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      currentRef.current = target
      setDisplay(target)
      return
    }

    const startLen = currentRef.current.length
    const endLen = target.length
    const maxLen = Math.max(startLen, endLen)
    let tick = 0
    const totalTicks = maxLen + 6

    intervalRef.current = window.setInterval(() => {
      tick += 1
      const progress = Math.min(1, tick / totalTicks)
      const resolvedCount = Math.floor(progress * endLen)
      const currentLen = Math.round(startLen + (endLen - startLen) * progress)

      let next = ''
      for (let i = 0; i < currentLen; i++) {
        if (i < resolvedCount && i < endLen) {
          next += target[i]
        } else if (target[i] === ' ') {
          next += ' '
        } else {
          next +=
            SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
        }
      }

      currentRef.current = next
      setDisplay(next)

      if (tick >= totalTicks) {
        if (intervalRef.current !== null) {
          window.clearInterval(intervalRef.current)
          intervalRef.current = null
        }
        currentRef.current = target
        setDisplay(target)
      }
    }, FRAME_MS)
  }

  return (
    <span
      tabIndex={0}
      onMouseEnter={() => scrambleTo(hoverName)}
      onMouseLeave={() => scrambleTo(baseName)}
      onFocus={() => scrambleTo(hoverName)}
      onBlur={() => scrambleTo(baseName)}
      aria-label={`© ${year} ${baseName} — ${hoverName}`}
      className="cursor-default select-none whitespace-nowrap text-[10px] uppercase tracking-wider tabular-nums text-foreground/45 transition-colors hover:text-foreground/80 focus-visible:text-foreground/80 focus-visible:outline-none sm:text-xs"
    >
      © {year} {display}
    </span>
  )
}
