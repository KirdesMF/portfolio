import { useEffect, useRef, useState } from 'react'

const EMAIL = 'hello@kirdes.me'
const AVAILABLE_TEXT = 'AVAILABLE'
const COPIED_TEXT = 'COPIED'
const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'
const FRAME_MS = 28
const HOLD_MS = 1800

export function CopyEmailButton() {
  const [status, setStatus] = useState('')
  const statusRef = useRef('')
  const hoveredRef = useRef(false)
  const copiedRef = useRef(false)
  const intervalRef = useRef<number | null>(null)
  const timeoutRef = useRef<number | null>(null)

  const clearIntervalOnly = () => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }

  const clearAllTimers = () => {
    clearIntervalOnly()
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }

  useEffect(() => clearAllTimers, [])

  const scrambleTo = (target: string, onDone?: () => void) => {
    clearIntervalOnly()

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      statusRef.current = target
      setStatus(target)
      onDone?.()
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
        } else {
          next +=
            SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
        }
      }

      statusRef.current = next
      setStatus(next)

      if (tick >= totalTicks) {
        clearIntervalOnly()
        statusRef.current = target
        setStatus(target)
        onDone?.()
      }
    }, FRAME_MS)
  }

  const handleEnter = () => {
    hoveredRef.current = true
    if (!copiedRef.current) {
      scrambleTo(AVAILABLE_TEXT)
    }
  }

  const handleLeave = () => {
    hoveredRef.current = false
    if (!copiedRef.current) {
      scrambleTo('')
    }
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = EMAIL
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      textarea.remove()
    }

    clearAllTimers()
    copiedRef.current = true
    scrambleTo(COPIED_TEXT, () => {
      timeoutRef.current = window.setTimeout(() => {
        copiedRef.current = false
        scrambleTo(hoveredRef.current ? AVAILABLE_TEXT : '')
      }, HOLD_MS)
    })
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onFocus={handleEnter}
      onBlur={handleLeave}
      aria-label={`Copy ${EMAIL} — available for work`}
      className="group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch flex cursor-pointer items-center gap-2 uppercase text-foreground/55 transition-colors hover:text-foreground focus-visible:outline-none"
    >
      <span className="vhs-strike">EMAIL</span>
      {status && (
        <span
          aria-live="polite"
          className="tabular-nums text-foreground/45"
        >
          [{status}]
        </span>
      )}
    </button>
  )
}
