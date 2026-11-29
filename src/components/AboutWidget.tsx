import { useEffect, useRef, useState } from 'react'
import { getLocale } from '../paraglide/runtime.js'
import { HeadSprite } from './HeadSprite'

interface AboutWidgetProps {
  open: boolean
  focused: boolean
  onFocus: () => void
  onClose: () => void
}

const PANEL_WIDTH = 416
const PANEL_PADDING = 12

export function AboutWidget({
  open,
  focused,
  onFocus,
  onClose,
}: AboutWidgetProps) {
  const locale = getLocale()
  const [minimized, setMinimized] = useState(false)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)

  const panelRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)

  // Place cleanly to the top-left of the center moon on first open
  useEffect(() => {
    if (!open || pos !== null) return
    const moonOffsetX = Math.round(Math.min(window.innerHeight * 0.11, 96))
    const x = Math.max(
      PANEL_PADDING,
      Math.min(
        window.innerWidth - PANEL_WIDTH - PANEL_PADDING,
        Math.round(window.innerWidth * 0.5 - PANEL_WIDTH - moonOffsetX),
      ),
    )
    const y = Math.max(
      72,
      Math.min(
        window.innerHeight - 190,
        Math.round(window.innerHeight * 0.5 - 155),
      ),
    )
    setPos({ x, y })
  }, [open, pos])

  useEffect(() => {
    if (!open) return
    const clampOnResize = () => {
      setPos((prev) => {
        if (!prev) return prev
        const rect = panelRef.current?.getBoundingClientRect()
        const w = rect?.width ?? PANEL_WIDTH
        const h = rect?.height ?? 160
        return {
          x: Math.max(PANEL_PADDING, Math.min(window.innerWidth - w - PANEL_PADDING, prev.x)),
          y: Math.max(PANEL_PADDING, Math.min(window.innerHeight - h - PANEL_PADDING, prev.y)),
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
    const h = rect?.height ?? 160
    const nextX = drag.originX + (e.clientX - drag.startX)
    const nextY = drag.originY + (e.clientY - drag.startY)
    setPos({
      x: Math.max(PANEL_PADDING, Math.min(window.innerWidth - w - PANEL_PADDING, nextX)),
      y: Math.max(PANEL_PADDING, Math.min(window.innerHeight - h - PANEL_PADDING, nextY)),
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

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Bio"
      onPointerDown={onFocus}
      style={{
        width: PANEL_WIDTH,
        left: pos?.x ?? 32,
        top: pos?.y ?? 320,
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
            <span>BIO</span>
          </span>

          <div className="flex items-center gap-2 text-foreground/50">
            <button
              type="button"
              onClick={() => setMinimized((m) => !m)}
              aria-label={minimized ? 'Expand bio' : 'Minimize bio'}
              className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer transition-colors hover:text-foreground"
            >
              {minimized ? '[+]' : '[_]'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close bio"
              className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer transition-colors hover:text-foreground"
            >
              [×]
            </button>
          </div>
        </div>

        {!minimized && (
          <>
            <div className="flex items-stretch gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-2 normal-case leading-relaxed tracking-normal text-foreground/75">
                <p>
                  {locale === 'fr'
                    ? "Ingénieur logiciel basé en France. Je conçois des interfaces web fullstack, des shaders et du motion interactif."
                    : 'Design-minded software engineer based in France. Crafting fullstack web apps, shaders & interactive motion.'}
                </p>
                <p className="text-foreground/65">
                  {locale === 'fr' ? (
                    <>
                      Découvrez mes projets open-source sur{' '}
                      <span className="whitespace-nowrap">
                        <a
                          href="/github"
                          target="_blank"
                          rel="noreferrer"
                          className="hover-vhs text-foreground"
                        >
                          GitHub
                        </a>
                        .
                      </span>{' '}
                      Retrouvez-moi sur{' '}
                      <span className="whitespace-nowrap">
                        <a
                          href="/x"
                          target="_blank"
                          rel="noreferrer"
                          className="hover-vhs text-foreground"
                        >
                          X
                        </a>
                        ,
                      </span>{' '}
                      <a
                        href="/linkedin"
                        target="_blank"
                        rel="noreferrer"
                        className="hover-vhs text-foreground"
                      >
                        LinkedIn
                      </a>{' '}
                      ou{' '}
                      <span className="whitespace-nowrap">
                        <a
                          href="mailto:hello@kirdes.me"
                          className="hover-vhs text-foreground"
                        >
                          par email
                        </a>
                        .
                      </span>
                    </>
                  ) : (
                    <>
                      Browse my open-source projects on{' '}
                      <span className="whitespace-nowrap">
                        <a
                          href="/github"
                          target="_blank"
                          rel="noreferrer"
                          className="hover-vhs text-foreground"
                        >
                          GitHub
                        </a>
                        .
                      </span>{' '}
                      Find me on{' '}
                      <span className="whitespace-nowrap">
                        <a
                          href="/x"
                          target="_blank"
                          rel="noreferrer"
                          className="hover-vhs text-foreground"
                        >
                          X
                        </a>
                        ,
                      </span>{' '}
                      <a
                        href="/linkedin"
                        target="_blank"
                        rel="noreferrer"
                        className="hover-vhs text-foreground"
                      >
                        LinkedIn
                      </a>{' '}
                      or{' '}
                      <span className="whitespace-nowrap">
                        <a
                          href="mailto:hello@kirdes.me"
                          className="hover-vhs text-foreground"
                        >
                          email me
                        </a>
                        .
                      </span>
                    </>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 items-center border-l border-foreground/15 pl-3">
                <HeadSprite size={72} boil={false} />
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-foreground/15 pt-2 text-[10px] tracking-widest text-foreground/45">
              <span>FRANCE</span>
              <span className="text-foreground/70">[AVAILABLE]</span>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
