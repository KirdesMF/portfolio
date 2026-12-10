import { useCallback, useEffect, useRef, useState } from 'react'
import { vhsAudio } from '../../lib/vhs-audio'
import { LabStage } from './LabStage'
import type { KeyboardEvent } from 'react'

type IslandState =
  | 'idle'
  | 'deploying'
  | 'deployed'
  | 'recording'
  | 'confirm-delete'
  | 'deleted'

type SpringPresetId = 'snappy' | 'elastic' | 'crisp'

interface SpringPreset {
  id: SpringPresetId
  label: string
  k: number
  d: number
}

const SPRING_PRESETS: ReadonlyArray<SpringPreset> = [
  { id: 'snappy', label: 'SNAPPY', k: 340, d: 26 },
  { id: 'elastic', label: 'ELASTIC', k: 270, d: 15 },
  { id: 'crisp', label: 'CRISP', k: 520, d: 40 },
]

const STATE_GEOMETRY: Record<IslandState, { w: number; h: number; r: number }> =
  {
    idle: { w: 304, h: 48, r: 24 },
    deploying: { w: 344, h: 92, r: 22 },
    deployed: { w: 256, h: 48, r: 24 },
    recording: { w: 324, h: 52, r: 26 },
    'confirm-delete': { w: 332, h: 102, r: 22 },
    deleted: { w: 288, h: 48, r: 24 },
  }

const DEPLOY_STAGES = ['BUNDLING ASSETS', 'PUSHING TO EDGE', 'VERIFYING SSL']

