import { useEffect, useRef, useState } from 'react'

const MIN_ZOOM = 0.4
const MAX_ZOOM = 2.4
const ZOOM_STEP = 0.2

function clampZoom(value: number) {
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)) * 10) / 10
}

function emitZoom(value: number) {
  document.documentElement.dataset.vhsZoom = value.toFixed(2)
  window.dispatchEvent(new CustomEvent('vhs:zoom', { detail: value }))
}

export function ZoomControl() {
  const [zoom, setZoom] = useState(1)
  const holdTimeoutRef = useRef<number | null>(null)
  const holdIntervalRef = useRef<number | null>(null)

  const updateZoom = (updater: (prev: number) => number) => {
    setZoom((prev) => {
      const next = clampZoom(updater(prev))
      if (next !== prev) emitZoom(next)
      return next
    })
  }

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
    updateZoom((prev) => prev + delta)
    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        updateZoom((prev) => prev + delta)
      }, 120)
    }, 320)
  }

  useEffect(() => {
    document.documentElement.dataset.vhsZoom = '1.00'
    return () => {
      stopHold()
      delete document.documentElement.dataset.vhsZoom
    }
  }, [])

  const atMin = zoom <= MIN_ZOOM
  const atMax = zoom >= MAX_ZOOM
  const isDefault = zoom === 1

  return (
    <div
      role="group"
      aria-label="Background zoom"
      className="flex select-none items-center gap-1.5 text-[11px] uppercase tabular-nums tracking-wider text-foreground/45"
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
            updateZoom((prev) => prev - ZOOM_STEP)
          }
        }}
        className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer px-1 text-foreground/65 transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-25"
      >
        −
      </button>
      <button
        type="button"
        aria-label={isDefault ? `Zoom ${zoom.toFixed(1)}x` : 'Reset zoom to 1.0x'}
        title={isDefault ? undefined : 'Reset zoom'}
        disabled={isDefault}
        onClick={() => updateZoom(() => 1)}
        className={
          isDefault
            ? 'min-w-[3.2ch] text-center text-foreground/55'
            : 'hover:animate-vhs-glitch focus-visible:animate-vhs-glitch min-w-[3.2ch] cursor-pointer text-center text-foreground/85 transition-colors hover:text-foreground'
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
            updateZoom((prev) => prev + ZOOM_STEP)
          }
        }}
        className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer px-1 text-foreground/65 transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-25"
      >
        +
      </button>
    </div>
  )
}
