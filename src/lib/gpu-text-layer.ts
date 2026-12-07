import { Store } from '@tanstack/react-store'
import headSpriteUrl from '../assets/head.png'
import {
  EXIT_DURATION_MS,
  isRouteTransitionActive,
  routeTransitionStore,
} from './route-transition'

export const gpuTextStore = new Store({
  active:
    typeof document !== 'undefined' &&
    document.documentElement.dataset.gpuText === 'active',
})

export interface GpuGraffitiFlash {
  id: number
  glyph: number
  leftPct: number
  topPct: number
  rotateDeg: number
  scale: number
  opacity: number
  delayMs: number
  startedAt: number
}

const listeners = new Set<() => void>()
let activeGraffitiFlashes: Array<GpuGraffitiFlash> = []

interface CachedAnimatedGlyph {
  kind: string
  rect: DOMRect
  alpha: number
  ink: boolean
}

const ANIMATED_GLYPH_KINDS = new Set(['chevrons', 'head', 'asterisk', 'rings'])
let cachedAnimatedGlyphs: Array<CachedAnimatedGlyph> = []

export interface GpuDirtyRect {
  x: number
  y: number
  w: number
  h: number
}

export function setGpuTextActive(active: boolean) {
  if (typeof document !== 'undefined') {
    if (active) {
      document.documentElement.dataset.gpuText = 'active'
    } else {
      delete document.documentElement.dataset.gpuText
    }
  }
  if (gpuTextStore.state.active === active) return
  gpuTextStore.setState(() => ({ active }))
}

export function setGpuGraffitiFlashes(flashes: Array<GpuGraffitiFlash>) {
  activeGraffitiFlashes = flashes
  notifyGpuTextDirty()
}

export function hasActiveGpuGraffiti() {
  return activeGraffitiFlashes.length > 0
}

export function hasAnimatedGpuText() {
  return cachedAnimatedGlyphs.length > 0
}

export function isGpuTransitionRunning() {
  return isRouteTransitionActive()
}

/**
 * Fast-path incremental update for animated poster glyphs (asterisk, chevrons,
 * rings, head). Performs zero DOM queries/layout reads and returns only the
 * tight pixel sub-rectangles that need to be uploaded to WebGPU.
 */
export function updateAnimatedPosterGlyphs(
  canvas: HTMLCanvasElement,
  dpr: number,
  simTime: number,
): Array<GpuDirtyRect> {
  if (cachedAnimatedGlyphs.length === 0) return []
  const ctx = canvas.getContext('2d')
  if (!ctx) return []

  const dirty: Array<GpuDirtyRect> = []
  const cw = canvas.width
  const ch = canvas.height

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  for (const item of cachedAnimatedGlyphs) {
    const pad = 2
    const x0 = Math.max(0, Math.floor((item.rect.left - pad) * dpr))
    const y0 = Math.max(0, Math.floor((item.rect.top - pad) * dpr))
    const x1 = Math.min(cw, Math.ceil((item.rect.right + pad) * dpr))
    const y1 = Math.min(ch, Math.ceil((item.rect.bottom + pad) * dpr))
    const w = x1 - x0
    const h = y1 - y0
    if (w <= 0 || h <= 0) continue

    ctx.clearRect(x0 / dpr, y0 / dpr, w / dpr, h / dpr)
    drawPosterGlyph(ctx, item.kind, item.rect, item.alpha, simTime, item.ink)
    dirty.push({ x: x0, y: y0, w, h })
  }

  return dirty
}

export function notifyGpuTextDirty() {
  for (const listener of listeners) {
    listener()
  }
}

