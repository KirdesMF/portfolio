import { useStore } from '@tanstack/react-store'
import { useEffect, useRef, useState } from 'react'
import {
  ARTIFACT_NAMES,
  cycleArtifact,
  desktopStore,
} from '../lib/desktop-store'
import { vhsAudio } from '../lib/vhs-audio'

const CX = 64
const CY = 44
const RX = 32
const RY = 32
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
  begin:
    i === 0 ? '0s' : `${(-((DURATION_S * i) / MERIDIAN_COUNT)).toFixed(2)}s`,
  initialD: buildMeridianPath(
    -Math.PI / 2 + (Math.PI * (i + 0.5)) / MERIDIAN_COUNT,
  ),
}))

// Fake-3D spinning octahedron / losange vertical edges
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

// Fake-3D spinning pyramid (apex -> elliptical base)
const PYR_TOP = 14
const PYR_BASE_Y = 66
const PYR_BASE_RX = 34
const PYR_BASE_RY = 9

function buildPyramidEdge(angleRad: number) {
  const x = (CX + PYR_BASE_RX * Math.sin(angleRad)).toFixed(2)
  const y = (PYR_BASE_Y + PYR_BASE_RY * Math.cos(angleRad)).toFixed(2)
  return `M ${CX} ${PYR_TOP} L ${x} ${y}`
}

const PYRAMID_VALUES = Array.from({ length: SAMPLES + 1 }, (_, i) => {
  const angle = -Math.PI / 2 + (Math.PI * i) / SAMPLES
  return buildPyramidEdge(angle)
}).join('; ')

const PYRAMID_EDGES = Array.from({ length: 5 }, (_, i) => ({
  id: i,
  begin: i === 0 ? '0s' : `${(-((6.5 * i) / 5)).toFixed(2)}s`,
  initialD: buildPyramidEdge(-Math.PI / 2 + (Math.PI * (i + 0.5)) / 5),
}))

// Fake-3D spinning cylinder (top ellipse -> bottom ellipse)
const CYL_TOP_Y = 22
const CYL_BOT_Y = 66
const CYL_RX = 28
const CYL_RY = 8

function buildCylinderRib(angleRad: number) {
  const x = (CX + CYL_RX * Math.sin(angleRad)).toFixed(2)
  const dy = CYL_RY * Math.cos(angleRad)
  const topY = (CYL_TOP_Y + dy).toFixed(2)
  const botY = (CYL_BOT_Y + dy).toFixed(2)
  return `M ${x} ${topY} L ${x} ${botY}`
}

const CYLINDER_VALUES = Array.from({ length: SAMPLES + 1 }, (_, i) => {
  const angle = -Math.PI / 2 + (Math.PI * i) / SAMPLES
  return buildCylinderRib(angle)
}).join('; ')

const CYLINDER_RIBS = Array.from({ length: 6 }, (_, i) => ({
  id: i,
  begin: i === 0 ? '0s' : `${(-((7 * i) / 6)).toFixed(2)}s`,
  initialD: buildCylinderRib(-Math.PI / 2 + (Math.PI * (i + 0.5)) / 6),
}))

const AUTO_CYCLE_MS = 9000

