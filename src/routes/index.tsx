import { useCallback, useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { CopyrightScramble } from '../components/CopyrightScramble'
import { ElasticBarcode } from '../components/ElasticBarcode'
import { GpuBackdrop } from '../components/GpuBackdrop'
import { LocaleToggle } from '../components/LocaleToggle'
import { MousePosition } from '../components/MousePosition'
import { PaletteToggle } from '../components/PaletteToggle'
import { ThemeToggle } from '../components/ThemeToggle'
import { VhsReels } from '../components/VhsReels'
import { ViewportStats } from '../components/ViewportStats'
import { WireframeArtifact } from '../components/WireframeArtifact'
import { getWeather, type WeatherCondition } from '../lib/weather'
import { m } from '../paraglide/messages.js'
import { getLocale } from '../paraglide/runtime.js'

const SOCIAL_LINKS = [
  { href: '/github', label: 'GITHUB', newTab: true },
  { href: '/x', label: 'X', newTab: true },
  { href: '/linkedin', label: 'LINKEDIN', newTab: true },
  { href: 'mailto:hello@kirdes.me', label: 'EMAIL', newTab: false },
] as const

const COORDINATES = '48.0199° N, 3.5130° E'

type Stage = 'intro' | 'entering' | 'entered'

function formatTapeCounter(totalSeconds: number) {
  const hrs = Math.floor(totalSeconds / 3600)
  const mins = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':')
}

function formatParisDate(date: Date, locale: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).formatToParts(date)
  const day = parts.find((p) => p.type === 'day')?.value ?? '--'
  const month = parts.find((p) => p.type === 'month')?.value ?? '--'
  const year = parts.find((p) => p.type === 'year')?.value ?? '--'
  return locale === 'fr' ? `${day}.${month}.${year}` : `${month}.${day}.${year}`
}

function formatParisTime(date: Date) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)
}

function getConditionLabel(condition: WeatherCondition | null) {
  switch (condition) {
    case 'clear':
      return m.weather_clear()
    case 'partly_cloudy':
      return m.weather_partly_cloudy()
    case 'cloudy':
      return m.weather_cloudy()
    case 'fog':
      return m.weather_fog()
    case 'drizzle':
      return m.weather_drizzle()
    case 'rain':
      return m.weather_rain()
    case 'snow':
      return m.weather_snow()
    case 'thunderstorm':
      return m.weather_thunderstorm()
    default:
      return m.weather_unavailable()
  }
}

export const Route = createFileRoute('/')({
  loader: () => getWeather(),
  component: Home,
})