function formatTime(sec: number) {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  const ds = Math.floor((sec % 1) * 10)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${ds}`
}

export function ActionIsland() {
  const [islandState, setIslandState] = useState<IslandState>('idle')
  const [springIdx, setSpringIdx] = useState(1) // Default to ELASTIC for tactile feel
  const [deployProgress, setDeployProgress] = useState(0)
  const [recSec, setRecSec] = useState(0)
  const [recPaused, setRecPaused] = useState(false)
  const [holdProgress, setHoldProgress] = useState(0)
  const [isHolding, setIsHolding] = useState(false)
  const [undoRemaining, setUndoRemaining] = useState(1)
  const [waveTick, setWaveTick] = useState(0)

  const pillRef = useRef<HTMLDivElement | null>(null)
  const springRef = useRef(SPRING_PRESETS[springIdx])
  springRef.current = SPRING_PRESETS[springIdx]

  const stateRef = useRef(islandState)
  stateRef.current = islandState

  const holdingRef = useRef(false)
  const holdValRef = useRef(0)
  const holdVelRef = useRef(0)

  const geomRef = useRef({
    w: STATE_GEOMETRY.idle.w,
    h: STATE_GEOMETRY.idle.h,
    r: STATE_GEOMETRY.idle.r,
    vw: 0,
    vh: 0,
    vr: 0,
  })

  const transitionTo = useCallback((next: IslandState) => {
    setIslandState(next)
    setIsHolding(false)
    holdingRef.current = false
    holdValRef.current = 0
    holdVelRef.current = 0
    setHoldProgress(0)

    if (next === 'deploying') {
      setDeployProgress(0)
      vhsAudio.playClick(820)
    } else if (next === 'deployed') {
      vhsAudio.playClick(1180)
    } else if (next === 'recording') {
      setRecSec(0)
      setRecPaused(false)
      vhsAudio.playClick(960)
    } else if (next === 'confirm-delete') {
      vhsAudio.playClick(540)
    } else if (next === 'deleted') {
      setUndoRemaining(1)
      vhsAudio.playClick(420)
    } else {
      vhsAudio.playClick(740)
    }
  }, [])

  // Spring morphing + Hold-to-Confirm elastic physics loop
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

      const target = STATE_GEOMETRY[stateRef.current]
      const g = geomRef.current
      const sp = springRef.current

      if (reduced.matches) {
        g.w = target.w
        g.h = target.h
        g.r = target.r
        g.vw = 0
        g.vh = 0
        g.vr = 0
      } else {
        const aw = (target.w - g.w) * sp.k - g.vw * sp.d
        const ah = (target.h - g.h) * sp.k - g.vh * sp.d
        const ar = (target.r - g.r) * sp.k - g.vr * sp.d
        g.vw += aw * dt
        g.vh += ah * dt
        g.vr += ar * dt
        g.w += g.vw * dt
        g.h += g.vh * dt
        g.r += g.vr * dt
      }

      const el = pillRef.current
      if (el) {
        const maxW = Math.max(220, window.innerWidth - 48)
        el.style.width = `${Math.min(maxW, Math.max(180, g.w)).toFixed(2)}px`
        el.style.height = `${Math.max(42, g.h).toFixed(2)}px`
        el.style.borderRadius = `${Math.max(12, g.r).toFixed(2)}px`
      }

      // Hold-to-confirm tension physics
      if (stateRef.current === 'confirm-delete') {
        if (holdingRef.current) {
          holdValRef.current = Math.min(1, holdValRef.current + dt / 1.05)
          holdVelRef.current = 0
          setHoldProgress(holdValRef.current)
          if (holdValRef.current >= 1) {
            holdingRef.current = false
            transitionTo('deleted')
          }
        } else if (holdValRef.current > 0.001) {
          if (reduced.matches) {
            holdValRef.current = 0
            holdVelRef.current = 0
          } else {
            const acc = -holdValRef.current * 240 - holdVelRef.current * 18
            holdVelRef.current += acc * dt
            holdValRef.current = Math.max(
              0,
              holdValRef.current + holdVelRef.current * dt,
            )
          }
          setHoldProgress(holdValRef.current)
        }
      }
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [transitionTo])

  // Async deploy progress driver
  useEffect(() => {
    if (islandState !== 'deploying') return
    let rafId = 0
    let start = performance.now()
    const duration = 2600

    const step = (now: number) => {
      if (document.documentElement.dataset.vhs === 'paused') {
        start += 16
        rafId = window.requestAnimationFrame(step)
        return
      }
      const t = Math.min(1, (now - start) / duration)
      // Smooth ease-in-out curve with realistic mid-pause feel
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
      setDeployProgress(eased)
      if (t >= 1) {
        transitionTo('deployed')
        return
      }
      rafId = window.requestAnimationFrame(step)
    }
    rafId = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(rafId)
  }, [islandState, transitionTo])

  // Auto-settle deployed confirmation back to idle
  useEffect(() => {
    if (islandState !== 'deployed') return
    const id = window.setTimeout(() => transitionTo('idle'), 2800)
    return () => window.clearTimeout(id)
  }, [islandState, transitionTo])

  // Live recording timer + waveform
  useEffect(() => {
    if (islandState !== 'recording' || recPaused) return
    const id = window.setInterval(() => {
      if (
        document.hidden ||
        document.documentElement.dataset.vhs === 'paused'
      ) {
        return
      }
      setRecSec((s) => s + 0.1)
      setWaveTick((w) => w + 1)
    }, 100)
    return () => window.clearInterval(id)
  }, [islandState, recPaused])

  // Undo countdown after delete
  useEffect(() => {
    if (islandState !== 'deleted') return
    let rafId = 0
    let start = performance.now()
    const duration = 4200
    const step = (now: number) => {
      if (document.documentElement.dataset.vhs === 'paused') {
        start += 16
        rafId = window.requestAnimationFrame(step)
        return
      }
      const rem = Math.max(0, 1 - (now - start) / duration)
      setUndoRemaining(rem)
      if (rem <= 0) {
        transitionTo('idle')
        return
      }
      rafId = window.requestAnimationFrame(step)
    }
    rafId = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(rafId)
  }, [islandState, transitionTo])

  const startHold = () => {
    holdingRef.current = true
    setIsHolding(true)
    vhsAudio.playClick(480)
  }

  const cancelHold = () => {
    if (!holdingRef.current) return
    holdingRef.current = false
    setIsHolding(false)
    if (holdValRef.current < 1) {
      vhsAudio.playClick(340)
    }
  }

  const onHoldKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault()
      startHold()
    }
  }

  const onHoldKeyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      cancelHold()
    }
  }

  const deployStageLabel =
    DEPLOY_STAGES[
      Math.min(
        DEPLOY_STAGES.length - 1,
        Math.floor(deployProgress * DEPLOY_STAGES.length),
      )
    ]

  return (
    <LabStage
      ariaLabel="Morphing Action Island UX experiment"
      controls={
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-xl border border-foreground/10 bg-background/55 px-3.5 py-2 text-3xs uppercase tracking-[0.18em] backdrop-blur-[2px]">
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
            {(
              [
                ['idle', 'IDLE'],
                ['deploying', 'DEPLOY'],
                ['recording', 'RECORD'],
                ['confirm-delete', 'HOLD DELETE'],
              ] as const
            ).map(([st, label]) => (
              <button
                key={st}
                type="button"
                onClick={() => transitionTo(st)}
                className={[
                  'hover:animate-vhs-glitch cursor-pointer transition-colors',
                  islandState === st
                    ? 'text-foreground'
                    : 'text-foreground/40 hover:text-foreground',
                ].join(' ')}
              >
                {islandState === st ? `[${label}]` : label}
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
            {SPRING_PRESETS.map((sp, i) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => {
                  setSpringIdx(i)
                  vhsAudio.playClick(860 + i * 70)
                }}
                className={[
                  'hover:animate-vhs-glitch cursor-pointer transition-colors',
                  springIdx === i
                    ? 'text-foreground'
                    : 'text-foreground/40 hover:text-foreground',
                ].join(' ')}
              >
                {springIdx === i ? `[${sp.label}]` : sp.label}
              </button>
            ))}
          </div>
        </div>
      }
    >
      <div className="flex flex-col items-center justify-center gap-6 px-4">
        {/* Morphing Dynamic Island Container */}
        <div
          ref={pillRef}
          aria-live="polite"
          style={{
            width: `${STATE_GEOMETRY.idle.w}px`,
            height: `${STATE_GEOMETRY.idle.h}px`,
            borderRadius: `${STATE_GEOMETRY.idle.r}px`,
            boxShadow:
              '0 14px 36px -12px color-mix(in oklch, var(--foreground) 18%, transparent), inset 0 1px 0 color-mix(in oklch, var(--foreground) 14%, transparent)',
          }}
          className="relative flex max-w-[calc(100vw-3rem)] items-center justify-center overflow-hidden border border-foreground/18 bg-background/90 px-4 text-foreground backdrop-blur-md"
        >
          {/* STATE: IDLE */}
          {islandState === 'idle' && (
            <div className="flex w-full items-center justify-between gap-2 text-3xs uppercase tracking-[0.16em]">
              <span className="flex items-center gap-2 text-foreground/75">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: 'oklch(0.75 0.16 155)' }}
                />
                READY
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => transitionTo('deploying')}
                  className="cursor-pointer rounded-full border border-foreground/15 px-2.5 py-1 text-foreground/80 transition-colors hover:border-foreground/40 hover:text-foreground"
                >
                  DEPLOY
                </button>
                <button
                  type="button"
                  onClick={() => transitionTo('recording')}
                  className="cursor-pointer rounded-full border border-foreground/15 px-2.5 py-1 text-foreground/80 transition-colors hover:border-foreground/40 hover:text-foreground"
                >
                  REC
                </button>
                <button
                  type="button"
                  onClick={() => transitionTo('confirm-delete')}
                  className="cursor-pointer rounded-full border border-foreground/15 px-2.5 py-1 transition-colors hover:border-foreground/40"
                  style={{ color: 'oklch(0.66 0.2 24)' }}
                >
                  PURGE
                </button>
              </div>
            </div>
          )}

          {/* STATE: DEPLOYING */}
          {islandState === 'deploying' && (
            <div className="flex w-full flex-col gap-2.5 py-1 text-3xs uppercase tracking-[0.16em]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-foreground">
                  <span
                    className="h-2 w-2 animate-pulse rounded-full"
                    style={{ backgroundColor: 'oklch(0.76 0.15 215)' }}
                  />
                  {deployStageLabel}
                </span>
                <span className="tabular-nums text-foreground/65">
                  {Math.round(deployProgress * 100)}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/12">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${(deployProgress * 100).toFixed(1)}%`,
                    backgroundColor: 'oklch(0.76 0.15 215)',
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-foreground/40">
                <span>CLOUDFLARE EDGE</span>
                <button
                  type="button"
                  onClick={() => transitionTo('idle')}
                  className="cursor-pointer text-foreground/55 transition-colors hover:text-foreground"
                >
                  CANCEL
                </button>
              </div>
            </div>
          )}

          {/* STATE: DEPLOYED */}
          {islandState === 'deployed' && (
            <div className="flex w-full items-center justify-between text-3xs uppercase tracking-[0.16em]">
              <span
                className="flex items-center gap-2 font-medium"
                style={{ color: 'oklch(0.74 0.16 155)' }}
              >
                <span>✓</span>
                LIVE ON EDGE
              </span>
              <button
                type="button"
                onClick={() => transitionTo('idle')}
                className="cursor-pointer rounded-full border border-foreground/15 px-2.5 py-1 text-foreground/65 transition-colors hover:text-foreground"
              >
                DONE
              </button>
            </div>
          )}

          {/* STATE: RECORDING */}
          {islandState === 'recording' && (
            <div className="flex w-full items-center justify-between gap-2 text-3xs uppercase tracking-[0.16em]">
              <div className="flex items-center gap-2.5">
                <span
                  className={[
                    'h-2.5 w-2.5 rounded-full',
                    recPaused ? 'opacity-35' : 'animate-pulse',
                  ].join(' ')}
                  style={{ backgroundColor: 'oklch(0.64 0.22 25)' }}
                />
                <span className="tabular-nums text-foreground">
                  {formatTime(recSec)}
                </span>
                {/* Live 7-bar audio level meters */}
                <span
                  aria-hidden="true"
                  className="flex h-4 items-center gap-[2.5px]"
                >
                  {[0, 1, 2, 3, 4, 5, 6].map((bar) => {
                    const h = recPaused
                      ? 25
                      : 28 +
                        Math.abs(Math.sin(waveTick * 0.65 + bar * 1.15)) * 72
                    return (
                      <span
                        key={bar}
                        className="w-[2.5px] rounded-full transition-[height] duration-100"
                        style={{
                          height: `${h.toFixed(0)}%`,
                          backgroundColor: 'oklch(0.68 0.2 25)',
                        }}
                      />
                    )
                  })}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setRecPaused((p) => !p)
                    vhsAudio.playClick(760)
                  }}
                  className="cursor-pointer rounded-full border border-foreground/15 px-2.5 py-1 text-foreground/75 transition-colors hover:text-foreground"
                >
                  {recPaused ? 'RESUME' : 'PAUSE'}
                </button>
                <button
                  type="button"
                  onClick={() => transitionTo('idle')}
                  className="cursor-pointer rounded-full border border-foreground/20 bg-foreground/10 px-2.5 py-1 text-foreground transition-colors hover:bg-foreground/20"
                >
                  STOP
                </button>
              </div>
            </div>
          )}

          {/* STATE: CONFIRM DELETE (ELASTIC HOLD-TO-CONFIRM) */}
          {islandState === 'confirm-delete' && (
            <div className="flex w-full flex-col gap-2.5 py-1 text-3xs uppercase tracking-[0.16em]">
              <div className="flex items-center justify-between">
                <span style={{ color: 'oklch(0.68 0.2 24)' }}>
                  PURGE CACHE ARCHIVE?
                </span>
                <button
                  type="button"
                  onClick={() => transitionTo('idle')}
                  className="cursor-pointer text-foreground/50 transition-colors hover:text-foreground"
                >
                  ESC
                </button>
              </div>

              <button
                type="button"
                onPointerDown={startHold}
                onPointerUp={cancelHold}
                onPointerLeave={cancelHold}
                onPointerCancel={cancelHold}
                onKeyDown={onHoldKeyDown}
                onKeyUp={onHoldKeyUp}
                style={{
                  transform: isHolding ? 'scale(0.985)' : 'scale(1)',
                }}
                className="relative flex h-9 w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-foreground/20 bg-foreground/5 transition-transform duration-100 select-none"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0"
                  style={{
                    width: `${(holdProgress * 100).toFixed(1)}%`,
                    backgroundColor: 'oklch(0.62 0.22 24 / 0.32)',
                  }}
                />
                <span className="relative z-10 tabular-nums text-foreground">
                  {holdProgress > 0.02
                    ? `HOLDING · ${Math.round(holdProgress * 100)}%`
                    : 'HOLD TO CONFIRM (OR SPACE)'}
                </span>
              </button>
            </div>
          )}

          {/* STATE: DELETED WITH UNDO COUNTDOWN */}
          {islandState === 'deleted' && (
            <div className="relative flex w-full items-center justify-between text-3xs uppercase tracking-[0.16em]">
              <span className="text-foreground/75">ARCHIVE PURGED</span>
              <button
                type="button"
                onClick={() => transitionTo('idle')}
                className="cursor-pointer rounded-full border border-foreground/25 bg-foreground/10 px-3 py-1 text-foreground transition-colors hover:bg-foreground/20"
              >
                UNDO
              </button>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-2.5 left-0 h-[2px] rounded-full bg-foreground/45"
                style={{ width: `${(undoRemaining * 100).toFixed(1)}%` }}
              />
            </div>
          )}
        </div>

        <p className="text-3xs uppercase tracking-[0.2em] text-foreground/45">
          CLICK ACTIONS INSIDE PILL · TRY ELASTIC VS CRISP SPRINGS
        </p>
      </div>
    </LabStage>
  )
}
