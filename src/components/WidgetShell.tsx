import { useStore } from '@tanstack/react-store'
import { useEffect, useRef, useState } from 'react'
import {
  closeWidget,
  desktopStore,
  expandMobileWidget,
  focusWidget,
  selectWidgetExpanded,
  toggleWidgetMinimized,
} from '../lib/desktop-store'
import type { ReactNode } from 'react'
import type { WidgetId } from '../lib/desktop-store'

const PANEL_PADDING = 12

interface WidgetShellProps {
  id: WidgetId
  title: ReactNode
  ariaLabel: string
  width: number
  fallbackPos?: { x: number; y: number }
  getInitialPos: (panelWidth: number) => { x: number; y: number }
  headerExtra?: ReactNode
  minimizable?: boolean
  children: ReactNode
}

export function WidgetShell({
  id,
  title,
  ariaLabel,
  width,
  fallbackPos = { x: 32, y: 240 },
  getInitialPos,
  headerExtra,
  minimizable = true,
  children,
}: WidgetShellProps) {
  const open = useStore(desktopStore, (s) => s.widgets[id])
  const focused = useStore(desktopStore, (s) => s.focusedWidget === id)
  const isMobile = useStore(desktopStore, (s) => s.isMobile)
  const expanded = useStore(desktopStore, (s) => selectWidgetExpanded(s, id))
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)

  const panelRef = useRef<HTMLDivElement>(null)
  const getInitialPosRef = useRef(getInitialPos)
  getInitialPosRef.current = getInitialPos

  const dragRef = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)

  // Compute initial desktop position once when first opened on desktop
  useEffect(() => {
    if (!open || isMobile || pos !== null) return
    setPos(getInitialPosRef.current(width))
  }, [open, isMobile, pos, width])

  // Keep panel clamped inside viewport on desktop resize
  useEffect(() => {
    if (!open || isMobile) return
    const clampOnResize = () => {
      setPos((prev) => {
        if (!prev) return prev
        const rect = panelRef.current?.getBoundingClientRect()
        const w = rect?.width ?? width
        const h = rect?.height ?? 200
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
  }, [open, isMobile, width])

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isMobile) return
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
    if (isMobile) return
    const drag = dragRef.current
    if (!drag) return
    const rect = panelRef.current?.getBoundingClientRect()
    const w = rect?.width ?? width
    const h = rect?.height ?? 200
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

  const handleTitleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isMobile) return
    if ((e.target as HTMLElement).closest('button')) return
    if (expanded) {
      toggleWidgetMinimized(id)
    } else {
      expandMobileWidget(id)
    }
  }

  if (!open) return null

  const labelLower = ariaLabel.toLowerCase()

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={ariaLabel}
      onPointerDown={() => focusWidget(id)}
      style={
        isMobile
          ? undefined
          : {
              width,
              left: pos?.x ?? fallbackPos.x,
              top: pos?.y ?? fallbackPos.y,
            }
      }
      className={[
        'animate-vhs-cut-in border bg-background/90 backdrop-blur-xs transition-colors duration-150 motion-reduce:transition-none',
        isMobile
          ? [
              'tilt-shadow pointer-events-auto w-full',
              expanded ? 'border-foreground/30' : 'border-foreground/20',
            ].join(' ')
          : [
              'fixed hidden md:block',
              focused
                ? 'z-30 border-foreground/30'
                : 'z-20 border-foreground/20',
            ].join(' '),
      ].join(' ')}
    >
      <div
        className={[
          'animate-boil flex flex-col text-hud uppercase tracking-wider',
          isMobile && !expanded ? 'px-3 py-2' : 'gap-2.5 p-3',
        ].join(' ')}
      >
        {/* Titlebar: draggable on desktop, tap-to-toggle cassette spine on mobile */}
        <div
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          onClick={handleTitleClick}
          className={[
            'flex items-center justify-between select-none',
            isMobile ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing',
            expanded ? 'border-b border-foreground/15 pb-2' : '',
          ].join(' ')}
        >
          <span className="flex items-center gap-1.5 text-foreground/75">
            <span aria-hidden="true" className="text-foreground/35">
              {isMobile ? (expanded ? '▾' : '▸') : '⋮⋮'}
            </span>
            <span>{title}</span>
          </span>

          <div className="flex items-center gap-2 text-foreground/50">
            {expanded && headerExtra}
            {minimizable && (
              <button
                type="button"
                onClick={() => toggleWidgetMinimized(id)}
                aria-label={
                  expanded ? `Minimize ${labelLower}` : `Expand ${labelLower}`
                }
                className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer transition-colors hover:text-foreground"
              >
                {expanded ? '[_]' : '[+]'}
              </button>
            )}
            <button
              type="button"
              onClick={() => closeWidget(id)}
              aria-label={`Close ${labelLower}`}
              className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer transition-colors hover:text-foreground"
            >
              [×]
            </button>
          </div>
        </div>

        {expanded && (
          <div
            className={
              isMobile
                ? 'flex max-h-[58dvh] flex-col gap-2.5 overflow-y-auto overscroll-contain'
                : 'flex flex-col gap-2.5'
            }
          >
            {children}
          </div>
        )}
      </div>
    </div>
  )
}
