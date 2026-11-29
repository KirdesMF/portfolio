import { useCallback, useEffect, useRef, useState } from 'react'

const ROLES = [
  'SOFTWARE ENGINEER',
  'DESIGN ENGINEER',
  'FULLSTACK ENGINEER',
  'CREATIVE DEVELOPER',
] as const

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'
const FRAME_MS = 28
const CYCLE_MS = 5200

export function RoleScramble() {
  const [index, setIndex] = useState(0)
  const [display, setDisplay] = useState<string>(ROLES[0])
  const currentRef = useRef<string>(ROLES[0])
  const scrambleIdRef = useRef<number | null>(null)

  const scrambleTo = useCallback((target: string) => {
    if (scrambleIdRef.current !== null) {
      window.clearInterval(scrambleIdRef.current)
      scrambleIdRef.current = null
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      currentRef.current = target
      setDisplay(target)
      return
    }

    const startLen = currentRef.current.length
    const endLen = target.length
    const totalTicks = Math.max(startLen, endLen) + 6
    let tick = 0

    scrambleIdRef.current = window.setInterval(() => {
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
        if (scrambleIdRef.current !== null) {
          window.clearInterval(scrambleIdRef.current)
          scrambleIdRef.current = null
        }
        currentRef.current = target
        setDisplay(target)
      }
    }, FRAME_MS)
  }, [])

  useEffect(() => {
    const target = ROLES[index]
    if (currentRef.current !== target) {
      scrambleTo(target)
    }
  }, [index, scrambleTo])

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reducedMotion.matches) return

    const id = window.setInterval(() => {
      if (document.hidden || document.documentElement.dataset.vhs === 'paused') {
        return
      }
      setIndex((prev) => (prev + 1) % ROLES.length)
    }, CYCLE_MS)

    return () => {
      window.clearInterval(id)
    }
  }, [index])

  useEffect(() => {
    return () => {
      if (scrambleIdRef.current !== null) {
        window.clearInterval(scrambleIdRef.current)
      }
    }
  }, [])

  return (
    <button
      type="button"
      onClick={() => setIndex((prev) => (prev + 1) % ROLES.length)}
      aria-label={ROLES[index]}
      className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer select-none whitespace-nowrap text-[10px] uppercase tabular-nums tracking-wider text-foreground/45 transition-colors hover:text-foreground/80 focus-visible:outline-none sm:text-xs"
    >
      <span aria-hidden="true" className="mr-1.5 text-foreground/30">
        //
      </span>
      {display}
    </button>
  )
}
