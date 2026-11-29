import { useEffect, useRef, useState } from 'react'
import type { PlaybackSpeed } from './OscilloscopeWidget'
import { WireframeCone } from './WireframeCone'

interface ComingSoonWidgetProps {
  title: 'LAB' | 'WORK'
  open: boolean
  focused: boolean
  speed: PlaybackSpeed
  onFocus: () => void
  onClose: () => void
}

const PANEL_WIDTH = 248
const PANEL_PADDING = 12
const MARQUEE_TEXT = 'COMING SOON · '

export function ComingSoonWidget({
  title,
  open,
  focused,
  speed,
  onFocus,
  onClose,
}: ComingSoonWidgetProps) {
  const [minimized, setMinimized] = useState(false)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)

  const panelRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)

  // Place cleanly around the center eyeball (LAB bottom-left, WORK top-right)
  useEffect(() => {
    if (!open || pos !== null) return
    const eyeOffsetX = Math.round(Math.min(window.innerHeight * 0.11, 96))
    const rawX =
      title === 'LAB'
        ? Math.round(window.innerWidth * 0.5 - PANEL_WIDTH - eyeOffsetX)
        : Math.round(window.innerWidth * 0.5 + eyeOffsetX)
    const rawY =
      title === 'LAB'
        ? Math.round(window.innerHeight * 0.5 + 36)
        : Math.round(window.innerHeight * 0.5 - 165)

    setPos({
      x: Math.max(
        PANEL_PADDING,
        Math.min(window.innerWidth - PANEL_WIDTH - PANEL_PADDING, rawX),
      ),
      y: Math.max(72, Math.min(window.innerHeight - 220, rawY)),
    })
  }, [open, pos, title])

  useEffect(() => {
    if (!open) return
    const clampOnResize = () => {
      setPos((prev) => {
        if (!prev) return prev
        const rect = panelRef.current?.getBoundingClientRect()
        const w = rect?.width ?? PANEL_WIDTH
        const h = rect?.height ?? 190
        return {
          x: Math.max(
            PANEL_PADDING,
            Math.min(window.innerWidth - w - PANEL_PADDING, prev.x),
          ),
          y: Math.max(
            PANEL_PADDING,
            Math.min(window.innerHeight - h - PANEL_PADDING, prev.y),
          ),
        }
      })
    }
    window.addEventListener('resize', clampOnResize, { passive: true })
    return () => window.removeEventListener('resize', clampOnResize)
  }, [open])

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return
    if (!pos) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: pos.x,
      originY: pos.y,
    }
  }

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const rect = panelRef.current?.getBoundingClientRect()
    const w = rect?.width ?? PANEL_WIDTH
    const h = rect?.height ?? 190
    const nextX = drag.originX + (e.clientX - drag.startX)
    const nextY = drag.originY + (e.clientY - drag.startY)
    setPos({
      x: Math.max(
        PANEL_PADDING,
        Math.min(window.innerWidth - w - PANEL_PADDING, nextX),
      ),
      y: Math.max(
        PANEL_PADDING,
        Math.min(window.innerHeight - h - PANEL_PADDING, nextY),
      ),
    })
  }

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return
    dragRef.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  if (!open) return null

  const marqueeChunk = MARQUEE_TEXT.repeat(4)

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={title}
      onPointerDown={onFocus}
      style={{
        width: PANEL_WIDTH,
        left: pos?.x ?? 32,
        top: pos?.y ?? 240,
      }}
      className={[
        'animate-vhs-cut-in fixed border bg-background/85 backdrop-blur-[3px] transition-[border-color] duration-150 motion-reduce:transition-none',
        focused ? 'z-30 border-foreground/30' : 'z-20 border-foreground/20',
      ].join(' ')}
    >
      <div className="animate-boil flex flex-col gap-2.5 p-3 text-[11px] uppercase tracking-wider">
        {/* Draggable titlebar */}
        <div
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          className="flex cursor-grab items-center justify-between border-b border-foreground/15 pb-2 select-none active:cursor-grabbing"
        >
          <span className="flex items-center gap-1.5 text-foreground/75">
            <span aria-hidden="true" className="text-foreground/35">
              ⋮⋮
            </span>
            <span>{title}</span>
          </span>

          <div className="flex items-center gap-2 text-foreground/50">
            <button
              type="button"
              onClick={() => setMinimized((min) => !min)}
              aria-label={minimized ? `Expand ${title}` : `Minimize ${title}`}
              className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer transition-colors hover:text-foreground"
            >
              {minimized ? '[+]' : '[_]'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer transition-colors hover:text-foreground"
            >
              [×]
            </button>
          </div>
        </div>

        {!minimized && (
          <>
            {/* Rotating 3D wireframe construction cone */}
            <div className="flex items-center justify-center border border-foreground/15 bg-foreground/[0.02] py-3">
              <WireframeCone size={118} speed={speed} />
            </div>

            {/* Seamless scrolling COMING SOON marquee band */}
            <div
              aria-label="Coming soon"
              className="overflow-hidden border-y border-foreground/20 bg-foreground/[0.04] py-1 select-none"
            >
              <div className="animate-vhs-marquee flex w-max whitespace-nowrap text-[10px] tracking-[0.2em] text-foreground/75 will-change-transform">
                <span aria-hidden="true" className="pr-0">
                  {marqueeChunk}
                </span>
                <span aria-hidden="true" className="pr-0">
                  {marqueeChunk}
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
