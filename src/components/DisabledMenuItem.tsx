import { useEffect, useRef, useState } from 'react'

const HINT_TEXT = 'COMING SOON'
const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'
const FRAME_MS = 26

interface DisabledMenuItemProps {
  label: string
}

export function DisabledMenuItem({ label }: DisabledMenuItemProps) {
  const [status, setStatus] = useState('')
  const statusRef = useRef('')
  const intervalRef = useRef<number | null>(null)

  const clearTimer = () => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }

  useEffect(() => clearTimer, [])

  const scrambleTo = (target: string) => {
    clearTimer()

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      statusRef.current = target
      setStatus(target)
      return
    }

    const startLen = statusRef.current.length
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

      statusRef.current = next
      setStatus(next)

      if (tick >= totalTicks) {
        clearTimer()
        statusRef.current = target
        setStatus(target)
      }
    }, FRAME_MS)
  }

  return (
    <span
      aria-disabled="true"
      onMouseEnter={() => scrambleTo(HINT_TEXT)}
      onMouseLeave={() => scrambleTo('')}
      className="flex cursor-not-allowed select-none items-center gap-2 text-foreground/35"
    >
      <span className="vhs-cross">{label}</span>
      {status && (
        <span className="tabular-nums text-foreground/40">[{status}]</span>
      )}
    </span>
  )
}
