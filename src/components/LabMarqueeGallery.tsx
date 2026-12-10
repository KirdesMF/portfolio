import { Link, useNavigate } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { useEffect, useRef, useState } from 'react'
import { desktopStore } from '../lib/desktop-store'
import { LAB_EXPERIMENTS } from '../lib/lab-registry'
import { triggerRouteTransition } from '../lib/route-transition'
import { m } from '../paraglide/messages.js'
import type { MouseEvent, PointerEvent } from 'react'

export function LabMarqueeGallery() {
  const navigate = useNavigate()
  const paused = useStore(desktopStore, (s) => s.paused)
  const linkRef = useRef<HTMLAnchorElement | null>(null)
  const tooltipRef = useRef<HTMLSpanElement | null>(null)
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([])
  const [visible, setVisible] = useState(false)

  const targetRef = useRef({ x: 0, y: 0 })
  const currentRef = useRef({ x: 0, y: 0 })
  const rafRef = useRef<number | null>(null)

  const applyTransform = (x: number, y: number) => {
    const el = tooltipRef.current
    if (!el) return
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-85%, -145%)`
  }

  const startLoop = () => {
    if (rafRef.current !== null) return
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches

    const step = () => {
      const cur = currentRef.current
      const tgt = targetRef.current
      if (reduced) {
        cur.x = tgt.x
        cur.y = tgt.y
      } else {
        cur.x += (tgt.x - cur.x) * 0.22
        cur.y += (tgt.y - cur.y) * 0.22
      }
      applyTransform(cur.x, cur.y)

      if (Math.abs(tgt.x - cur.x) > 0.15 || Math.abs(tgt.y - cur.y) > 0.15) {
        rafRef.current = window.requestAnimationFrame(step)
      } else {
        cur.x = tgt.x
        cur.y = tgt.y
        applyTransform(cur.x, cur.y)
        rafRef.current = null
      }
    }

    rafRef.current = window.requestAnimationFrame(step)
  }

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [])

  // Sync video playback with VHS pause state, tab visibility, and prefers-reduced-motion
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const syncPlayback = () => {
      const shouldPlay = !paused && !reduced.matches && !document.hidden
      for (const vid of videoRefs.current) {
        if (!vid) continue
        if (shouldPlay) {
          void vid.play().catch(() => {})
        } else {
          vid.pause()
        }
      }
    }
    syncPlayback()
    document.addEventListener('visibilitychange', syncPlayback)
    reduced.addEventListener('change', syncPlayback)
    return () => {
      document.removeEventListener('visibilitychange', syncPlayback)
      reduced.removeEventListener('change', syncPlayback)
    }
  }, [paused])

  const updatePointerTarget = (
    e: PointerEvent<HTMLAnchorElement>,
    snap: boolean,
  ) => {
    const rect = linkRef.current?.getBoundingClientRect()
    if (!rect) return
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    targetRef.current.x = x
    targetRef.current.y = y
    if (snap) {
      currentRef.current.x = x
      currentRef.current.y = y
      applyTransform(x, y)
    } else {
      startLoop()
    }
  }

  const handlePointerEnter = (e: PointerEvent<HTMLAnchorElement>) => {
    updatePointerTarget(e, true)
    setVisible(true)
  }

  const handlePointerMove = (e: PointerEvent<HTMLAnchorElement>) => {
    updatePointerTarget(e, false)
    if (!visible) setVisible(true)
  }

  const handlePointerLeave = () => {
    setVisible(false)
  }

  const handleFocus = () => {
    const rect = linkRef.current?.getBoundingClientRect()
    if (rect) {
      const x = rect.width * 0.85
      const y = 0
      targetRef.current.x = x
      targetRef.current.y = y
      currentRef.current.x = x
      currentRef.current.y = y
      applyTransform(x, y)
    }
    setVisible(true)
  }

  const handleBlur = () => {
    setVisible(false)
  }

  const handleOpen = (e: MouseEvent<HTMLAnchorElement>) => {
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return
    }
    e.preventDefault()
    triggerRouteTransition(() => {
      void navigate({ to: '/lab' })
    })
  }

  const renderStrip = (stripIdx: number, ariaHidden?: boolean) => (
    <div
      key={stripIdx}
      aria-hidden={ariaHidden}
      className="flex shrink-0 items-center gap-1.5 pr-1.5"
    >
      {LAB_EXPERIMENTS.map((item, itemIdx) => {
        const refIdx = stripIdx * LAB_EXPERIMENTS.length + itemIdx
        return (
          <span
            key={`${stripIdx}-${item.slug}`}
            className="relative block h-9 w-14 shrink-0 overflow-hidden border border-foreground/20 bg-background/40 transition-colors duration-200 group-hover/lab:border-foreground/50 group-focus-visible/lab:border-foreground/60 sm:h-10 sm:w-16"
          >
            <video
              ref={(el) => {
                videoRefs.current[refIdx] = el
              }}
              src={item.videoUrl}
              poster={item.posterUrl}
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              aria-hidden="true"
              className="h-full w-full object-cover opacity-75 grayscale transition-[opacity,filter,transform] duration-200 group-hover/lab:opacity-100 group-hover/lab:grayscale-0 group-focus-visible/lab:opacity-100 group-focus-visible/lab:grayscale-0 motion-reduce:transition-none"
            />
          </span>
        )
      })}
    </div>
  )

  return (
    <Link
      ref={linkRef}
      to="/lab"
      onClick={handleOpen}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      aria-label={m.lab_explore()}
      className="group/lab pointer-events-auto relative block w-32 cursor-pointer focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-ink sm:w-44"
    >
      {/* Cursor-following tooltip */}
      <span
        ref={tooltipRef}
        aria-hidden="true"
        className={[
          'pointer-events-none absolute top-0 left-0 z-20 inline-flex items-center gap-1 whitespace-nowrap bg-ink px-1.5 py-0.5 text-3xs uppercase tracking-widest text-background will-change-transform transition-opacity duration-150 motion-reduce:transition-none',
          visible ? 'opacity-100' : 'opacity-0',
        ].join(' ')}
      >
        <span>{m.lab_explore()}</span>
        <span>↗</span>
      </span>

      <div className="w-full overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
        <div
          style={{ animationDuration: 'calc(18s / var(--vhs-speed, 1))' }}
          className="animate-vhs-marquee inline-flex w-max will-change-transform group-hover/lab:[animation-play-state:paused] group-focus-visible/lab:[animation-play-state:paused]"
        >
          {renderStrip(0)}
          {renderStrip(1, true)}
        </div>
      </div>
    </Link>
  )
}
