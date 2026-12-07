import { useEffect, useRef } from 'react'
import { readVhsSignal } from '../lib/vhs-signal'

const FPS = 14
const FRAME_MS = 1000 / FPS

function readForegroundRgb(): [number, number, number] {
  const probe = document.createElement('span')
  probe.style.color = 'var(--foreground)'
  probe.style.display = 'none'
  document.body.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()

  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext('2d')
  if (!ctx) return [245, 245, 245]
  ctx.fillStyle = computed
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

export function VhsOverlay() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reducedMotion.matches) return

    let width = window.innerWidth
    let height = window.innerHeight
    let fg = readForegroundRgb()
    let paused = document.documentElement.dataset.vhs === 'paused'
    let speed = Number(document.documentElement.dataset.vhsSpeed) || 1
    let noiseLevel = readVhsSignal().noise

    const drawDash = (
      x: number,
      y: number,
      len: number,
      alpha: number,
      chromaChance: number,
    ) => {
      const r = Math.random()
      if (r < chromaChance) {
        // Subtle VHS color-bleed fleck (cyan / green / magenta)
        const palette = [
          `rgba(140, 235, 255, ${alpha})`,
          `rgba(165, 255, 190, ${alpha})`,
          `rgba(255, 165, 210, ${alpha})`,
        ]
        ctx.fillStyle = palette[Math.floor(Math.random() * palette.length)]
      } else {
        ctx.fillStyle = `rgba(${fg[0]}, ${fg[1]}, ${fg[2]}, ${alpha})`
      }
      ctx.fillRect(
        Math.round(x),
        Math.round(y),
        Math.max(1, Math.round(len)),
        1,
      )
    }

    const drawBrokenLine = (y: number, intensity: number) => {
      let x = Math.random() * 40
      while (x < width) {
        const dashLen = 2 + Math.random() * 26
        const gap = 4 + Math.random() * 42
        const alpha = (0.12 + Math.random() * 0.34) * intensity
        drawDash(x, y, dashLen, alpha, 0.28)
        x += dashLen + gap
      }
    }

    const drawPausedStill = () => {
      ctx.clearRect(0, 0, width, height)
      // Subtle VCR freeze-frame tracking band near the lower edge + a few frozen flecks
      const bandY = Math.round(height * 0.84)
      drawBrokenLine(bandY, 0.55)
      drawBrokenLine(bandY + 3, 0.3)
      for (let i = 0; i < 8; i++) {
        drawDash(
          Math.random() * width,
          Math.random() * height,
          3 + Math.random() * 14,
          0.08 + Math.random() * 0.14,
          0.15,
        )
      }
    }

    let rafId = 0
    let lastDraw = 0
    let burstUntil = performance.now() + 550

    const triggerBurst = () => {
      burstUntil = performance.now() + 380
    }
    const onSignal = () => {
      noiseLevel = readVhsSignal().noise
    }
    window.addEventListener('vhs:burst', triggerBurst)
    window.addEventListener('vhs:signal', onSignal)

    const frame = (now: number) => {
      if (paused || document.hidden) {
        rafId = 0
        return
      }
      rafId = window.requestAnimationFrame(frame)
      if (now - lastDraw < FRAME_MS / speed) return
      lastDraw = now

      ctx.clearRect(0, 0, width, height)

      const remaining = Math.max(0, burstUntil - now)
      const isSyncing = remaining > 0
      const syncBoost = isSyncing ? Math.min(1, remaining / 380) : 0

      // 1. Subtle scattered 1px horizontal VHS tape dropout flecks
      const noiseScale = 0.35 + noiseLevel * 3.8
      const fleckCount = Math.round(
        (14 + Math.floor(Math.random() * 14)) * noiseScale + syncBoost * 28,
      )
      for (let i = 0; i < fleckCount; i++) {
        const x = Math.random() * width
        const y = Math.random() * height
        const len = 2 + Math.random() * Math.random() * (24 + syncBoost * 36)
        const alpha = 0.08 + Math.random() * (0.28 + syncBoost * 0.22)
        drawDash(x, y, len, alpha, 0.16 + syncBoost * 0.12)
      }

      // 2. Broken 1px horizontal tracking lines (denser during initial signal lock or high noise)
      const roll = Math.random()
      const lineChance = isSyncing
        ? 0.85
        : Math.min(0.75, 0.08 + noiseLevel * 0.55)
      if (roll < lineChance) {
        const lineCount = isSyncing
          ? 2 + Math.floor(Math.random() * 2)
          : roll < 0.04
            ? 2
            : 1
        for (let i = 0; i < lineCount; i++) {
          const zone = Math.random()
          const y =
            zone < 0.4
              ? Math.random() * height * 0.22
              : zone < 0.8
                ? height * (0.68 + Math.random() * 0.3)
                : Math.random() * height
          drawBrokenLine(y, 0.75 + Math.random() * 0.45 + syncBoost * 0.25)
        }
      }
    }

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = width
      canvas.height = height
      if (paused) drawPausedStill()
    }
    resize()

    const refreshState = () => {
      fg = readForegroundRgb()
      speed = Number(document.documentElement.dataset.vhsSpeed) || 1
      const nextPaused = document.documentElement.dataset.vhs === 'paused'
      paused = nextPaused
      if (paused) {
        if (rafId) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
        drawPausedStill()
      } else if (!rafId) {
        rafId = window.requestAnimationFrame(frame)
      }
    }

    const onVisibility = () => {
      if (!document.hidden && !paused && !rafId) {
        rafId = window.requestAnimationFrame(frame)
      }
    }

    const observer = new MutationObserver(refreshState)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [
        'data-theme',
        'data-palette',
        'data-vhs',
        'data-vhs-speed',
      ],
    })
    const darkMedia = window.matchMedia('(prefers-color-scheme: dark)')
    darkMedia.addEventListener('change', refreshState)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('resize', resize, { passive: true })

    if (paused) {
      drawPausedStill()
    } else {
      rafId = window.requestAnimationFrame(frame)
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('vhs:burst', triggerBurst)
      window.removeEventListener('vhs:signal', onSignal)
      document.removeEventListener('visibilitychange', onVisibility)
      observer.disconnect()
      darkMedia.removeEventListener('change', refreshState)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      data-vhs-overlay="true"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 h-full w-full"
    />
  )
}
