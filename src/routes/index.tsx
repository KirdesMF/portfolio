import { useEffect, useRef, useState } from 'react'
import { useHotkey } from '@tanstack/react-hotkeys'
import { createFileRoute } from '@tanstack/react-router'
import { AboutWidget } from '../components/AboutWidget'
import { ComingSoonWidget } from '../components/ComingSoonWidget'
import { CopyrightScramble } from '../components/CopyrightScramble'
import { CopyEmailButton } from '../components/CopyEmailButton'
import { DisabledMenuItem } from '../components/DisabledMenuItem'
import { GlitchGraffiti } from '../components/GlitchGraffiti'
import { GpuBackdrop } from '../components/GpuBackdrop'
import { LocaleToggle } from '../components/LocaleToggle'
import { MousePosition } from '../components/MousePosition'
import {
  OscilloscopeWidget,
  type PlaybackSpeed,
} from '../components/OscilloscopeWidget'
import { PaletteToggle } from '../components/PaletteToggle'
import { RoleScramble } from '../components/RoleScramble'
import { SineWaveButton } from '../components/SineWaveButton'
import { ThemeToggle } from '../components/ThemeToggle'
import { ViewportStats } from '../components/ViewportStats'
import { WeatherWidget } from '../components/WeatherWidget'
import { WireframeArtifact } from '../components/WireframeArtifact'
import { ZoomControl } from '../components/ZoomControl'
import { vhsAudio, type VhsAudioMode } from '../lib/vhs-audio'
import { clearVhsSignal } from '../lib/vhs-signal'
import { getWeather, type WeatherCondition } from '../lib/weather'
import { m } from '../paraglide/messages.js'
import { getLocale } from '../paraglide/runtime.js'

const SOCIAL_LINKS = [
  { href: '/github', label: 'GITHUB' },
  { href: '/x', label: 'X' },
  { href: '/linkedin', label: 'LINKEDIN' },
] as const

