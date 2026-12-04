import { useStore } from '@tanstack/react-store'
import { useEffect, useRef, useState } from 'react'
import { desktopStore } from '../lib/desktop-store'
import { subscribeMagnetCharge } from '../lib/vhs-signal'
import type { RefObject } from 'react'

function formatCoord(value: number) {
  return String(Math.max(0, Math.round(value))).padStart(4, '0')
}

export function MousePosition({ glitching = false }: { glitching?: boolean }) {
  const showMousePos = useStore(desktopStore, (s) => s.showMousePos)
  const [pointerFine, setPointerFine] = useState(false)
  const enabled = showMousePos && pointerFine

  const containerRef = useRef<HTMLDivElement>(null)
  const leftRef = useRef<HTMLDivElement>(null)
  const rightRef = useRef<HTMLDivElement>(null)
  const topRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const xValueRef = useRef<HTMLSpanElement>(null)
  const yValueRef = useRef<HTMLSpanElement>(null)

  const leftCapRef = useRef<HTMLSpanElement>(null)
  const rightCapRef = useRef<HTMLSpanElement>(null)
  const topCapRef = useRef<HTMLSpanElement>(null)
  const bottomCapRef = useRef<HTMLSpanElement>(null)

  const leftLineRef = useRef<HTMLSpanElement>(null)
  const rightLineRef = useRef<HTMLSpanElement>(null)
  const topLineRef = useRef<HTMLSpanElement>(null)
  const bottomLineRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const media = window.matchMedia('(hover: hover) and (pointer: fine)')
    const sync = () => setPointerFine(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (!enabled) return

    const IDLE_MS = 2500
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let rafId = 0
    let idleTimer = 0
    let currentX = window.innerWidth * 0.5
    let currentY = window.innerHeight * 0.5
    let targetX = currentX
    let targetY = currentY
    let isIdle = true
    let enteringGlide = false
    let lastNow = performance.now()

    let leftTip = 0
    let rightTip = 0
    let topTip = 0
    let bottomTip = 0

    const applyPosition = (x: number, y: number) => {
      if (leftRef.current) {
        leftRef.current.style.transform = `translate3d(0, ${y}px, 0) translateY(-50%)`
      }
      if (rightRef.current) {
        rightRef.current.style.transform = `translate3d(0, ${y}px, 0) translateY(-50%)`
      }
      if (topRef.current) {
        topRef.current.style.transform = `translate3d(${x}px, 0, 0) translateX(-50%)`
      }
      if (bottomRef.current) {
        bottomRef.current.style.transform = `translate3d(${x}px, 0, 0) translateX(-50%)`
      }
      if (leftLineRef.current) {
        leftLineRef.current.style.width = `${Math.max(0, x - leftTip)}px`
      }
      if (rightLineRef.current) {
        rightLineRef.current.style.width = `${Math.max(0, window.innerWidth - x - rightTip)}px`
      }
      if (topLineRef.current) {
        topLineRef.current.style.height = `${Math.max(0, y - topTip)}px`
      }
      if (bottomLineRef.current) {
        bottomLineRef.current.style.height = `${Math.max(0, window.innerHeight - y - bottomTip)}px`
      }
      if (xValueRef.current) {
        xValueRef.current.textContent = formatCoord(x)
      }
      if (yValueRef.current) {
        yValueRef.current.textContent = formatCoord(y)
      }
    }

    const measure = () => {
      if (leftCapRef.current) {
        leftTip = leftCapRef.current.getBoundingClientRect().right
      }
      if (rightCapRef.current) {
        rightTip =
          window.innerWidth - rightCapRef.current.getBoundingClientRect().left
      }
      if (topCapRef.current) {
        topTip = topCapRef.current.getBoundingClientRect().bottom
      }
      if (bottomCapRef.current) {
        bottomTip =
          window.innerHeight - bottomCapRef.current.getBoundingClientRect().top
      }
      if (isIdle) {
        targetX = window.innerWidth * 0.5
        targetY = window.innerHeight * 0.5
        startAnim()
      } else {
        applyPosition(currentX, currentY)
      }
    }

    const step = (now: number) => {
      rafId = 0
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now

      if (reducedMotion.matches) {
        currentX = targetX
        currentY = targetY
        applyPosition(currentX, currentY)
        return
      }

      // Smooth glide to center on idle & smooth glide-in on resume; crisp tracking once caught up
      const rate = isIdle ? 5.5 : enteringGlide ? 8.5 : 22
      const factor = 1 - Math.exp(-rate * dt)
      currentX += (targetX - currentX) * factor
      currentY += (targetY - currentY) * factor

      const dist = Math.hypot(targetX - currentX, targetY - currentY)
      if (dist < 4 && enteringGlide) {
        enteringGlide = false
      }
      if (dist < 0.35) {
        currentX = targetX
        currentY = targetY
        enteringGlide = false
        applyPosition(currentX, currentY)
        return
      }

      applyPosition(currentX, currentY)
      rafId = window.requestAnimationFrame(step)
    }

    const startAnim = () => {
      if (!rafId) {
        lastNow = performance.now()
        rafId = window.requestAnimationFrame(step)
      }
    }

    measure()
    applyPosition(currentX, currentY)
    if (containerRef.current) {
      containerRef.current.style.opacity = '1'
    }

    let isHolding = false

    const scheduleIdleCenter = () => {
      window.clearTimeout(idleTimer)
      if (isHolding) return
      idleTimer = window.setTimeout(() => {
        if (isHolding) return
        isIdle = true
        enteringGlide = false
        targetX = window.innerWidth * 0.5
        targetY = window.innerHeight * 0.5
        startAnim()
      }, IDLE_MS)
    }

    const handleMove = (event: MouseEvent) => {
      if (isIdle) {
        isIdle = false
        enteringGlide = true
      }
      targetX = event.clientX
      targetY = event.clientY
      startAnim()
      scheduleIdleCenter()
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      isHolding = true
      window.clearTimeout(idleTimer)
      if (isIdle) {
        isIdle = false
        enteringGlide = true
      }
      targetX = event.clientX
      targetY = event.clientY
      startAnim()
    }

    const handlePointerRelease = () => {
      if (!isHolding) return
      isHolding = false
      scheduleIdleCenter()
    }

    window.addEventListener('mousemove', handleMove, { passive: true })
    window.addEventListener('pointerdown', handlePointerDown, { passive: true })
    window.addEventListener('pointerup', handlePointerRelease, {
      passive: true,
    })
    window.addEventListener('pointercancel', handlePointerRelease, {
      passive: true,
    })
    window.addEventListener('blur', handlePointerRelease)
    window.addEventListener('resize', measure, { passive: true })

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.clearTimeout(idleTimer)
      window.removeEventListener('mousemove', handleMove)
      window.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('pointerup', handlePointerRelease)
      window.removeEventListener('pointercancel', handlePointerRelease)
      window.removeEventListener('blur', handlePointerRelease)
      window.removeEventListener('resize', measure)
    }
  }, [enabled])

  // Animate crosshair lines with CRT warp colors flowing edge -> cursor during hold,
  // and blasting cursor -> edges on degauss release
  useEffect(() => {
    if (!enabled) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const lines: ReadonlyArray<{
      ref: RefObject<HTMLSpanElement | null>
      dir: string
    }> = [
      { ref: leftLineRef, dir: 'to right' },
      { ref: rightLineRef, dir: 'to left' },
      { ref: topLineRef, dir: 'to bottom' },
      { ref: bottomLineRef, dir: 'to top' },
    ]

    const clearLines = () => {
      for (const { ref } of lines) {
        if (ref.current) ref.current.style.backgroundImage = ''
      }
    }

    const unsubscribe = subscribeMagnetCharge(
      ({ charge, degaussPhase, degaussPower, time }) => {
        if (charge <= 0.002 && degaussPhase <= 0.002) {
          clearLines()
          return
        }

        const buildGradient = (dir: string) => {
          if (charge > 0.002) {
            // Energy flows inward from edge (0%) toward cursor (100%)
            const speed = 1.15 + charge * 1.35
            const head = ((time * speed) % 1) * 100
            const tail = Math.max(0, head - (18 + charge * 22))
            const mid = Math.max(0, head - (7 + charge * 10))
            const lead = Math.min(100, head + 5)
            const aPeak = Math.round((28 + charge * 62) * 10) / 10
            const aMid = Math.round((20 + charge * 52) * 10) / 10
            const aTip = Math.round(charge * 48 * 10) / 10
            return `linear-gradient(${dir}, color-mix(in oklch, var(--foreground) 14%, transparent) 0%, transparent ${tail.toFixed(1)}%, color-mix(in oklch, var(--vhs-chroma-cyan) ${aMid}%, transparent) ${mid.toFixed(1)}%, color-mix(in oklch, var(--vhs-chroma-magenta) ${aPeak}%, transparent) ${head.toFixed(1)}%, transparent ${lead.toFixed(1)}%, color-mix(in oklch, var(--vhs-chroma-red) ${aTip}%, transparent) 100%)`
          }

          // Degauss blast shoots outward from cursor (100%) back to edge (0%)
          const decay = (1 - degaussPhase) * (1 - degaussPhase) * degaussPower
          const head = (1 - degaussPhase) * 100
          const lead = Math.max(0, head - 8)
          const mid = Math.min(100, head + 10)
          const tail = Math.min(100, head + 26)
          const aPeak = Math.round(Math.min(95, decay * 105) * 10) / 10
          const aTrail = Math.round(Math.min(80, decay * 78) * 10) / 10
          return `linear-gradient(${dir}, color-mix(in oklch, var(--foreground) 14%, transparent) 0%, transparent ${lead.toFixed(1)}%, color-mix(in oklch, var(--vhs-chroma-cyan) ${aPeak}%, transparent) ${head.toFixed(1)}%, color-mix(in oklch, var(--vhs-chroma-magenta) ${aTrail}%, transparent) ${mid.toFixed(1)}%, transparent ${tail.toFixed(1)}%)`
        }

        for (const { ref, dir } of lines) {
          if (ref.current) {
            ref.current.style.backgroundImage = buildGradient(dir)
          }
        }
      },
    )

    return () => {
      unsubscribe()
      clearLines()
    }
  }, [enabled])

  if (!enabled) return null

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{ opacity: 0 }}
      className="pointer-events-none fixed inset-0 z-30 select-none font-mono text-2xs leading-none text-foreground/45 transition-opacity duration-150"
    >
      <div
        ref={leftRef}
        className="absolute top-0 left-2 flex items-center will-change-transform"
      >
        <span className={glitching ? 'animate-vhs-glitch' : undefined}>
          <span className="animate-boil-live flex items-center gap-1.5">
            <span ref={xValueRef} className="tabular-nums">
              0000
            </span>
            <span>X</span>
            <span className="flex items-center">
              <span className="h-2 w-px bg-foreground/30" />
              <span ref={leftCapRef} className="h-px w-2.5 bg-foreground/30" />
            </span>
          </span>
        </span>
        <span
          ref={leftLineRef}
          className="h-px bg-gradient-to-r from-foreground/15 via-foreground/5 to-transparent"
        />
      </div>

      <div
        ref={rightRef}
        className="absolute top-0 right-2 flex items-center will-change-transform"
      >
        <span
          ref={rightLineRef}
          className="h-px bg-gradient-to-l from-foreground/15 via-foreground/5 to-transparent"
        />
        <span className={glitching ? 'animate-vhs-glitch' : undefined}>
          <span className="animate-boil-live flex items-center gap-1.5">
            <span className="flex items-center">
              <span ref={rightCapRef} className="h-px w-2.5 bg-foreground/30" />
              <span className="h-2 w-px bg-foreground/30" />
            </span>
            <span>Y</span>
            <span ref={yValueRef} className="tabular-nums">
              0000
            </span>
          </span>
        </span>
      </div>

      <div
        ref={topRef}
        className="absolute top-2 left-0 flex flex-col items-center will-change-transform"
      >
        <span className={glitching ? 'animate-vhs-glitch' : undefined}>
          <span className="animate-boil-live flex flex-col items-center">
            <span className="h-px w-2 bg-foreground/30" />
            <span ref={topCapRef} className="h-2.5 w-px bg-foreground/30" />
          </span>
        </span>
        <span
          ref={topLineRef}
          className="w-px bg-gradient-to-b from-foreground/15 via-foreground/5 to-transparent"
        />
      </div>

      <div
        ref={bottomRef}
        className="absolute bottom-2 left-0 flex flex-col items-center will-change-transform"
      >
        <span
          ref={bottomLineRef}
          className="w-px bg-gradient-to-t from-foreground/15 via-foreground/5 to-transparent"
        />
        <span className={glitching ? 'animate-vhs-glitch' : undefined}>
          <span className="animate-boil-live flex flex-col items-center">
            <span ref={bottomCapRef} className="h-2.5 w-px bg-foreground/30" />
            <span className="h-px w-2 bg-foreground/30" />
          </span>
        </span>
      </div>
    </div>
  )
}
