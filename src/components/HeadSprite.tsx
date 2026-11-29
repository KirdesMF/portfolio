import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import headSpriteUrl from '../assets/head.png'

interface HeadSpriteProps {
  size?: number
  frames?: number
  durationSeconds?: number
  boil?: boolean
  glitch?: boolean
  className?: string
}

export function HeadSprite({
  size = 56,
  frames = 8,
  durationSeconds = 1.8,
  boil = true,
  glitch = true,
  className,
}: HeadSpriteProps) {
  const filterId = `vhs-sprite-ink-${useId().replace(/:/g, '')}`
  const [glitching, setGlitching] = useState(false)
  const clearTimerRef = useRef<number | null>(null)

  const triggerGlitch = () => {
    if (!glitch) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (document.documentElement.dataset.vhs === 'paused') return
    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current)
    }
    setGlitching(true)
    clearTimerRef.current = window.setTimeout(() => {
      setGlitching(false)
      clearTimerRef.current = null
    }, 240)
  }

  useEffect(() => {
    if (!glitch) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let scheduleId = 0

    const scheduleNext = () => {
      const speed = Number(document.documentElement.dataset.vhsSpeed) || 1
      const delay = (3200 + Math.random() * 5800) / Math.max(0.5, speed)
      scheduleId = window.setTimeout(() => {
        if (
          !reducedMotion.matches &&
          !document.hidden &&
          document.documentElement.dataset.vhs !== 'paused'
        ) {
          triggerGlitch()
        }
        scheduleNext()
      }, delay)
    }

    scheduleNext()
    const onBurst = () => triggerGlitch()
    window.addEventListener('vhs:burst', onBurst)

    return () => {
      window.clearTimeout(scheduleId)
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current)
      }
      window.removeEventListener('vhs:burst', onBurst)
    }
  }, [glitch])

  const stripStyle = {
    width: `${frames * 100}%`,
    '--sprite-frames': frames,
    '--sprite-duration': `${durationSeconds}s`,
  } as CSSProperties

  return (
    <div
      aria-hidden="true"
      onMouseEnter={triggerGlitch}
      style={{ width: size, height: size }}
      className={['relative select-none overflow-hidden', className]
        .filter(Boolean)
        .join(' ')}
    >
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute h-0 w-0 overflow-hidden"
      >
        <defs>
          <filter
            id={filterId}
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            {/* Map black ink (0,0,0,1) -> alpha 1, white fill (1,1,1,1) -> alpha 0, transparent -> alpha 0 */}
            <feColorMatrix
              type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -0.3333 -0.3333 -0.3333 1 0"
              result="inkAlpha"
            />
            <feFlood
              style={{ floodColor: 'var(--foreground)' }}
              result="inkColor"
            />
            <feComposite in="inkColor" in2="inkAlpha" operator="in" />
          </filter>
        </defs>
      </svg>

      <div className={glitching ? 'animate-vhs-glitch h-full w-full' : 'h-full w-full'}>
        <div className={boil ? 'animate-boil h-full w-full' : 'h-full w-full'}>
          <div
            style={{ filter: `url(#${filterId})` }}
            className="h-full w-full overflow-hidden"
          >
            <img
              src={headSpriteUrl}
              alt=""
              draggable={false}
              style={stripStyle}
              className="animate-vhs-sprite will-change-transform pointer-events-none block h-full max-w-none"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
