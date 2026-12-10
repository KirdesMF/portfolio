import { useLoaderData, useRouter } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { useEffect, useState } from 'react'
import { getArcadeScores, submitArcadeScore } from '../lib/arcade-scores'
import {
  RASTER_MODES,
  cycleAudioMode,
  cycleRaster,
  desktopStore,
} from '../lib/desktop-store'
import { routeTransitionStore } from '../lib/route-transition'
import { spaceInvaders, spaceInvadersStore } from '../lib/space-invaders'
import { DEFAULT_PALETTE, PALETTES, setPalette } from '../lib/theme'
import { runThemeTransition } from '../lib/theme-transition'
import { vhsAudio } from '../lib/vhs-audio'
import type { FormEvent } from 'react'
import type { ArcadeScoreEntry } from '../lib/arcade-scores'
import type { Palette } from '../lib/theme'

function applyPaletteToDocument(palette: Palette) {
  if (palette === DEFAULT_PALETTE) {
    delete document.documentElement.dataset.palette
  } else {
    document.documentElement.dataset.palette = palette
  }
}

export function SpaceInvadersOverlay() {
  const { palette: initialPalette } = useLoaderData({ from: '__root__' })
  const router = useRouter()
  const [activePalette, setActivePalette] = useState<Palette>(initialPalette)
  const gameMode = useStore(desktopStore, (s) => s.gameMode)
  const paused = useStore(desktopStore, (s) => s.paused)
  const audioMode = useStore(desktopStore, (s) => s.audioMode)
  const routeExiting = useStore(
    routeTransitionStore,
    (s) => s.phase === 'exiting',
  )
  const rasterMode = useStore(
    desktopStore,
    (s) => RASTER_MODES[s.rasterIndex] ?? 'bayer',
  )
  const hud = useStore(spaceInvadersStore)

  const [scores, setScores] = useState<Array<ArcadeScoreEntry>>([])
  const [initials, setInitials] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setActivePalette(initialPalette)
  }, [initialPalette])

  useEffect(() => {
    spaceInvaders.attachInput()
  }, [])

  // Load Top 5 arcade scores when entering title or gameover
  useEffect(() => {
    if (gameMode === 'gameover') {
      setSubmitted(false)
      void getArcadeScores()
        .then(setScores)
        .catch(() => {})
    } else if (gameMode === 'title') {
      void getArcadeScores()
        .then(setScores)
        .catch(() => {})
    }
  }, [gameMode])

  // Drive the 5-track Galaga WSG chiptune music sequencer (title / battle / gameover / top5 / highrank)
  useEffect(() => {
    if (gameMode === 'title') {
      vhsAudio.setGameMusicTrack('title')
    } else if (gameMode === 'playing') {
      vhsAudio.setGameMusicTrack(hud.countdown ? 'none' : 'battle')
    } else if (gameMode === 'gameover') {
      const isTop1 =
        hud.score > 0 && (scores.length === 0 || hud.score >= scores[0].score)
      const isTop5 =
        hud.score > 0 &&
        (scores.length < 5 || hud.score >= scores[scores.length - 1].score)
      vhsAudio.setGameMusicTrack(
        isTop1 ? 'highrank' : isTop5 ? 'top5' : 'gameover',
      )
    } else {
      vhsAudio.setGameMusicTrack('none')
    }
  }, [gameMode, hud.countdown, hud.score, scores])

  useEffect(() => {
    return () => {
      vhsAudio.setGameMusicTrack('none')
    }
  }, [])

  const handleCyclePalette = async () => {
    const idx = PALETTES.indexOf(activePalette)
    const next = PALETTES[(idx + 1) % PALETTES.length]
    runThemeTransition(() => {
      setActivePalette(next)
      applyPaletteToDocument(next)
    })
    await setPalette({ data: next })
    await router.invalidate()
  }

  const handleSubmitScore = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting || submitted || hud.score <= 0) return
    setSubmitting(true)
    try {
      const next = await submitArcadeScore({
        data: {
          initials: initials.trim() || 'ACE',
          score: hud.score,
          stage: hud.wave,
        },
      })
      setScores(next)
      setSubmitted(true)
    } catch {
      // Ignore transient submit failure
    } finally {
      setSubmitting(false)
    }
  }

  if (gameMode === 'off') return null

  const isExiting = gameMode === 'exiting' || routeExiting
  const animClass = isExiting ? 'animate-hud-out' : 'animate-hud-in'
  const degaussReady = hud.degaussCharge >= 100
  const dodgeReady = hud.dodgeCharge >= 100
  const lowLifeAlert = gameMode === 'playing' && hud.lives === 1
  const bossActive = gameMode === 'playing' && hud.bossMaxHp > 0
  const bossRatio = bossActive ? hud.bossHp / hud.bossMaxHp : 0
  const bossBlocks = 16
  const filledBlocks = Math.ceil(bossRatio * bossBlocks)

  return (
    <div
      aria-label="Signal Galaga"
      className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 pb-[max(1rem,env(safe-area-inset-bottom))] select-none sm:p-8"
    >
      {/* Fullscreen touch-action: none surface while playing so mobile browsers never hijack drags or fire pointercancel */}
      {gameMode === 'playing' && (
        <div
          aria-hidden="true"
          className="pointer-events-auto fixed inset-0 z-0 touch-none"
        />
      )}
      {/* Subtle pulsing red edge vignette when down to the last life */}
      {lowLifeAlert && (
        <div
          aria-hidden="true"
          style={{
            background:
              'radial-gradient(ellipse at center, transparent 60%, color-mix(in oklch, var(--vhs-chroma-red) 18%, transparent) 100%)',
            boxShadow:
              'inset 0 0 42px color-mix(in oklch, var(--vhs-chroma-red) 16%, transparent)',
          }}
          className="animate-low-life-alert pointer-events-none fixed inset-0 z-10"
        />
      )}

      {/* Crisp full-res floating score & action popups */}
      {gameMode === 'playing' && hud.popups.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
        >
          {hud.popups.map((pop) => (
            <span
              key={pop.id}
              style={{
                left: `calc(50% + ${(pop.x - 0.5) * 100} * min(1vw, 1.45vh))`,
                top: `${pop.y * 100}%`,
              }}
              className={[
                'animate-hud-in absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-mono text-2xs font-medium uppercase tabular-nums tracking-wider',
                pop.accent ? 'text-accent' : 'text-foreground/85',
              ].join(' ')}
            >
              {pop.text}
            </span>
          ))}
        </div>
      )}

      {/* Top minimal diegetic HUD (clean, jitter-free Geist Mono) */}
      <div
        className={[
          'relative z-20 flex items-start justify-between gap-4 font-mono text-3xs uppercase tracking-widest sm:text-2xs',
          animClass,
        ].join(' ')}
      >
        <div className="flex flex-col items-start gap-1">
          {gameMode === 'playing' || gameMode === 'gameover' ? (
            <>
              <div className="flex items-baseline gap-2 tabular-nums">
                <span className="text-foreground/40">SCORE</span>
                <span className="text-foreground">
                  {String(hud.score).padStart(5, '0')}
                </span>
                {hud.combo >= 2 && (
                  <span className="text-accent">×{hud.combo}</span>
                )}
              </div>
              <div className="flex items-baseline gap-2 tabular-nums">
                <span className="text-foreground/40">STAGE</span>
                <span className="text-foreground/75">
                  {String(hud.wave).padStart(2, '0')}
                  {gameMode === 'playing'
                    ? hud.subWave === 0
                      ? ' · BONUS'
                      : hud.subWave === 4
                        ? ' · BOSS'
                        : ` · ${hud.subWave}/3`
                    : ''}
                </span>
              </div>
              {gameMode === 'playing' && (
                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="text-foreground/40">WPN</span>
                  <span
                    className={[
                      hud.weapon !== 'twin'
                        ? 'text-accent'
                        : 'text-foreground/65',
                      hud.weapon !== 'twin' &&
                      hud.weaponMaxAmmo > 0 &&
                      hud.weaponAmmo / hud.weaponMaxAmmo <= 0.25
                        ? 'animate-pulse'
                        : '',
                    ].join(' ')}
                  >
                    {hud.weapon.toUpperCase()}
                    {hud.weapon === 'beam'
                      ? ` · ${String(hud.weaponAmmo).padStart(3, '0')}%`
                      : hud.weapon !== 'twin'
                        ? ` · ${String(hud.weaponAmmo).padStart(2, '0')}`
                        : ''}
                  </span>
                  {hud.dualFighter && (
                    <span className="text-accent">· DUAL</span>
                  )}
                  {hud.hasShield && (
                    <span className="text-foreground/85">· SHIELD</span>
                  )}
                  {hud.slowTimer > 0 && (
                    <span className="animate-pulse text-accent">
                      · SLOW {String(hud.slowTimer).padStart(2, '0')}S
                    </span>
                  )}
                  {hud.invincibleTimer > 0 && (
                    <span className="animate-pulse text-accent">
                      · INVINCIBLE{' '}
                      {String(hud.invincibleTimer).padStart(2, '0')}S
                    </span>
                  )}
                  {hud.magnetTimer > 0 && (
                    <span className="animate-pulse text-accent">
                      · MAGNET {String(hud.magnetTimer).padStart(2, '0')}S
                    </span>
                  )}
                  {hud.overclockTimer > 0 && (
                    <span className="animate-pulse text-accent">
                      · OVERCLOCK {String(hud.overclockTimer).padStart(2, '0')}S
                    </span>
                  )}
                  {hud.invertTimer > 0 && (
                    <span className="animate-pulse text-[var(--vhs-chroma-red)]">
                      · INVERT {String(hud.invertTimer).padStart(2, '0')}S
                    </span>
                  )}
                  {hud.rasterChaosTimer > 0 && (
                    <span className="animate-pulse text-[var(--vhs-chroma-red)]">
                      · RASTER {String(hud.rasterChaosTimer).padStart(2, '0')}S
                    </span>
                  )}
                  {hud.fastTimer > 0 && (
                    <span className="animate-pulse text-[var(--vhs-chroma-red)]">
                      · FFWD {String(hud.fastTimer).padStart(2, '0')}S
                    </span>
                  )}
                  {hud.blackoutTimer > 0 && (
                    <span className="animate-pulse text-[var(--vhs-chroma-red)]">
                      · BLACKOUT {String(hud.blackoutTimer).padStart(2, '0')}S
                    </span>
                  )}
                </div>
              )}
            </>
          ) : (
            <span className="text-foreground/45">CRT ARCADE // CH-04</span>
          )}
        </div>

        {/* Minimal borderless Boss HP readout */}
        {bossActive && (
          <div className="hidden flex-col items-center gap-0.5 text-center sm:flex">
            <span className="text-3xs font-medium tracking-[0.22em] text-accent">
              {hud.bossName}
            </span>
            <span className="text-2xs tracking-tight text-foreground/85">
              [{'█'.repeat(Math.max(0, filledBlocks))}
              <span className="text-foreground/25">
                {'░'.repeat(Math.max(0, bossBlocks - filledBlocks))}
              </span>
              ]
            </span>
          </div>
        )}

        <div className="pointer-events-auto flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3.5">
          {gameMode === 'playing' && (
            <>
              <div className="flex items-center gap-1.5 tabular-nums">
                <span
                  className={
                    lowLifeAlert
                      ? 'animate-low-life-alert text-[var(--vhs-chroma-red)]'
                      : 'text-foreground/45'
                  }
                >
                  {lowLifeAlert ? 'CRITICAL' : 'LIVES'}
                </span>
                <span
                  className={[
                    'tracking-normal',
                    lowLifeAlert
                      ? 'animate-low-life-alert text-[var(--vhs-chroma-red)]'
                      : 'text-foreground',
                  ].join(' ')}
                >
                  {Array.from({ length: Math.max(0, hud.lives) })
                    .map(() => '◆')
                    .join(' ') || '—'}
                </span>
              </div>

              <button
                type="button"
                disabled={!dodgeReady}
                onClick={() => spaceInvaders.triggerDodge()}
                className={[
                  'cursor-pointer uppercase tracking-widest tabular-nums transition-colors disabled:cursor-default',
                  dodgeReady
                    ? 'hover:animate-vhs-glitch text-foreground/80 hover:text-foreground'
                    : 'text-foreground/35',
                ].join(' ')}
              >
                {dodgeReady
                  ? '[C] DODGE'
                  : `DODGE ${String(hud.dodgeCharge).padStart(3, '0')}%`}
              </button>

              <button
                type="button"
                disabled={!degaussReady}
                onClick={() => spaceInvaders.triggerDegaussBomb()}
                className={[
                  'cursor-pointer uppercase tracking-widest tabular-nums transition-colors disabled:cursor-default',
                  degaussReady
                    ? 'hover:animate-vhs-glitch text-accent'
                    : 'text-foreground/40',
                ].join(' ')}
              >
                {degaussReady
                  ? '[SHIFT] DEGAUSS'
                  : `DG ${String(hud.degaussCharge).padStart(3, '0')}%`}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={cycleAudioMode}
            className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer uppercase tracking-widest text-foreground/55 transition-colors hover:text-foreground"
          >
            SFX {audioMode === 'on' ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => void handleCyclePalette()}
            className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch hidden cursor-pointer uppercase tracking-widest text-foreground/55 transition-colors hover:text-foreground sm:inline-block"
          >
            {activePalette.toUpperCase()}
          </button>

          <button
            type="button"
            onClick={cycleRaster}
            className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer uppercase tracking-widest text-foreground/55 transition-colors hover:text-foreground"
          >
            [R] {rasterMode.toUpperCase()}
          </button>

          <button
            type="button"
            onClick={() => spaceInvaders.requestExit()}
            className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer uppercase tracking-widest text-foreground/60 transition-colors hover:text-foreground"
          >
            ESC · EXIT
          </button>
        </div>
      </div>

      {/* Center stage: Title / Wave Banner / Paused / Game Over */}
      <div className="relative z-20 flex flex-1 flex-col items-center justify-center text-center">
        {gameMode === 'title' && (
          <div
            className={[
              'pointer-events-auto flex flex-col items-center gap-5',
              animClass,
            ].join(' ')}
          >
            <div className="animate-boil flex flex-col items-center gap-2">
              <p className="text-3xs uppercase tracking-[0.28em] text-foreground/45 sm:text-2xs">
                BAYER FIELD // FULLSCREEN
              </p>
              <h2 className="font-display text-5xl uppercase tracking-wider text-foreground sm:text-7xl">
                SIGNAL GALAGA
              </h2>
            </div>

            <button
              type="button"
              onClick={() => spaceInvaders.startNewGame()}
              className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer text-xs uppercase tracking-[0.26em] text-foreground transition-opacity hover:opacity-80 sm:text-sm"
            >
              <span className="animate-boil inline-block">[ START GAME ]</span>
            </button>

            <p className="animate-boil max-w-xs text-3xs uppercase leading-relaxed tracking-widest text-foreground/45 sm:max-w-xl sm:text-2xs">
              WASD / ARROWS / DRAG FLY · SPACE FIRE · C / 2×TAP DODGE · SHIFT
              DEGAUSS · P PAUSE · R RASTER
            </p>
          </div>
        )}

        {gameMode === 'playing' && paused && (
          <div className="font-mono text-xs font-medium uppercase tracking-[0.3em] text-foreground/85">
            TAPE PAUSED
          </div>
        )}

        {gameMode === 'playing' && !paused && hud.countdown && (
          <div
            key={hud.countdown}
            className="animate-hud-in flex flex-col items-center gap-1"
          >
            <span className="font-mono text-3xs uppercase tracking-[0.32em] text-foreground/45 sm:text-2xs">
              ENGAGING WARP
            </span>
            <span className="font-display text-7xl tracking-wider text-foreground sm:text-8xl">
              {hud.countdown}
            </span>
          </div>
        )}

        {gameMode === 'playing' &&
          !paused &&
          !hud.countdown &&
          hud.waveBanner && (
            <div className="font-mono text-xs font-medium uppercase tracking-[0.28em] text-foreground/90 sm:text-sm">
              {hud.waveBanner}
            </div>
          )}

        {gameMode === 'gameover' && (
          <div
            className={[
              'pointer-events-auto flex flex-col items-center gap-5',
              animClass,
            ].join(' ')}
          >
            <div className="animate-boil flex flex-col items-center gap-2">
              <p className="text-3xs uppercase tracking-[0.28em] text-foreground/45 sm:text-2xs">
                NO CARRIER
              </p>
              <h2 className="font-display text-5xl uppercase tracking-wider text-foreground sm:text-7xl">
                SIGNAL LOST
              </h2>
              <div className="mt-1 flex items-center gap-5 text-2xs uppercase tabular-nums tracking-widest text-foreground/75">
                <span>SCORE {String(hud.score).padStart(5, '0')}</span>
                <span>BEST {String(hud.bestScore).padStart(5, '0')}</span>
                <span>STAGE {String(hud.wave).padStart(2, '0')}</span>
              </div>
              <div className="flex items-center gap-4 text-3xs uppercase tabular-nums tracking-widest text-foreground/45">
                <span>ACC {hud.accuracy}%</span>
                <span>MAX ×{hud.maxCombo}</span>
                <span>
                  BOSSES {String(hud.bossesDefeated).padStart(2, '0')}
                </span>
              </div>
            </div>

            {/* 3-Letter Arcade Initials Submit */}
            {hud.score > 0 && !submitted && (
              <form
                onSubmit={(e) => void handleSubmitScore(e)}
                className="flex items-center gap-3 text-2xs uppercase tracking-widest"
              >
                <label className="text-foreground/45" htmlFor="arcade-initials">
                  INITIALS
                </label>
                <input
                  id="arcade-initials"
                  type="text"
                  maxLength={3}
                  value={initials}
                  onChange={(e) =>
                    setInitials(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                    )
                  }
                  placeholder="ACE"
                  className="w-14 border-b border-foreground/45 bg-transparent pb-0.5 text-center font-mono text-xs uppercase tracking-[0.3em] text-foreground placeholder:text-foreground/25 focus:border-foreground focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="hover:animate-vhs-glitch cursor-pointer text-foreground/80 transition-colors hover:text-foreground disabled:opacity-40"
                >
                  [ SAVE ]
                </button>
              </form>
            )}

            {/* Top 5 Arcade Leaderboard */}
            {scores.length > 0 && (
              <div className="flex flex-col items-center gap-1 font-mono text-3xs uppercase tabular-nums tracking-widest sm:text-2xs">
                <span className="mb-0.5 text-foreground/35">HIGH SCORES</span>
                {scores.map((entry, idx) => (
                  <div
                    key={`${entry.initials}-${entry.score}-${idx}`}
                    className="flex items-center gap-4 text-foreground/65"
                  >
                    <span className="text-foreground/35">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="w-8 text-left text-foreground">
                      {entry.initials}
                    </span>
                    <span className="w-16 text-right">
                      {String(entry.score).padStart(6, '0')}
                    </span>
                    <span className="text-foreground/40">
                      S{String(entry.stage).padStart(2, '0')}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-6 text-xs uppercase tracking-[0.24em]">
              <button
                type="button"
                onClick={() => spaceInvaders.startNewGame()}
                className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer text-foreground transition-opacity hover:opacity-80"
              >
                <span className="animate-boil inline-block">
                  [ PLAY AGAIN ]
                </span>
              </button>
              <button
                type="button"
                onClick={() => spaceInvaders.requestExit()}
                className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer text-foreground/50 transition-colors hover:text-foreground"
              >
                <span className="animate-boil inline-block">[ EXIT ]</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Mobile thumb-reachable DODGE & DEGAUSS controls (touch devices only) */}
      {gameMode === 'playing' ? (
        <div className="pointer-events-auto relative z-20 hidden touch-none items-end justify-between pb-1 font-mono text-2xs uppercase tracking-widest pointer-coarse:flex">
          <button
            type="button"
            disabled={!dodgeReady}
            onClick={() => spaceInvaders.triggerDodge()}
            className={[
              'border border-foreground/25 px-3 py-2 backdrop-blur-[2px] transition-opacity disabled:opacity-35',
              dodgeReady ? 'text-foreground' : 'text-foreground/45',
            ].join(' ')}
          >
            {dodgeReady ? 'DODGE' : `${hud.dodgeCharge}%`}
          </button>
          <button
            type="button"
            disabled={!degaussReady}
            onClick={() => spaceInvaders.triggerDegaussBomb()}
            className={[
              'border border-foreground/25 px-3 py-2 backdrop-blur-[2px] transition-opacity disabled:opacity-35',
              degaussReady
                ? 'border-accent/60 text-accent'
                : 'text-foreground/45',
            ].join(' ')}
          >
            {degaussReady ? 'DEGAUSS' : `DG ${hud.degaussCharge}%`}
          </button>
        </div>
      ) : (
        <div className="h-4 shrink-0" aria-hidden="true" />
      )}
    </div>
  )
}
