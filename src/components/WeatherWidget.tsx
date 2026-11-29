import { useEffect, useRef, useState } from 'react'
import { vhsAudio } from '../lib/vhs-audio'
import type { WeatherCondition, WeatherData } from '../lib/weather'
import { m } from '../paraglide/messages.js'

interface WeatherWidgetProps {
  open: boolean
  focused: boolean
  weather: WeatherData | null
  onFocus: () => void
  onClose: () => void
}

type TimeOfDay = 'day' | 'night'

interface Ripple {
  x: number
  y: number
  age: number
  maxAge: number
  maxRx: number
}

const PANEL_WIDTH = 286
const PANEL_PADDING = 12
const W = 130
const H = 74
const HORIZON_Y = 44
const TARGET_FPS = 24
const FRAME_MS = 1000 / TARGET_FPS

const CONDITIONS: readonly WeatherCondition[] = [
  'clear',
  'partly_cloudy',
  'cloudy',
  'fog',
  'drizzle',
  'rain',
  'snow',
  'thunderstorm',
]

// Sculptural lunar maria (soft dark seas) & crisp craters relative to moon center
const MARIA = [
  { dx: -3.3, dy: -1.7, rx: 3.5, ry: 2.6 },
  { dx: 2.2, dy: -2.8, rx: 2.8, ry: 2.0 },
  { dx: 2.7, dy: 1.9, rx: 3.1, ry: 2.4 },
] as const

const CRATERS = [
  { dx: -5.0, dy: -4.1, rx: 2.2, ry: 2.0 },
  { dx: 4.5, dy: 3.8, rx: 2.4, ry: 2.1 },
  { dx: -7.7, dy: 2.8, rx: 1.6, ry: 2.3 }, // hugging left limb edge (foreshortened)
  { dx: 8.3, dy: -2.5, rx: 1.4, ry: 2.1 }, // hugging right limb edge (foreshortened)
  { dx: 1.4, dy: -7.2, rx: 1.9, ry: 1.4 }, // near top limb
  { dx: -2.7, dy: 7.7, rx: 2.3, ry: 1.6 }, // near bottom limb
] as const

function drawPixelLine(
  c: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  thickness = 1,
) {
  let ix0 = Math.round(x0)
  let iy0 = Math.round(y0)
  const ix1 = Math.round(x1)
  const iy1 = Math.round(y1)
  const dx = Math.abs(ix1 - ix0)
  const dy = Math.abs(iy1 - iy0)
  const sx = ix0 < ix1 ? 1 : -1
  const sy = iy0 < iy1 ? 1 : -1
  let err = dx - dy
  c.fillStyle = color
  while (true) {
    c.fillRect(ix0, iy0, thickness, 1)
    if (ix0 === ix1 && iy0 === iy1) break
    const e2 = err * 2
    if (e2 > -dy) {
      err -= dy
      ix0 += sx
    }
    if (e2 < dx) {
      err += dx
      iy0 += sy
    }
  }
}

function seededRand(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

function drawPixelCloud(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fg: [number, number, number],
  lightX: number,
  lightY: number,
  depthScale: number, // 0.65 = far background cloud, 1.0 = near foreground cloud
  shape: 0 | 1,
) {
  // Two distinct compact cumulus silhouettes
  const puffs =
    shape === 0
      ? [
          { px: w * 0.34, py: h * 0.38, rx: w * 0.3, ry: h * 0.56 },
          { px: w * 0.68, py: h * 0.56, rx: w * 0.28, ry: h * 0.42 },
          { px: w * 0.48, py: h * 0.72, rx: w * 0.42, ry: h * 0.28 },
        ]
      : [
          { px: w * 0.26, py: h * 0.54, rx: w * 0.26, ry: h * 0.44 },
          { px: w * 0.56, py: h * 0.34, rx: w * 0.28, ry: h * 0.56 },
          { px: w * 0.78, py: h * 0.6, rx: w * 0.22, ry: h * 0.36 },
          { px: w * 0.5, py: h * 0.74, rx: w * 0.42, ry: h * 0.26 },
        ]

  const ix0 = Math.round(x)
  const iy0 = Math.round(y)

  for (let dy = 0; dy <= h; dy++) {
    const py = iy0 + dy
    if (py < 0 || py >= HORIZON_Y - 1) continue
    for (let dx = 0; dx <= w; dx++) {
      const pxPos = ix0 + dx
      if (pxPos < 0 || pxPos >= W) continue

      let minD = 9
      for (const puff of puffs) {
        const d = Math.hypot((dx - puff.px) / puff.rx, (dy - puff.py) / puff.ry)
        if (d < minD) minD = d
      }
      if (minD > 1) continue

      const checker = ((pxPos + py) & 1) === 0
      if (minD > 0.88 && !checker) continue

      const normY = dy / Math.max(1, h)
      const lightDist = Math.hypot(lightX - pxPos, lightY - py)
      const nearLight = Math.exp(-(lightDist * lightDist) / 900)

      const isTopRim = minD > 0.72 && normY < 0.5
      const isBottomShadow = normY > 0.72

      let alpha = (0.3 + (1 - normY) * 0.14) * depthScale
      if (isTopRim) {
        alpha = (0.48 + nearLight * 0.24) * depthScale
      } else if (isBottomShadow) {
        // Subtle soft underside shading
        alpha = (checker ? 0.24 : 0.19) * depthScale
      } else {
        alpha = (alpha + nearLight * 0.15) * (checker ? 1 : 0.86)
      }

      px(c, pxPos, py, 1, 1, rgba(fg, Math.min(0.8, alpha)))
    }
  }
}

function getParisTimeOfDay(): TimeOfDay {
  try {
    const hourStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Paris',
      hour: '2-digit',
      hour12: false,
    }).format(new Date())
    const hour = Number(hourStr)
    return hour >= 7 && hour < 20 ? 'day' : 'night'
  } catch {
    return 'night'
  }
}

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
  if (!ctx) return [242, 242, 242]
  ctx.fillStyle = computed
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

