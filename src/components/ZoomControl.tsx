import { useStore } from '@tanstack/react-store'
import { useEffect, useRef } from 'react'
import {
  MAX_ZOOM,
  MIN_ZOOM,
  ZOOM_STEP,
  desktopStore,
  setZoom,
} from '../lib/desktop-store'

export function ZoomControl() {
  const zoom = useStore(desktopStore, (s) => s.zoom)
  const holdTimeoutRef = useRef<number | null>(null)
  const holdIntervalRef = useRef<number | null>(null)

  const stopHold = () => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current)
      holdTimeoutRef.current = null
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current)
      holdIntervalRef.current = null
    }
  }

  const startHold = (delta: number) => {
    stopHold()
    setZoom((prev) => prev + delta)
    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        setZoom((prev) => prev + delta)
      }, 120)
    }, 320)
  }

  useEffect(() => stopHold, [])

  const atMin = zoom <= MIN_ZOOM
  const atMax = zoom >= MAX_ZOOM
  const isDefault = zoom === 1

  return (
    <div
      role="group"
      aria-label="Background zoom"
      className="flex select-none items-center gap-1.5 text-hud uppercase tabular-nums tracking-wider text-foreground/45"
    >
      <span className="mr-0.5 text-foreground/35">ZOOM</span>
      <button
        type="button"
        aria-label="Zoom out"
        disabled={atMin}
        onPointerDown={(e) => {
          if (e.button !== 0 || atMin) return
          e.preventDefault()
          startHold(-ZOOM_STEP)
        }}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setZoom((prev) => prev - ZOOM_STEP)
          }
        }}
        className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer px-1 text-foreground/65 transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-25"
      >
        −
      </button>
      <button
        type="button"
        aria-label={
          isDefault ? `Zoom ${zoom.toFixed(1)}x` : 'Reset zoom to 1.0x'
        }
        title={isDefault ? undefined : 'Reset zoom'}
        disabled={isDefault}
        onClick={() => setZoom(1)}
        className={
          isDefault
            ? 'min-w-8 text-center text-foreground/55'
            : 'hover:animate-vhs-glitch focus-visible:animate-vhs-glitch min-w-8 cursor-pointer text-center text-foreground/85 transition-colors hover:text-foreground'
        }
      >
        {zoom.toFixed(1)}×
      </button>
      <button
        type="button"
        aria-label="Zoom in"
        disabled={atMax}
        onPointerDown={(e) => {
          if (e.button !== 0 || atMax) return
          e.preventDefault()
          startHold(ZOOM_STEP)
        }}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setZoom((prev) => prev + ZOOM_STEP)
          }
        }}
        className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer px-1 text-foreground/65 transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-25"
      >
        +
      </button>
    </div>
  )
}
