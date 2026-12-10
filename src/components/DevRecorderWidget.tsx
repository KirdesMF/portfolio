import { useMatch } from '@tanstack/react-router'
import { useEffect, useId, useRef, useState } from 'react'
import { recordLabPreview } from '../lib/lab-capture'
import { LAB_EXPERIMENTS } from '../lib/lab-registry'
import { vhsAudio } from '../lib/vhs-audio'
import type { LabCaptureResult } from '../lib/lab-capture'

const DURATION_PRESETS = [2, 4, 6, 8, 10] as const
const STUDIO_MODES = ['off', 'dark', 'light'] as const
type StudioMode = (typeof STUDIO_MODES)[number]

function formatKb(bytes: number) {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export function DevRecorderTrigger() {
  const slugMatch = useMatch({ from: '/_crt/lab/$slug', shouldThrow: false })
  const routeSlug = slugMatch?.params.slug ?? ''

  const [open, setOpen] = useState(false)
  const [slug, setSlug] = useState(
    routeSlug || (LAB_EXPERIMENTS[0]?.slug ?? ''),
  )
  const [durationSec, setDurationSec] = useState(4)
  const [seamlessLoop, setSeamlessLoop] = useState(true)
  const [studioMode, setStudioMode] = useState<StudioMode>('off')
  const [recording, setRecording] = useState(false)
  const [phaseLabel, setPhaseLabel] = useState('')
  const [lastResult, setLastResult] = useState<LabCaptureResult | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const savedAttrsRef = useRef<{
    theme?: string
    palette?: string
  } | null>(null)

  const slugSelectId = useId()
  const durationRangeId = useId()

  useEffect(() => {
    if (routeSlug) setSlug(routeSlug)
  }, [routeSlug])

  useEffect(() => {
    const html = document.documentElement

    const restoreSaved = () => {
      delete html.dataset.labStudio
      delete html.dataset.labRecording
      const saved = savedAttrsRef.current
      if (!saved) return
      if (saved.theme !== undefined) {
        html.dataset.theme = saved.theme
      } else {
        delete html.dataset.theme
      }
      if (saved.palette !== undefined) {
        html.dataset.palette = saved.palette
      } else {
        delete html.dataset.palette
      }
      savedAttrsRef.current = null
    }

    if (studioMode === 'off') {
      restoreSaved()
      return
    }

    if (!savedAttrsRef.current) {
      savedAttrsRef.current = {
        theme: html.dataset.theme,
        palette: html.dataset.palette,
      }
    }

    html.dataset.labStudio = studioMode
    html.dataset.theme = studioMode
    delete html.dataset.palette
  }, [studioMode])

  useEffect(() => {
    return () => {
      const html = document.documentElement
      delete html.dataset.labStudio
      delete html.dataset.labRecording
      const saved = savedAttrsRef.current
      if (!saved) return
      if (saved.theme !== undefined) {
        html.dataset.theme = saved.theme
      } else {
        delete html.dataset.theme
      }
      if (saved.palette !== undefined) {
        html.dataset.palette = saved.palette
      } else {
        delete html.dataset.palette
      }
      savedAttrsRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!open || recording) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, recording])

  const startRecording = async () => {
    if (!slug || recording) return
    setErrorMsg(null)
    setLastResult(null)
    setRecording(true)
    setOpen(false) // Hide panel completely while recording
    setPhaseLabel('BUF')
    document.documentElement.dataset.labRecording = 'true'
    vhsAudio.playClick(1040)

    try {
      const result = await recordLabPreview({
        slug,
        durationSec,
        seamlessLoop,
        overlapSec: 0.8,
        onProgress: ({ phase, progress }) => {
          const pct = Math.round(progress * 100)
          if (phase === 'buffer') setPhaseLabel(`BUF ${pct}%`)
          else if (phase === 'recording') setPhaseLabel(`REC ${pct}%`)
          else if (phase === 'blending') setPhaseLabel(`LOOP ${pct}%`)
          else setPhaseLabel('SAVE')
        },
      })
      setLastResult(result)
      setOpen(true)
      vhsAudio.playClick(1240)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Capture failed')
      setOpen(true)
    } finally {
      delete document.documentElement.dataset.labRecording
      setRecording(false)
      setPhaseLabel('')
    }
  }

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        disabled={recording}
        onClick={() => {
          vhsAudio.playClick(980)
          setOpen((v) => !v)
        }}
        className={[
          'hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer border px-1.5 py-0.5 text-3xs font-medium uppercase tabular-nums tracking-widest transition-colors',
          recording
            ? 'border-accent/70 text-accent'
            : open
              ? 'border-foreground/60 text-foreground'
              : 'border-foreground/25 text-foreground/55 hover:border-foreground/55 hover:text-foreground',
        ].join(' ')}
      >
        {recording
          ? `● ${phaseLabel || 'REC'}`
          : studioMode === 'off'
            ? 'DEV'
            : `DEV · ${studioMode.toUpperCase()}`}
      </button>

      {open && !recording && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Dev preview recorder"
          className="fixed top-14 left-4 z-50 w-72 border border-foreground/25 bg-background/95 p-3.5 text-left text-2xs uppercase tracking-wider text-foreground shadow-[0_12px_36px_oklch(0_0_0/0.35)] backdrop-blur-sm sm:top-16 sm:left-8"
        >
          <div className="mb-3 flex items-center justify-between border-b border-foreground/15 pb-2">
            <span className="flex items-center gap-1.5 text-foreground/85">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" />
              DEV RECORDER
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close dev recorder"
              className="hover:animate-vhs-glitch cursor-pointer px-1 text-foreground/45 transition-colors hover:text-foreground"
            >
              [×]
            </button>
          </div>

          <div className="flex flex-col gap-3">
            {/* Target experiment slug */}
            <div className="flex flex-col gap-1">
              <label
                htmlFor={slugSelectId}
                className="text-3xs text-foreground/45"
              >
                TARGET CLIP
              </label>
              <select
                id={slugSelectId}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="w-full cursor-pointer border border-foreground/20 bg-background px-2 py-1 text-2xs uppercase tracking-wider text-foreground focus-visible:border-foreground/60 focus-visible:outline-none"
              >
                {LAB_EXPERIMENTS.map((exp) => (
                  <option key={exp.slug} value={exp.slug}>
                    {exp.index} · {exp.slug}
                  </option>
                ))}
              </select>
            </div>

            {/* Duration selector */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-3xs">
                <label htmlFor={durationRangeId} className="text-foreground/45">
                  DURATION
                </label>
                <span className="tabular-nums text-foreground/85">
                  {durationSec}S
                </span>
              </div>
              <div
                role="group"
                aria-label="Duration presets"
                className="grid grid-cols-5 gap-1"
              >
                {DURATION_PRESETS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    aria-pressed={durationSec === sec}
                    onClick={() => {
                      vhsAudio.playClick(920)
                      setDurationSec(sec)
                    }}
                    className={[
                      'cursor-pointer border py-1 text-3xs tabular-nums transition-colors',
                      durationSec === sec
                        ? 'border-foreground/65 bg-foreground/10 text-foreground'
                        : 'border-foreground/15 text-foreground/45 hover:border-foreground/40 hover:text-foreground',
                    ].join(' ')}
                  >
                    {sec}S
                  </button>
                ))}
              </div>
              <input
                id={durationRangeId}
                type="range"
                min={1}
                max={15}
                step={1}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="mt-0.5 h-1 w-full cursor-pointer accent-foreground"
              />
            </div>

            {/* Seamless cross-fade loop toggle */}
            <div className="flex items-center justify-between border-t border-foreground/12 pt-2.5">
              <div className="flex flex-col">
                <span className="text-3xs text-foreground/75">
                  SEAMLESS LOOP
                </span>
                <span className="text-[9px] text-foreground/40">
                  0.8S HEAD/TAIL CROSS-FADE
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={seamlessLoop}
                onClick={() => {
                  vhsAudio.playClick(seamlessLoop ? 820 : 1020)
                  setSeamlessLoop((v) => !v)
                }}
                className={[
                  'cursor-pointer border px-2 py-0.5 text-3xs transition-colors',
                  seamlessLoop
                    ? 'border-foreground/60 bg-foreground/10 text-foreground'
                    : 'border-foreground/20 text-foreground/40 hover:text-foreground',
                ].join(' ')}
              >
                {seamlessLoop ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* Studio capture mode: flat mono theme + hide Bayer clouds & CRT effects */}
            <div className="flex flex-col gap-1.5 border-t border-foreground/12 pt-2.5">
              <div className="flex items-center justify-between text-3xs">
                <span className="text-foreground/75">STUDIO MODE</span>
                <span className="text-[9px] text-foreground/40">
                  NO FX · FLAT BG
                </span>
              </div>
              <div
                role="group"
                aria-label="Studio capture theme"
                className="grid grid-cols-3 gap-1"
              >
                {STUDIO_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={studioMode === mode}
                    onClick={() => {
                      vhsAudio.playClick(mode === 'off' ? 820 : 1000)
                      setStudioMode(mode)
                    }}
                    className={[
                      'cursor-pointer border py-1 text-3xs uppercase transition-colors',
                      studioMode === mode
                        ? 'border-foreground/65 bg-foreground/10 text-foreground'
                        : 'border-foreground/15 text-foreground/45 hover:border-foreground/40 hover:text-foreground',
                    ].join(' ')}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {!routeSlug && (
              <p className="text-[9px] leading-relaxed text-foreground/45">
                OPEN ANY /LAB/&lt;SLUG&gt; DEMO BEFORE RECORDING.
              </p>
            )}

            <button
              type="button"
              disabled={!routeSlug}
              onClick={() => void startRecording()}
              className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch w-full cursor-pointer border border-foreground/60 bg-foreground/10 py-1.5 text-2xs font-medium tracking-widest text-foreground transition-colors hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-35"
            >
              ● REC {durationSec}S{seamlessLoop ? ' · LOOP' : ''}
            </button>

            {lastResult && (
              <div
                role="status"
                aria-live="polite"
                className="border-t border-foreground/12 pt-2 text-[9px] leading-relaxed text-foreground/65"
              >
                <div>
                  SAVED {lastResult.videoPath} (
                  {formatKb(lastResult.videoBytes)})
                </div>
                {lastResult.posterPath && (
                  <div>
                    SAVED {lastResult.posterPath} (
                    {formatKb(lastResult.posterBytes)})
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="border-t border-foreground/12 pt-2 text-[9px] text-accent"
              >
                ERR: {errorMsg}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