export function subscribeGpuTextDirty(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function parseColorAlpha(color: string): number {
  // Computed color in modern browsers is rgb(...), rgba(...), or oklch(... / a)
  const slashMatch = color.match(/\/\s*([\d.]+)(%?)\s*\)/)
  if (slashMatch) {
    const val = Number.parseFloat(slashMatch[1])
    return slashMatch[2] === '%' ? val / 100 : val
  }
  const rgbaMatch = color.match(
    /rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)/,
  )
  if (rgbaMatch) {
    return Number.parseFloat(rgbaMatch[1])
  }
  return 1
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): Array<string> {
  // Split only on regular spaces so NBSP-masked scramble words keep exact line breaks
  const words = text.replace(/^ +| +$/g, '').split(/ +/)
  const lines: Array<string> = []
  let current = ''

  for (const word of words) {
    if (!word) continue
    const candidate = current ? `${current} ${word}` : word
    if (current && ctx.measureText(candidate).width > maxWidth + 1) {
      lines.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current) lines.push(current)
  return lines
}

const CANVAS_FONT_STRETCHES = new Set<CanvasFontStretch>([
  'ultra-condensed',
  'extra-condensed',
  'condensed',
  'semi-condensed',
  'normal',
  'semi-expanded',
  'expanded',
  'extra-expanded',
  'ultra-expanded',
])

function resolveCanvasFontStretch(rawStretch: string): CanvasFontStretch {
  if (!rawStretch || rawStretch === 'normal' || rawStretch === '100%') {
    return 'normal'
  }
  if (CANVAS_FONT_STRETCHES.has(rawStretch as CanvasFontStretch)) {
    return rawStretch as CanvasFontStretch
  }
  const pct = Number.parseFloat(rawStretch)
  if (!Number.isFinite(pct)) return 'normal'
  if (pct <= 56.25) return 'ultra-condensed'
  if (pct <= 68.75) return 'extra-condensed'
  if (pct <= 81.25) return 'condensed'
  if (pct <= 93.75) return 'semi-condensed'
  if (pct <= 106.25) return 'normal'
  if (pct <= 118.75) return 'semi-expanded'
  if (pct <= 137.5) return 'expanded'
  if (pct <= 175) return 'extra-expanded'
  return 'ultra-expanded'
}

function applyFontFromStyle(
  ctx: CanvasRenderingContext2D,
  cs: CSSStyleDeclaration,
) {
  const style = cs.fontStyle && cs.fontStyle !== 'normal' ? `${cs.fontStyle} ` : ''
  const weight = cs.fontWeight || '400'
  const size = cs.fontSize || '10px'
  const family =
    cs.fontFamily ||
    "'Geist Mono Variable', ui-monospace, SFMono-Regular, Menlo, monospace"
  const stretch = resolveCanvasFontStretch((cs.fontStretch || '').trim())
  const stretchPart = stretch !== 'normal' ? `${stretch} ` : ''

  ctx.font = `${style}${weight} ${stretchPart}${size} ${family}`
  if ('fontStretch' in ctx) {
    ctx.fontStretch = stretch
  }

  if ('letterSpacing' in ctx) {
    ctx.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing
  }
}

/**
 * Paints all `[data-gpu-text]` DOM elements onto an offscreen white-on-transparent
 * 2D canvas at exact CSS Grid coordinates so the WebGPU shader can tint, warp,
 * and chroma-split them with the CRT magnet & VHS effects.
 */
export function renderGpuTextCanvas(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  simTime = 0,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const targetW = Math.max(1, Math.round(cssWidth * dpr))
  const targetH = Math.max(1, Math.round(cssHeight * dpr))
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, cssWidth, cssHeight)
  ctx.fillStyle = '#ffffff'
  ctx.textBaseline = 'top'
  cachedAnimatedGlyphs = []

  const nodes = document.querySelectorAll<HTMLElement>('[data-gpu-text]')
  for (const el of nodes) {
    const kind = el.dataset.gpuText
    const cs = getComputedStyle(el)
    const colorAlpha = parseColorAlpha(cs.color)
    const opacityAttr = el.dataset.gpuOpacity
    const explicitOpacity =
      opacityAttr !== undefined ? Number.parseFloat(opacityAttr) : 1
    const alpha = Math.max(0, Math.min(1, colorAlpha * explicitOpacity))
    if (alpha <= 0.01) continue

    ctx.save()
    ctx.globalAlpha = alpha
    if (el.dataset.gpuInk !== undefined) {
      ctx.fillStyle = '#00ffff'
    }
    applyFontFromStyle(ctx, cs)

    if (kind === 'block') {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        const rawText = el.textContent || ''
        const text =
          cs.textTransform === 'uppercase' ? rawText.toUpperCase() : rawText
        const fontSize = Number.parseFloat(cs.fontSize) || 12
        const lineHeight = Number.parseFloat(cs.lineHeight) || fontSize * 1.625
        const leadingOffset = Math.max(0, (lineHeight - fontSize) * 0.5)
        const lines = wrapTextLines(ctx, text, rect.width)

        const align = cs.textAlign
        if (align === 'right' || align === 'end') {
          ctx.textAlign = 'right'
        } else if (align === 'center') {
          ctx.textAlign = 'center'
        } else {
          ctx.textAlign = 'left'
        }

        const anchorX =
          ctx.textAlign === 'right'
            ? rect.right
            : ctx.textAlign === 'center'
              ? rect.left + rect.width * 0.5
              : rect.left

        for (let i = 0; i < lines.length; i++) {
          ctx.fillText(
            lines[i],
            anchorX,
            rect.top + i * lineHeight + leadingOffset,
          )
        }
      }
    } else if (kind === 'status') {
      const dotEl = el.querySelector<HTMLElement>('[data-gpu-dot]')
      if (dotEl) {
        const dotRect = dotEl.getBoundingClientRect()
        if (dotRect.width > 0) {
          ctx.beginPath()
          ctx.arc(
            dotRect.left + dotRect.width * 0.5,
            dotRect.top + dotRect.height * 0.5,
            dotRect.width * 0.5,
            0,
            Math.PI * 2,
          )
          ctx.fill()
        }
      }

      const labelEls = el.querySelectorAll<HTMLElement>('[data-gpu-line]')
      const fontSize = Number.parseFloat(cs.fontSize) || 10
      ctx.textAlign = 'left'
      for (const labelEl of labelEls) {
        const rawText = labelEl.textContent || ''
        if (rawText.replace(/\u00A0/g, '').trim().length === 0) continue
        const text =
          cs.textTransform === 'uppercase' ? rawText.toUpperCase() : rawText
        const rect = labelEl.getBoundingClientRect()
        if (rect.width <= 0) continue
        const leadingOffset = Math.max(0, (rect.height - fontSize) * 0.5)
        ctx.fillText(text, rect.left, rect.top + leadingOffset)
      }
    } else if (kind === 'quote') {
      const lineEls = el.querySelectorAll<HTMLElement>('[data-gpu-line]')
      const fontSize = Number.parseFloat(cs.fontSize) || 10
      const align = cs.textAlign
      if (align === 'right' || align === 'end') {
        ctx.textAlign = 'right'
      } else if (align === 'center') {
        ctx.textAlign = 'center'
      } else {
        ctx.textAlign = 'left'
      }

      for (const lineEl of lineEls) {
        const rawText = lineEl.textContent || ''
        if (rawText.replace(/\u00A0/g, '').trim().length === 0) continue
        const text =
          cs.textTransform === 'uppercase' ? rawText.toUpperCase() : rawText
        const rect = lineEl.getBoundingClientRect()
        if (rect.width <= 0) continue
        const leadingOffset = Math.max(0, (rect.height - fontSize) * 0.5)
        const anchorX =
          ctx.textAlign === 'right'
            ? rect.right
            : ctx.textAlign === 'center'
              ? rect.left + rect.width * 0.5
              : rect.left
        ctx.fillText(text, anchorX, rect.top + leadingOffset)
      }
    } else if (kind === 'poster') {
      const ruleEls = el.querySelectorAll<HTMLElement>('[data-gpu-rule]')
      for (const ruleEl of ruleEls) {
        const ruleRect = ruleEl.getBoundingClientRect()
        if (ruleRect.width <= 0 || ruleRect.height <= 0) continue
        const ruleCs = getComputedStyle(ruleEl)
        const ruleAlpha = parseColorAlpha(ruleCs.backgroundColor)
        if (ruleAlpha <= 0.01) continue
        ctx.save()
        ctx.globalAlpha = Math.max(0, Math.min(1, ruleAlpha * explicitOpacity))
        ctx.fillRect(
          ruleRect.left,
          ruleRect.top,
          ruleRect.width,
          Math.max(1, ruleRect.height),
        )
        ctx.restore()
      }

      const boxEls = el.querySelectorAll<HTMLElement>('[data-gpu-box]')
      for (const boxEl of boxEls) {
        const r = boxEl.getBoundingClientRect()
        if (r.width <= 0 || r.height <= 0) continue
        const boxCs = getComputedStyle(boxEl)
        const boxAlpha = parseColorAlpha(boxCs.borderTopColor || boxCs.color)
        ctx.save()
        ctx.globalAlpha = Math.max(
          0,
          Math.min(1, (boxAlpha || 0.75) * explicitOpacity),
        )
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = Math.max(1.5, Number.parseFloat(boxCs.borderTopWidth) || 1.5)
        ctx.strokeRect(r.left + 0.75, r.top + 0.75, r.width - 1.5, r.height - 1.5)
        ctx.restore()
      }

      const glyphEls = el.querySelectorAll<HTMLElement>('[data-gpu-glyph]')
      for (const gEl of glyphEls) {
        const r = gEl.getBoundingClientRect()
        if (r.width <= 0 || r.height <= 0) continue
        const gCs = getComputedStyle(gEl)
        const gAlpha = parseColorAlpha(gCs.color) * explicitOpacity
        if (gAlpha <= 0.01) continue
        const gKind = gEl.dataset.gpuGlyph || ''
        const gInk = gEl.dataset.gpuInk !== undefined
        if (ANIMATED_GLYPH_KINDS.has(gKind)) {
          cachedAnimatedGlyphs.push({
            kind: gKind,
            rect: r,
            alpha: gAlpha,
            ink: gInk,
          })
        }
        const rowClip = applyPosterRowTransition(ctx, gEl, r)
        if (!rowClip.visible) {
          if (rowClip.pushed) ctx.restore()
          continue
        }
        drawPosterGlyph(ctx, gKind, r, gAlpha * rowClip.alpha, simTime, gInk)
        if (rowClip.pushed) ctx.restore()
      }

      const badgeEls = el.querySelectorAll<HTMLElement>('[data-gpu-badge]')
      for (const bEl of badgeEls) {
        const r = bEl.getBoundingClientRect()
        if (r.width <= 0 || r.height <= 0) continue
        const bCs = getComputedStyle(bEl)
        const bAlpha = parseColorAlpha(bCs.backgroundColor) * explicitOpacity
        if (bAlpha <= 0.01) continue

        const shape = bEl.dataset.gpuBadge
        ctx.save()
        ctx.globalAlpha = Math.max(0, Math.min(1, bAlpha))
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        if (shape === 'circle') {
          const rad = Math.min(r.width, r.height) * 0.5
          ctx.arc(r.left + r.width * 0.5, r.top + r.height * 0.5, rad, 0, Math.PI * 2)
        } else {
          const rad = Math.min(r.height * 0.28, 12)
          ctx.roundRect(r.left, r.top, r.width, r.height, rad)
        }
        ctx.fill()

        // Knock out inner text or asterisk so it renders cleanly in both light & dark themes
        ctx.globalCompositeOperation = 'destination-out'
        ctx.globalAlpha = 1
        if (bEl.dataset.gpuBadgeGlyph === 'asterisk') {
          const innerSize = Math.min(r.width, r.height) * 0.56
          drawAsterisk(
            ctx,
            r.left + r.width * 0.5,
            r.top + r.height * 0.5,
            innerSize * 0.5,
            Math.max(2, innerSize * 0.12),
          )
        } else {
          const rawText = (bEl.textContent || '').trim()
          if (rawText) {
            applyFontFromStyle(ctx, bCs)
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText(
              bCs.textTransform === 'uppercase' ? rawText.toUpperCase() : rawText,
              r.left + r.width * 0.5,
              r.top + r.height * 0.53,
            )
          }
        }
        ctx.restore()
      }

      const lineEls = el.querySelectorAll<HTMLElement>('[data-gpu-line]')
      for (const lineEl of lineEls) {
        const rawText = lineEl.textContent || ''
        if (rawText.replace(/\u00A0/g, '').trim().length === 0) continue
        const rect = lineEl.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) continue
        const lineCs = getComputedStyle(lineEl)
        const lineAlpha = parseColorAlpha(lineCs.color) * explicitOpacity
        if (lineAlpha <= 0.01) continue

        const text =
          lineCs.textTransform === 'uppercase'
            ? rawText.toUpperCase()
            : rawText

        ctx.save()
        const rowClip = applyPosterRowTransition(ctx, lineEl, rect)
        if (!rowClip.visible) {
          if (rowClip.pushed) ctx.restore()
          ctx.restore()
          continue
        }
        ctx.globalAlpha = Math.max(0, Math.min(1, lineAlpha * rowClip.alpha))
        if (lineEl.dataset.gpuInk !== undefined) {
          ctx.fillStyle = '#00ffff'
        }
        applyFontFromStyle(ctx, lineCs)

        const align = lineCs.textAlign
        if (align === 'right' || align === 'end') {
          ctx.textAlign = 'right'
        } else if (align === 'center') {
          ctx.textAlign = 'center'
        } else {
          ctx.textAlign = 'left'
        }

        const anchorX =
          ctx.textAlign === 'right'
            ? rect.right
            : ctx.textAlign === 'center'
              ? rect.left + rect.width * 0.5
              : rect.left

        ctx.textBaseline = 'alphabetic'
        // Measure a fixed cap-height reference ('H') instead of `text` so words
        // with commas/descenders/accents (e.g. "2019,", "FRANCE,", "INGÉNIEUR")
        // share the exact same baseline as plain words in the same row.
        const refMetrics = ctx.measureText('H')
        const boxMidY = rect.top + rect.height * 0.5
        if (
          Number.isFinite(refMetrics.actualBoundingBoxAscent) &&
          refMetrics.actualBoundingBoxAscent > 0
        ) {
          const visualOffset = refMetrics.actualBoundingBoxAscent * 0.5
          ctx.fillText(text, anchorX, boxMidY + visualOffset)
        } else {
          ctx.textBaseline = 'middle'
          ctx.fillText(text, anchorX, boxMidY)
        }

        if (lineEl.dataset.gpuUnderline !== undefined) {
          const lineThickness = Math.max(
            1.5,
            Math.round((Number.parseFloat(lineCs.fontSize) || 14) * 0.055),
          )
          ctx.globalAlpha = Math.max(
            0,
            Math.min(1, lineAlpha * rowClip.alpha * 0.65),
          )
          ctx.fillRect(
            rect.left,
            rect.bottom - lineThickness,
            rect.width,
            lineThickness,
          )
        }

        if (rowClip.pushed) ctx.restore()
        ctx.restore()
      }
    }

    ctx.restore()
  }

  if (activeGraffitiFlashes.length > 0) {
    drawActiveGraffiti(ctx, cssWidth, cssHeight)
  }
}