export function WireframeArtifact({
  externalGlitch = false,
}: {
  externalGlitch?: boolean
}) {
  const speed = useStore(desktopStore, (s) => s.speed)
  const index = useStore(desktopStore, (s) => s.artifactIndex)
  const svgRef = useRef<SVGSVGElement>(null)
  const glitchTimeoutRef = useRef<number | null>(null)
  const [glitching, setGlitching] = useState(false)

  const flashGlitch = () => {
    setGlitching(true)
    if (glitchTimeoutRef.current !== null) {
      window.clearTimeout(glitchTimeoutRef.current)
    }
    glitchTimeoutRef.current = window.setTimeout(() => {
      setGlitching(false)
      glitchTimeoutRef.current = null
    }, 240)
  }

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
  }, [index, speed])

  // Flash glitch whenever the artifact switches (from wireframe click, center click, or auto-cycle)
  useEffect(() => {
    const onArtifact = () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      flashGlitch()
    }
    window.addEventListener('vhs:artifact', onArtifact)
    return () => window.removeEventListener('vhs:artifact', onArtifact)
  }, [])

  // Auto-cycle through artifacts in a loop (resets after manual clicks, pauses on PAUSE)
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reducedMotion.matches) return

    const id = window.setInterval(() => {
      if (
        document.hidden ||
        document.documentElement.dataset.vhs === 'paused'
      ) {
        return
      }
      cycleArtifact(false)
    }, AUTO_CYCLE_MS / speed)

    return () => {
      window.clearInterval(id)
    }
  }, [index, speed])

  useEffect(() => {
    return () => {
      if (glitchTimeoutRef.current !== null) {
        window.clearTimeout(glitchTimeoutRef.current)
      }
    }
  }, [])

  const handleCycle = () => {
    vhsAudio.playEyeBlip()
    cycleArtifact(true)
    window.dispatchEvent(new Event('vhs:burst'))
  }

  const mode = ARTIFACT_NAMES[index]
  const scaleDur = (seconds: number) => `${(seconds / speed).toFixed(2)}s`
  const scaleBegin = (begin: string) => {
    if (begin === '0s') return '0s'
    return `${(Number.parseFloat(begin) / speed).toFixed(2)}s`
  }

  return (
    <button
      type="button"
      onClick={handleCycle}
      aria-label={`Artifact: ${mode}`}
      className="pointer-events-auto cursor-pointer select-none focus-visible:outline-none"
    >
      <div
        className={
          glitching || externalGlitch ? 'animate-vhs-glitch' : undefined
        }
      >
        <svg
          ref={svgRef}
          key={`${mode}-${speed}`}
          width="52"
          height="47"
          viewBox="26 8 76 72"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          aria-hidden="true"
          className="animate-boil block text-foreground/60 transition-colors hover:text-foreground/85"
        >
          {mode === 'planet' && (
            <g transform={`rotate(-10 ${CX} ${CY})`}>
              <circle cx={CX} cy={CY} r={RX} strokeOpacity="0.82" />
              <line
                x1={CX - RX}
                y1={CY}
                x2={CX + RX}
                y2={CY}
                strokeOpacity="0.32"
              />
              <line
                x1={CX - RX * 0.866}
                y1={CY - RY * 0.5}
                x2={CX + RX * 0.866}
                y2={CY - RY * 0.5}
                strokeOpacity="0.22"
              />
              <line
                x1={CX - RX * 0.866}
                y1={CY + RY * 0.5}
                x2={CX + RX * 0.866}
                y2={CY + RY * 0.5}
                strokeOpacity="0.22"
              />
              {MERIDIANS.map(({ id, begin, initialD }) => (
                <path key={id} d={initialD}>
                  <animate
                    attributeName="d"
                    values={MERIDIAN_VALUES}
                    dur={scaleDur(DURATION_S)}
                    begin={scaleBegin(begin)}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="stroke-opacity"
                    values={OPACITY_VALUES}
                    dur={scaleDur(DURATION_S)}
                    begin={scaleBegin(begin)}
                    repeatCount="indefinite"
                  />
                </path>
              ))}
            </g>
          )}

          {mode === 'gem' && (
            <g transform={`rotate(-6 ${CX} ${CY})`}>
              <polygon
                points={`${CX - GEM_CROWN_RX},${GEM_CROWN_Y} ${CX + GEM_CROWN_RX},${GEM_CROWN_Y} ${CX + GEM_GIRDLE_RX},${GEM_GIRDLE_Y} ${CX},${GEM_TIP_Y} ${CX - GEM_GIRDLE_RX},${GEM_GIRDLE_Y}`}
                strokeOpacity="0.82"
                strokeLinejoin="round"
              />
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
              {GEM_FACETS.map(({ id, begin, initialD }) => (
                <path key={id} d={initialD} strokeLinejoin="round">
                  <animate
                    attributeName="d"
                    values={GEM_VALUES}
                    dur={scaleDur(7)}
                    begin={scaleBegin(begin)}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="stroke-opacity"
                    values={OPACITY_VALUES}
                    dur={scaleDur(7)}
                    begin={scaleBegin(begin)}
                    repeatCount="indefinite"
                  />
                </path>
              ))}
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
                    dur={scaleDur(6)}
                    begin={scaleBegin(begin)}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="stroke-opacity"
                    values={OPACITY_VALUES}
                    dur={scaleDur(6)}
                    begin={scaleBegin(begin)}
                    repeatCount="indefinite"
                  />
                </path>
              ))}
            </g>
          )}

          {mode === 'pyramid' && (
            <g transform={`rotate(-6 ${CX} ${CY})`}>
              <path
                d={`M ${CX - PYR_BASE_RX} ${PYR_BASE_Y} L ${CX} ${PYR_TOP} L ${CX + PYR_BASE_RX} ${PYR_BASE_Y}`}
                strokeOpacity="0.82"
                strokeLinejoin="round"
              />
              <ellipse
                cx={CX}
                cy={PYR_BASE_Y}
                rx={PYR_BASE_RX}
                ry={PYR_BASE_RY}
                strokeOpacity="0.55"
              />
              {PYRAMID_EDGES.map(({ id, begin, initialD }) => (
                <path key={id} d={initialD}>
                  <animate
                    attributeName="d"
                    values={PYRAMID_VALUES}
                    dur={scaleDur(6.5)}
                    begin={scaleBegin(begin)}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="stroke-opacity"
                    values={OPACITY_VALUES}
                    dur={scaleDur(6.5)}
                    begin={scaleBegin(begin)}
                    repeatCount="indefinite"
                  />
                </path>
              ))}
            </g>
          )}

          {mode === 'cylinder' && (
            <g transform={`rotate(-8 ${CX} ${CY})`}>
              <ellipse
                cx={CX}
                cy={CYL_TOP_Y}
                rx={CYL_RX}
                ry={CYL_RY}
                strokeOpacity="0.8"
              />
              <ellipse
                cx={CX}
                cy={CY}
                rx={CYL_RX}
                ry={CYL_RY}
                strokeOpacity="0.22"
              />
              <ellipse
                cx={CX}
                cy={CYL_BOT_Y}
                rx={CYL_RX}
                ry={CYL_RY}
                strokeOpacity="0.7"
              />
              <line
                x1={CX - CYL_RX}
                y1={CYL_TOP_Y}
                x2={CX - CYL_RX}
                y2={CYL_BOT_Y}
                strokeOpacity="0.8"
              />
              <line
                x1={CX + CYL_RX}
                y1={CYL_TOP_Y}
                x2={CX + CYL_RX}
                y2={CYL_BOT_Y}
                strokeOpacity="0.8"
              />
              {CYLINDER_RIBS.map(({ id, begin, initialD }) => (
                <path key={id} d={initialD}>
                  <animate
                    attributeName="d"
                    values={CYLINDER_VALUES}
                    dur={scaleDur(7)}
                    begin={scaleBegin(begin)}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="stroke-opacity"
                    values={OPACITY_VALUES}
                    dur={scaleDur(7)}
                    begin={scaleBegin(begin)}
                    repeatCount="indefinite"
                  />
                </path>
              ))}
            </g>
          )}
        </svg>
      </div>
    </button>
  )
}
