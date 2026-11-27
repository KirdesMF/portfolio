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
  begin: `${(-((DURATION_S * i) / MERIDIAN_COUNT)).toFixed(2)}s`,
  initialD: buildMeridianPath(
    -Math.PI / 2 + (Math.PI * (i + 0.5)) / MERIDIAN_COUNT,
  ),
}))

// Fake-3D spinning octahedron / diamond vertical edges
const DIAMOND_TOP = CY - 32
const DIAMOND_BOT = CY + 32
const DIAMOND_RX = 28

function buildDiamondEdge(angleRad: number) {
  const x = (CX + DIAMOND_RX * Math.sin(angleRad)).toFixed(2)
  return `M ${CX} ${DIAMOND_TOP} L ${x} ${CY} L ${CX} ${DIAMOND_BOT}`
}

const DIAMOND_VALUES = Array.from({ length: SAMPLES + 1 }, (_, i) => {
  const angle = -Math.PI / 2 + (Math.PI * i) / SAMPLES
  return buildDiamondEdge(angle)
}).join('; ')

const DIAMOND_EDGES = Array.from({ length: 4 }, (_, i) => ({
  id: i,
  begin: `${(-((6 * i) / 4)).toFixed(2)}s`,
  initialD: buildDiamondEdge(-Math.PI / 2 + (Math.PI * (i + 0.5)) / 4),
}))

// Harmonic Lissajous oscilloscope curve morphing through phase shifts
function buildLissajousPath(phase: number) {
  const pts: string[] = []
  const steps = 64
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2
    const x = CX + 44 * Math.sin(2 * t + phase)
    const y = CY + 24 * Math.sin(3 * t)
    pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
  }
  return pts.join(' ')
}

const LISSAJOUS_FRAMES = 12
const LISSAJOUS_VALUES = Array.from({ length: LISSAJOUS_FRAMES + 1 }, (_, i) =>
  buildLissajousPath((i / LISSAJOUS_FRAMES) * Math.PI * 2),
).join('; ')

const ARTIFACT_NAMES = ['planet', 'pulse', 'diamond', 'lissajous'] as const

export function CenterArtifact({
  externalGlitch = false,
}: {
  externalGlitch?: boolean
}) {
  const svgRef = useRef<SVGSVGElement>(null)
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

  const handleCycle = () => {
    setIndex((prev) => (prev + 1) % ARTIFACT_NAMES.length)
    setGlitching(true)
    window.dispatchEvent(new Event('vhs:burst'))
    window.setTimeout(() => setGlitching(false), 240)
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
          width="128"
          height="88"
          viewBox="0 0 128 88"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.15"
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

          {mode === 'pulse' && (
            <g transform={`rotate(-8 ${CX} ${CY})`}>
              {[0, 1, 2, 3, 4].map((i) => (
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
                    begin={`${(-i).toFixed(1)}s`}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="ry"
                    values="2.4; 30"
                    dur="5s"
                    begin={`${(-i).toFixed(1)}s`}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="stroke-opacity"
                    values="0; 0.8; 0.45; 0"
                    keyTimes="0; 0.2; 0.7; 1"
                    dur="5s"
                    begin={`${(-i).toFixed(1)}s`}
                    repeatCount="indefinite"
                  />
                </ellipse>
              ))}
              <circle cx={CX} cy={CY} r="2" fill="currentColor" stroke="none" />
            </g>
          )}

          {mode === 'diamond' && (
            <g transform={`rotate(-6 ${CX} ${CY})`}>
              <polygon
                points={`${CX},${DIAMOND_TOP} ${CX + DIAMOND_RX},${CY} ${CX},${DIAMOND_BOT} ${CX - DIAMOND_RX},${CY}`}
                strokeOpacity="0.8"
              />
              <ellipse
                cx={CX}
                cy={CY}
                rx={DIAMOND_RX}
                ry="8"
                strokeOpacity="0.32"
              />
              {DIAMOND_EDGES.map(({ id, begin, initialD }) => (
                <path key={id} d={initialD}>
                  <animate
                    attributeName="d"
                    values={DIAMOND_VALUES}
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
                  dur="7s"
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