interface GlyphStroke {
  d: string
  width: number
  opacity?: number
  dash?: Array<number>
}

interface GlyphCircle {
  cx: number
  cy: number
  r: number
  fill?: boolean
  width?: number
}

interface GraffitiDef {
  strokes: Array<GlyphStroke>
  circles?: Array<GlyphCircle>
}

const GRAFFITI_DEFS: ReadonlyArray<GraffitiDef> = [
  // 0: Rough Basquiat-style 3-point graffiti crown
  {
    strokes: [
      {
        d: 'M 14 78 L 10 34 L 34 55 L 54 20 L 72 54 L 98 30 L 92 76 Z',
        width: 2.4,
      },
      {
        d: 'M 16 74 L 13 39 L 36 58 L 55 26 L 71 57 L 95 35 L 89 73',
        width: 1.2,
        opacity: 0.65,
      },
      { d: 'M 11 86 Q 52 81 96 87', width: 2.2 },
      { d: 'M 24 93 Q 54 90 82 94', width: 1.3, opacity: 0.6 },
    ],
    circles: [
      { cx: 54, cy: 13, r: 2.2, fill: true },
      { cx: 9, cy: 27, r: 1.8, fill: true },
      { cx: 100, cy: 23, r: 1.8, fill: true },
    ],
  },
  // 1: Raw sketchy watching eye with jagged rays
  {
    strokes: [
      { d: 'M 10 56 Q 54 20 98 54 Q 54 88 10 56 Z', width: 2.3 },
      { d: 'M 16 55 Q 54 27 92 54 Q 54 81 16 55', width: 1.1, opacity: 0.55 },
      {
        d: 'M 55 39 C 65 40 70 49 67 59 C 64 68 52 71 45 65 C 38 59 39 45 49 40 Z',
        width: 2.2,
      },
      { d: 'M 51 50 L 57 57 M 57 50 L 50 58', width: 2.0 },
      {
        d: 'M 26 28 L 21 16 M 44 20 L 42 8 M 64 21 L 67 9 M 82 29 L 89 18 M 36 86 L 31 96 M 70 85 L 75 96',
        width: 1.6,
      },
    ],
  },
  // 2: Hand-scratched zine star burst + rough halo loop
  {
    strokes: [
      {
        d: 'M 54 10 L 60 44 L 94 34 L 66 56 L 90 84 L 56 66 L 32 94 L 44 60 L 12 46 L 46 46 Z',
        width: 2.1,
      },
      {
        d: 'M 18 74 C 6 48 34 12 72 16 C 98 19 104 54 84 78 C 66 98 30 96 18 74',
        width: 1.2,
        opacity: 0.65,
        dash: [6, 5],
      },
      { d: 'M 86 16 L 93 23 M 93 16 L 86 23', width: 1.6 },
      { d: 'M 16 20 L 22 20 M 19 17 L 19 23', width: 1.6 },
    ],
  },
  // 3: Jagged graffiti lightning slash + motion ticks
  {
    strokes: [
      { d: 'M 66 8 L 28 54 L 52 54 L 36 98 L 82 44 L 57 44 Z', width: 2.4 },
      { d: 'M 61 18 L 35 51 L 55 51 L 43 87', width: 1.2, opacity: 0.6 },
      {
        d: 'M 18 38 L 29 34 M 14 52 L 24 50 M 78 68 L 92 64 M 72 80 L 84 78',
        width: 1.6,
      },
    ],
  },
  // 4: Frantic hand-drawn coil / scribble tag + stray cross marks
  {
    strokes: [
      {
        d: 'M 52 52 C 56 44 66 47 64 56 C 61 68 42 69 38 56 C 33 40 52 27 68 33 C 86 40 88 68 72 80 C 52 94 22 84 18 60 C 14 34 38 14 66 16',
        width: 2.2,
      },
      { d: 'M 82 18 L 94 30 M 94 18 L 82 30', width: 1.9 },
      { d: 'M 14 82 L 26 92 M 26 82 L 14 92', width: 1.6 },
      { d: 'M 78 88 Q 88 86 96 90', width: 1.8 },
    ],
  },
  // 5: Raw hand-scratched zine heart + double contour & spark ticks
  {
    strokes: [
      {
        d: 'M 54 90 C 32 72 12 56 14 36 C 15 21 29 14 42 20 C 48 23 52 29 54 35 C 57 28 62 21 70 19 C 83 16 95 25 94 39 C 93 58 72 73 54 90 Z',
        width: 2.3,
      },
      {
        d: 'M 54 83 C 36 68 20 54 21 38 C 22 27 32 22 41 26 C 47 29 51 34 54 40 C 57 33 62 27 69 25 C 79 23 87 30 86 41 C 85 56 68 69 54 83',
        width: 1.15,
        opacity: 0.6,
      },
      { d: 'M 27 36 L 34 29 M 26 45 L 36 35', width: 1.3, opacity: 0.55 },
      {
        d: 'M 14 16 L 20 22 M 88 12 L 94 18 M 94 12 L 88 18 M 82 82 L 90 86',
        width: 1.6,
      },
    ],
  },
  // 6: Sketchy VHS / audio cassette doodle
  {
    strokes: [
      { d: 'M 12 28 L 96 25 L 94 80 L 14 82 Z', width: 2.3 },
      { d: 'M 17 33 L 91 31 L 89 75 L 18 76', width: 1.1, opacity: 0.55 },
      {
        d: 'M 33 49 L 39 55 M 39 49 L 33 55 M 69 48 L 75 54 M 75 48 L 69 54',
        width: 1.5,
      },
      { d: 'M 46 52 L 62 51', width: 1.5, dash: [3, 3] },
      { d: 'M 32 80 L 38 69 L 70 69 L 76 79', width: 1.8 },
    ],
    circles: [
      { cx: 36, cy: 52, r: 10, width: 2.0 },
      { cx: 72, cy: 51, r: 10, width: 2.0 },
    ],
  },
  // 7: Punk X-eyes zine smiley
  {
    strokes: [
      {
        d: 'M 54 14 C 78 13 94 31 92 54 C 90 77 73 93 52 92 C 29 91 14 74 16 52 C 17 29 33 15 54 14 Z',
        width: 2.3,
      },
      {
        d: 'M 34 38 L 45 49 M 45 38 L 34 49 M 63 37 L 74 48 M 74 37 L 63 48',
        width: 2.2,
      },
      { d: 'M 30 64 Q 54 81 78 62', width: 2.3 },
      { d: 'M 28 60 L 33 67 M 76 58 L 80 65', width: 1.6 },
    ],
  },
  // 8: Hand-scratched crescent moon + tiny zine sparkles
  {
    strokes: [
      {
        d: 'M 66 14 C 40 16 20 36 22 60 C 24 82 44 95 68 90 C 49 84 40 68 43 49 C 46 32 55 21 66 14 Z',
        width: 2.3,
      },
      {
        d: 'M 59 22 C 39 26 27 42 29 60 C 31 75 43 85 59 86',
        width: 1.15,
        opacity: 0.6,
      },
      {
        d: 'M 78 26 L 78 38 M 72 32 L 84 32 M 88 54 L 88 62 M 84 58 L 92 58',
        width: 1.8,
      },
    ],
    circles: [{ cx: 72, cy: 64, r: 2.1, fill: true }],
  },
  // 9: Raw Basquiat-style sketchy skull + cross ticks
  {
    strokes: [
      {
        d: 'M 26 62 C 18 44 26 16 54 15 C 82 14 90 42 82 61 L 75 69 L 73 88 L 35 88 L 33 70 Z',
        width: 2.3,
      },
      {
        d: 'M 38 44 L 48 54 M 48 44 L 38 54 M 60 44 L 70 54 M 70 44 L 60 54',
        width: 2.1,
      },
      { d: 'M 54 58 L 50 66 L 58 66 Z', width: 1.7 },
      { d: 'M 44 76 L 44 88 M 54 76 L 54 88 M 64 76 L 64 88', width: 1.9 },
      { d: 'M 14 26 L 22 30 M 86 24 L 94 20', width: 1.5, opacity: 0.65 },
    ],
  },
]

