import { useCallback, useEffect, useRef, useState } from 'react'
import { vhsAudio } from '../../lib/vhs-audio'
import { LabStage } from './LabStage'
import type { KeyboardEvent, PointerEvent, WheelEvent } from 'react'

type DetentPresetId = '12' | '24' | 'free'
type ModePresetId = 'cutoff' | 'drive' | 'bpm'

interface DetentPreset {
  id: DetentPresetId
  label: string
  steps: number // 0 = continuous free-spin
}

interface ModePreset {
  id: ModePresetId
  label: string
  accent: string
  format: (t: number) => { value: string; unit: string }
}

const DETENT_PRESETS: ReadonlyArray<DetentPreset> = [
  { id: '12', label: '12 DETENTS', steps: 12 },
  { id: '24', label: '24 DETENTS', steps: 24 },
  { id: 'free', label: 'FREE', steps: 0 },
]

const MODE_PRESETS: ReadonlyArray<ModePreset> = [
  {
    id: 'cutoff',
    label: 'FILTER',
    accent: 'oklch(0.76 0.14 210)',
    format: (t) => {
      const hz = 20 * Math.pow(1000, t)
      return hz >= 1000
        ? { value: (hz / 1000).toFixed(2), unit: 'kHz' }
        : { value: Math.round(hz).toString(), unit: 'Hz' }
    },
  },
  {
    id: 'drive',
    label: 'DRIVE',
    accent: 'oklch(0.75 0.17 55)',
    format: (t) => ({ value: (t * 100).toFixed(1), unit: '%' }),
  },
  {
    id: 'bpm',
    label: 'TEMPO',
    accent: 'oklch(0.68 0.19 24)',
    format: (t) => ({
      value: Math.round(60 + t * 120).toString(),
      unit: 'BPM',
    }),
  },
]

