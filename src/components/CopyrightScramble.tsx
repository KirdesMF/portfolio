import { useEffect, useRef, useState } from 'react'

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'
const FRAME_MS = 28

export function CopyrightScramble() {
  const year = new Date().getFullYear()
  const baseText = `© ${year} KIRDES.ME`
  const hoverText = 'SINCE 2017'

  const [display, setDisplay] = useState(baseText)
  const intervalRef = useRef<number | null>(null)
  const currentRef = useRef(baseText)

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
      onMouseEnter={() => scrambleTo(hoverText)}
      onMouseLeave={() => scrambleTo(baseText)}
      onFocus={() => scrambleTo(hoverText)}
      onBlur={() => scrambleTo(baseText)}
      aria-label={`${baseText} — ${hoverText}`}
      className="text-boil cursor-default select-none whitespace-nowrap text-xs uppercase tracking-wider tabular-nums text-foreground/45 transition-colors hover:text-foreground/80 focus-visible:text-foreground/80 focus-visible:outline-none sm:absolute sm:bottom-0 sm:left-1/2 sm:-translate-x-1/2"
    >
      {display}
    </span>
  )
}