let cachedPaths: Array<Array<Path2D>> | null = null

function getCachedPaths() {
  if (!cachedPaths) {
    cachedPaths = GRAFFITI_DEFS.map((def) =>
      def.strokes.map((s) => new Path2D(s.d)),
    )
  }
  return cachedPaths
}

// Mirrors CSS @keyframes vhs-graffiti-flash (580ms stepped flash + jitter)
function sampleFlashEnvelope(elapsedMs: number): {
  alpha: number
  jitterX: number
  skewX: number
} {
  const p = elapsedMs / 580
  if (p < 0 || p >= 1) return { alpha: 0, jitterX: 0, skewX: 0 }
  if (p < 0.14) return { alpha: 0.95, jitterX: -4, skewX: -0.1 }
  if (p < 0.28) return { alpha: 0.35, jitterX: 3, skewX: 0.07 }
  if (p < 0.44) return { alpha: 1.0, jitterX: -2, skewX: -0.05 }
  if (p < 0.68) return { alpha: 0.85, jitterX: 1, skewX: 0.02 }
  if (p < 0.84) return { alpha: 0.28, jitterX: -3, skewX: 0.08 }
  return { alpha: 0.55, jitterX: 2, skewX: -0.04 }
}

function drawActiveGraffiti(
  ctx: CanvasRenderingContext2D,
  cssWidth: number,
  cssHeight: number,
) {
  const now = performance.now()
  const pathBank = getCachedPaths()

  for (const flash of activeGraffitiFlashes) {
    const elapsed = now - flash.startedAt - flash.delayMs
    const env = sampleFlashEnvelope(elapsed)
    if (env.alpha <= 0.01) continue

    const glyphIdx =
      ((flash.glyph % GRAFFITI_DEFS.length) + GRAFFITI_DEFS.length) %
      GRAFFITI_DEFS.length
    const def = GRAFFITI_DEFS[glyphIdx]
    const paths = pathBank[glyphIdx]

    const cx = (flash.leftPct / 100) * cssWidth
    const cy = (flash.topPct / 100) * cssHeight
    const baseScale = (64 / 108) * flash.scale

    ctx.save()
    ctx.translate(cx + env.jitterX, cy)
    ctx.rotate((flash.rotateDeg * Math.PI) / 180)
    ctx.transform(1, 0, env.skewX, 1, 0, 0)
    ctx.scale(baseScale, baseScale)
    ctx.translate(-54, -54)

    ctx.strokeStyle = '#ffffff'
    ctx.fillStyle = '#ffffff'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    const baseAlpha = flash.opacity * env.alpha

    for (let i = 0; i < def.strokes.length; i++) {
      const s = def.strokes[i]
      ctx.globalAlpha = baseAlpha * (s.opacity ?? 1)
      ctx.lineWidth = s.width
      ctx.setLineDash(s.dash ?? [])
      ctx.stroke(paths[i])
    }
    ctx.setLineDash([])

    if (def.circles) {
      for (const c of def.circles) {
        ctx.globalAlpha = baseAlpha
        ctx.beginPath()
        ctx.arc(c.cx, c.cy, c.r, 0, Math.PI * 2)
        if (c.fill) {
          ctx.fill()
        } else {
          ctx.lineWidth = c.width ?? 2
          ctx.stroke()
        }
      }
    }

    ctx.restore()
  }
}

