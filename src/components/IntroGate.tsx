import { useCallback, useEffect, useState } from 'react'
import { m } from '../paraglide/messages.js'

interface IntroGateProps {
  onEntered: () => void
}

export function IntroGate({ onEntered }: IntroGateProps) {
  const [exiting, setExiting] = useState(false)
  const [introGlitchSlot, setIntroGlitchSlot] = useState<number | null>(null)

  const handleEnter = useCallback(() => {
    if (exiting) return

    window.dispatchEvent(new Event('vhs:burst'))

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onEntered()
      return
    }

    setExiting(true)
    window.setTimeout(() => {
      onEntered()
    }, 220)
  }, [exiting, onEntered])

  // Allow Enter or Space to press Play on the intro screen
  useEffect(() => {
    if (exiting) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        handleEnter()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [exiting, handleEnter])

  // Random occasional VHS glitch pops on the intro screen (title, play control, or full burst)
  useEffect(() => {
    if (exiting) {
      setIntroGlitchSlot(null)
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let scheduleId = 0
    let clearId = 0

    const scheduleNext = (first = false) => {
      const delay = first ? 1200 + Math.random() * 1400 : 2200 + Math.random() * 4200
      scheduleId = window.setTimeout(() => {
        const slot = Math.floor(Math.random() * 3)
        setIntroGlitchSlot(slot)
        if (slot === 2) {
          window.dispatchEvent(new Event('vhs:burst'))
        }
        clearId = window.setTimeout(() => {
          setIntroGlitchSlot(null)
          scheduleNext(false)
        }, 240)
      }, delay)
    }

    scheduleNext(true)

    return () => {
      window.clearTimeout(scheduleId)
      window.clearTimeout(clearId)
    }
  }, [exiting])

  return (
    <main className="relative flex min-h-screen items-center justify-center p-6">
      <div
        className={
          exiting
            ? 'animate-vhs-intro-exit flex flex-col items-center'
            : 'animate-vhs-cut-in flex flex-col items-center'
        }
      >
        <div
          className={
            introGlitchSlot === 0 || introGlitchSlot === 2
              ? 'animate-vhs-glitch'
              : undefined
          }
        >
          <h1 className="animate-boil select-none text-xl font-bold uppercase tracking-[0.24em] sm:text-2xl">
            KIRDES.ME
          </h1>
        </div>

        <div
          className={
            introGlitchSlot === 1 || introGlitchSlot === 2
              ? 'animate-vhs-glitch relative mt-7 flex items-center justify-center'
              : 'relative mt-7 flex items-center justify-center'
          }
        >
          <button
            type="button"
            onClick={handleEnter}
            aria-label={m.intro_play_aria()}
            className="hover-vhs animate-boil flex h-10 w-10 cursor-pointer items-center justify-center text-foreground/80 transition-colors hover:text-foreground focus-visible:outline-none"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 16 16"
              fill="currentColor"
              aria-hidden="true"
            >
              <polygon points="3,2 14,8 3,14" />
            </svg>
          </button>

          <div
            aria-hidden="true"
            className="animate-boil pointer-events-none absolute top-4 left-full ml-1 flex items-end gap-1.5 select-none text-foreground/45"
          >
            <svg
              width="42"
              height="28"
              viewBox="0 0 42 28"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0"
            >
              <path d="M 38 22 C 24 24, 12 18, 4 7" />
              <path d="M 3.5 13.5 L 4 6.5 L 10.5 9" />
            </svg>
            <span className="pb-0.5 whitespace-nowrap text-[11px] leading-none tracking-wider">
              {m.intro_enter()}
            </span>
          </div>
        </div>
      </div>
    </main>
  )
}
