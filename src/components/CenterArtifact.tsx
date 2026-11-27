import { useEffect, useRef, useState } from 'react'

const CX = 64
const CY = 44
const RX = 44
const RY = 25
const MERIDIAN_COUNT = 6
const DURATION_S = 8
const SAMPLES = 16

function buildMeridianPath(angleRad: number) {
  const bulge = RX * Math.sin(angleRad) * (4 / 3)
  const ctrlX = (CX + bulge).toFixed(2)
  const topY = CY - RY
  const botY = CY + RY
  return `M ${CX} ${topY} C ${ctrlX} ${topY}, ${ctrlX} ${botY}, ${CX} ${botY}`
}

const MERIDIAN_VALUES = Array.from({ length: SAMPLES + 1 }, (_, i) => {
  const angle = -Math.PI / 2 + (Math.PI * i) / SAMPLES
  return buildMeridianPath(angle)
}).join('; ')

const OPACITY_VALUES = Array.from({ length: SAMPLES + 1 }, (_, i) => {
  const t = i / SAMPLES
  const depth = Math.sin(t * Math.PI)
  return (0.12 + depth * 0.78).toFixed(2)
}).join('; ')

const MERIDIANS = Array.from({ length: MERIDIAN_COUNT }, (_, i) => ({
  id: i,
  begin: i === 0 ? '0s' : `${(-((DURATION_S * i) / MERIDIAN_COUNT)).toFixed(2)}s`,
  initialD: buildMeridianPath(
    -Math.PI / 2 + (Math.PI * (i + 0.5)) / MERIDIAN_COUNT,
  ),
}))

// Fake-3D spinning octahedron vertical edges
const OCTA_TOP = CY - 32
const OCTA_BOT = CY + 32
const OCTA_RX = 28

function buildOctaEdge(angleRad: number) {
  const x = (CX + OCTA_RX * Math.sin(angleRad)).toFixed(2)
  return `M ${CX} ${OCTA_TOP} L ${x} ${CY} L ${CX} ${OCTA_BOT}`
}

const OCTA_VALUES = Array.from({ length: SAMPLES + 1 }, (_, i) => {
  const angle = -Math.PI / 2 + (Math.PI * i) / SAMPLES
  return buildOctaEdge(angle)
}).join('; ')

const OCTA_EDGES = Array.from({ length: 4 }, (_, i) => ({
  id: i,
  begin: i === 0 ? '0s' : `${(-((6 * i) / 4)).toFixed(2)}s`,
  initialD: buildOctaEdge(-Math.PI / 2 + (Math.PI * (i + 0.5)) / 4),
}))

// Classic cut brilliant diamond (crown table -> girdle -> pavilion point)
const GEM_CROWN_Y = 20
const GEM_CROWN_RX = 20
const GEM_CROWN_RY = 4.5
const GEM_GIRDLE_Y = 36
const GEM_GIRDLE_RX = 36
const GEM_GIRDLE_RY = 8
const GEM_TIP_Y = 73

function buildGemFacet(angleRad: number) {
  const s = Math.sin(angleRad)
  const c = Math.cos(angleRad)
  const topX = (CX + GEM_CROWN_RX * s).toFixed(2)
  const topY = (GEM_CROWN_Y + GEM_CROWN_RY * c).toFixed(2)
  const midX = (CX + GEM_GIRDLE_RX * s).toFixed(2)
  const midY = (GEM_GIRDLE_Y + GEM_GIRDLE_RY * c).toFixed(2)
  return `M ${topX} ${topY} L ${midX} ${midY} L ${CX} ${GEM_TIP_Y}`
}

const GEM_VALUES = Array.from({ length: SAMPLES + 1 }, (_, i) => {
  const angle = -Math.PI / 2 + (Math.PI * i) / SAMPLES
  return buildGemFacet(angle)
}).join('; ')

const GEM_FACETS = Array.from({ length: 6 }, (_, i) => ({
  id: i,
  begin: i === 0 ? '0s' : `${(-((7 * i) / 6)).toFixed(2)}s`,
  initialD: buildGemFacet(-Math.PI / 2 + (Math.PI * (i + 0.5)) / 6),
}))

// Harmonic Lissajous oscilloscope curve morphing through phase shifts
function buildLissajousPath(phase: number) {
  const pts: string[] = []
  const steps = 36
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2
    const x = CX + 44 * Math.sin(2 * t + phase)
    const y = CY + 24 * Math.sin(3 * t)
    pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
  }
  return pts.join(' ')
}