function applyPosterRowTransition(
  ctx: CanvasRenderingContext2D,
  el: HTMLElement,
  fallbackRect: DOMRect,
): { pushed: boolean; visible: boolean; alpha: number } {
  const { phase, startedAt } = routeTransitionStore.state
  if (phase === 'idle' || startedAt <= 0) {
    return { pushed: false, visible: true, alpha: 1 }
  }
  const rowEl = el.closest<HTMLElement>('[data-gpu-row]')
  if (!rowEl) return { pushed: false, visible: true, alpha: 1 }

  const rowIdx = Number.parseInt(rowEl.dataset.gpuRow || '0', 10) || 0
  const rowRect = rowEl.getBoundingClientRect()
  const clipTop = Math.min(rowRect.top, fallbackRect.top) - 4
  const clipBottom = Math.max(rowRect.bottom, fallbackRect.bottom) + 6
  const clipH = Math.max(1, clipBottom - clipTop)
  const elapsed = Math.max(0, performance.now() - startedAt)

  if (phase === 'entering') {
    const delay = rowIdx * 48
    const duration = 320
    const raw = (elapsed - delay) / duration
    if (raw <= 0) return { pushed: false, visible: false, alpha: 0 }
    if (raw >= 1) return { pushed: false, visible: true, alpha: 1 }
    const eased = 1 - Math.pow(1 - raw, 3)
    const dy = (1 - eased) * clipH
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, clipTop, ctx.canvas.width, clipH)
    ctx.clip()
    ctx.translate(0, dy)
    return { pushed: true, visible: true, alpha: Math.min(1, raw * 2.2) }
  }

  // Exiting: staggered upward slide out through row clip mask
  const delay = rowIdx * 18
  const duration = Math.max(120, EXIT_DURATION_MS - 30)
  const raw = (elapsed - delay) / duration
  if (raw <= 0) return { pushed: false, visible: true, alpha: 1 }
  if (raw >= 1) return { pushed: false, visible: false, alpha: 0 }
  const eased = raw * raw * raw
  const dy = -eased * clipH
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, clipTop, ctx.canvas.width, clipH)
  ctx.clip()
  ctx.translate(0, dy)
  return { pushed: true, visible: true, alpha: Math.max(0, 1 - raw * 1.15) }
}

