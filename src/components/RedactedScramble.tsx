import { useEffect, useRef, useState } from 'react'
import { notifyGpuTextDirty } from '../lib/gpu-text-layer'

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-*[]'
const FRAME_MS = 26

interface RedactedScrambleProps {
  idleText?: string
  hoverText?: string
  className?: string
  gpuLine?: boolean
}

export function RedactedScramble({
  idleText = '*****',
  hoverText = '[COMING SOON]',
  className,
  gpuLine = false,
}: RedactedScrambleProps) {
  const [display, setDisplay] = useState(idleText)
  const currentRef = useRef(idleText)
  const intervalRef = useRef<number | null>(null)

  const clearTimer = () => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }

  useEffect(() => clearTimer, [])

  useEffect(() => {
    if (gpuLine) notifyGpuTextDirty()
  }, [display, gpuLine])

  const scrambleTo = (target: string) => {
    clearTimer()

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      currentRef.current = target
      setDisplay(target)
      return
    }

    const startLen = currentRef.current.length
    const endLen = target.length
    const totalTicks = Math.max(startLen, endLen) + 5
    let tick = 0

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
        clearTimer()
        currentRef.current = target
        setDisplay(target)
      }
    }, FRAME_MS)
  }

  return (
    <span
      tabIndex={0}
      aria-label={hoverText}
      data-gpu-line={gpuLine ? '' : undefined}
      onMouseEnter={() => scrambleTo(hoverText)}
      onMouseLeave={() => scrambleTo(idleText)}
      onFocus={() => scrambleTo(hoverText)}
      onBlur={() => scrambleTo(idleText)}
      className={
        className ??
        'cursor-default select-none whitespace-nowrap tabular-nums text-foreground/45 transition-colors hover:text-foreground/75 focus-visible:text-foreground/75'
      }
    >
      {display}
    </span>
  )
}