const LISSAJOUS_FRAMES = 16
const LISSAJOUS_VALUES = Array.from({ length: LISSAJOUS_FRAMES + 1 }, (_, i) =>
  buildLissajousPath((i / LISSAJOUS_FRAMES) * Math.PI * 2),
).join('; ')

const ARTIFACT_NAMES = [
  'planet',
  'gem',
  'pulse',
  'diamond',
  'lissajous',
] as const
const AUTO_CYCLE_MS = 7500

export function CenterArtifact({
  externalGlitch = false,
}: {
  externalGlitch?: boolean
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const glitchTimeoutRef = useRef<number | null>(null)
  const [index, setIndex] = useState(0)
  const [glitching, setGlitching] = useState(false)

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    const syncPause = () => {
      const shouldPause =
        reducedMotion.matches ||
        document.documentElement.dataset.vhs === 'paused'
      if (shouldPause) {
        svg.pauseAnimations()
      } else {
        svg.unpauseAnimations()
      }
    }

    if (
      !reducedMotion.matches &&
      document.documentElement.dataset.vhs !== 'paused'
    ) {
      svg.setCurrentTime(0)
    }
    syncPause()

    const observer = new MutationObserver(syncPause)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-vhs'],
    })
    reducedMotion.addEventListener('change', syncPause)

    return () => {
      observer.disconnect()
      reducedMotion.removeEventListener('change', syncPause)
    }
  }, [index])

  // Auto-cycle through artifacts in a loop (resets after manual clicks, pauses on PAUSE)
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reducedMotion.matches) return

    const id = window.setInterval(() => {
      if (document.documentElement.dataset.vhs === 'paused') return
      setIndex((prev) => (prev + 1) % ARTIFACT_NAMES.length)
      setGlitching(true)
      if (glitchTimeoutRef.current !== null) {
        window.clearTimeout(glitchTimeoutRef.current)
      }
      glitchTimeoutRef.current = window.setTimeout(() => {
        setGlitching(false)
        glitchTimeoutRef.current = null
      }, 240)
    }, AUTO_CYCLE_MS)

    return () => {
      window.clearInterval(id)
    }
  }, [index])

  useEffect(() => {
    return () => {
      if (glitchTimeoutRef.current !== null) {
        window.clearTimeout(glitchTimeoutRef.current)
      }
    }
  }, [])

  const handleCycle = () => {
    setIndex((prev) => (prev + 1) % ARTIFACT_NAMES.length)
    setGlitching(true)
    window.dispatchEvent(new Event('vhs:burst'))
    if (glitchTimeoutRef.current !== null) {
      window.clearTimeout(glitchTimeoutRef.current)
    }
    glitchTimeoutRef.current = window.setTimeout(() => {
      setGlitching(false)
      glitchTimeoutRef.current = null
    }, 240)
  }

  const mode = ARTIFACT_NAMES[index]

  return (
    <button
      type="button"
      onClick={handleCycle}
      aria-label={`Artifact: ${mode}`}
      className="pointer-events-auto cursor-pointer select-none focus-visible:outline-none"
    >
      <div className={glitching || externalGlitch ? 'vhs-glitch-pop' : undefined}>
        <svg
          ref={svgRef}
          key={mode}
          width="76"
          height="52"
          viewBox="0 0 128 88"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          aria-hidden="true"
          className="text-boil text-foreground/60 transition-colors hover:text-foreground/85"
        >
          {mode === 'planet' && (
            <g transform={`rotate(-10 ${CX} ${CY})`}>
              <ellipse cx={CX} cy={CY} rx={RX} ry={RY} strokeOpacity="0.8" />
              <line
                x1={CX - RX}
                y1={CY}
                x2={CX + RX}
                y2={CY}
                strokeOpacity="0.28"
              />
              {MERIDIANS.map(({ id, begin, initialD }) => (
                <path key={id} d={initialD}>
                  <animate
                    attributeName="d"
                    values={MERIDIAN_VALUES}
                    dur={`${DURATION_S}s`}
                    begin={begin}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="stroke-opacity"
                    values={OPACITY_VALUES}
                    dur={`${DURATION_S}s`}
                    begin={begin}
                    repeatCount="indefinite"
                  />
                </path>
              ))}
            </g>
          )}

          {mode === 'gem' && (
            <g transform={`rotate(-6 ${CX} ${CY})`}>
              {/* Outer cut-diamond silhouette */}
              <polygon
                points={`${CX - GEM_CROWN_RX},${GEM_CROWN_Y} ${CX + GEM_CROWN_RX},${GEM_CROWN_Y} ${CX + GEM_GIRDLE_RX},${GEM_GIRDLE_Y} ${CX},${GEM_TIP_Y} ${CX - GEM_GIRDLE_RX},${GEM_GIRDLE_Y}`}
                strokeOpacity="0.82"
                strokeLinejoin="round"
              />
              {/* Crown table & girdle rings */}
              <ellipse
                cx={CX}
                cy={GEM_CROWN_Y}
                rx={GEM_CROWN_RX}
                ry={GEM_CROWN_RY}
                strokeOpacity="0.45"
              />
              <ellipse
                cx={CX}
                cy={GEM_GIRDLE_Y}
                rx={GEM_GIRDLE_RX}
                ry={GEM_GIRDLE_RY}
                strokeOpacity="0.35"
              />
              {/* Rotating facet ribs */}
              {GEM_FACETS.map(({ id, begin, initialD }) => (
                <path key={id} d={initialD} strokeLinejoin="round">
                  <animate
                    attributeName="d"
                    values={GEM_VALUES}
                    dur="7s"
                    begin={begin}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="stroke-opacity"
                    values={OPACITY_VALUES}
                    dur="7s"
                    begin={begin}
                    repeatCount="indefinite"
                  />
                </path>
              ))}
            </g>
          )}

          {mode === 'pulse' && (
            <g transform={`rotate(-8 ${CX} ${CY})`}>
              {[0, 1, 2, 3, 4].map((i) => {
                const begin = i === 0 ? '0s' : `${(-i).toFixed(1)}s`
                return (
                  <ellipse
                    key={i}
                    cx={CX}
                    cy={CY}
                    rx="6"
                    ry="3.5"
                    strokeOpacity="0"
                  >
                    <animate
                      attributeName="rx"
                      values="4; 52"
                      dur="5s"
                      begin={begin}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="ry"
                      values="2.4; 30"
                      dur="5s"
                      begin={begin}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="stroke-opacity"
                      values="0; 0.85; 0.45; 0"
                      keyTimes="0; 0.2; 0.7; 1"
                      dur="5s"
                      begin={begin}
                      repeatCount="indefinite"
                    />
                  </ellipse>
                )
              })}
              <circle cx={CX} cy={CY} r="2.2" fill="currentColor" stroke="none" />
            </g>
          )}

          {mode === 'diamond' && (
            <g transform={`rotate(-6 ${CX} ${CY})`}>
              <polygon
                points={`${CX},${OCTA_TOP} ${CX + OCTA_RX},${CY} ${CX},${OCTA_BOT} ${CX - OCTA_RX},${CY}`}
                strokeOpacity="0.8"
              />
              <ellipse
                cx={CX}
                cy={CY}
                rx={OCTA_RX}
                ry="8"
                strokeOpacity="0.32"
              />
              {OCTA_EDGES.map(({ id, begin, initialD }) => (
                <path key={id} d={initialD}>
                  <animate
                    attributeName="d"
                    values={OCTA_VALUES}
                    dur="6s"
                    begin={begin}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="stroke-opacity"
                    values={OPACITY_VALUES}
                    dur="6s"
                    begin={begin}
                    repeatCount="indefinite"
                  />
                </path>
              ))}
            </g>
          )}

          {mode === 'lissajous' && (
            <g>
              <line
                x1="14"
                y1={CY}
                x2="114"
                y2={CY}
                strokeOpacity="0.16"
                strokeDasharray="2 3"
              />
              <line
                x1={CX}
                y1="14"
                x2={CX}
                y2="74"
                strokeOpacity="0.16"
                strokeDasharray="2 3"
              />
              <path
                d={buildLissajousPath(0)}
                strokeOpacity="0.85"
                strokeLinejoin="round"
              >
                <animate
                  attributeName="d"
                  values={LISSAJOUS_VALUES}
                  dur="6s"
                  begin="0s"
                  repeatCount="indefinite"
                />
              </path>
            </g>
          )}
        </svg>
      </div>
    </button>
  )
}
