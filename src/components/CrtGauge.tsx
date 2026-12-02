import { useRef } from 'react'

interface CrtGaugeProps {
  label: string
  valueDisplay: string
  value: number
  min: number
  max: number
  step: number
  segments?: number
  onChange: (value: number) => void
}

function clampAndSnap(raw: number, min: number, max: number, step: number) {
  const clamped = Math.max(min, Math.min(max, raw))
  const snapped = Math.round((clamped - min) / step) * step + min
  return Number(Math.max(min, Math.min(max, snapped)).toFixed(4))
}

export function CrtGauge({
  label,
  valueDisplay,
  value,
  min,
  max,
  step,
  segments = 16,
  onChange,
}: CrtGaugeProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  const ratio = max > min ? (value - min) / (max - min) : 0
  const filledCount = Math.round(ratio * segments)

  const updateFromClientX = (clientX: number) => {
    const track = trackRef.current
    if (!track) return
    const rect = track.getBoundingClientRect()
    if (rect.width <= 0) return
    const nextRatio = Math.max(
      0,
      Math.min(1, (clientX - rect.left) / rect.width),
    )
    const nextVal = clampAndSnap(min + nextRatio * (max - min), min, max, step)
    if (nextVal !== value) {
      onChange(nextVal)
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    draggingRef.current = true
    updateFromClientX(e.clientX)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    updateFromClientX(e.clientX)
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    draggingRef.current = false
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault()
      onChange(clampAndSnap(value + step, min, max, step))
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault()
      onChange(clampAndSnap(value - step, min, max, step))
    } else if (e.key === 'Home') {
      e.preventDefault()
      onChange(min)
    } else if (e.key === 'End') {
      e.preventDefault()
      onChange(max)
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-foreground/60">
        <span>{label}</span>
        <span className="tabular-nums text-foreground/85">{valueDisplay}</span>
      </div>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={valueDisplay}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className="group flex h-4 cursor-ew-resize select-none items-center gap-0.5 touch-none focus-visible:outline-none"
      >
        {Array.from({ length: segments }, (_, i) => {
          const isFilled = i < filledCount
          const isLeading = isFilled && i === filledCount - 1
          return (
            <span
              key={i}
              aria-hidden="true"
              className="flex h-full flex-1 items-center justify-center"
            >
              <span
                className={
                  isLeading
                    ? 'block h-3.5 w-full bg-foreground transition-colors'
                    : isFilled
                      ? 'block h-3.5 w-full bg-foreground/80 transition-colors group-hover:bg-foreground'
                      : 'block h-0.5 w-full bg-foreground/30 transition-colors group-hover:bg-foreground/45'
                }
              />
            </span>
          )
        })}
      </div>
    </div>
  )
}