function getConditionLabel(condition: WeatherCondition) {
  switch (condition) {
    case 'clear':
      return m.weather_clear()
    case 'partly_cloudy':
      return m.weather_partly_cloudy()
    case 'cloudy':
      return m.weather_cloudy()
    case 'fog':
      return m.weather_fog()
    case 'drizzle':
      return m.weather_drizzle()
    case 'rain':
      return m.weather_rain()
    case 'snow':
      return m.weather_snow()
    case 'thunderstorm':
      return m.weather_thunderstorm()
  }
}

function rgba(fg: [number, number, number], a: number) {
  return `rgba(${fg[0]}, ${fg[1]}, ${fg[2]}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`
}

function px(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  c.fillStyle = color
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

function drawEllipticalRipple(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
) {
  c.fillStyle = color
  const steps = Math.max(10, Math.round(rx * 2.4))
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2
    if (i % 3 === 1 && rx > 6) continue
    c.fillRect(
      Math.round(cx + Math.cos(a) * rx),
      Math.round(cy + Math.sin(a) * ry),
      1,
      1,
    )
  }
}

export function WeatherWidget({
  open,
  focused,
  weather,
  onFocus,
  onClose,
}: WeatherWidgetProps) {
  const [minimized, setMinimized] = useState(false)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const [previewCondition, setPreviewCondition] =
    useState<WeatherCondition | null>(null)
  const [previewTod, setPreviewTod] = useState<TimeOfDay | null>(null)

  const liveCondition: WeatherCondition = weather?.condition ?? 'clear'
  const activeCondition: WeatherCondition = previewCondition ?? liveCondition
  const activeTod: TimeOfDay = previewTod ?? getParisTimeOfDay()
  const isLive = previewCondition === null && previewTod === null

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const conditionRef = useRef<WeatherCondition>(activeCondition)
  const todRef = useRef<TimeOfDay>(activeTod)
  conditionRef.current = activeCondition
  todRef.current = activeTod

  const dragRef = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)

  // Place cleanly to the bottom-right of the center eyeball on first open
  useEffect(() => {
    if (!open || pos !== null) return
    const eyeOffsetX = Math.round(Math.min(window.innerHeight * 0.11, 96))
    const x = Math.max(
      PANEL_PADDING,
      Math.min(
        window.innerWidth - PANEL_WIDTH - PANEL_PADDING,
        Math.round(window.innerWidth * 0.5 + eyeOffsetX),
      ),
    )
    const y = Math.max(
      72,
      Math.min(
        window.innerHeight - 240,
        Math.round(window.innerHeight * 0.5 + 32),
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
        const h = rect?.height ?? 210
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

  // Minimalist palette-native Sun / Moon over shimmering water renderer
  useEffect(() => {
    if (!open || minimized) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let fg = readForegroundRgb()
    let paused = document.documentElement.dataset.vhs === 'paused'
    let speed = Number(document.documentElement.dataset.vhsSpeed) || 1
    const darkMedia = window.matchMedia('(prefers-color-scheme: dark)')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    const ripples: Ripple[] = []
    const stars = Array.from({ length: 42 }, (_, i) => ({
      x: 4 + Math.floor(seededRand(i * 13.7 + 1.1) * (W - 8)),
      y: 3 + Math.floor(seededRand(i * 29.3 + 4.7) * (HORIZON_Y - 7)),
      phase: seededRand(i * 7.1) * Math.PI * 2,
      tier: i < 6 ? 2 : i < 20 ? 1 : 0, // 2 = + sparkle star, 1 = bright 1px, 0 = faint dust star
    }))
    const drops = Array.from({ length: 42 }, (_, i) => ({
      x: (i * 29) % W,
      y: (i * 17) % H,
      speed: 52 + (i % 5) * 12,
    }))
    const flakes = Array.from({ length: 30 }, (_, i) => ({
      x: (i * 31) % W,
      y: (i * 13) % HORIZON_Y,
      speed: 8 + (i % 4) * 3,
      phase: i * 1.1,
    }))

    const spawnRipple = (x: number, y: number, maxRx: number, maxAge: number) => {
      if (ripples.length > 22) ripples.shift()
      ripples.push({ x, y, age: 0, maxAge, maxRx })
    }

    let rafId = 0
    let time = 1.4
    let lastNow = performance.now()
    let lastDraw = 0
    let lastColorCheck = 0
    let rainRippleTimer = 0
    let glitchAmp = 0.85 // subtle VHS tune-in glitch when switching weather/opening
    let glitchSeed = Math.random() * 100
    let glitchTimer = 0

    const triggerGlitch = (strength = 1) => {
      if (paused || reducedMotion.matches || document.hidden) return
      glitchAmp = Math.max(glitchAmp, strength)
      glitchSeed = Math.random() * 100
    }

    const scheduleGlitch = () => {
      const delay = (3500 + Math.random() * 4800) / Math.max(0.5, speed)
      glitchTimer = window.setTimeout(() => {
        triggerGlitch(0.85)
        scheduleGlitch()
      }, delay)
    }
    scheduleGlitch()

    const onBurst = () => triggerGlitch(1)
    window.addEventListener('vhs:burst', onBurst)

    const cx = Math.floor(W / 2)
    const cy = 26
    const radius = 11

    const drawScene = (dt: number) => {
      const wx = conditionRef.current
      const tod = todRef.current
      const isWet = wx === 'rain' || wx === 'drizzle' || wx === 'thunderstorm'
      const isSnow = wx === 'snow'

      ctx.clearRect(0, 0, W, H)

      // Update rain ripples on water
      if (dt > 0) {
        if (isWet) {
          rainRippleTimer += dt
          const rate =
            wx === 'drizzle' ? 0.32 : wx === 'rain' ? 0.13 : 0.08
          if (rainRippleTimer > rate) {
            rainRippleTimer = 0
            spawnRipple(
              8 + Math.random() * (W - 16),
              HORIZON_Y + 3 + Math.random() * (H - HORIZON_Y - 7),
              5 + Math.random() * 6,
              0.9,
            )
          }
        }
        for (let i = ripples.length - 1; i >= 0; i--) {
          ripples[i].age += dt
          if (ripples[i].age >= ripples[i].maxAge) ripples.splice(i, 1)
        }
      }

      // Thunderstorm lightning pulse & strike seed
      let flash = 0
      let strikeSeed = 0
      let boltX = cx
      if (wx === 'thunderstorm') {
        const cyc = (time * 0.27) % 1
        strikeSeed = Math.floor(time * 0.27)
        if (cyc < 0.08) flash = Math.sin((cyc / 0.08) * Math.PI)
        else if (cyc > 0.11 && cyc < 0.165)
          flash = Math.sin(((cyc - 0.11) / 0.055) * Math.PI) * 0.72
        boltX = 32 + Math.floor(seededRand(strikeSeed + 3.1) * (W - 64))
      }

      if (flash > 0.05) {
        px(ctx, 0, 0, W, H, rgba(fg, flash * 0.14))
      }

      // Celestial visibility factor based on cloud cover
      const skyVis =
        wx === 'clear'
          ? 1
          : wx === 'partly_cloudy'
            ? 0.85
            : wx === 'fog'
              ? 0.55
              : wx === 'snow'
                ? 0.65
                : wx === 'drizzle'
                  ? 0.52
                  : wx === 'cloudy'
                    ? 0.42
                    : wx === 'rain'
                      ? 0.38
                      : 0.28 + flash * 0.55

      // 1. Atmospheric sky bloom & horizon wash (gives the scene warmth & luminosity)
      const skyGlow = ctx.createRadialGradient(
        cx,
        cy + 2,
        radius * 0.4,
        cx,
        cy + 4,
        tod === 'day' ? 56 : 46,
      )
      skyGlow.addColorStop(0, rgba(fg, (tod === 'day' ? 0.24 : 0.18) * skyVis))
      skyGlow.addColorStop(0.45, rgba(fg, (tod === 'day' ? 0.1 : 0.07) * skyVis))
      skyGlow.addColorStop(1, rgba(fg, 0))
      ctx.fillStyle = skyGlow
      ctx.fillRect(0, 0, W, HORIZON_Y)

      // Soft horizon light band hugging the water line
      const horizGlow = ctx.createLinearGradient(0, HORIZON_Y - 12, 0, HORIZON_Y)
      horizGlow.addColorStop(0, rgba(fg, 0))
      horizGlow.addColorStop(1, rgba(fg, (tod === 'day' ? 0.14 : 0.09) * skyVis))
      ctx.fillStyle = horizGlow
      ctx.fillRect(0, HORIZON_Y - 12, W, 12)

      // 2. Multi-tier night starfield + occasional shooting star
      if (tod === 'night' && wx !== 'cloudy' && wx !== 'thunderstorm') {
        for (const s of stars) {
          const distToMoon = Math.hypot(s.x - cx, s.y - cy)
          if (distToMoon < radius + 5) continue
          const tw = 0.5 + 0.5 * Math.sin(time * (1.4 + s.tier * 0.6) + s.phase)
          if (s.tier === 0) {
            px(ctx, s.x, s.y, 1, 1, rgba(fg, (0.16 + tw * 0.24) * skyVis))
          } else if (s.tier === 1) {
            px(ctx, s.x, s.y, 1, 1, rgba(fg, (0.45 + tw * 0.5) * skyVis))
          } else {
            const coreA = (0.7 + tw * 0.3) * skyVis
            const armA = (0.2 + tw * 0.38) * skyVis
            px(ctx, s.x, s.y, 1, 1, rgba(fg, coreA))
            if (tw > 0.22) {
              px(ctx, s.x - 1, s.y, 1, 1, rgba(fg, armA))
              px(ctx, s.x + 1, s.y, 1, 1, rgba(fg, armA))
              px(ctx, s.x, s.y - 1, 1, 1, rgba(fg, armA))
              px(ctx, s.x, s.y + 1, 1, 1, rgba(fg, armA))
            }
          }
        }

        // Occasional subtle shooting star gliding across the upper sky
        const shootCycle = (time * 0.14) % 1
        if (shootCycle < 0.09) {
          const sp = shootCycle / 0.09
          const seed = Math.floor(time * 0.14)
          const startX = 16 + seededRand(seed * 9.3) * (W - 48)
          const startY = 4 + seededRand(seed * 5.1) * 12
          const sx = startX + sp * 28
          const sy = startY + sp * 9
          const env = Math.sin(sp * Math.PI) * skyVis
          drawPixelLine(ctx, sx - 6, sy - 2, sx, sy, rgba(fg, env * 0.38), 1)
          px(ctx, sx, sy, 1, 1, rgba(fg, env * 0.92))
        }
      }

      // 3. Soft radial dithered corona around sun/moon
      const haloR = radius + (tod === 'day' ? 11 : 9)
      for (let dy = -haloR; dy <= haloR; dy++) {
        const py = cy + dy
        if (py < 0 || py >= HORIZON_Y) continue
        for (let dx = -haloR; dx <= haloR; dx++) {
          const d = Math.hypot(dx, dy)
          if (d <= radius || d > haloR) continue
          const falloff = 1 - (d - radius) / (haloR - radius)
          if (((cx + dx + py) & 1) === 0 && falloff > 0.18) {
            px(ctx, cx + dx, py, 1, 1, rgba(fg, falloff * (tod === 'day' ? 0.24 : 0.22) * skyVis))
          }
        }
      }

      // 4. Sun (radiant plain circle) or Sculptural 3D-shaded pixel moon
      for (let dy = -radius; dy <= radius; dy++) {
        const py = cy + dy
        if (py < 0 || py >= HORIZON_Y) continue
        for (let dx = -radius; dx <= radius; dx++) {
          const d = Math.hypot(dx, dy)
          if (d > radius) continue

          if (tod === 'day') {
            const a = d > radius - 0.85 ? 0.65 : 0.95
            px(ctx, cx + dx, py, 1, 1, rgba(fg, a * skyVis))
          } else {
            // Sculptural 3D-shaded pixel moon with lunar maria, craters & sunlit limb
            const nx = dx / radius
            const ny = dy / radius
            const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
            const lit = Math.max(0, nx * -0.45 + ny * -0.35 + nz * 0.82)
            const checker = ((cx + dx + py) & 1) === 0
            let shade = 0.24 + Math.pow(lit, 0.75) * 0.68
            if (lit < 0.42 && !checker) shade *= 0.62

            for (const m of MARIA) {
              const md = Math.hypot((dx - m.dx) / m.rx, (dy - m.dy) / m.ry)
              if (md < 1) {
                shade *= 0.72 + md * 0.2
              }
            }

            for (const c of CRATERS) {
              const cd = Math.hypot((dx - c.dx) / c.rx, (dy - c.dy) / c.ry)
              if (cd < 1) {
                const shadowSide = dx - c.dx + (dy - c.dy) < 0 ? 0.44 : 0.64
                shade *= shadowSide
              } else if (cd < 1.32 && dx - c.dx + (dy - c.dy) > 0.2) {
                shade = Math.min(0.98, shade + 0.22)
              }
            }

            if (d > radius - 1.2 && nx + ny < 0.15) {
              shade = Math.min(0.96, shade + 0.16)
            } else if (d > radius - 0.9) {
              shade *= 0.65
            }

            px(ctx, cx + dx, py, 1, 1, rgba(fg, shade * skyVis))
          }
        }
      }

      // 4. Layered sculptural pixel clouds with sun/moon rim lighting & shadowed undersides
      if (
        wx === 'partly_cloudy' ||
        wx === 'cloudy' ||
        wx === 'drizzle' ||
        wx === 'rain' ||
        wx === 'thunderstorm'
      ) {
        const cloudDefs: Array<{
          w: number
          h: number
          y: number
          speed: number
          offset: number
          depth: number
          shape: 0 | 1
        }> =
          wx === 'partly_cloudy'
            ? [
                { w: 14, h: 7, y: 12, speed: 2.0, offset: 14, depth: 0.72, shape: 0 },
                { w: 18, h: 8, y: 21, speed: 3.3, offset: 78, depth: 1.0, shape: 1 },
              ]
            : [
                { w: 14, h: 7, y: 8, speed: 1.8, offset: 10, depth: 0.65, shape: 0 },
                { w: 17, h: 8, y: 14, speed: 2.5, offset: 68, depth: 0.78, shape: 1 },
                { w: 19, h: 8, y: 20, speed: 3.5, offset: 116, depth: 0.96, shape: 0 },
                { w: 16, h: 7, y: 26, speed: 4.1, offset: 36, depth: 1.0, shape: 1 },
              ]

        for (const cl of cloudDefs) {
          const x = ((time * cl.speed + cl.offset) % (W + cl.w + 8)) - cl.w - 4
          drawPixelCloud(ctx, x, cl.y, cl.w, cl.h, fg, cx, cy, cl.depth, cl.shape)
        }
      }

      // 5. Brooding storm cloud ceiling + jagged forked lightning bolt + water flash reflection
      if (wx === 'thunderstorm') {
        // Heavy churning upper storm deck that illuminates around the strike
        for (let y = 0; y < 13; y++) {
          for (let x = 0; x < W; x++) {
            const puff =
              Math.sin(x * 0.11 + time * 1.1) * 2.5 +
              Math.cos(x * 0.23 - time * 0.8) * 1.6
            const edgeY = 9 + puff
            if (y > edgeY) continue
            const checker = ((x + y) & 1) === 0
            if (y > edgeY - 2 && !checker) continue
            const distToBolt = Math.abs(x - boltX)
            const boltGlow =
              flash > 0.05 ? flash * Math.exp(-(distToBolt * distToBolt) / 480) * 0.45 : 0
            px(ctx, x, y, 1, 1, rgba(fg, 0.24 + (1 - y / 13) * 0.16 + boltGlow))
          }
        }

        if (flash > 0.12) {
          // Build jagged main lightning trunk from cloud base (y = 8) to horizon (HORIZON_Y)
          const nodes: Array<{ x: number; y: number }> = [{ x: boltX, y: 8 }]
          let curX = boltX
          let curY = 8
          const segCount = 6
          for (let s = 1; s <= segCount; s++) {
            const stepY = Math.round(8 + ((HORIZON_Y - 8) * s) / segCount)
            const dir = s % 2 === 0 ? 1 : -1
            const kick =
              dir * (3 + Math.round(seededRand(strikeSeed * 19 + s * 7.3) * 6))
            curX = Math.max(12, Math.min(W - 12, curX + kick))
            curY = stepY
            nodes.push({ x: curX, y: curY })
          }

          // Soft halo + crisp 1-2px bright main bolt
          for (let s = 0; s < nodes.length - 1; s++) {
            const a = nodes[s]
            const b = nodes[s + 1]
            drawPixelLine(ctx, a.x - 1, a.y, b.x - 1, b.y, rgba(fg, flash * 0.28), 3)
            drawPixelLine(ctx, a.x, a.y, b.x, b.y, rgba(fg, Math.min(1, flash * 0.98)), s < 2 ? 2 : 1)
          }

          // 2 diagonal branching forks off the main trunk
          const fork1Start = nodes[2]
          const fork1Dir = seededRand(strikeSeed * 13 + 1.7) > 0.5 ? 1 : -1
          const fork1Mid = { x: fork1Start.x + fork1Dir * 7, y: fork1Start.y + 6 }
          const fork1End = { x: fork1Mid.x + fork1Dir * 5, y: Math.min(HORIZON_Y - 2, fork1Mid.y + 7) }
          drawPixelLine(ctx, fork1Start.x, fork1Start.y, fork1Mid.x, fork1Mid.y, rgba(fg, flash * 0.72), 1)
          drawPixelLine(ctx, fork1Mid.x, fork1Mid.y, fork1End.x, fork1End.y, rgba(fg, flash * 0.48), 1)

          const fork2Start = nodes[3]
          const fork2Dir = -fork1Dir
          const fork2End = { x: fork2Start.x + fork2Dir * 8, y: Math.min(HORIZON_Y - 2, fork2Start.y + 8) }
          drawPixelLine(ctx, fork2Start.x, fork2Start.y, fork2End.x, fork2End.y, rgba(fg, flash * 0.58), 1)

          // Shimmering lightning strike reflection on the water below the impact point
          const impactX = nodes[nodes.length - 1].x
          for (let r = 1; r < 18; r += 2) {
            const rw = Math.max(2, Math.round((1 - r / 18) * 10))
            const shift = Math.round(Math.sin(r * 1.1 + time * 12) * 2)
            px(ctx, impactX - Math.floor(rw / 2) + shift, HORIZON_Y + r, rw, 1, rgba(fg, flash * (1 - r / 18) * 0.65))
          }
        }
      }

      // 6. Symmetrically tapering horizon line: · - -- --- ------- --- -- - ·
      px(ctx, cx - 14, HORIZON_Y, 29, 1, rgba(fg, 0.44))
      const horizonSteps = [
        { gap: 2, len: 8, alpha: 0.36 },
        { gap: 3, len: 5, alpha: 0.28 },
        { gap: 3, len: 3, alpha: 0.22 },
        { gap: 4, len: 2, alpha: 0.17 },
        { gap: 5, len: 1, alpha: 0.12 },
        { gap: 6, len: 1, alpha: 0.08 },
      ]
      let cursor = 15
      for (const seg of horizonSteps) {
        cursor += seg.gap
        px(ctx, cx + cursor, HORIZON_Y, seg.len, 1, rgba(fg, seg.alpha))
        px(ctx, cx - cursor - seg.len + 1, HORIZON_Y, seg.len, 1, rgba(fg, seg.alpha))
        cursor += seg.len
      }

      // 7. Luminous water bounce glow + liquid shimmering sun / moon reflection
      const waterGlow = ctx.createRadialGradient(
        cx,
        HORIZON_Y + 2,
        2,
        cx,
        HORIZON_Y + 8,
        36,
      )
      waterGlow.addColorStop(0, rgba(fg, (tod === 'day' ? 0.22 : 0.16) * skyVis))
      waterGlow.addColorStop(1, rgba(fg, 0))
      ctx.fillStyle = waterGlow
      ctx.fillRect(0, HORIZON_Y + 1, W, H - HORIZON_Y - 1)

      const reflRows = H - HORIZON_Y - 2
      const choppy = isWet ? 1.7 : 1.0
      for (let row = 1; row < reflRows; row++) {
        const p = row / reflRows
        const y = HORIZON_Y + row

        // Overlapping liquid wave drift
        const wave1 = Math.sin(row * 0.55 - time * 2.2 * choppy)
        const wave2 = Math.cos(row * 1.15 + time * 1.5 * choppy)
        const shift = Math.round((wave1 * 1.4 + wave2 * 0.9) * (0.5 + p * 2.4 * choppy))

        // Cone width widens slightly right at horizon, then tapers smoothly into fine glints
        const envelope = Math.pow(1 - p, 0.72)
        const halfW = Math.max(
          1,
          Math.round((radius + 3) * envelope + wave1 * 1.8),
        )
        const baseAlpha = (1 - p * 0.62) * (tod === 'day' ? 0.84 : 0.76) * skyVis

        // Per-pixel horizontal shimmer slice for authentic pixel-art water sparkle
        for (let dx = -halfW; dx <= halfW; dx++) {
          const x = cx + dx + shift
          if (x < 0 || x >= W) continue
          const normX = Math.abs(dx) / Math.max(1, halfW)
          const ripplePattern = Math.sin(dx * 0.55 + row * 1.35 - time * 3.1 * choppy)
          // Near the horizon: fuller bands; deeper down: broken sparkling dashes
          const thresh = -0.55 + p * 0.95 + normX * 0.55
          if (ripplePattern > thresh) {
            const glintBoost = ripplePattern > 0.78 ? 1.25 : 1.0
            const edgeFade = 1 - normX * 0.42
            px(ctx, x, y, 1, 1, rgba(fg, Math.min(0.95, baseAlpha * edgeFade * glintBoost)))
          }
        }
      }

      // Subtle reflected star sparkles out in the dark water at night
      if (tod === 'night' && wx !== 'cloudy' && wx !== 'thunderstorm') {
        for (let i = 0; i < 12; i++) {
          const s = stars[i]
          if (Math.abs(s.x - cx) < radius + 8) continue
          const ry = HORIZON_Y + 3 + Math.floor(((HORIZON_Y - s.y) / HORIZON_Y) * (reflRows - 5))
          if (ry >= H - 1) continue
          const tw = 0.5 + 0.5 * Math.sin(time * 2.4 + s.phase + ry * 0.3)
          if (tw > 0.62) {
            const rx = s.x + Math.round(Math.sin(time * 2 + s.phase) * 1.2)
            px(ctx, rx, ry, 2, 1, rgba(fg, tw * 0.24 * skyVis))
          }
        }
      }

      // 8. Expanding elliptical water ripples (rain / drizzle / storm)
      for (const rip of ripples) {
        const p = rip.age / rip.maxAge
        const rx = 1.5 + p * rip.maxRx
        const ry = Math.max(1, rx * 0.25)
        drawEllipticalRipple(
          ctx,
          rip.x,
          rip.y,
          rx,
          ry,
          rgba(fg, (1 - p) * 0.42),
        )
      }

      // 9. Weather particles & fog bands
      if (isWet) {
        const count = wx === 'drizzle' ? 18 : wx === 'rain' ? 32 : 42
        for (let i = 0; i < count; i++) {
          const d = drops[i]
          if (dt > 0) {
            d.y += d.speed * dt * (wx === 'thunderstorm' ? 1.35 : 1)
            d.x -= (wx === 'thunderstorm' ? 24 : 14) * dt
            if (d.y > H) {
              d.y = -3
              d.x = Math.random() * W
            }
            if (d.x < 0) d.x += W
          }
          px(
            ctx,
            d.x,
            d.y,
            1,
            wx === 'drizzle' ? 2 : 3,
            rgba(fg, wx === 'thunderstorm' ? 0.48 : 0.34),
          )
        }
      } else if (isSnow) {
        for (const f of flakes) {
          if (dt > 0) {
            f.y += f.speed * dt
            f.x += Math.sin(time * 1.5 + f.phase) * 5 * dt
            if (f.y > HORIZON_Y + 6) {
              f.y = -2
              f.x = Math.random() * W
            }
          }
          px(ctx, f.x, f.y, 1, 1, rgba(fg, 0.65))
        }
      } else if (wx === 'fog') {
        // Soft drifting mist bands localized around the sun/moon (well above horizon & water)
        for (let b = 0; b < 4; b++) {
          const bw = 42 + (b % 2) * 16
          const bx = ((time * (3.5 + b * 1.4) + b * 31) % (W + bw)) - bw
          const by = cy - 10 + b * 6
          for (let fx = 0; fx < bw; fx++) {
            const x = Math.round(bx + fx)
            if (x < 0 || x >= W) continue
            const distC = Math.abs(x - cx)
            if (distC > 42) continue
            const centerFade = 1 - distC / 42
            const endFade = Math.min(1, Math.min(fx, bw - 1 - fx) / 8)
            const a = 0.18 * centerFade * endFade
            if (a > 0.02) {
              px(ctx, x, by, 1, 2, rgba(fg, a))
            }
          }
        }
      }
      // 10. Periodic VHS horizontal slice tears + subtle chroma tint + static specks
      if (glitchAmp > 0.02 && !reducedMotion.matches) {
        const tick = Math.floor(time * 24) + glitchSeed
        const slices = 4 + Math.floor(seededRand(tick) * 3)
        for (let s = 0; s < slices; s++) {
          const sy = Math.floor(seededRand(tick + s * 11.3) * (H - 6))
          const sh = 2 + Math.floor(seededRand(tick + s * 5.7) * 5)
          const shift = Math.round(
            (seededRand(tick + s * 17.9) - 0.5) * 16 * glitchAmp,
          )
          if (shift !== 0) {
            ctx.drawImage(canvas, 0, sy, W, sh, shift, sy, W, sh)
          }
          // Subtle cyan/magenta VHS chroma ghost on alternating torn bands
          if (s < 2) {
            ctx.fillStyle =
              s === 0
                ? `rgba(72, 224, 245, ${(0.18 * glitchAmp).toFixed(3)})`
                : `rgba(242, 86, 148, ${(0.18 * glitchAmp).toFixed(3)})`
            ctx.fillRect(0, sy, W, 1)
          }
        }
        // Brief tracking static specks inside a random horizontal band
        const bandY = Math.floor(seededRand(tick + 31.1) * (H - 8))
        for (let k = 0; k < 14; k++) {
          const sx = Math.floor(seededRand(tick + k * 7.7) * W)
          const sy = bandY + Math.floor(seededRand(tick + k * 3.3) * 6)
          px(ctx, sx, sy, 2, 1, rgba(fg, 0.45 * glitchAmp))
        }
      }
    }

    const shouldRun = () =>
      !paused && !reducedMotion.matches && !document.hidden

    const frame = (now: number) => {
      if (!shouldRun()) {
        rafId = 0
        return
      }
      rafId = window.requestAnimationFrame(frame)
      if (now - lastDraw < FRAME_MS) return
      lastDraw = now

      const dt = Math.min(0.08, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now
      time += dt * speed
      if (glitchAmp > 0) {
        glitchAmp = Math.max(0, glitchAmp - dt * 4.2)
      }

      if (
        document.documentElement.dataset.palette === 'prism' &&
        now - lastColorCheck > 250
      ) {
        fg = readForegroundRgb()
        lastColorCheck = now
      }

      drawScene(dt * speed)
    }

    const sync = () => {
      fg = readForegroundRgb()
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
        drawScene(0)
      }
    }

    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-palette', 'data-vhs', 'data-vhs-speed'],
    })
    darkMedia.addEventListener('change', sync)
    reducedMotion.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)

    drawScene(0)
    sync()

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.clearTimeout(glitchTimer)
      window.removeEventListener('vhs:burst', onBurst)
      observer.disconnect()
      darkMedia.removeEventListener('change', sync)
      reducedMotion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [open, minimized, activeCondition, activeTod])

  const cycleCondition = (dir: -1 | 1) => {
    vhsAudio.playClick(dir > 0 ? 1120 : 940)
    const idx = CONDITIONS.indexOf(activeCondition)
    const next = CONDITIONS[(idx + dir + CONDITIONS.length) % CONDITIONS.length]
    setPreviewCondition(next === liveCondition ? null : next)
  }

  const toggleTod = () => {
    vhsAudio.playClick(1020)
    setPreviewTod(activeTod === 'day' ? 'night' : 'day')
  }

  const resetLive = () => {
    vhsAudio.playClick(1180)
    setPreviewCondition(null)
    setPreviewTod(null)
  }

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
    const h = rect?.height ?? 210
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

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Weather"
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
            <span>WX</span>
          </span>

          <div className="flex items-center gap-2 text-foreground/50">
            <button
              type="button"
              onClick={() => setMinimized((min) => !min)}
              aria-label={minimized ? 'Expand weather' : 'Minimize weather'}
              className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer transition-colors hover:text-foreground"
            >
              {minimized ? '[+]' : '[_]'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close weather"
              className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer transition-colors hover:text-foreground"
            >
              [×]
            </button>
          </div>
        </div>

        {!minimized && (
          <>
            {/* Palette-native minimalist Sun / Moon over shimmering water */}
            <div className="relative overflow-hidden border border-foreground/15 bg-foreground/[0.02]">
              <canvas
                ref={canvasRef}
                width={W}
                height={H}
                style={{ imageRendering: 'pixelated' }}
                className="block h-[148px] w-full"
              />
            </div>

            {/* Condition & day/night preview controls */}
            <div className="flex items-center justify-between border-t border-foreground/15 pt-2 text-[10px] tracking-widest text-foreground/55">
              <span className="truncate text-foreground/75">
                {getConditionLabel(activeCondition)}
              </span>

              <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
                <button
                  type="button"
                  aria-label="Toggle day or night"
                  onClick={toggleTod}
                  className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer px-1 text-foreground/55 transition-colors hover:text-foreground"
                >
                  {activeTod === 'day' ? '☀' : '☾'}
                </button>
                <button
                  type="button"
                  aria-label="Previous weather state"
                  onClick={() => cycleCondition(-1)}
                  className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer px-0.5 text-foreground/60 transition-colors hover:text-foreground"
                >
                  ‹
                </button>
                <button
                  type="button"
                  aria-label="Reset to live weather"
                  disabled={isLive}
                  onClick={resetLive}
                  className={
                    isLive
                      ? 'text-foreground/35'
                      : 'hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer text-foreground/75 transition-colors hover:text-foreground'
                  }
                >
                  LIVE
                </button>
                <button
                  type="button"
                  aria-label="Next weather state"
                  onClick={() => cycleCondition(1)}
                  className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer px-0.5 text-foreground/60 transition-colors hover:text-foreground"
                >
                  ›
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
