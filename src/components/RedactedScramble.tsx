import { useCallback, useEffect, useRef, useState } from 'react'
import { notifyGpuTextDirty } from '../lib/gpu-text-layer'

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-*[]'
const FRAME_MS = 26

interface RedactedScrambleProps {
  idleText?: string
  hoverText?: string
  revealed?: boolean
  className?: string
  gpuLine?: boolean
}

export function RedactedScramble({
  idleText = '*****',
  hoverText = '[COMING SOON]',
  revealed,
  className,
  gpuLine = false,
}: RedactedScrambleProps) {
  const isControlled = revealed !== undefined
  const [display, setDisplay] = useState(revealed ? hoverText : idleText)
  const currentRef = useRef(revealed ? hoverText : idleText)
  const intervalRef = useRef<number | null>(null)
  const hasMountedRef = useRef(false)

  const clearTimer = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  useEffect(() => clearTimer, [clearTimer])

  useEffect(() => {
    if (gpuLine) notifyGpuTextDirty()
  }, [display, gpuLine])

  const scrambleTo = useCallback(
    (target: string) => {
      clearTimer()

      if (
        window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.dataset.vhs === 'paused'
      ) {
        currentRef.current = target
        setDisplay(target)
        return
      }

      const startLen = currentRef.current.length
      const endLen = target.length
      const totalTicks = Math.max(startLen, endLen) + 5
      let tick = 0

      intervalRef.current = window.setInterval(() => {
        if (document.documentElement.dataset.vhs === 'paused') return
        tick += 1
        const progress = Math.min(1, tick / totalTicks)
        const resolvedCount = Math.floor(progress * endLen)
        const currentLen = Math.round(
          startLen + (endLen - startLen) * progress,
        )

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
    },
    [clearTimer],
  )

  useEffect(() => {
    if (!isControlled) return
    if (!hasMountedRef.current) {
      hasMountedRef.current = true
      return
    }
    scrambleTo(revealed ? hoverText : idleText)
  }, [isControlled, revealed, hoverText, idleText, scrambleTo])

  return (
    <span
      tabIndex={isControlled ? undefined : 0}
      aria-label={isControlled ? undefined : hoverText}
      aria-hidden={isControlled ? true : undefined}
      data-gpu-line={gpuLine ? '' : undefined}
      onMouseEnter={isControlled ? undefined : () => scrambleTo(hoverText)}
      onMouseLeave={isControlled ? undefined : () => scrambleTo(idleText)}
      onFocus={isControlled ? undefined : () => scrambleTo(hoverText)}
      onBlur={isControlled ? undefined : () => scrambleTo(idleText)}
      className={
        className ??
        'cursor-default select-none whitespace-nowrap tabular-nums text-foreground/45 transition-colors hover:text-foreground/75 focus-visible:text-foreground/75'
      }
    >
      {display}
    </span>
  )
}
