import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from '@ui-sdk/react/slider'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { vhsAudio } from '../../lib/vhs-audio'

type PatternId = 'stripes' | 'grid' | 'check'

interface PatternSpec {
  id: PatternId
  label: string
}

const PATTERNS: ReadonlyArray<PatternSpec> = [
  { id: 'stripes', label: 'STRIPES' },
  { id: 'grid', label: 'GRID' },
  { id: 'check', label: 'CHECK' },
]

const REFRACT_LEVELS = [
  { id: 'soft', label: 'SOFT', scale: 18 },
  { id: 'crisp', label: 'CRISP', scale: 32 },
  { id: 'deep', label: 'DEEP', scale: 48 },
] as const

const THUMB_W = 76
const THUMB_H = 44

/**
 * Signed distance to a rounded rectangle (pill) centered at (0, 0).
 */
function sdRoundedBox(
  px: number,
  py: number,
  bx: number,
  by: number,
  r: number,
) {
  const qx = Math.abs(px) - bx + r
  const qy = Math.abs(py) - by + r
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    r
  )
}

/**
 * Generates an optical convex-pill displacement map (R = dx, G = dy) and
 * matching Fresnel rim specular map as PNG data URLs for the SVG filter.
 */
function generateLiquidGlassMaps(width: number, height: number): {
  displacementUrl: string
  specularUrl: string
} {
  if (typeof document === 'undefined') {
    return { displacementUrl: '', specularUrl: '' }
  }

  const dispCanvas = document.createElement('canvas')
  dispCanvas.width = width
  dispCanvas.height = height
  const dispCtx = dispCanvas.getContext('2d')

  const specCanvas = document.createElement('canvas')
  specCanvas.width = width
  specCanvas.height = height
  const specCtx = specCanvas.getContext('2d')

  if (!dispCtx || !specCtx) {
    return { displacementUrl: '', specularUrl: '' }
  }

  const dispImg = dispCtx.createImageData(width, height)
  const specImg = specCtx.createImageData(width, height)
  const dData = dispImg.data
  const sData = specImg.data

  const halfW = width * 0.5
  const halfH = height * 0.5
  const cornerR = halfH - 1
  const bevel = Math.min(width, height) * 0.38

  // Smooth convex glass height profile: flat crystal center, curved refractive bezel
  const heightAt = (x: number, y: number) => {
    const dist = sdRoundedBox(x - halfW, y - halfH, halfW - 1, halfH - 1, cornerR)
    if (dist >= 0) return 0
    const inset = Math.min(1, -dist / bevel)
    // Squircle/convex profile: steeper slope near the glass edge, flat in center
    return Math.pow(1 - Math.pow(1 - inset, 3.2), 0.55)
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const dist = sdRoundedBox(
        x + 0.5 - halfW,
        y + 0.5 - halfH,
        halfW - 1,
        halfH - 1,
        cornerR,
      )

      if (dist >= 0) {
        dData[idx] = 128
        dData[idx + 1] = 128
        dData[idx + 2] = 128
        dData[idx + 3] = 255
        sData[idx] = 0
        sData[idx + 1] = 0
        sData[idx + 2] = 0
        sData[idx + 3] = 0
        continue
      }

      const gx = heightAt(x + 1.5, y + 0.5) - heightAt(x - 0.5, y + 0.5)
      const gy = heightAt(x + 0.5, y + 1.5) - heightAt(x + 0.5, y - 0.5)
      const slope = Math.hypot(gx, gy)

      // Refractive displacement vector (Snell-like lens bend along surface gradient)
      const dx = Math.max(-1, Math.min(1, -gx * 2.8))
      const dy = Math.max(-1, Math.min(1, -gy * 2.8))

      dData[idx] = Math.round(128 + dx * 127)
      dData[idx + 1] = Math.round(128 + dy * 127)
      dData[idx + 2] = 128
      dData[idx + 3] = 255

      // Directional Fresnel rim specular (top-left key light + subtle bottom-right bounce)
      const rim = Math.exp(-Math.max(0, -dist) * 0.24)
      const nx = slope > 0.001 ? gx / slope : 0
      const ny = slope > 0.001 ? gy / slope : 0
      const topLeft = Math.max(0, -nx * 0.55 - ny * 0.84)
      const bottomRight = Math.max(0, nx * 0.5 + ny * 0.86) * 0.45
      const spec = Math.min(1, rim * (0.28 + (topLeft + bottomRight) * 0.85))
      const specByte = Math.round(spec * 255)

      sData[idx] = 255
      sData[idx + 1] = 255
      sData[idx + 2] = 255
      sData[idx + 3] = specByte
    }
  }

  dispCtx.putImageData(dispImg, 0, 0)
  specCtx.putImageData(specImg, 0, 0)

  return {
    displacementUrl: dispCanvas.toDataURL('image/png'),
    specularUrl: specCanvas.toDataURL('image/png'),
  }
}

