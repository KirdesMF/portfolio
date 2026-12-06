import { useEffect, useRef, useState } from 'react'
import { notifyLabCanvasFrame } from '../../lib/lab-capture'
import { vhsAudio } from '../../lib/vhs-audio'

type FlowMode = 'drift' | 'vortex' | 'turbulence'

const MODES: ReadonlyArray<{ id: FlowMode; label: string }> = [
  { id: 'drift', label: 'DRIFT' },
  { id: 'vortex', label: 'VORTEX' },
  { id: 'turbulence', label: 'TURBULENCE' },
]

function readCssColor(cssVar: string, fallback: string) {
  if (typeof document === 'undefined') return fallback
  const probe = document.createElement('span')
  probe.style.color = `var(${cssVar})`
  probe.style.display = 'none'
  document.body.appendChild(probe)
  const color = getComputedStyle(probe).color || fallback
  probe.remove()
  return color
}

function readPalette() {
  const bg = readCssColor('--background', '#1c1c1c')
  const fg = readCssColor('--foreground', '#ffffff')
  const accent = readCssColor('--accent', fg)
  return { bg, fg, accent }
}

export function PhosphorFlowCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<FlowMode>('drift')
  const [wellCount, setWellCount] = useState(0)

  const stateRef = useRef<{
    mode: FlowMode
    clearWells: boolean
  }>({
    mode: 'drift',
    clearWells: false,
  })

  const selectMode = (next: FlowMode, idx: number) => {
    setMode(next)
    stateRef.current.mode = next
    vhsAudio.playClick(940 + idx * 60)
  }

  const handleClearWells = () => {
    stateRef.current.clearWells = true
    vhsAudio.playClick(760)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 1
    let height = 1
    let dpr = 1
    let palette = readPalette()
    let paused = document.documentElement.dataset.vhs === 'paused'
    let rafId = 0
    let disposed = false

    const COUNT = 1200
    const px = new Float32Array(COUNT)
    const py = new Float32Array(COUNT)
    const ox = new Float32Array(COUNT)
    const oy = new Float32Array(COUNT)
    const life = new Float32Array(COUNT)
    const speedMul = new Float32Array(COUNT)

    const wells: Array<{ x: number; y: number; spin: number }> = []
    const pointer = { x: 0.5, y: 0.5, active: false, spin: 1 }

    const respawn = (i: number) => {
      const x = Math.random() * width
      const y = Math.random() * height
      px[i] = x
      py[i] = y
      ox[i] = x
      oy[i] = y
      life[i] = 40 + Math.random() * 140
      speedMul[i] = 0.65 + Math.random() * 0.85
    }

    const fillBg = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.globalAlpha = 1
      ctx.fillStyle = palette.bg
      ctx.fillRect(0, 0, width, height)
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.max(1, Math.round(width * dpr))
      canvas.height = Math.max(1, Math.round(height * dpr))
      for (let i = 0; i < COUNT; i++) respawn(i)
      fillBg()
    }
    resize()

    const refreshTheme = () => {
      palette = readPalette()
      paused = document.documentElement.dataset.vhs === 'paused'
      fillBg()
    }

    const observer = new MutationObserver(refreshTheme)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-palette', 'data-vhs'],
    })
    const darkMedia = window.matchMedia('(prefers-color-scheme: dark)')
    darkMedia.addEventListener('change', refreshTheme)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointer.x = e.clientX - rect.left
      pointer.y = e.clientY - rect.top
      pointer.active = true
    }
    const onPointerLeave = () => {
      pointer.active = false
    }
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return
      const rect = canvas.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      if (wells.length >= 6) wells.shift()
      wells.push({ x, y, spin: pointer.spin })
      pointer.spin *= -1
      setWellCount(wells.length)
      vhsAudio.playClick(pointer.spin > 0 ? 1020 : 880)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') {
        stateRef.current.clearWells = true
      }
    }

    window.addEventListener('resize', resize, { passive: true })
    window.addEventListener('keydown', onKeyDown)
    canvas.addEventListener('pointermove', onPointerMove, { passive: true })
    canvas.addEventListener('pointerleave', onPointerLeave, { passive: true })
    canvas.addEventListener('pointerdown', onPointerDown)

    let time = 0
    let lastDraw = 0

    const frame = (now: number) => {
      if (disposed) return
      rafId = window.requestAnimationFrame(frame)
      if (document.hidden) return
      if (now - lastDraw < 30) return
      lastDraw = now

      if (stateRef.current.clearWells) {
        stateRef.current.clearWells = false
        wells.length = 0
        setWellCount(0)
        fillBg()
      }

      if (paused || reducedMotion.matches) return

      time += 0.012
      const activeMode = stateRef.current.mode

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      // Phosphor persistence decay veil
      ctx.globalAlpha = 0.095
      ctx.fillStyle = palette.bg
      ctx.fillRect(0, 0, width, height)

      const cx = width * 0.5
      const cy = height * 0.5
      const scale = activeMode === 'turbulence' ? 0.0095 : 0.0046

      ctx.lineWidth = 1.05
      ctx.lineCap = 'round'

      for (let i = 0; i < COUNT; i++) {
        const x = px[i]
        const y = py[i]
        ox[i] = x
        oy[i] = y

        // Smooth analytical curl-like field
        const nx = x * scale
        const ny = y * scale
        const n1 = Math.sin(nx * 1.7 + time * 0.9 + Math.cos(ny * 1.4 - time * 0.6))
        const n2 = Math.cos(ny * 1.6 - time * 0.75 + Math.sin(nx * 1.3 + time * 0.5))
        let vx = n1 * 1.85
        let vy = n2 * 1.85

        if (activeMode === 'drift') {
          vx += 0.95
          vy += Math.sin(nx * 2.2 + time) * 0.4
        } else if (activeMode === 'vortex') {
          const dx = x - cx
          const dy = y - cy
          const d = Math.hypot(dx, dy) + 32
          const pull = Math.min(2.6, 260 / d)
          vx = (-dy / d) * pull * 1.45 - (dx / d) * 0.18 + n1 * 0.65
          vy = (dx / d) * pull * 1.45 - (dy / d) * 0.18 + n2 * 0.65
        } else {
          const a = Math.sin(nx * 3.1 + ny * 2.3 + time * 1.4) * Math.PI * 2
          vx = Math.cos(a) * 2.15 + n1 * 0.7
          vy = Math.sin(a) * 2.15 + n2 * 0.7
        }

        // Interactive pointer swirl wake
        let nearFocus = 0
        if (pointer.active) {
          const dx = x - pointer.x
          const dy = y - pointer.y
          const d2 = dx * dx + dy * dy
          if (d2 < 24000) {
            const d = Math.sqrt(d2) + 8
            const f = (1 - d / 155) * 4.2
            vx += (-dy / d) * f * pointer.spin - (dx / d) * f * 0.25
            vy += (dx / d) * f * pointer.spin - (dy / d) * f * 0.25
            nearFocus = Math.max(nearFocus, 1 - d / 155)
          }
        }

        // Placed vortex wells
        for (const w of wells) {
          const dx = x - w.x
          const dy = y - w.y
          const d2 = dx * dx + dy * dy
          if (d2 < 32000) {
            const d = Math.sqrt(d2) + 10
            const f = (1 - d / 180) * 3.8
            vx += (-dy / d) * f * w.spin - (dx / d) * f * 0.2
            vy += (dx / d) * f * w.spin - (dy / d) * f * 0.2
            nearFocus = Math.max(nearFocus, 1 - d / 180)
          }
        }

        const sp = speedMul[i]
        const nxPos = x + vx * sp
        const nyPos = y + vy * sp
        px[i] = nxPos
        py[i] = nyPos
        life[i] -= 1

        if (
          life[i] <= 0 ||
          nxPos < -4 ||
          nxPos > width + 4 ||
          nyPos < -4 ||
          nyPos > height + 4
        ) {
          respawn(i)
          continue
        }

        ctx.strokeStyle = nearFocus > 0.38 ? palette.accent : palette.fg
        ctx.globalAlpha = 0.26 + nearFocus * 0.58
        ctx.beginPath()
        ctx.moveTo(ox[i], oy[i])
        ctx.lineTo(nxPos, nyPos)
        ctx.stroke()
      }

      // Subtle dashed reticle rings for placed vortex wells
      if (wells.length > 0) {
        ctx.save()
        ctx.strokeStyle = palette.accent
        ctx.globalAlpha = 0.55
        ctx.lineWidth = 1
        ctx.setLineDash([3, 3])
        for (const w of wells) {
          ctx.beginPath()
          ctx.arc(w.x, w.y, 12, 0, Math.PI * 2)
          ctx.stroke()
        }
        ctx.restore()
      }

      ctx.globalAlpha = 1
      notifyLabCanvasFrame(canvas)
    }

    rafId = window.requestAnimationFrame(frame)

    return () => {
      disposed = true
      window.cancelAnimationFrame(rafId)
      observer.disconnect()
      darkMedia.removeEventListener('change', refreshTheme)
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', onKeyDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('pointerdown', onPointerDown)
    }
  }, [])

  return (
    <div
      role="group"
      aria-label="Phosphor Flow Field simulation"
      className="relative flex h-full w-full flex-col"
    >
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-crosshair touch-none"
      />

      <div className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 border border-foreground/15 bg-background/75 px-3 py-1.5 text-3xs uppercase tracking-[0.18em] backdrop-blur-[2px]">
        {MODES.map((mItem, i) => (
          <button
            key={mItem.id}
            type="button"
            onClick={() => selectMode(mItem.id, i)}
            className={[
              'hover:animate-vhs-glitch cursor-pointer transition-colors',
              mItem.id === mode
                ? 'text-foreground'
                : 'text-foreground/40 hover:text-foreground',
            ].join(' ')}
          >
            {mItem.id === mode ? `[${mItem.label}]` : mItem.label}
          </button>
        ))}
        <span className="text-foreground/20">|</span>
        <button
          type="button"
          onClick={handleClearWells}
          className="hover:animate-vhs-glitch cursor-pointer whitespace-nowrap tabular-nums text-foreground/55 transition-colors hover:text-foreground"
        >
          WELLS {String(wellCount).padStart(2, '0')} · CLEAR
        </button>
      </div>
    </div>
  )
}
