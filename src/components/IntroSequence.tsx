import { useEffect, useState } from 'react'
import { vhsAudio } from '../lib/vhs-audio'
import { getHeadMaskUrl } from './HeadSprite'
import type { CSSProperties, ReactNode } from 'react'
import type { HeadSpriteVariant } from './HeadSprite'

// Module-level flag: resets on every hard reload, persists across client-side navigations
let hasPlayedHomeIntro = false

const BEAT_MS = 85
const LOCK_BEATS = [8, 10, 12] as const
const EXIT_BEAT = 17 // 12 + 5 beats (~425ms) hold on the completed 3-square face triptych

interface GraphicFrame {
  id: string
  inverted?: boolean
  render: () => ReactNode
}

function renderPixelSprite(rows: ReadonlyArray<string>): ReactNode {
  const cols = rows[0].length
  const rowCount = rows.length
  const cell = 6.5
  const offX = (100 - cols * cell) * 0.5
  const offY = (100 - rowCount * cell) * 0.5
  return (
    <svg
      viewBox="0 0 100 100"
      shapeRendering="crispEdges"
      className="h-full w-full"
      aria-hidden="true"
    >
      <g fill="currentColor">
        {rows.map((row, r) =>
          Array.from(row).map((ch, c) =>
            ch === '#' ? (
              <rect
                key={`${r}-${c}`}
                x={offX + c * cell}
                y={offY + r * cell}
                width={cell + 0.15}
                height={cell + 0.15}
              />
            ) : null,
          ),
        )}
      </g>
    </svg>
  )
}

const GALAGA_COMMANDER = [
  '...#...#...',
  '..#######..',
  '.#########.',
  '###.###.###',
  '###########',
  '.#########.',
  '..##...##..',
  '.#.......#.',
]

const GALAGA_BUTTERFLY = [
  '.#.......#.',
  '###.....###',
  '####.#.####',
  '.#########.',
  '..#######..',
  '.####.####.',
  '###.....###',
  '.#.......#.',
]

const GALAGA_BEE = [
  '...#...#...',
  '....###....',
  '..#######..',
  '.##.###.##.',
  '.#########.',
  '..#######..',
  '...#...#...',
  '..#.....#..',
]