function drawAsterisk(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  _strokeWidth: number,
  rotation = 0,
) {
  const halfThick = radius * 0.311
  const cornerR = radius * 0.086
  ctx.save()
  ctx.translate(cx, cy)
  for (let i = 0; i < 3; i++) {
    ctx.save()
    ctx.rotate(rotation + (i * Math.PI) / 3)
    ctx.beginPath()
    ctx.roundRect(-halfThick, -radius, halfThick * 2, radius * 2, cornerR)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}

function drawPosterGlyph(
  ctx: CanvasRenderingContext2D,
  kind: string,
  r: DOMRect,
  alpha: number,
  simTime = 0,
  useInk = false,
) {
  const cx = r.left + r.width * 0.5
  const cy = r.top + r.height * 0.5
  const h = r.height
  const w = r.width
  const paintColor = useInk ? '#00ffff' : '#ffffff'

  ctx.save()
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha))
  ctx.fillStyle = paintColor
  ctx.strokeStyle = paintColor
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (kind === 'asterisk') {
    const rad = Math.min(w, h) * 0.44
    const stepAngle = Math.floor(simTime * 2.2) * (Math.PI / 6)
    drawAsterisk(ctx, cx, cy, rad, Math.max(2, rad * 0.19), stepAngle)
  } else if (kind === 'arrow') {
    const lineW = Math.max(2, h * 0.09)
    const headLen = Math.min(w * 0.24, h * 0.34)
    const headHalfH = Math.min(h * 0.24, headLen * 0.72)
    ctx.lineWidth = lineW
    ctx.beginPath()
    ctx.moveTo(r.left + lineW, cy)
    ctx.lineTo(r.right - headLen * 0.65, cy)
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(r.right, cy)
    ctx.lineTo(r.right - headLen, cy - headHalfH)
    ctx.lineTo(r.right - headLen * 0.75, cy)
    ctx.lineTo(r.right - headLen, cy + headHalfH)
    ctx.closePath()
    ctx.fill()
  } else if (kind === 'eye') {
    const rx = w * 0.46
    const ry = h * 0.34
    const strokeW = Math.max(1.8, h * 0.08)
    ctx.lineWidth = strokeW
    ctx.beginPath()
    ctx.moveTo(cx - rx, cy)
    ctx.quadraticCurveTo(cx, cy - ry * 1.45, cx + rx, cy)
    ctx.quadraticCurveTo(cx, cy + ry * 1.45, cx - rx, cy)
    ctx.closePath()
    ctx.stroke()

    const irisR = Math.min(rx * 0.44, ry * 0.72)
    ctx.beginPath()
    ctx.arc(cx, cy, irisR, 0, Math.PI * 2)
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(cx, cy, irisR * 0.42, 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 'starburst') {
    const count = 3
    const slotW = w / count
    const outerR = Math.min(slotW * 0.44, h * 0.44)
    const innerR = outerR * 0.36
    const spikes = 10
    for (let s = 0; s < count; s++) {
      const sx = r.left + slotW * (s + 0.5)
      ctx.beginPath()
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? outerR : innerR
        const angle = (i * Math.PI) / spikes - Math.PI / 2
        const px = sx + Math.cos(angle) * rad
        const py = cy + Math.sin(angle) * rad
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fill()
    }
  } else if (kind === 'chevrons') {
    const scale = h / 10
    const step = 5 * scale
    const travel = ((simTime * 1.4) % 1) * step
    const fadeW = w * 0.16

    ctx.beginPath()
    ctx.rect(r.left, r.top, w, h)
    ctx.clip()

    const count = Math.ceil(w / step) + 3
    for (let i = -1; i < count; i++) {
      const x = r.left + i * step + travel - step
      const midX = x + 3.2 * scale
      const distLeft = Math.min(1, Math.max(0, (midX - r.left) / Math.max(1, fadeW)))
      const distRight = Math.min(1, Math.max(0, (r.right - midX) / Math.max(1, fadeW)))
      const edgeFade = Math.min(distLeft, distRight)
      if (edgeFade <= 0.01) continue

      ctx.globalAlpha = Math.max(0, Math.min(1, alpha * edgeFade))
      ctx.beginPath()
      ctx.moveTo(x, r.top + 1 * scale)
      ctx.lineTo(x + 3.2 * scale, r.top + 1 * scale)
      ctx.lineTo(x + 6.4 * scale, r.top + 5 * scale)
      ctx.lineTo(x + 3.2 * scale, r.top + 9 * scale)
      ctx.lineTo(x, r.top + 9 * scale)
      ctx.lineTo(x + 3.2 * scale, r.top + 5 * scale)
      ctx.closePath()
      ctx.fill()
    }
  } else if (kind === 'head') {
    const sheet = getGpuHeadMaskCanvas()
    if (sheet) {
      const frames = 8
      const frameIdx = Math.floor(((simTime / 1.8) % 1) * frames) % frames
      const frameW = sheet.width / frames
      const frameH = sheet.height
      ctx.drawImage(
        sheet,
        frameIdx * frameW,
        0,
        frameW,
        frameH,
        r.left,
        r.top,
        w,
        h,
      )
    }
  } else if (kind === 'rings') {
    const rad = Math.min(h * 0.38, w * 0.23)
    const step = rad * 1.15
    const strokeW = Math.max(1.5, h * 0.065)
    ctx.lineWidth = strokeW

    // Smooth ease-in-out horizontal swap between left and right circles
    const cycle = (simTime * 0.55) % 2
    const t = cycle <= 1 ? cycle : 2 - cycle
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    const swapX = step * (1 - 2 * eased)

    // Center circle stays fixed; outer two swap places by horizontal translation
    const positions = [-swapX, 0, swapX]
    for (const dx of positions) {
      ctx.beginPath()
      ctx.arc(cx + dx, cy, rad, 0, Math.PI * 2)
      ctx.stroke()
    }
  }

  ctx.restore()
}

let gpuHeadMaskCanvas: HTMLCanvasElement | null = null
let gpuHeadLoading = false

function getGpuHeadMaskCanvas(): HTMLCanvasElement | null {
  if (gpuHeadMaskCanvas) return gpuHeadMaskCanvas
  if (gpuHeadLoading || typeof Image === 'undefined') return null
  gpuHeadLoading = true
  const img = new Image()
  img.decoding = 'async'
  img.onload = () => {
    try {
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const ctx = c.getContext('2d')
      if (!ctx) return
      ctx.drawImage(img, 0, 0)
      const imageData = ctx.getImageData(0, 0, c.width, c.height)
      const data = imageData.data
      for (let i = 0; i < data.length; i += 4) {
        const lum = (data[i] + data[i + 1] + data[i + 2]) / 765
        const inkAlpha = Math.round(data[i + 3] * (1 - lum))
        data[i] = 255
        data[i + 1] = 255
        data[i + 2] = 255
        data[i + 3] = inkAlpha
      }
      ctx.putImageData(imageData, 0, 0)
      gpuHeadMaskCanvas = c
      notifyGpuTextDirty()
    } catch {
      // Ignore canvas decode failure
    }
  }
  img.src = headSpriteUrl
  return null
}
