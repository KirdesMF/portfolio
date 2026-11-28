import { useEffect, useRef, useState } from 'react'
import { useHotkey } from '@tanstack/react-hotkeys'
import {
  DEFAULT_VHS_SIGNAL,
  emitVhsSignal,
  readVhsSignal,
  type VhsSignalState,
} from '../lib/vhs-signal'

export const PLAYBACK_SPEEDS = [0.5, 1, 2, 4] as const
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number]

interface OscilloscopeWidgetProps {
  open: boolean
  speed: PlaybackSpeed
  onSpeedChange: (speed: PlaybackSpeed) => void
  onClose: () => void
}

const PANEL_WIDTH = 248
const PANEL_PADDING = 12
const SCOPE_FPS = 30
const SCOPE_FRAME_MS = 1000 / SCOPE_FPS

function readForegroundColor(): string {
  const probe = document.createElement('span')
  probe.style.color = 'var(--foreground)'
  probe.style.display = 'none'
  document.body.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  return computed || '#f5f5f5'
}

export function OscilloscopeWidget({
  open,
  speed,
  onSpeedChange,
  onClose,
}: OscilloscopeWidgetProps) {
  const [minimized, setMinimized] = useState(false)
  const [signal, setSignal] = useState<VhsSignalState>(() => readVhsSignal())
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)

  const panelRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const signalRef = useRef<VhsSignalState>(signal)
  const dragRef = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)

  signalRef.current = signal

  useHotkey('Escape', onClose, { enabled: open })

  // Set default position neatly near top-right VCR controls when first opened
  useEffect(() => {
    if (!open || pos !== null) return
    const x = Math.max(PANEL_PADDING, window.innerWidth - PANEL_WIDTH - 28)
    const y = 132
    setPos({ x, y })
  }, [open, pos])

  // Keep panel inside viewport on window resize
  useEffect(() => {
    if (!open) return
    const clampOnResize = () => {
      setPos((prev) => {
        if (!prev) return prev
        const rect = panelRef.current?.getBoundingClientRect()
        const w = rect?.width ?? PANEL_WIDTH
        const h = rect?.height ?? 220
        return {
          x: Math.max(PANEL_PADDING, Math.min(window.innerWidth - w - PANEL_PADDING, prev.x)),
          y: Math.max(PANEL_PADDING, Math.min(window.innerHeight - h - PANEL_PADDING, prev.y)),
        }
      })
    }
    window.addEventListener('resize', clampOnResize, { passive: true })
    return () => window.removeEventListener('resize', clampOnResize)
  }, [open])

  const updateSignal = (patch: Partial<VhsSignalState>) => {
    setSignal((prev) => {
      const next = { ...prev, ...patch }
      signalRef.current = next
      emitVhsSignal(next)
      return next
    })
  }

  const handleReset = () => {
    const next = { ...DEFAULT_VHS_SIGNAL }
    signalRef.current = next
    setSignal(next)
    emitVhsSignal(next)
    onSpeedChange(1)
  }

  const isModified =
    speed !== 1 ||
    Math.abs(signal.freq - DEFAULT_VHS_SIGNAL.freq) > 0.005 ||
    Math.abs(signal.amp - DEFAULT_VHS_SIGNAL.amp) > 0.005 ||
    Math.abs(signal.noise - DEFAULT_VHS_SIGNAL.noise) > 0.005

  // Live CRT oscilloscope trace
  useEffect(() => {
    if (!open) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const darkMedia = window.matchMedia('(prefers-color-scheme: dark)')

    let fgColor = readForegroundColor()
    let paused = document.documentElement.dataset.vhs === 'paused'
    let speed = Number(document.documentElement.dataset.vhsSpeed) || 1

    let phase = 0
    let pointerKick = 0
    let glitchAmp = 0
    let glitchCenter = 0.5
    let glitchSeed = 0
    let glitchTimer = 0
    let lastPointerX = 0
    let lastPointerY = 0
    let hasPointer = false
    let rafId = 0
    let lastNow = performance.now()
    let lastDraw = 0

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const cssW = PANEL_WIDTH - 24
    const cssH = minimized ? 28 : 88
    canvas.width = Math.round(cssW * dpr)
    canvas.height = Math.round(cssH * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const draw = () => {
      ctx.clearRect(0, 0, cssW, cssH)

      const { freq, amp, noise } = signalRef.current
      const midY = cssH * 0.5

      // Physics-class graticule grid
      ctx.save()
      ctx.strokeStyle = fgColor
      ctx.globalAlpha = 0.12
      ctx.lineWidth = 1

      const cols = 8
      const rows = minimized ? 2 : 4
      for (let i = 1; i < cols; i++) {
        const x = Math.round((cssW / cols) * i) + 0.5
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, cssH)
        ctx.stroke()
      }
      for (let j = 1; j < rows; j++) {
        const y = Math.round((cssH / rows) * j) + 0.5
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(cssW, y)
        ctx.stroke()
      }

      // Center axis ticks
      ctx.globalAlpha = 0.24
      ctx.beginPath()
      ctx.moveTo(0, Math.round(midY) + 0.5)
      ctx.lineTo(cssW, Math.round(midY) + 0.5)
      ctx.stroke()
      ctx.restore()

      // Clean, stable physics-class sine trace with occasional brief RF glitch bursts
      const maxAmp = (cssH * 0.38) * Math.min(1.12, amp * 0.52 + pointerKick * 0.16)
      const cycles = 1.5 + freq * 1.85
      const samples = 180
      const steadyRipple = Math.max(0, noise - 0.35) * 0.45

      ctx.save()
      ctx.strokeStyle = fgColor
      ctx.lineWidth = 1.5
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.shadowColor = fgColor
      ctx.shadowBlur = 4.5
      ctx.globalAlpha = 0.94
      ctx.beginPath()

      for (let i = 0; i <= samples; i++) {
        const t = i / samples
        const x = t * cssW
        const theta = t * Math.PI * 2 * cycles - phase
        const base = Math.sin(theta)

        // Localized glitch spike only during occasional bursts
        let glitchOffset = 0
        if (glitchAmp > 0.01) {
          const d = (t - glitchCenter) * 7.5
          const env = Math.exp(-d * d)
          const spike =
            Math.sin(t * 95 + glitchSeed) * 0.65 +
            Math.cos(t * 210 - glitchSeed * 1.7) * 0.35
          glitchOffset = env * spike * glitchAmp * (cssH * 0.28)
        }

        // Subtle high-frequency harmonic only when NOISE is dialed up past 35%
        const ripple =
          steadyRipple > 0
            ? Math.sin(t * Math.PI * 2 * 24 + phase * 3.5) *
              steadyRipple *
              (cssH * 0.09)
            : 0

        const y = midY - base * maxAmp + glitchOffset + ripple
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
      ctx.restore()
    }

    const shouldRun = () => !paused && !reducedMotion.matches && !document.hidden

    const triggerGlitch = (strength = 0.85) => {
      if (!shouldRun()) return
      glitchAmp = Math.max(glitchAmp, strength)
      glitchCenter = 0.18 + Math.random() * 0.64
      glitchSeed = Math.random() * 100
    }

    const scheduleGlitch = () => {
      const { noise } = signalRef.current
      const baseDelay = Math.max(700, 3200 - noise * 2100)
      const delay = baseDelay + Math.random() * (baseDelay * 0.9)
      glitchTimer = window.setTimeout(() => {
        if (shouldRun()) {
          triggerGlitch(0.45 + noise * 0.55)
        }
        scheduleGlitch()
      }, delay)
    }
    scheduleGlitch()

    const onBurst = () => triggerGlitch(0.95)
    window.addEventListener('vhs:burst', onBurst)
    window.addEventListener('vhs:signal', draw)

    const frame = (now: number) => {
      if (!shouldRun()) {
        rafId = 0
        return
      }
      rafId = window.requestAnimationFrame(frame)
      if (now - lastDraw < SCOPE_FRAME_MS) return
      lastDraw = now

      const dt = Math.min(0.06, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now

      const { freq } = signalRef.current
      phase += dt * (2.1 + freq * 1.75) * speed
      pointerKick = Math.max(0, pointerKick - dt * 3.2)
      if (glitchAmp > 0) {
        glitchAmp = Math.max(0, glitchAmp - dt * 5.2)
      }
      draw()
    }

    const sync = () => {
      fgColor = readForegroundColor()
      paused = document.documentElement.dataset.vhs === 'paused'
      speed = Number(document.documentElement.dataset.vhsSpeed) || 1
      if (shouldRun()) {
        if (!rafId) {
          lastNow = performance.now()
          lastDraw = 0
          rafId = window.requestAnimationFrame(frame)
        }
      } else {
        if (rafId) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
        draw()
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!hasPointer) {
        hasPointer = true
        lastPointerX = e.clientX
        lastPointerY = e.clientY
        return
      }
      const dx = e.clientX - lastPointerX
      const dy = e.clientY - lastPointerY
      lastPointerX = e.clientX
      lastPointerY = e.clientY
      const dist = Math.hypot(dx, dy)
      pointerKick = Math.min(1, pointerKick + dist * 0.0045)
    }

    draw()
    sync()

    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-palette', 'data-vhs', 'data-vhs-speed'],
    })
    darkMedia.addEventListener('change', sync)
    reducedMotion.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('pointermove', onPointerMove, { passive: true })

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.clearTimeout(glitchTimer)
      window.removeEventListener('vhs:burst', onBurst)
      window.removeEventListener('vhs:signal', draw)
      observer.disconnect()
      darkMedia.removeEventListener('change', sync)
      reducedMotion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('pointermove', onPointerMove)
    }
  }, [open, minimized])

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
    const h = rect?.height ?? 200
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
      aria-label="Oscilloscope"
      style={{
        width: PANEL_WIDTH,
        left: pos?.x ?? 116,
        top: pos?.y ?? 180,
      }}
      className="vhs-cut-in fixed z-30 border border-foreground/25 bg-background/85 backdrop-blur-[3px]"
    >
      <div className="text-boil flex flex-col gap-2.5 p-3 text-[11px] uppercase tracking-wider">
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
            <span>OSC // 01</span>
          </span>

          <div className="flex items-center gap-2 text-foreground/50">
            {isModified && (
              <button
                type="button"
                onClick={handleReset}
                aria-label="Reset signal"
                className="hover-vhs-plain cursor-pointer uppercase transition-colors hover:text-foreground"
              >
                RST
              </button>
            )}
            <button
              type="button"
              onClick={() => setMinimized((m) => !m)}
              aria-label={minimized ? 'Expand oscilloscope' : 'Minimize oscilloscope'}
              className="hover-vhs-plain cursor-pointer transition-colors hover:text-foreground"
            >
              {minimized ? '[+]' : '[_]'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close oscilloscope"
              className="hover-vhs-plain cursor-pointer transition-colors hover:text-foreground"
            >
              [×]
            </button>
          </div>
        </div>

        {/* Live CRT graticule & sine trace */}
        <div className="border border-foreground/15 bg-background/60">
          <canvas
            ref={canvasRef}
            style={{ width: PANEL_WIDTH - 24, height: minimized ? 28 : 88 }}
            className="block"
          />
        </div>

        {/* Signal modulator controls */}
        {!minimized && (
          <div className="flex flex-col gap-2 pt-0.5 text-[10px] tracking-widest">
            <label className="flex flex-col gap-1">
              <span className="flex items-center justify-between text-foreground/60">
                <span>FREQ</span>
                <span className="tabular-nums text-foreground/85">
                  {signal.freq.toFixed(2)} HZ
                </span>
              </span>
              <input
                type="range"
                min={0.25}
                max={3}
                step={0.05}
                value={signal.freq}
                onChange={(e) => updateSignal({ freq: Number(e.target.value) })}
                className="vhs-slider"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="flex items-center justify-between text-foreground/60">
                <span>AMP</span>
                <span className="tabular-nums text-foreground/85">
                  {signal.amp.toFixed(2)} V
                </span>
              </span>
              <input
                type="range"
                min={0.2}
                max={2}
                step={0.05}
                value={signal.amp}
                onChange={(e) => updateSignal({ amp: Number(e.target.value) })}
                className="vhs-slider"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="flex items-center justify-between text-foreground/60">
                <span>NOISE</span>
                <span className="tabular-nums text-foreground/85">
                  {Math.round(signal.noise * 100)}%
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={signal.noise}
                onChange={(e) => updateSignal({ noise: Number(e.target.value) })}
                className="vhs-slider"
              />
            </label>

            <div className="flex items-center justify-between border-t border-foreground/15 pt-2">
              <span className="text-foreground/60">SPEED</span>
              <div
                role="group"
                aria-label="Playback speed"
                className="flex items-center gap-2.5 tabular-nums"
              >
                {PLAYBACK_SPEEDS.map((s) => {
                  const isActive = speed === s
                  return (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={isActive}
                      data-selected={isActive || undefined}
                      onClick={() => onSpeedChange(s)}
                      className={
                        isActive
                          ? 'hover-vhs cursor-pointer text-foreground'
                          : 'hover-vhs cursor-pointer text-foreground/45 transition-colors hover:text-foreground'
                      }
                    >
                      x{s}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
