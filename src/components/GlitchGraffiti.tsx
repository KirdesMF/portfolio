import { useEffect, useState } from 'react'
import { readVhsSignal } from '../lib/vhs-signal'

interface GraffitiFlash {
  id: number
  glyph: number
  leftPct: number
  topPct: number
  rotateDeg: number
  scale: number
  opacity: number
  delayMs: number
}

// Open mid-ground zones that avoid the 4 HUD corners and the center moon
const SAFE_ZONES: readonly { x: [number, number]; y: [number, number] }[] = [
  { x: [14, 30], y: [24, 42] },
  { x: [68, 84], y: [24, 42] },
  { x: [14, 30], y: [58, 76] },
  { x: [68, 84], y: [58, 76] },
]

function randRange(min: number, max: number) {
  return min + Math.random() * (max - min)
}

function GraffitiGlyph({ index }: { index: number }) {
  switch (index % 5) {
    case 0:
      // Rough Basquiat-style 3-point graffiti crown
      return (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M 14 78 L 10 34 L 34 55 L 54 20 L 72 54 L 98 30 L 92 76 Z"
            strokeWidth="2.4"
          />
          <path
            d="M 16 74 L 13 39 L 36 58 L 55 26 L 71 57 L 95 35 L 89 73"
            strokeWidth="1.2"
            strokeOpacity="0.65"
          />
          <path d="M 11 86 Q 52 81 96 87" strokeWidth="2.2" />
          <path d="M 24 93 Q 54 90 82 94" strokeWidth="1.3" strokeOpacity="0.6" />
          <circle cx="54" cy="13" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="9" cy="27" r="1.8" fill="currentColor" stroke="none" />
          <circle cx="100" cy="23" r="1.8" fill="currentColor" stroke="none" />
        </g>
      )
    case 1:
      // Raw sketchy watching eye with jagged rays
      return (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M 10 56 Q 54 20 98 54 Q 54 88 10 56 Z"
            strokeWidth="2.3"
          />
          <path
            d="M 16 55 Q 54 27 92 54 Q 54 81 16 55"
            strokeWidth="1.1"
            strokeOpacity="0.55"
          />
          <path
            d="M 55 39 C 65 40 70 49 67 59 C 64 68 52 71 45 65 C 38 59 39 45 49 40 Z"
            strokeWidth="2.2"
          />
          <path d="M 51 50 L 57 57 M 57 50 L 50 58" strokeWidth="2" />
          <path
            d="M 26 28 L 21 16 M 44 20 L 42 8 M 64 21 L 67 9 M 82 29 L 89 18 M 36 86 L 31 96 M 70 85 L 75 96"
            strokeWidth="1.6"
          />
        </g>
      )
    case 2:
      // Hand-scratched zine star burst + rough halo loop
      return (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M 54 10 L 60 44 L 94 34 L 66 56 L 90 84 L 56 66 L 32 94 L 44 60 L 12 46 L 46 46 Z"
            strokeWidth="2.1"
          />
          <path
            d="M 18 74 C 6 48 34 12 72 16 C 98 19 104 54 84 78 C 66 98 30 96 18 74"
            strokeWidth="1.2"
            strokeDasharray="6 5"
            strokeOpacity="0.65"
          />
          <path d="M 86 16 L 93 23 M 93 16 L 86 23" strokeWidth="1.6" />
          <path d="M 16 20 L 22 20 M 19 17 L 19 23" strokeWidth="1.6" />
        </g>
      )
    case 3:
      // Jagged graffiti lightning slash + motion ticks
      return (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M 66 8 L 28 54 L 52 54 L 36 98 L 82 44 L 57 44 Z"
            strokeWidth="2.4"
          />
          <path
            d="M 61 18 L 35 51 L 55 51 L 43 87"
            strokeWidth="1.2"
            strokeOpacity="0.6"
          />
          <path
            d="M 18 38 L 29 34 M 14 52 L 24 50 M 78 68 L 92 64 M 72 80 L 84 78"
            strokeWidth="1.6"
          />
        </g>
      )
    default:
      // Frantic hand-drawn coil / scribble tag + stray cross marks
      return (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M 52 52 C 56 44 66 47 64 56 C 61 68 42 69 38 56 C 33 40 52 27 68 33 C 86 40 88 68 72 80 C 52 94 22 84 18 60 C 14 34 38 14 66 16"
            strokeWidth="2.2"
          />
          <path d="M 82 18 L 94 30 M 94 18 L 82 30" strokeWidth="1.9" />
          <path d="M 14 82 L 26 92 M 26 82 L 14 92" strokeWidth="1.6" />
          <path d="M 78 88 Q 88 86 96 90" strokeWidth="1.8" />
        </g>
      )
  }
}