const GRAPHIC_FRAMES: ReadonlyArray<GraphicFrame> = [
  {
    id: 'asterisk',
    inverted: true,
    render: () => (
      <svg
        viewBox="0 0 100 100"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        <g transform="translate(50 50)" fill="currentColor">
          <rect x="-8" y="-38" width="16" height="76" />
          <rect x="-8" y="-38" width="16" height="76" transform="rotate(60)" />
          <rect x="-8" y="-38" width="16" height="76" transform="rotate(120)" />
        </g>
      </svg>
    ),
  },
  {
    id: 'diagbars',
    render: () => (
      <svg
        viewBox="0 0 100 100"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        <g stroke="currentColor" strokeWidth="10">
          <line x1="-10" y1="30" x2="30" y2="-10" />
          <line x1="-10" y1="60" x2="60" y2="-10" />
          <line x1="-10" y1="90" x2="90" y2="-10" />
          <line x1="10" y1="110" x2="110" y2="10" />
          <line x1="40" y1="110" x2="110" y2="40" />
          <line x1="70" y1="110" x2="110" y2="70" />
        </g>
      </svg>
    ),
  },
  {
    id: 'crosshair',
    render: () => (
      <svg
        viewBox="0 0 100 100"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        <circle
          cx="50"
          cy="50"
          r="30"
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
        />
        <circle cx="50" cy="50" r="8" fill="currentColor" />
        <line
          x1="50"
          y1="8"
          x2="50"
          y2="92"
          stroke="currentColor"
          strokeWidth="4"
        />
        <line
          x1="8"
          y1="50"
          x2="92"
          y2="50"
          stroke="currentColor"
          strokeWidth="4"
        />
      </svg>
    ),
  },
  {
    id: 'checker',
    inverted: true,
    render: () => (
      <svg
        viewBox="0 0 100 100"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        <g fill="currentColor">
          {[0, 1, 2, 3].map((r) =>
            [0, 1, 2, 3].map((c) =>
              (r + c) % 2 === 0 ? (
                <rect
                  key={`${r}-${c}`}
                  x={c * 25}
                  y={r * 25}
                  width="25"
                  height="25"
                />
              ) : null,
            ),
          )}
        </g>
      </svg>
    ),
  },
  {
    id: 'bauhaus-arc',
    render: () => (
      <svg
        viewBox="0 0 100 100"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        <path d="M 10 85 A 40 40 0 0 1 90 85 Z" fill="currentColor" />
        <circle cx="50" cy="26" r="11" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'bars-wave',
    inverted: true,
    render: () => (
      <svg
        viewBox="0 0 100 100"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        <g fill="currentColor">
          <rect x="12" y="34" width="10" height="32" />
          <rect x="28" y="18" width="10" height="64" />
          <rect x="45" y="10" width="10" height="80" />
          <rect x="62" y="24" width="10" height="52" />
          <rect x="78" y="38" width="10" height="24" />
        </g>
      </svg>
    ),
  },
  {
    id: 'diamond',
    render: () => (
      <svg
        viewBox="0 0 100 100"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        <polygon
          points="50,10 90,50 50,90 10,50"
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
        />
        <polygon points="50,26 74,50 50,74 26,50" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'dots',
    render: () => (
      <svg
        viewBox="0 0 100 100"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        <g fill="currentColor">
          {[20, 40, 60, 80].map((y) =>
            [20, 40, 60, 80].map((x) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="6.5" />
            )),
          )}
        </g>
      </svg>
    ),
  },
  {
    id: 'swiss-plus',
    inverted: true,
    render: () => (
      <svg
        viewBox="0 0 100 100"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        <rect x="38" y="14" width="24" height="72" fill="currentColor" />
        <rect x="14" y="38" width="72" height="24" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'scanlines',
    render: () => (
      <svg
        viewBox="0 0 100 100"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        <g fill="currentColor">
          <rect x="10" y="14" width="80" height="8" />
          <rect x="10" y="30" width="80" height="8" />
          <rect x="10" y="46" width="80" height="8" />
          <rect x="10" y="62" width="80" height="8" />
          <rect x="10" y="78" width="80" height="8" />
        </g>
      </svg>
    ),
  },
  {
    id: 'brackets',
    inverted: true,
    render: () => (
      <svg
        viewBox="0 0 100 100"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        <path
          d="M 32 16 H 16 V 84 H 32 M 68 16 H 84 V 84 H 68"
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
        />
        <rect x="42" y="42" width="16" height="16" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'glyph-krd',
    render: () => (
      <svg
        viewBox="0 0 100 100"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        <text
          x="50"
          y="64"
          textAnchor="middle"
          fill="currentColor"
          fontSize="44"
          fontWeight="700"
          style={{ fontFamily: "'Anton', sans-serif" }}
        >
          KRD
        </text>
      </svg>
    ),
  },
  {
    id: 'galaga-commander',
    inverted: true,
    render: () => renderPixelSprite(GALAGA_COMMANDER),
  },
  {
    id: 'galaga-butterfly',
    render: () => renderPixelSprite(GALAGA_BUTTERFLY),
  },
  {
    id: 'galaga-bee',
    inverted: true,
    render: () => renderPixelSprite(GALAGA_BEE),
  },
]

// Distinct non-repeating graphic sequences per column (including GalagaXX enemies)
const COL_SEQUENCES: readonly [
  ReadonlyArray<number>,
  ReadonlyArray<number>,
  ReadonlyArray<number>,
] = [
  [0, 12, 2, 5, 14, 1, 8, 13],
  [3, 6, 13, 11, 0, 14, 9, 2, 12, 7],
  [4, 14, 9, 1, 12, 6, 3, 13, 11, 0, 7, 2],
]

// Distinct head.png rotation frames (out of 8): full side, semi side (3/4), facing front
const HEAD_FRAME_INDICES = [2, 1, 0] as const

function HeadRotationFrame({
  frameIdx,
  maskUrl,
}: {
  frameIdx: number
  maskUrl: string | null
}) {
  const posX = `${((frameIdx / 7) * 100).toFixed(4)}%`
  const maskStyle = maskUrl
    ? ({
        WebkitMaskImage: `url("${maskUrl}")`,
        maskImage: `url("${maskUrl}")`,
        WebkitMaskSize: '800% 100%',
        maskSize: '800% 100%',
        WebkitMaskPosition: `${posX} 0%`,
        maskPosition: `${posX} 0%`,
        WebkitMaskRepeat: 'no-repeat',
        maskRepeat: 'no-repeat',
      } as CSSProperties)
    : undefined

  return (
    <div className="flex h-full w-full items-center justify-center bg-background p-1">
      {maskUrl && (
        <div
          style={{ ...maskStyle, imageRendering: 'pixelated' }}
          className="pointer-events-none h-full w-full bg-foreground"
        />
      )}
    </div>
  )
}

export function IntroSequence({
  variant = 'cornrows',
}: {
  variant?: HeadSpriteVariant
} = {}) {
  const [active, setActive] = useState(() => !hasPlayedHomeIntro)
  const [beat, setBeat] = useState(0)
  const [maskUrl, setMaskUrl] = useState<string | null>(null)

  if (typeof document !== 'undefined' && active) {
    document.documentElement.dataset.introActive = 'true'
  }

  useEffect(() => {
    if (!active) return

    // Skip strobe for reduced motion users immediately
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      hasPlayedHomeIntro = true
      delete document.documentElement.dataset.introActive
      setActive(false)
      return
    }

    document.documentElement.dataset.introActive = 'true'

    let cancelled = false
    void getHeadMaskUrl(variant).then((url) => {
      if (!cancelled) setMaskUrl(url)
    })

    const finish = () => {
      hasPlayedHomeIntro = true
      delete document.documentElement.dataset.introActive
      window.dispatchEvent(new CustomEvent('vhs:intro-done'))
      setActive(false)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ') {
        finish()
      }
    }
    window.addEventListener('keydown', onKeyDown)

    const timer = window.setInterval(() => {
      if (
        document.hidden ||
        document.documentElement.dataset.vhs === 'paused'
      ) {
        return
      }

      setBeat((prev) => {
        const next = prev + 1
        if (next === LOCK_BEATS[0]) vhsAudio.playClick(740)
        else if (next === LOCK_BEATS[1]) vhsAudio.playClick(880)
        else if (next === LOCK_BEATS[2]) vhsAudio.playClick(1060)

        if (next >= EXIT_BEAT) {
          window.clearInterval(timer)
          hasPlayedHomeIntro = true
          delete document.documentElement.dataset.introActive
          window.dispatchEvent(new CustomEvent('vhs:intro-done'))
          window.dispatchEvent(new CustomEvent('vhs:burst'))
          // Defer state unmount cleanly out of updater
          window.setTimeout(() => setActive(false), 0)
          return prev
        }
        return next
      })
    }, BEAT_MS)

    return () => {
      cancelled = true
      window.clearInterval(timer)
      window.removeEventListener('keydown', onKeyDown)
      delete document.documentElement.dataset.introActive
    }
  }, [active, variant])

  if (!active) return null

  const dismiss = () => {
    hasPlayedHomeIntro = true
    delete document.documentElement.dataset.introActive
    window.dispatchEvent(new CustomEvent('vhs:intro-done'))
    setActive(false)
  }

  return (
    <div
      role="presentation"
      onClick={dismiss}
      className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center overflow-hidden bg-background px-6 select-none"
    >
      {/* Subtle static grain background */}
      <div
        aria-hidden="true"
        className="bg-grain pointer-events-none absolute inset-0 opacity-[0.06]"
      />

      <div className="relative z-10 flex items-center gap-1.5">
        {([0, 1, 2] as const).map((col) => {
          const locked = beat >= LOCK_BEATS[col]
          const justLocked =
            beat === LOCK_BEATS[col] || beat === LOCK_BEATS[col] + 1
          const strobeGlitch = !locked && (beat + col) % 4 === 0
          const isGlitching = justLocked || strobeGlitch
          const seq = COL_SEQUENCES[col]
          const frame = GRAPHIC_FRAMES[seq[beat % seq.length]]

          return (
            <div
              key={col}
              style={{
                boxShadow:
                  'inset 0 0 6px color-mix(in oklch, var(--foreground) 14%, transparent)',
              }}
              className={[
                'relative h-11 w-11 shrink-0 overflow-hidden border sm:h-12 sm:w-12',
                locked
                  ? 'border-foreground/35 bg-background text-foreground'
                  : frame.inverted
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-foreground/35 bg-background text-foreground',
              ].join(' ')}
            >
              {/* Separate wrappers so animate-vhs-glitch and animate-boil never collide */}
              <div
                className={
                  isGlitching
                    ? 'animate-vhs-glitch h-full w-full'
                    : 'h-full w-full'
                }
              >
                <div
                  className="animate-boil h-full w-full"
                  style={{
                    filter: isGlitching
                      ? 'drop-shadow(1.5px 0 0 oklch(0.82 0.16 205 / 0.65)) drop-shadow(-1.5px 0 0 oklch(0.68 0.22 355 / 0.6)) contrast(1.18)'
                      : 'drop-shadow(0.9px 0 0 oklch(0.82 0.16 205 / 0.36)) drop-shadow(-0.9px 0 0 oklch(0.68 0.22 355 / 0.32)) contrast(1.08)',
                  }}
                >
                  {locked ? (
                    <HeadRotationFrame
                      frameIdx={HEAD_FRAME_INDICES[col]}
                      maskUrl={maskUrl}
                    />
                  ) : (
                    frame.render()
                  )}
                </div>
              </div>

              {/* Micro-CRT phosphor scanline grille strictly inside each square */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(0deg, color-mix(in oklch, var(--background) 28%, transparent) 0 1px, transparent 1px 2.5px)',
                }}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