const MIN_ANGLE = -135
const MAX_ANGLE = 135
const SWEEP_DEG = MAX_ANGLE - MIN_ANGLE

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v))
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  }
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
) {
  if (Math.abs(endDeg - startDeg) < 0.1) return ''
  const start = polarToCartesian(cx, cy, r, startDeg)
  const end = polarToCartesian(cx, cy, r, endDeg)
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`
}

export function RotaryDetentDial() {
  const [detentIdx, setDetentIdx] = useState(0)
  const [modeIdx, setModeIdx] = useState(0)
  const [displayVal, setDisplayVal] = useState(0.5)
  const [isDragging, setIsDragging] = useState(false)
  const [fineMode, setFineMode] = useState(false)
  const [snapPulse, setSnapPulse] = useState(0)

  const detentPreset = DETENT_PRESETS[detentIdx]
  const modePreset = MODE_PRESETS[modeIdx]

  const dialRef = useRef<HTMLDivElement | null>(null)
  const stepsRef = useRef(detentPreset.steps)
  stepsRef.current = detentPreset.steps

  const physRef = useRef({
    val: 0.5, // visual rendered 0..1
    raw: 0.5, // pointer target 0..1
    vel: 0,
    dragging: false,
    lastY: 0,
    lastX: 0,
    lastDetent: 6,
    pulse: 0,
  })

  const emitDetentTick = useCallback((stepIdx: number, totalSteps: number) => {
    const ratio = totalSteps > 0 ? stepIdx / totalSteps : 0.5
    vhsAudio.playClick(640 + ratio * 440)
    physRef.current.pulse = 1
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(5)
      } catch {
        // Ignore vibration permission errors
      }
    }
  }, [])

  const snapValue = useCallback((v: number, steps: number) => {
    const clamped = clamp01(v)
    if (steps <= 0) return clamped
    return Math.round(clamped * steps) / steps
  }, [])

  // Physics loop for magnetic detents, inertia coasting, and snap pulse
  useEffect(() => {
    let rafId = 0
    let lastNow = performance.now()
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick)
      const dt = Math.min(0.032, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now

      if (
        document.hidden ||
        document.documentElement.dataset.vhs === 'paused'
      ) {
        return
      }

      const p = physRef.current
      const steps = stepsRef.current

      if (reduced.matches) {
        const target = p.dragging ? p.raw : snapValue(p.raw, steps)
        if (Math.abs(target - p.val) > 0.0005) {
          p.val = target
          setDisplayVal(p.val)
        }
        return
      }

      if (p.dragging) {
        // Apply subtle magnetic pull toward nearest detent while dragging
        let target = p.raw
        if (steps > 0) {
          const scaled = p.raw * steps
          const nearest = Math.round(scaled)
          const diff = scaled - nearest
          // Soft magnetic detent resistance
          const magnetized =
            nearest + diff * 0.58 + Math.sin(diff * Math.PI) * 0.12
          target = clamp01(magnetized / steps)
        }
        const springAcc = (target - p.val) * 320 - p.vel * 26
        p.vel += springAcc * dt
        p.val = clamp01(p.val + p.vel * dt)
      } else {
        // Free coasting with damping, then magnetic settle to nearest detent
        if (steps > 0) {
          const nearest = snapValue(p.val + p.vel * 0.045, steps)
          const acc = (nearest - p.val) * 210 - p.vel * 18
          p.vel += acc * dt
          p.val = clamp01(p.val + p.vel * dt)
          p.raw = p.val
          if (Math.abs(nearest - p.val) < 0.0004 && Math.abs(p.vel) < 0.002) {
            p.val = nearest
            p.raw = nearest
            p.vel = 0
          }
        } else {
          p.vel *= Math.exp(-7.5 * dt)
          p.val = clamp01(p.val + p.vel * dt)
          p.raw = p.val
          if (p.val === 0 || p.val === 1) p.vel *= -0.25
        }
      }

      // Check detent crossings for mechanical click audio
      if (steps > 0) {
        const currentDetent = Math.round(p.val * steps)
        if (currentDetent !== p.lastDetent) {
          p.lastDetent = currentDetent
          emitDetentTick(currentDetent, steps)
        }
      }

      if (p.pulse > 0.005) {
        p.pulse *= Math.exp(-16 * dt)
        setSnapPulse(p.pulse)
      } else if (p.pulse !== 0) {
        p.pulse = 0
        setSnapPulse(0)
      }

      setDisplayVal((prev) => (Math.abs(prev - p.val) > 0.0004 ? p.val : prev))
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [emitDetentTick, snapValue])

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus()
    const p = physRef.current
    p.dragging = true
    p.lastX = e.clientX
    p.lastY = e.clientY
    p.raw = p.val
    p.vel = 0
    setIsDragging(true)
    setFineMode(e.shiftKey)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = physRef.current
    if (!p.dragging) return
    const dx = e.clientX - p.lastX
    const dy = p.lastY - e.clientY // drag up or right = increase
    p.lastX = e.clientX
    p.lastY = e.clientY

    const fine = e.shiftKey
    setFineMode(fine)
    const sensitivity = fine ? 0.0009 : 0.0044
    const delta = (dy + dx * 0.65) * sensitivity
    p.raw = clamp01(p.raw + delta)
    // Store release velocity for momentum coasting
    p.vel = delta * 42
  }

  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    const p = physRef.current
    if (!p.dragging) return
    p.dragging = false
    setIsDragging(false)
    setFineMode(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    const p = physRef.current
    const steps = stepsRef.current
    const dir = e.deltaY < 0 ? 1 : -1
    const stepSize = e.shiftKey ? 0.01 : steps > 0 ? 1 / steps : 0.035
    const next = clamp01(p.raw + dir * stepSize)
    p.raw = next
    p.vel = dir * 1.4
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const p = physRef.current
    const steps = stepsRef.current
    const inc = e.shiftKey ? 0.01 : steps > 0 ? 1 / steps : 0.04
    let handled = true

    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      p.raw = clamp01(p.raw + inc)
      p.vel = 1.2
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      p.raw = clamp01(p.raw - inc)
      p.vel = -1.2
    } else if (e.key === 'Home') {
      p.raw = 0
      p.vel = -2
    } else if (e.key === 'End') {
      p.raw = 1
      p.vel = 2
    } else {
      handled = false
    }

    if (handled) {
      e.preventDefault()
    }
  }

  const angle = MIN_ANGLE + displayVal * SWEEP_DEG
  const formatted = modePreset.format(displayVal)
  const tickCount = detentPreset.steps > 0 ? detentPreset.steps : 24
  const activeStep =
    detentPreset.steps > 0
      ? Math.round(displayVal * detentPreset.steps)
      : Math.round(displayVal * 100)

  return (
    <LabStage
      ariaLabel="Hardware Rotary Detent Dial experiment"
      controls={
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-xl border border-foreground/10 bg-background/55 px-3.5 py-2 text-3xs uppercase tracking-[0.18em] backdrop-blur-[2px]">
          <div className="flex items-center gap-x-2.5">
            {DETENT_PRESETS.map((preset, i) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setDetentIdx(i)
                  physRef.current.lastDetent = Math.round(
                    physRef.current.val * preset.steps,
                  )
                  vhsAudio.playClick(780 + i * 70)
                }}
                className={[
                  'hover:animate-vhs-glitch cursor-pointer transition-colors',
                  detentIdx === i
                    ? 'text-foreground'
                    : 'text-foreground/40 hover:text-foreground',
                ].join(' ')}
              >
                {detentIdx === i ? `[${preset.label}]` : preset.label}
              </button>
            ))}
          </div>

          <span
            aria-hidden="true"
            className="hidden text-foreground/20 sm:inline"
          >
            |
          </span>

          <div className="flex items-center gap-x-2.5">
            {MODE_PRESETS.map((mode, i) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  setModeIdx(i)
                  vhsAudio.playClick(920 + i * 60)
                }}
                className={[
                  'hover:animate-vhs-glitch cursor-pointer transition-colors',
                  modeIdx === i
                    ? 'text-foreground'
                    : 'text-foreground/40 hover:text-foreground',
                ].join(' ')}
              >
                {modeIdx === i ? `[${mode.label}]` : mode.label}
              </button>
            ))}
          </div>
        </div>
      }
    >
      <div className="flex flex-col items-center justify-center gap-4 px-4">
        {/* Interactive Hardware Rotary Encoder */}
        <div
          ref={dialRef}
          role="slider"
          tabIndex={0}
          aria-label={`${modePreset.label} rotary detent dial`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(displayVal * 100)}
          aria-valuetext={`${formatted.value} ${formatted.unit}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onWheel={onWheel}
          onKeyDown={onKeyDown}
          className={[
            'relative flex h-[228px] w-[228px] touch-none items-center justify-center rounded-full outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-foreground/50 sm:h-[252px] sm:w-[252px]',
            isDragging ? 'cursor-grabbing' : 'cursor-grab',
          ].join(' ')}
        >
          <svg
            viewBox="0 0 260 260"
            className="h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="dial-cap-grad" cx="38%" cy="30%" r="72%">
                <stop
                  offset="0%"
                  stopColor="color-mix(in oklch, var(--foreground) 14%, var(--background))"
                />
                <stop
                  offset="55%"
                  stopColor="color-mix(in oklch, var(--foreground) 5%, var(--background))"
                />
                <stop offset="100%" stopColor="var(--background)" />
              </radialGradient>
              <filter
                id="led-glow"
                x="-30%"
                y="-30%"
                width="160%"
                height="160%"
              >
                <feGaussianBlur stdDeviation="2.6" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Outer recessed track arc */}
            <path
              d={describeArc(130, 130, 108, MIN_ANGLE, MAX_ANGLE)}
              fill="none"
              stroke="color-mix(in oklch, var(--foreground) 14%, transparent)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />

            {/* Active glowing LED value arc */}
            <path
              d={describeArc(130, 130, 108, MIN_ANGLE, angle)}
              fill="none"
              stroke={modePreset.accent}
              strokeWidth={3.5 + snapPulse * 1.4}
              strokeLinecap="round"
              filter="url(#led-glow)"
            />

            {/* Precision detent ticks */}
            {Array.from({ length: tickCount + 1 }, (_, i) => {
              const t = i / tickCount
              const deg = MIN_ANGLE + t * SWEEP_DEG
              const isMajor =
                i === 0 || i === tickCount || i === Math.floor(tickCount / 2)
              const active = t <= displayVal + 0.004
              const innerR = isMajor ? 88 : 93
              const outerR = 100
              const p1 = polarToCartesian(130, 130, innerR, deg)
              const p2 = polarToCartesian(130, 130, outerR, deg)
              return (
                <line
                  key={i}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={
                    active
                      ? modePreset.accent
                      : 'color-mix(in oklch, var(--foreground) 24%, transparent)'
                  }
                  strokeWidth={isMajor ? 2.1 : 1.2}
                  strokeLinecap="round"
                  opacity={active ? 0.95 : 0.65}
                />
              )
            })}

            {/* Dial drop shadow */}
            <circle
              cx="130"
              cy="135"
              r="76"
              fill="color-mix(in oklch, var(--foreground) 10%, transparent)"
              opacity="0.45"
            />

            {/* Rotating machined encoder body */}
            <g transform={`rotate(${angle.toFixed(2)} 130 130)`}>
              {/* Outer chamfered knurl ring */}
              <circle
                cx="130"
                cy="130"
                r="76"
                fill="url(#dial-cap-grad)"
                stroke="color-mix(in oklch, var(--foreground) 24%, transparent)"
                strokeWidth="1.5"
              />

              {/* Subtle knurled perimeter ridges */}
              {Array.from({ length: 36 }, (_, i) => {
                const deg = i * 10
                const p1 = polarToCartesian(130, 130, 70, deg)
                const p2 = polarToCartesian(130, 130, 74.5, deg)
                return (
                  <line
                    key={i}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="color-mix(in oklch, var(--foreground) 16%, transparent)"
                    strokeWidth="1.1"
                  />
                )
              })}

              {/* Inner recessed machined cap */}
              <circle
                cx="130"
                cy="130"
                r="60"
                fill="none"
                stroke="color-mix(in oklch, var(--foreground) 10%, transparent)"
                strokeWidth="1"
              />

              {/* Physical LED indicator notch */}
              <line
                x1="130"
                y1="62"
                x2="130"
                y2="82"
                stroke={modePreset.accent}
                strokeWidth="3.2"
                strokeLinecap="round"
                filter="url(#led-glow)"
              />
            </g>

            {/* Center static digital readout */}
            <text
              x="130"
              y="128"
              textAnchor="middle"
              className="fill-foreground text-[22px] font-medium tabular-nums"
              style={{ fontFamily: "'Geist Mono Variable', monospace" }}
            >
              {formatted.value}
            </text>
            <text
              x="130"
              y="148"
              textAnchor="middle"
              className="fill-foreground/45 text-[9px] uppercase tracking-[0.22em]"
              style={{ fontFamily: "'Geist Mono Variable', monospace" }}
            >
              {formatted.unit}
            </text>
          </svg>
        </div>

        {/* Live hardware status line */}
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-3xs uppercase tracking-[0.2em] text-foreground/50">
          <span className="tabular-nums text-foreground/80">
            {detentPreset.steps > 0
              ? `DETENT ${String(activeStep).padStart(2, '0')}/${detentPreset.steps}`
              : `POS ${String(activeStep).padStart(3, '0')}%`}
          </span>
          <span aria-hidden="true" className="text-foreground/20">
            ·
          </span>
          <span>
            {fineMode
              ? 'FINE 0.1× ACTIVE'
              : isDragging
                ? 'DRAG · HOLD SHIFT FOR FINE'
                : 'DRAG / SCROLL / ARROWS'}
          </span>
        </div>
      </div>
    </LabStage>
  )
}
