import { useEffect, useId, useRef, useState } from 'react'

interface WireframeConeProps {
  size?: number
  speed?: number
  className?: string
}

const CX = 64
const SAMPLES = 24
const DURATION_S = 7

// Cone vertical geometry (viewBox 0 0 128 96)
const TOP_Y = 14
const TOP_RX = 5.5
const TOP_RY = 2.2

const BODY_BOT_Y = 71
const BODY_BOT_RX = 22.5
const BODY_BOT_RY = 6.5

// 2 reflective safety stripe bands
const STRIPE_1_TOP_Y = 28
const STRIPE_1_BOT_Y = 38
const STRIPE_2_TOP_Y = 47
const STRIPE_2_BOT_Y = 57

// Solid beveled square base plate
const BASE_TOP_Y = 71
const BASE_BOT_Y = 77
const BASE_HALF = 28
const BASE_TILT = 0.3

function coneRadiusAt(y: number) {
  const t = (y - TOP_Y) / (BODY_BOT_Y - TOP_Y)
  return {
    rx: TOP_RX + (BODY_BOT_RX - TOP_RX) * t,
    ry: TOP_RY + (BODY_BOT_RY - TOP_RY) * t,
  }
}

function projectBaseCorner(
  cx: number,
  cz: number,
  angleRad: number,
  y: number,
) {
  const c = Math.cos(angleRad)
  const s = Math.sin(angleRad)
  const rx = cx * c - cz * s
  const rz = cx * s + cz * c
  return {
    x: CX + rx,
    y: y + rz * BASE_TILT,
    z: rz,
  }
}

const SQUARE_CORNERS: ReadonlyArray<[number, number]> = [
  [-BASE_HALF, -BASE_HALF],
  [BASE_HALF, -BASE_HALF],
  [BASE_HALF, BASE_HALF],
  [-BASE_HALF, BASE_HALF],
]

