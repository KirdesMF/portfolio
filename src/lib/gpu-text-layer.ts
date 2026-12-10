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

const listeners = new Set<() => void>()

interface CachedAnimatedGlyph {
  kind: string
  rect: DOMRect
  alpha: number
  ink: boolean
}

const ANIMATED_GLYPH_KINDS = new Set([
  'chevrons',
  'diagbars',
  'head',
  'asterisk',
  'rings',
])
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
  const style =
    cs.fontStyle && cs.fontStyle !== 'normal' ? `${cs.fontStyle} ` : ''
  const weight = cs.fontWeight || '400'
  const size = cs.fontSize || '10px'
  const family =
    cs.fontFamily ||
    "'Geist Mono Variable', ui-monospace, SFMono-Regular, Menlo, monospace"
  const stretch = resolveCanvasFontStretch((cs.fontStretch || '').trim())

  ctx.font = `${style}${weight} ${size} ${family}`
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
        ctx.lineWidth = Math.max(
          1.5,
          Number.parseFloat(boxCs.borderTopWidth) || 1.5,
        )
        ctx.strokeRect(
          r.left + 0.75,
          r.top + 0.75,
          r.width - 1.5,
          r.height - 1.5,
        )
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
          ctx.arc(
            r.left + r.width * 0.5,
            r.top + r.height * 0.5,
            rad,
            0,
            Math.PI * 2,
          )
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
              bCs.textTransform === 'uppercase'
                ? rawText.toUpperCase()
                : rawText,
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
          lineCs.textTransform === 'uppercase' ? rawText.toUpperCase() : rawText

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
    drawAsterisk(ctx, cx, cy, rad, Math.max(2.6, rad * 0.28), stepAngle)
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
      const distLeft = Math.min(
        1,
        Math.max(0, (midX - r.left) / Math.max(1, fadeW)),
      )
      const distRight = Math.min(
        1,
        Math.max(0, (r.right - midX) / Math.max(1, fadeW)),
      )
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
  } else if (kind === 'diagbars') {
    const s = Math.min(w, h)
    const x0 = cx - s * 0.5
    const y0 = cy - s * 0.5
    const step = s * 0.36
    const barW = s * 0.19
    const travel = ((simTime * 0.6) % 1) * step

    // Subtle square frame
    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.4))
    ctx.lineWidth = 1
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, s - 1, s - 1)
    ctx.restore()

    // Clipped diagonal flowing bars inside the square
    ctx.save()
    ctx.beginPath()
    ctx.rect(x0 + 1.5, y0 + 1.5, s - 3, s - 3)
    ctx.clip()

    ctx.translate(cx, cy)
    ctx.rotate(-Math.PI / 4)
    const span = s * 1.6
    for (let x = -span + travel; x <= span; x += step) {
      ctx.fillRect(x - barW * 0.5, -span, barW, span * 2)
    }
    ctx.restore()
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