export function LiquidGlassSlider() {
  const uid = useId().replace(/:/g, '')
  const filterId = `liquid-glass-${uid}`
  const patternId = `glass-pattern-${uid}`

  const [value, setValue] = useState(54)
  const [pattern, setPattern] = useState<PatternId>('stripes')
  const [refractIdx, setRefractIdx] = useState(1)
  const [maps, setMaps] = useState<{
    displacementUrl: string
    specularUrl: string
  }>({ displacementUrl: '', specularUrl: '' })

  const lastTickRef = useRef(54)

  useEffect(() => {
    setMaps(generateLiquidGlassMaps(THUMB_W, THUMB_H))
  }, [])

  const refractScale = REFRACT_LEVELS[refractIdx]?.scale ?? 32

  const handleValueChange = (next: number) => {
    setValue(next)
    if (Math.abs(next - lastTickRef.current) >= 4) {
      lastTickRef.current = next
      vhsAudio.playClick(760 + next * 5.2)
    }
  }

  const thumbFilterStyle = useMemo(
    () =>
      maps.displacementUrl
        ? {
            backdropFilter: `url(#${filterId}) saturate(175%) contrast(1.04)`,
            WebkitBackdropFilter: `url(#${filterId}) saturate(175%) contrast(1.04)`,
          }
        : {
            backdropFilter: 'blur(8px) saturate(170%)',
            WebkitBackdropFilter: 'blur(8px) saturate(170%)',
          },
    [filterId, maps.displacementUrl],
  )

  return (
    <div
      role="group"
      aria-label="macOS Liquid Glass Slider experiment"
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden select-none"
    >
      {/* Hidden SVG defining the optical liquid-glass refraction filter + seamless background patterns */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute h-0 w-0 overflow-hidden"
      >
        <defs>
          {maps.displacementUrl && (
            <filter
              id={filterId}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={maps.displacementUrl}
                x="0"
                y="0"
                width={THUMB_W}
                height={THUMB_H}
                preserveAspectRatio="none"
                result="dispMap"
              />

              {/* Chromatic RGB dispersion across the curved glass bevel */}
              <feDisplacementMap
                in="SourceGraphic"
                in2="dispMap"
                scale={refractScale * 1.12}
                xChannelSelector="R"
                yChannelSelector="G"
                result="dispR"
              />
              <feColorMatrix
                in="dispR"
                type="matrix"
                values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="onlyR"
              />

              <feDisplacementMap
                in="SourceGraphic"
                in2="dispMap"
                scale={refractScale}
                xChannelSelector="R"
                yChannelSelector="G"
                result="dispG"
              />
              <feColorMatrix
                in="dispG"
                type="matrix"
                values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="onlyG"
              />

              <feDisplacementMap
                in="SourceGraphic"
                in2="dispMap"
                scale={refractScale * 0.88}
                xChannelSelector="R"
                yChannelSelector="G"
                result="dispB"
              />
              <feColorMatrix
                in="dispB"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                result="onlyB"
              />

              <feBlend in="onlyR" in2="onlyG" mode="screen" result="rg" />
              <feBlend in="rg" in2="onlyB" mode="screen" result="refracted" />

              <feGaussianBlur
                in="refracted"
                stdDeviation="0.45"
                result="softGlass"
              />

              {maps.specularUrl && (
                <>
                  <feImage
                    href={maps.specularUrl}
                    x="0"
                    y="0"
                    width={THUMB_W}
                    height={THUMB_H}
                    preserveAspectRatio="none"
                    result="specMap"
                  />
                  <feBlend
                    in="softGlass"
                    in2="specMap"
                    mode="screen"
                    result="finalGlass"
                  />
                </>
              )}
            </filter>
          )}
        </defs>
      </svg>

      {/* Clean seamless SVG background pattern to amplify glass refraction */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full text-foreground"
      >
        <defs>
          {pattern === 'stripes' && (
            <pattern
              id={patternId}
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(-24)"
            >
              <rect width="10" height="24" fill="currentColor" opacity="0.11" />
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="24"
                stroke="currentColor"
                strokeWidth="1"
                opacity="0.16"
              />
              <circle cx="17" cy="12" r="1.4" fill="currentColor" opacity="0.2" />
            </pattern>
          )}
          {pattern === 'grid' && (
            <pattern
              id={patternId}
              width="28"
              height="28"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 28 0 L 0 0 0 28"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
                opacity="0.16"
              />
              <path
                d="M 11 14 L 17 14 M 14 11 L 14 17"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
                opacity="0.22"
              />
            </pattern>
          )}
          {pattern === 'check' && (
            <pattern
              id={patternId}
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <rect x="0" y="0" width="12" height="12" fill="currentColor" opacity="0.13" />
              <rect x="12" y="12" width="12" height="12" fill="currentColor" opacity="0.13" />
            </pattern>
          )}
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>

      {/* Subtle radial vignette keeps focus on the slider */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_38%,var(--background)_100%)] opacity-70"
      />

      {/* Clean @ui-sdk/react Slider with macOS Liquid Glass thumb */}
      <div className="relative z-10 flex w-[min(420px,84vw)] flex-col items-center gap-6 px-4">
        <Slider
          value={value}
          onValueChange={(next) => handleValueChange(next)}
          min={0}
          max={100}
          step={1}
          className="group flex w-full flex-col gap-5"
        >
          <div className="flex items-baseline justify-between px-1 text-3xs uppercase tracking-[0.22em] text-foreground/55">
            <span>OPTICAL GAIN</span>
            <SliderValue className="font-mono text-xs tabular-nums tracking-[0.14em] text-foreground">
              {({ value: v }) => `${String(v).padStart(3, '0')}%`}
            </SliderValue>
          </div>

          <SliderControl className="relative flex h-14 w-full cursor-pointer items-center touch-none">
            <SliderTrack className="relative h-2.5 w-full overflow-hidden rounded-full border border-foreground/15 bg-foreground/10 shadow-[inset_0_1px_2px_oklch(0_0_0/0.25)]">
              <SliderIndicator className="rounded-full bg-accent/80 transition-[background-color] duration-150" />
            </SliderTrack>

            <SliderThumb
              aria-label="Optical gain"
              style={thumbFilterStyle}
              className={[
                'h-[44px] w-[76px] cursor-grab rounded-full outline-none',
                'border border-white/45 bg-white/[0.14]',
                'shadow-[0_10px_28px_oklch(0_0_0/0.28),0_2px_6px_oklch(0_0_0/0.18),inset_0_1px_1px_oklch(1_0_0/0.65),inset_0_-1px_2px_oklch(0_0_0/0.16)]',
                'transition-[transform,background-color,box-shadow,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
                'hover:scale-[1.04] hover:border-white/60',
                'focus-visible:ring-2 focus-visible:ring-foreground/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                'data-[dragging]:scale-x-[1.14] data-[dragging]:scale-y-[1.12] data-[dragging]:cursor-grabbing data-[dragging]:border-white/70 data-[dragging]:bg-white/[0.06] data-[dragging]:shadow-[0_16px_38px_oklch(0_0_0/0.34),0_4px_10px_oklch(0_0_0/0.2),inset_0_1.5px_2px_oklch(1_0_0/0.8),inset_0_-1.5px_3px_oklch(0_0_0/0.18)]',
              ].join(' ')}
            >
              {/* Subtle top glass specular arc */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-[2px] rounded-full bg-[linear-gradient(180deg,oklch(1_0_0/0.42)_0%,oklch(1_0_0/0.06)_36%,transparent_64%,oklch(1_0_0/0.14)_100%)]"
              />
            </SliderThumb>
          </SliderControl>
        </Slider>
      </div>

      {/* Minimal CRT pattern & refraction controls */}
      <div className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-3 gap-y-1 border border-foreground/15 bg-background/75 px-3 py-1.5 text-3xs uppercase tracking-[0.18em] backdrop-blur-[2px]">
        {PATTERNS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setPattern(p.id)
              vhsAudio.playClick(920)
            }}
            className={[
              'hover:animate-vhs-glitch cursor-pointer transition-colors',
              pattern === p.id
                ? 'text-foreground'
                : 'text-foreground/40 hover:text-foreground',
            ].join(' ')}
          >
            {pattern === p.id ? `[${p.label}]` : p.label}
          </button>
        ))}
        <span className="text-foreground/20">|</span>
        {REFRACT_LEVELS.map((lvl, i) => (
          <button
            key={lvl.id}
            type="button"
            onClick={() => {
              setRefractIdx(i)
              vhsAudio.playClick(860 + i * 70)
            }}
            className={[
              'hover:animate-vhs-glitch cursor-pointer transition-colors',
              refractIdx === i
                ? 'text-foreground'
                : 'text-foreground/40 hover:text-foreground',
            ].join(' ')}
          >
            {refractIdx === i ? `[${lvl.label}]` : lvl.label}
          </button>
        ))}
      </div>
    </div>
  )
}