function Home() {
  const weather = Route.useLoaderData()
  const locale = getLocale()
  const [stage, setStage] = useState<Stage>('intro')
  const [dateStr, setDateStr] = useState('--.--.--')
  const [time, setTime] = useState('--:--:--')
  const [elapsed, setElapsed] = useState(0)
  const [paused, setPaused] = useState(false)
  const [glitchSlot, setGlitchSlot] = useState<number | null>(null)

  const handleEnter = useCallback(() => {
    if (stage !== 'intro') return

    window.dispatchEvent(new Event('vhs:burst'))

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setStage('entered')
      return
    }

    setStage('entering')
    window.setTimeout(() => {
      setStage('entered')
    }, 220)
  }, [stage])

  // Allow Enter or Space to press Play on the intro screen
  useEffect(() => {
    if (stage !== 'intro') return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        handleEnter()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [stage, handleEnter])

  // Live Europe/Paris date & clock
  useEffect(() => {
    const update = () => {
      const now = new Date()
      setDateStr(formatParisDate(now, locale))
      setTime(formatParisTime(now))
    }
    update()
    const id = window.setInterval(update, 1000)
    return () => window.clearInterval(id)
  }, [locale])

  // Tape counter starts once entered and freezes while paused
  useEffect(() => {
    if (stage !== 'entered') return

    if (paused) {
      document.documentElement.dataset.vhs = 'paused'
      return
    }

    delete document.documentElement.dataset.vhs
    const id = window.setInterval(() => {
      setElapsed((s) => s + 1)
    }, 1000)

    return () => window.clearInterval(id)
  }, [stage, paused])

  useEffect(() => {
    return () => {
      delete document.documentElement.dataset.vhs
    }
  }, [])

  // Random occasional VHS glitch pop on one of the 4 corners or center artifact while playing
  useEffect(() => {
    if (stage !== 'entered' || paused) {
      setGlitchSlot(null)
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let scheduleId = 0
    let clearId = 0

    const scheduleNext = () => {
      const delay = 3500 + Math.random() * 7500
      scheduleId = window.setTimeout(() => {
        setGlitchSlot(Math.floor(Math.random() * 6))
        clearId = window.setTimeout(() => {
          setGlitchSlot(null)
          scheduleNext()
        }, 240)
      }, delay)
    }

    scheduleNext()

    return () => {
      window.clearTimeout(scheduleId)
      window.clearTimeout(clearId)
    }
  }, [stage, paused])

  const conditionLabel = getConditionLabel(weather?.condition ?? null)

  if (stage !== 'entered') {
    return (
      <main className="relative flex min-h-screen items-center justify-center p-6">
        <div
          className={
            stage === 'entering'
              ? 'vhs-intro-exit flex flex-col items-center'
              : 'flex flex-col items-center'
          }
        >
          <h1 className="text-boil select-none text-xl font-bold uppercase tracking-[0.24em] sm:text-2xl">
            KIRDES.ME
          </h1>

          <div className="relative mt-7 flex items-center justify-center">
            <button
              type="button"
              onClick={handleEnter}
              aria-label={m.intro_play_aria()}
              className="hover-vhs text-boil flex h-10 w-10 cursor-pointer items-center justify-center text-foreground/80 transition-colors hover:text-foreground focus-visible:outline-none"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 16 16"
                fill="currentColor"
                aria-hidden="true"
              >
                <polygon points="3,2 14,8 3,14" />
              </svg>
            </button>

            <div
              aria-hidden="true"
              className="text-boil pointer-events-none absolute top-4 left-full ml-1 flex items-end gap-1.5 select-none text-foreground/45"
            >
              <svg
                width="42"
                height="28"
                viewBox="0 0 42 28"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="shrink-0"
              >
                <path d="M 38 22 C 24 24, 12 18, 4 7" />
                <path d="M 3.5 13.5 L 4 6.5 L 10.5 9" />
              </svg>
              <span className="pb-0.5 whitespace-nowrap text-[11px] leading-none tracking-wider">
                {m.intro_enter()}
              </span>
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="relative flex min-h-screen flex-col justify-between p-6 sm:p-8">
      <GpuBackdrop />
      <MousePosition glitching={glitchSlot === 5} />

      {/* Top row: title + socials left, VCR play/pause + counter + artifact right */}
      <header className="vhs-cut-in relative z-10 flex items-start justify-between">
        <div className={glitchSlot === 0 ? 'vhs-glitch-pop' : undefined}>
          <div className="text-boil flex flex-col items-start gap-3 text-left">
            <h1 className="text-sm font-medium uppercase tracking-widest">
              KIRDES.ME
            </h1>
            <nav
              aria-label="Social"
              className="flex flex-col items-start gap-1 text-xs uppercase tracking-wider"
            >
              {SOCIAL_LINKS.map(({ href, label, newTab }) => (
                <a
                  key={href}
                  href={href}
                  target={newTab ? '_blank' : undefined}
                  rel={newTab ? 'noreferrer' : undefined}
                  className="group hover-vhs-plain text-foreground/55 transition-colors hover:text-foreground"
                >
                  <span className="vhs-strike">{label}</span>{' '}
                  <span
                    aria-hidden="true"
                    className="text-foreground/40 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
                  >
                    [
                    <span className="inline-block transition-transform duration-150 group-hover:translate-x-px group-hover:-translate-y-px motion-reduce:transition-none">
                      ↗
                    </span>
                    ]
                  </span>
                </a>
              ))}
            </nav>
          </div>
        </div>

        <div className="flex flex-col items-end gap-2">
          <div className={glitchSlot === 1 ? 'vhs-glitch-pop' : undefined}>
            <div className="text-boil flex flex-col items-end gap-1 text-right">
              <div className="flex items-center gap-2">
                <VhsReels />
                <button
                  type="button"
                  aria-pressed={paused}
                  onClick={() => setPaused((p) => !p)}
                  className="hover-vhs cursor-pointer text-xs uppercase tracking-widest text-foreground/75 transition-colors hover:text-foreground"
                >
                  {paused ? 'PAUSE ❚❚' : 'PLAY ▶'}{' '}
                  <span className="ml-1.5 text-foreground/45">SP</span>
                </button>
              </div>
              <div
                aria-hidden="true"
                className="flex select-none items-center gap-2 text-xs tabular-nums tracking-widest text-foreground/45"
              >
                <span className="flex items-center gap-1.5 text-foreground/65">
                  <span className="vhs-rec-pulse inline-block h-1.5 w-1.5 rounded-full bg-current" />
                  <span>REC</span>
                </span>
                <span>{formatTapeCounter(elapsed)}</span>
              </div>
              <ViewportStats />
            </div>
          </div>
          <WireframeArtifact externalGlitch={glitchSlot === 4} />
        </div>
      </header>

      {/* Bottom row: left controls, right live info */}
      <footer className="vhs-cut-in relative z-10 flex flex-col-reverse items-start justify-between gap-6 sm:flex-row sm:items-end">
        <div className={glitchSlot === 2 ? 'vhs-glitch-pop' : undefined}>
          <div className="text-boil flex flex-col items-start gap-1.5">
            <LocaleToggle />
            <ThemeToggle />
            <PaletteToggle />
          </div>
        </div>

        <CopyrightScramble />

        <div className={glitchSlot === 3 ? 'vhs-glitch-pop' : undefined}>
          <div className="text-boil flex flex-col items-start gap-1 text-xs uppercase tracking-wider sm:items-end sm:text-right">
            <span className="tabular-nums">
              {conditionLabel} ·{' '}
              {weather ? `${weather.temperature}°C` : '--°C'}
            </span>
            <span className="tabular-nums text-foreground/70">
              D{dateStr} / T{time}
            </span>
            <span className="tabular-nums text-foreground/45">
              {COORDINATES}
            </span>
            <ElasticBarcode />
          </div>
        </div>
      </footer>
    </main>
  )
}