function buildSquarePath(angleRad: number, y: number) {
  const pts = SQUARE_CORNERS.map(([x, z]) =>
    projectBaseCorner(x, z, angleRad, y),
  )
  return (
    pts
      .map(
        (p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`,
      )
      .join(' ') + ' Z'
  )
}

function buildSideFacePath(faceIdx: number, angleRad: number) {
  const [x0, z0] = SQUARE_CORNERS[faceIdx]
  const [x1, z1] = SQUARE_CORNERS[(faceIdx + 1) % 4]
  const t0 = projectBaseCorner(x0, z0, angleRad, BASE_TOP_Y)
  const t1 = projectBaseCorner(x1, z1, angleRad, BASE_TOP_Y)
  const b1 = projectBaseCorner(x1, z1, angleRad, BASE_BOT_Y)
  const b0 = projectBaseCorner(x0, z0, angleRad, BASE_BOT_Y)
  return `M ${t0.x.toFixed(2)} ${t0.y.toFixed(2)} L ${t1.x.toFixed(2)} ${t1.y.toFixed(2)} L ${b1.x.toFixed(2)} ${b1.y.toFixed(2)} L ${b0.x.toFixed(2)} ${b0.y.toFixed(2)} Z`
}

// Compute 3D front-facing visibility & directional lighting for each vertical base side face
function sideFaceOpacity(faceIdx: number, angleRad: number) {
  // Outward normal of each square edge in local XZ
  const normals: ReadonlyArray<[number, number]> = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ]
  const [nx, nz] = normals[faceIdx]
  const c = Math.cos(angleRad)
  const s = Math.sin(angleRad)
  const rnx = nx * c - nz * s
  const rnz = nx * s + nz * c
  // Only visible when facing camera (rnz > 0)
  if (rnz <= 0.01) return '0'
  // Lit from front-left (-0.55, 0.83)
  const lit = Math.max(0, rnx * -0.55 + rnz * 0.83)
  return (0.28 + lit * 0.42).toFixed(2)
}

function sideFaceStrokeOpacity(faceIdx: number, angleRad: number) {
  const normals: ReadonlyArray<[number, number]> = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ]
  const [nx, nz] = normals[faceIdx]
  const rnz = nx * Math.sin(angleRad) + nz * Math.cos(angleRad)
  return rnz > 0.01 ? '0.85' : '0'
}

const ANGLES_360 = Array.from(
  { length: SAMPLES + 1 },
  (_, i) => (Math.PI * 2 * i) / SAMPLES,
)

const BASE_TOP_VALUES = ANGLES_360.map((a) =>
  buildSquarePath(a, BASE_TOP_Y),
).join('; ')

const BASE_SIDES = [0, 1, 2, 3].map((faceIdx) => ({
  id: faceIdx,
  initialD: buildSideFacePath(faceIdx, 0),
  values: ANGLES_360.map((a) => buildSideFacePath(faceIdx, a)).join('; '),
  fillOpacities: ANGLES_360.map((a) => sideFaceOpacity(faceIdx, a)).join('; '),
  strokeOpacities: ANGLES_360.map((a) =>
    sideFaceStrokeOpacity(faceIdx, a),
  ).join('; '),
}))

// Solid cone body silhouette path (top ellipse front -> right edge -> bottom arc -> left edge)
const CONE_BODY_PATH = [
  `M ${(CX - TOP_RX).toFixed(2)} ${TOP_Y}`,
  `L ${(CX - BODY_BOT_RX).toFixed(2)} ${BODY_BOT_Y}`,
  `A ${BODY_BOT_RX.toFixed(2)} ${BODY_BOT_RY.toFixed(2)} 0 0 0 ${(CX + BODY_BOT_RX).toFixed(2)} ${BODY_BOT_Y}`,
  `L ${(CX + TOP_RX).toFixed(2)} ${TOP_Y}`,
  `A ${TOP_RX.toFixed(2)} ${TOP_RY.toFixed(2)} 0 0 1 ${(CX - TOP_RX).toFixed(2)} ${TOP_Y}`,
  'Z',
].join(' ')

function buildStripePath(yTop: number, yBot: number) {
  const top = coneRadiusAt(yTop)
  const bot = coneRadiusAt(yBot)
  return [
    `M ${(CX - top.rx).toFixed(2)} ${yTop}`,
    `A ${top.rx.toFixed(2)} ${top.ry.toFixed(2)} 0 0 0 ${(CX + top.rx).toFixed(2)} ${yTop}`,
    `L ${(CX + bot.rx).toFixed(2)} ${yBot}`,
    `A ${bot.rx.toFixed(2)} ${bot.ry.toFixed(2)} 0 0 1 ${(CX - bot.rx).toFixed(2)} ${yBot}`,
    'Z',
  ].join(' ')
}

const STRIPE_1_PATH = buildStripePath(STRIPE_1_TOP_Y, STRIPE_1_BOT_Y)
const STRIPE_2_PATH = buildStripePath(STRIPE_2_TOP_Y, STRIPE_2_BOT_Y)

export function WireframeCone({
  size = 112,
  speed = 1,
  className,
}: WireframeConeProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const clearTimerRef = useRef<number | null>(null)
  const [glitching, setGlitching] = useState(false)
  const uid = useId().replace(/:/g, '')
  const bodyGradId = `cone-body-${uid}`
  const stripeGradId = `cone-stripe-${uid}`
  const dur = `${(DURATION_S / speed).toFixed(2)}s`

  const triggerGlitch = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (document.documentElement.dataset.vhs === 'paused') return
    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current)
    }
    setGlitching(true)
    clearTimerRef.current = window.setTimeout(() => {
      setGlitching(false)
      clearTimerRef.current = null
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
      if (shouldPause) svg.pauseAnimations()
      else svg.unpauseAnimations()
    }

    syncPause()
    const observer = new MutationObserver(syncPause)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-vhs'],
    })
    reducedMotion.addEventListener('change', syncPause)

    let scheduleId = 0
    const scheduleNext = () => {
      const delay = (2800 + Math.random() * 5200) / Math.max(0.5, speed)
      scheduleId = window.setTimeout(() => {
        if (
          !reducedMotion.matches &&
          !document.hidden &&
          document.documentElement.dataset.vhs !== 'paused'
        ) {
          triggerGlitch()
        }
        scheduleNext()
      }, delay)
    }
    scheduleNext()

    const onBurst = () => triggerGlitch()
    window.addEventListener('vhs:burst', onBurst)

    return () => {
      observer.disconnect()
      reducedMotion.removeEventListener('change', syncPause)
      window.clearTimeout(scheduleId)
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current)
      }
      window.removeEventListener('vhs:burst', onBurst)
    }
  }, [speed])

  return (
    <div
      onMouseEnter={triggerGlitch}
      className={glitching ? 'animate-vhs-glitch inline-block' : 'inline-block'}
    >
      <svg
        ref={svgRef}
        viewBox="0 0 128 96"
        width={size}
        height={Math.round((size * 96) / 128)}
        fill="none"
        aria-hidden="true"
        className={['select-none overflow-visible text-foreground', className]
          .filter(Boolean)
          .join(' ')}
      >
        <defs>
          {/* 3D cylindrical shading across the painted cone body */}
          <linearGradient id={bodyGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.48" />
            <stop offset="32%" stopColor="currentColor" stopOpacity="0.62" />
            <stop offset="72%" stopColor="currentColor" stopOpacity="0.32" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.18" />
          </linearGradient>

          {/* High-contrast reflective safety stripe shading */}
          <linearGradient id={stripeGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.78" />
            <stop offset="34%" stopColor="currentColor" stopOpacity="0.96" />
            <stop offset="76%" stopColor="currentColor" stopOpacity="0.62" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.45" />
          </linearGradient>
        </defs>

        {/* Solid rotating 3D beveled square base: top plate */}
        <g transform="rotate(-10 64 52)">
          <path
            d={buildSquarePath(0, BASE_TOP_Y)}
            fill="var(--background)"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeOpacity="0.85"
            strokeLinejoin="round"
          >
            <animate
              attributeName="d"
              values={BASE_TOP_VALUES}
              dur={dur}
              repeatCount="indefinite"
            />
          </path>
          <path
            d={buildSquarePath(0, BASE_TOP_Y)}
            fill="currentColor"
            fillOpacity="0.28"
          >
            <animate
              attributeName="d"
              values={BASE_TOP_VALUES}
              dur={dur}
              repeatCount="indefinite"
            />
          </path>

          {/* Solid front-facing side walls of the rotating square base */}
          {BASE_SIDES.map(
            ({ id, initialD, values, fillOpacities, strokeOpacities }) => (
              <g key={id}>
                <path d={initialD} fill="var(--background)">
                  <animate
                    attributeName="d"
                    values={values}
                    dur={dur}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="fill-opacity"
                    values={strokeOpacities}
                    dur={dur}
                    repeatCount="indefinite"
                  />
                </path>
                <path
                  d={initialD}
                  fill="currentColor"
                  stroke="currentColor"
                  strokeWidth="1.15"
                  strokeLinejoin="round"
                >
                  <animate
                    attributeName="d"
                    values={values}
                    dur={dur}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="fill-opacity"
                    values={fillOpacities}
                    dur={dur}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="stroke-opacity"
                    values={strokeOpacities}
                    dur={dur}
                    repeatCount="indefinite"
                  />
                </path>
              </g>
            ),
          )}

          {/* Solid painted conical body (background occluder + shaded fill) */}
          <path d={CONE_BODY_PATH} fill="var(--background)" />
          <path
            d={CONE_BODY_PATH}
            fill={`url(#${bodyGradId})`}
            stroke="currentColor"
            strokeWidth="1.25"
            strokeOpacity="0.9"
            strokeLinejoin="round"
          />

          {/* 2 painted reflective safety stripes */}
          <path
            d={STRIPE_1_PATH}
            fill={`url(#${stripeGradId})`}
            stroke="currentColor"
            strokeWidth="0.85"
            strokeOpacity="0.65"
          />
          <path
            d={STRIPE_2_PATH}
            fill={`url(#${stripeGradId})`}
            stroke="currentColor"
            strokeWidth="0.85"
            strokeOpacity="0.65"
          />

          {/* Crisp specular highlight streak down the lit left side */}
          <line
            x1={CX - 2.6}
            y1={TOP_Y + 3.5}
            x2={CX - 11.2}
            y2={BODY_BOT_Y - 3}
            stroke="currentColor"
            strokeWidth="1.4"
            strokeOpacity="0.28"
            strokeLinecap="round"
          />

          {/* Hollow top collar opening */}
          <ellipse
            cx={CX}
            cy={TOP_Y}
            rx={TOP_RX}
            ry={TOP_RY}
            fill="var(--background)"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeOpacity="0.92"
          />
          <ellipse
            cx={CX}
            cy={TOP_Y}
            rx={TOP_RX * 0.55}
            ry={TOP_RY * 0.55}
            fill="currentColor"
            fillOpacity="0.32"
          />
        </g>
      </svg>
    </div>
  )
}