function shuffleIndices(len: number) {
  const arr = Array.from({ length: len }, (_, i) => i)
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function GlitchGraffiti() {
  const [flashes, setFlashes] = useState<GraffitiFlash[]>([])

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reducedMotion.matches) return

    let scheduleId = 0
    let clearId = 0
    let seq = 0

    const triggerFlash = () => {
      if (
        document.hidden ||
        reducedMotion.matches ||
        document.documentElement.dataset.vhs === 'paused'
      ) {
        return
      }

      const { noise } = readVhsSignal()
      const maxCount = noise > 0.45 ? 4 : 3
      const count = 2 + Math.floor(Math.random() * (maxCount - 1))
      const zoneOrder = shuffleIndices(SAFE_ZONES.length)
      const glyphOrder = shuffleIndices(5)

      const next: GraffitiFlash[] = []
      let maxDelay = 0

      for (let i = 0; i < count; i++) {
        const zone = SAFE_ZONES[zoneOrder[i % zoneOrder.length]]
        const delayMs = i * (55 + Math.floor(Math.random() * 45))
        maxDelay = Math.max(maxDelay, delayMs)
        seq += 1
        next.push({
          id: seq,
          glyph: glyphOrder[i % glyphOrder.length],
          leftPct: randRange(zone.x[0], zone.x[1]),
          topPct: randRange(zone.y[0], zone.y[1]),
          rotateDeg: randRange(-14, 14),
          scale: randRange(0.82, 1.08),
          opacity: randRange(0.46, 0.64),
          delayMs,
        })
      }

      setFlashes(next)

      window.clearTimeout(clearId)
      clearId = window.setTimeout(() => {
        setFlashes([])
      }, 620 + maxDelay)
    }

    const scheduleNext = () => {
      const { noise } = readVhsSignal()
      const minDelay = Math.max(1800, 6800 - noise * 4800)
      const maxDelay = Math.max(3600, 12500 - noise * 8200)
      scheduleId = window.setTimeout(() => {
        triggerFlash()
        scheduleNext()
      }, randRange(minDelay, maxDelay))
    }

    const onBurst = () => {
      if (Math.random() < 0.72) {
        triggerFlash()
      }
    }

    const onPauseChange = () => {
      if (document.documentElement.dataset.vhs === 'paused') {
        setFlashes([])
      }
    }

    const observer = new MutationObserver(onPauseChange)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-vhs'],
    })

    window.addEventListener('vhs:burst', onBurst)
    scheduleNext()

    return () => {
      window.clearTimeout(scheduleId)
      window.clearTimeout(clearId)
      window.removeEventListener('vhs:burst', onBurst)
      observer.disconnect()
    }
  }, [])

  if (flashes.length === 0) return null

  return (
    <>
      {flashes.map((flash) => (
        <div
          key={flash.id}
          aria-hidden="true"
          style={{
            left: `${flash.leftPct}%`,
            top: `${flash.topPct}%`,
            opacity: flash.opacity,
            transform: `translate(-50%, -50%) rotate(${flash.rotateDeg.toFixed(1)}deg) scale(${flash.scale.toFixed(2)})`,
          }}
          className="pointer-events-none fixed z-10 select-none text-foreground"
        >
          <div
            style={{
              animationDelay: `${flash.delayMs}ms`,
              animationFillMode: 'both',
            }}
            className="animate-vhs-graffiti"
          >
            <svg
              width="64"
              height="64"
              viewBox="0 0 108 108"
              fill="none"
              stroke="currentColor"
              className="animate-boil overflow-visible"
            >
              {/* Subtle RGB VHS ghost offset */}
              <g
                transform="translate(2.5 0)"
                stroke="oklch(0.72 0.18 210 / 0.45)"
              >
                <GraffitiGlyph index={flash.glyph} />
              </g>
              <g
                transform="translate(-2.5 0)"
                stroke="oklch(0.68 0.2 355 / 0.4)"
              >
                <GraffitiGlyph index={flash.glyph} />
              </g>
              <GraffitiGlyph index={flash.glyph} />
            </svg>
          </div>
        </div>
      ))}
    </>
  )
}
