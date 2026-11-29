import { useEffect, useRef, useState } from 'react'
import { useStore } from '@tanstack/react-store'
import { desktopStore } from '../lib/desktop-store'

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

    let rafId = 0
    let pendingX = 0
    let pendingY = 0
    let visible = false

    let leftTip = 0
    let rightTip = 0
    let topTip = 0
    let bottomTip = 0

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
    }

    measure()

    const setVisible = (next: boolean) => {
      if (visible === next) return
      visible = next
      if (containerRef.current) {
        containerRef.current.style.opacity = next ? '1' : '0'
      }
    }

    const flush = () => {
      rafId = 0
      if (leftRef.current) {
        leftRef.current.style.transform = `translate3d(0, ${pendingY}px, 0) translateY(-50%)`
      }
      if (rightRef.current) {
        rightRef.current.style.transform = `translate3d(0, ${pendingY}px, 0) translateY(-50%)`
      }
      if (topRef.current) {
        topRef.current.style.transform = `translate3d(${pendingX}px, 0, 0) translateX(-50%)`
      }
      if (bottomRef.current) {
        bottomRef.current.style.transform = `translate3d(${pendingX}px, 0, 0) translateX(-50%)`
      }
      if (leftLineRef.current) {
        leftLineRef.current.style.width = `${Math.max(0, pendingX - leftTip)}px`
      }
      if (rightLineRef.current) {
        rightLineRef.current.style.width = `${Math.max(0, window.innerWidth - pendingX - rightTip)}px`
      }
      if (topLineRef.current) {
        topLineRef.current.style.height = `${Math.max(0, pendingY - topTip)}px`
      }
      if (bottomLineRef.current) {
        bottomLineRef.current.style.height = `${Math.max(0, window.innerHeight - pendingY - bottomTip)}px`
      }
      if (xValueRef.current) {
        xValueRef.current.textContent = formatCoord(pendingX)
      }
      if (yValueRef.current) {
        yValueRef.current.textContent = formatCoord(pendingY)
      }
    }

    const handleMove = (event: MouseEvent) => {
      pendingX = event.clientX
      pendingY = event.clientY
      setVisible(true)
      if (!rafId) {
        rafId = window.requestAnimationFrame(flush)
      }
    }

    const handleLeave = () => {
      setVisible(false)
    }

    window.addEventListener('mousemove', handleMove, { passive: true })
    window.addEventListener('resize', measure, { passive: true })
    document.documentElement.addEventListener('mouseleave', handleLeave)
    window.addEventListener('blur', handleLeave)

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('mousemove', handleMove)
      window.removeEventListener('resize', measure)
      document.documentElement.removeEventListener('mouseleave', handleLeave)
      window.removeEventListener('blur', handleLeave)
    }
  }, [enabled])

  if (!enabled) return null

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{ opacity: 0 }}
      className="pointer-events-none fixed inset-0 z-30 select-none font-mono text-[11px] leading-none text-foreground/45 transition-opacity duration-150"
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