const COORDINATES = '48.0199° N, 3.5130° E'
const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'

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
  const [dateStr, setDateStr] = useState('--.--.--')
  const [time, setTime] = useState('--:--:--')
  const [elapsed, setElapsed] = useState(0)
  const [paused, setPaused] = useState(false)
  const [speed, setSpeed] = useState<PlaybackSpeed>(1)
  const [glitchSlot, setGlitchSlot] = useState<number | null>(null)
  const [scopeOpen, setScopeOpen] = useState(false)
  const [bioOpen, setBioOpen] = useState(true)
  const [weatherOpen, setWeatherOpen] = useState(false)
  const [labOpen, setLabOpen] = useState(false)
  const [workOpen, setWorkOpen] = useState(false)
  const [showMousePos, setShowMousePos] = useState(true)
  const [audioMode, setAudioMode] = useState<VhsAudioMode>('off')
  const [focusedWidget, setFocusedWidget] = useState<
    'bio' | 'osc' | 'wx' | 'lab' | 'work'
  >('bio')

  const toggleScope = () => {
    setScopeOpen((prev) => {
      vhsAudio.playWidget(!prev)
      if (!prev) setFocusedWidget('osc')
      return !prev
    })
  }

  const toggleBio = () => {
    setBioOpen((prev) => {
      vhsAudio.playWidget(!prev)
      if (!prev) setFocusedWidget('bio')
      return !prev
    })
  }

  const toggleWeather = () => {
    setWeatherOpen((prev) => {
      vhsAudio.playWidget(!prev)
      if (!prev) setFocusedWidget('wx')
      return !prev
    })
  }

  const toggleLab = () => {
    setLabOpen((prev) => {
      vhsAudio.playWidget(!prev)
      if (!prev) setFocusedWidget('lab')
      return !prev
    })
  }

  const toggleWork = () => {
    setWorkOpen((prev) => {
      vhsAudio.playWidget(!prev)
      if (!prev) setFocusedWidget('work')
      return !prev
    })
  }

  const cycleAudioMode = () => {
    setAudioMode((prev) => {
      const next: VhsAudioMode =
        prev === 'off' ? 'sfx' : prev === 'sfx' ? 'all' : 'off'
      vhsAudio.setMode(next)
      return next
    })
  }

  useHotkey('S', toggleScope)
  useHotkey(
    'Escape',
    () => {
      const openOrder: Array<{
        key: 'bio' | 'osc' | 'wx' | 'lab' | 'work'
        isOpen: boolean
        close: () => void
      }> = [
        { key: 'bio', isOpen: bioOpen, close: () => setBioOpen(false) },
        { key: 'osc', isOpen: scopeOpen, close: () => setScopeOpen(false) },
        { key: 'wx', isOpen: weatherOpen, close: () => setWeatherOpen(false) },
        { key: 'lab', isOpen: labOpen, close: () => setLabOpen(false) },
        { key: 'work', isOpen: workOpen, close: () => setWorkOpen(false) },
      ]
      const target =
        openOrder.find((w) => w.key === focusedWidget && w.isOpen) ??
        openOrder.find((w) => w.isOpen)
      if (!target) return
      vhsAudio.playWidget(false)
      target.close()
      const next = openOrder.find((w) => w.key !== target.key && w.isOpen)
      if (next) setFocusedWidget(next.key)
    },
    { enabled: scopeOpen || bioOpen || weatherOpen || labOpen || workOpen },
  )

  const targetPlayWord = paused ? 'PAUSE' : speed > 1 ? 'FF' : 'PLAY'
  const [playWord, setPlayWord] = useState(targetPlayWord)
  const playWordRef = useRef(targetPlayWord)

  useEffect(() => {
    if (playWordRef.current === targetPlayWord) return

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      playWordRef.current = targetPlayWord
      setPlayWord(targetPlayWord)
      return
    }

    const startLen = playWordRef.current.length
    const endLen = targetPlayWord.length
    const totalTicks = Math.max(startLen, endLen) + 5
    let tick = 0

    const id = window.setInterval(() => {
      tick += 1
      const progress = Math.min(1, tick / totalTicks)
      const resolvedCount = Math.floor(progress * endLen)
      const currentLen = Math.round(startLen + (endLen - startLen) * progress)

      let next = ''
      for (let i = 0; i < currentLen; i++) {
        if (i < resolvedCount && i < endLen) {
          next += targetPlayWord[i]
        } else {
          next +=
            SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
        }
      }

      playWordRef.current = next
      setPlayWord(next)

      if (tick >= totalTicks) {
        window.clearInterval(id)
        playWordRef.current = targetPlayWord
        setPlayWord(targetPlayWord)
      }
    }, 28)

    return () => window.clearInterval(id)
  }, [targetPlayWord])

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

  // Sync playback speed to DOM & audio engine
  useEffect(() => {
    document.documentElement.dataset.vhsSpeed = String(speed)
    document.documentElement.style.setProperty('--vhs-speed', String(speed))
    vhsAudio.setSpeed(speed)
  }, [speed])

  // Sync oscilloscope open state to live OSC synth
  useEffect(() => {
    vhsAudio.setScopeOpen(scopeOpen)
  }, [scopeOpen])

  // Tape counter runs while playing and freezes while paused
  useEffect(() => {
    vhsAudio.setPaused(paused)
    if (paused) {
      document.documentElement.dataset.vhs = 'paused'
      return
    }

    delete document.documentElement.dataset.vhs
    const id = window.setInterval(() => {
      setElapsed((s) => s + 1)
    }, 1000 / speed)

    return () => window.clearInterval(id)
  }, [paused, speed])

  useEffect(() => {
    return () => {
      delete document.documentElement.dataset.vhs
      delete document.documentElement.dataset.vhsSpeed
      document.documentElement.style.removeProperty('--vhs-speed')
      clearVhsSignal()
    }
  }, [])

  // Random occasional VHS glitch pop on one of the 4 corners or center artifact while playing
  useEffect(() => {
    if (paused) {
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
  }, [paused])

  const conditionLabel = getConditionLabel(weather?.condition ?? null)

  return (
    <main className="relative flex min-h-screen flex-col justify-between p-6 sm:p-8">
      <GpuBackdrop />
      <GlitchGraffiti />
      {showMousePos && <MousePosition glitching={glitchSlot === 5} />}
      <OscilloscopeWidget
        open={scopeOpen}
        focused={focusedWidget === 'osc'}
        speed={speed}
        onFocus={() => setFocusedWidget('osc')}
        onSpeedChange={setSpeed}
        onClose={() => {
          vhsAudio.playWidget(false)
          setScopeOpen(false)
        }}
      />
      <AboutWidget
        open={bioOpen}
        focused={focusedWidget === 'bio'}
        onFocus={() => setFocusedWidget('bio')}
        onClose={() => {
          vhsAudio.playWidget(false)
          setBioOpen(false)
        }}
      />
      <WeatherWidget
        open={weatherOpen}
        focused={focusedWidget === 'wx'}
        weather={weather}
        onFocus={() => setFocusedWidget('wx')}
        onClose={() => {
          vhsAudio.playWidget(false)
          setWeatherOpen(false)
        }}
      />
      <ComingSoonWidget
        title="LAB"
        open={labOpen}
        focused={focusedWidget === 'lab'}
        speed={speed}
        onFocus={() => setFocusedWidget('lab')}
        onClose={() => {
          vhsAudio.playWidget(false)
          setLabOpen(false)
        }}
      />
      <ComingSoonWidget
        title="WORK"
        open={workOpen}
        focused={focusedWidget === 'work'}
        speed={speed}
        onFocus={() => setFocusedWidget('work')}
        onClose={() => {
          vhsAudio.playWidget(false)
          setWorkOpen(false)
        }}
      />

      {/* Top row: title + socials left, VCR play/pause + counter + artifact right */}
      <header className="animate-vhs-cut-in relative z-10 flex items-start justify-between">
        <div className={glitchSlot === 0 ? 'animate-vhs-glitch' : undefined}>
          <div className="animate-boil flex flex-col items-start gap-3 text-left">
            <div className="flex flex-wrap items-baseline gap-2">
              <h1 className="text-sm font-medium uppercase tracking-widest">
                KIRDES.ME
              </h1>
              <RoleScramble />
            </div>
            <nav
              aria-label="Social"
              className="flex flex-col items-start gap-1 text-xs uppercase tracking-wider"
            >
              {SOCIAL_LINKS.map(({ href, label }) => (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-foreground/55 transition-colors hover:text-foreground"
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
              <CopyEmailButton />
            </nav>

            <nav
              aria-label="Menu"
              className="mt-3 flex flex-col items-start gap-1 text-xs uppercase tracking-wider"
            >
              <button
                type="button"
                aria-expanded={bioOpen}
                onClick={toggleBio}
                className={
                  bioOpen
                    ? 'group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer uppercase text-foreground'
                    : 'group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer uppercase text-foreground/55 transition-colors hover:text-foreground'
                }
              >
                <span className="vhs-strike">BIO</span>
                {bioOpen && (
                  <span aria-hidden="true" className="ml-1.5 text-foreground/50">
                    [*]
                  </span>
                )}
              </button>
              <DisabledMenuItem
                label="LAB"
                open={labOpen}
                onClick={toggleLab}
              />
              <DisabledMenuItem
                label="WORK"
                open={workOpen}
                onClick={toggleWork}
              />
            </nav>
          </div>
        </div>

        <div className="flex flex-col items-end gap-2">
          <div className={glitchSlot === 1 ? 'animate-vhs-glitch' : undefined}>
            <div className="animate-boil flex flex-col items-end gap-1 text-right">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  aria-pressed={paused}
                  onClick={() => setPaused((p) => !p)}
                  className="hover-vhs cursor-pointer text-xs uppercase tabular-nums tracking-widest text-foreground/75 transition-colors hover:text-foreground"
                >
                  {playWord} {paused ? '❚❚' : speed > 1 ? '▶▶' : '▶'}{' '}
                  <span className="ml-1.5 text-foreground/45">
                    {speed === 1 ? 'SP' : `x${speed}`}
                  </span>
                </button>
                <SineWaveButton open={scopeOpen} onToggle={toggleScope} />
              </div>
              <div
                aria-hidden="true"
                className="flex select-none items-center gap-2 text-xs tabular-nums tracking-widest text-foreground/45"
              >
                <span className="flex items-center gap-1.5 text-foreground/65">
                  <span className="animate-vhs-rec inline-block h-1.5 w-1.5 rounded-full bg-current" />
                  <span>REC</span>
                </span>
                <span>{formatTapeCounter(elapsed)}</span>
              </div>
              <ViewportStats />
              <ZoomControl />
              <button
                type="button"
                aria-pressed={showMousePos}
                onClick={() => {
                  vhsAudio.playClick()
                  setShowMousePos((v) => !v)
                }}
                className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch flex cursor-pointer select-none items-center gap-1.5 text-[11px] uppercase tabular-nums tracking-wider text-foreground/45 transition-colors hover:text-foreground"
              >
                <span className="text-foreground/35">CURSOR</span>
                <span
                  className={
                    showMousePos ? 'text-foreground/65' : 'text-foreground/30'
                  }
                >
                  {showMousePos ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Audio mode: ${audioMode}`}
                onClick={cycleAudioMode}
                className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch flex cursor-pointer select-none items-center gap-1.5 text-[11px] uppercase tabular-nums tracking-wider text-foreground/45 transition-colors hover:text-foreground"
              >
                <span className="text-foreground/35">AUDIO</span>
                <span
                  className={
                    audioMode === 'off'
                      ? 'text-foreground/30'
                      : audioMode === 'sfx'
                        ? 'text-foreground/55'
                        : 'text-foreground/75'
                  }
                >
                  {audioMode}
                </span>
              </button>
            </div>
          </div>
          <WireframeArtifact externalGlitch={glitchSlot === 4} speed={speed} />
        </div>
      </header>

      {/* Bottom row: left controls, right live info */}
      <footer className="animate-vhs-cut-in relative z-10 flex flex-col-reverse items-start justify-between gap-6 sm:flex-row sm:items-end">
        <div className={glitchSlot === 2 ? 'animate-vhs-glitch' : undefined}>
          <div className="animate-boil flex flex-col items-start gap-1.5">
            <LocaleToggle />
            <ThemeToggle />
            <PaletteToggle />
          </div>
        </div>

        <div className={glitchSlot === 3 ? 'animate-vhs-glitch' : undefined}>
          <div className="animate-boil flex flex-col items-start gap-1 text-xs uppercase tracking-wider sm:items-end sm:text-right">
            <button
              type="button"
              aria-expanded={weatherOpen}
              onClick={toggleWeather}
              className={
                weatherOpen
                  ? 'group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer tabular-nums uppercase text-foreground'
                  : 'group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer tabular-nums uppercase text-foreground/85 transition-colors hover:text-foreground'
              }
            >
              {weatherOpen && (
                <span aria-hidden="true" className="mr-1.5 text-foreground/50">
                  [*]
                </span>
              )}
              <span className="vhs-strike">
                {conditionLabel} ·{' '}
                {weather ? `${weather.temperature}°C` : '--°C'}
              </span>
            </button>
            <span className="tabular-nums text-foreground/70">
              D{dateStr} / T{time}
            </span>
            <span className="tabular-nums text-foreground/45">
              {COORDINATES}
            </span>
            <CopyrightScramble />
          </div>
        </div>
      </footer>
    </main>
  )
}
