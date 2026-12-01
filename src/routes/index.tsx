import { useEffect, useState } from 'react'
import { useHotkey } from '@tanstack/react-hotkeys'
import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useStore } from '@tanstack/react-store'
import { AudioMeterButton } from '../components/AudioMeterButton'
import { CopyEmailButton } from '../components/CopyEmailButton'
import { DisabledMenuItem } from '../components/DisabledMenuItem'
import { GlitchGraffiti } from '../components/GlitchGraffiti'
import { GpuBackdrop } from '../components/GpuBackdrop'
import { LiveClock } from '../components/LiveClock'
import { LocaleToggle } from '../components/LocaleToggle'
import { MousePosition } from '../components/MousePosition'
import { MusicHudLine } from '../components/MusicHudLine'
import { PaletteToggle } from '../components/PaletteToggle'
import { PlayTransportButton } from '../components/PlayTransportButton'
import { RoleScramble } from '../components/RoleScramble'
import { SineWaveButton } from '../components/SineWaveButton'
import { TapeCounter } from '../components/TapeCounter'
import { ThemeToggle } from '../components/ThemeToggle'
import { ViewportStats } from '../components/ViewportStats'
import { WidgetDock } from '../components/WidgetDock'
import { WireframeArtifact } from '../components/WireframeArtifact'
import { ZoomControl } from '../components/ZoomControl'
import {
  cleanupDesktopDom,
  closeFocusedWidget,
  desktopStore,
  initDesktopDom,
  toggleMousePos,
  toggleWidget,
} from '../lib/desktop-store'
import {
  getWeather,
  type WeatherCondition,
  type WeatherData,
} from '../lib/weather'
import { getVisitCount } from '../lib/visits'
import { m } from '../paraglide/messages.js'

const SOCIAL_LINKS = [
  { href: '/github', label: 'GITHUB' },
  { href: '/x', label: 'X' },
  { href: '/linkedin', label: 'LINKEDIN' },
] as const

const COORDINATES = '48.0199° N, 3.5130° E'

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

function BioMenuButton() {
  const open = useStore(desktopStore, (s) => s.widgets.bio)
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={() => toggleWidget('bio')}
      className={
        open
          ? 'group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer uppercase text-foreground'
          : 'group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer uppercase text-foreground/55 transition-colors hover:text-foreground'
      }
    >
      <span className="vhs-strike">BIO</span>
      {open && (
        <span aria-hidden="true" className="ml-1.5 text-foreground/50">
          [*]
        </span>
      )}
    </button>
  )
}

function StatusMenuButton() {
  const open = useStore(desktopStore, (s) => s.widgets.status)
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={() => toggleWidget('status')}
      className={
        open
          ? 'group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer uppercase text-foreground'
          : 'group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer uppercase text-foreground/55 transition-colors hover:text-foreground'
      }
    >
      <span className="vhs-strike">STATUS</span>
      {open && (
        <span aria-hidden="true" className="ml-1.5 text-foreground/50">
          [*]
        </span>
      )}
    </button>
  )
}

function ComingSoonMenuButton({
  id,
  label,
}: {
  id: 'lab' | 'work'
  label: string
}) {
  const open = useStore(desktopStore, (s) => s.widgets[id])
  return (
    <DisabledMenuItem
      label={label}
      open={open}
      onClick={() => toggleWidget(id)}
    />
  )
}

function CursorToggleButton() {
  const showMousePos = useStore(desktopStore, (s) => s.showMousePos)
  return (
    <button
      type="button"
      aria-pressed={showMousePos}
      onClick={toggleMousePos}
      className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch hidden cursor-pointer select-none items-center gap-1.5 text-[11px] uppercase tabular-nums tracking-wider text-foreground/45 transition-colors hover:text-foreground [@media(hover:hover)_and_(pointer:fine)]:flex"
    >
      <span className="text-foreground/35">CURSOR</span>
      <span
        className={showMousePos ? 'text-foreground/65' : 'text-foreground/30'}
      >
        {showMousePos ? 'ON' : 'OFF'}
      </span>
    </button>
  )
}

function WeatherToggleButton({ weather }: { weather: WeatherData | null }) {
  const open = useStore(desktopStore, (s) => s.widgets.wx)
  const conditionLabel = getConditionLabel(weather?.condition ?? null)
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={() => toggleWidget('wx')}
      className={
        open
          ? 'group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer tabular-nums uppercase text-foreground'
          : 'group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer tabular-nums uppercase text-foreground/85 transition-colors hover:text-foreground'
      }
    >
      {open && (
        <span aria-hidden="true" className="mr-1.5 text-foreground/50">
          [*]
        </span>
      )}
      <span>
        {conditionLabel} · {weather ? `${weather.temperature}°C` : '--°C'}
      </span>
    </button>
  )
}

const getServerYear = createServerFn({ method: 'GET' }).handler(() =>
  new Date().getFullYear(),
)

export const Route = createFileRoute('/')({
  loader: async () => {
    const [weather, year, visits] = await Promise.all([
      getWeather(),
      getServerYear(),
      getVisitCount(),
    ])
    return { weather, year, visits }
  },
  component: Home,
})

function Home() {
  const { weather, year, visits } = Route.useLoaderData()
  const paused = useStore(desktopStore, (s) => s.paused)
  const hasOpenWidget = useStore(desktopStore, (s) =>
    Object.values(s.widgets).some(Boolean),
  )
  const [glitchSlot, setGlitchSlot] = useState<number | null>(null)

  useHotkey('S', () => toggleWidget('osc'))
  useHotkey('Escape', closeFocusedWidget, { enabled: hasOpenWidget })

  useEffect(() => {
    initDesktopDom()
    return cleanupDesktopDom
  }, [])

  // Random occasional VHS glitch pop on one of the 4 corners, wireframe artifact, or cursor HUD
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

  return (
    <main className="relative flex min-h-dvh flex-col justify-between p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-8">
      <GpuBackdrop />
      <GlitchGraffiti />
      <MousePosition glitching={glitchSlot === 5} />
      <WidgetDock weather={weather} />

      {/* Top row: title + socials left, status counter + viewport stats + artifact right */}
      <header className="animate-vhs-cut-in relative z-10 flex items-start justify-between gap-3">
        <div
          className={[
            'min-w-0',
            glitchSlot === 0 ? 'animate-vhs-glitch' : '',
          ].join(' ')}
        >
          <div className="animate-boil flex flex-col items-start gap-2 text-left sm:gap-3">
            <div className="flex flex-col items-start gap-0.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-2">
              <h1 className="text-sm font-medium uppercase tracking-widest">
                KIRDES.ME
              </h1>
              <RoleScramble />
            </div>
            <nav
              aria-label="Social"
              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] uppercase tracking-wider sm:flex-col sm:items-start sm:gap-1 sm:text-xs"
            >
              {SOCIAL_LINKS.map(({ href, label }) => (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-foreground/55 transition-colors hover:text-foreground"
                >
                  <span className="vhs-strike">{label}</span>
                  <span
                    aria-hidden="true"
                    className="hidden text-foreground/40 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none sm:ml-1 sm:inline"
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
              className="mt-1 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] uppercase tracking-wider sm:mt-3 sm:flex-col sm:items-start sm:gap-1 sm:text-xs"
            >
              <BioMenuButton />
              <StatusMenuButton />
              <ComingSoonMenuButton id="lab" label="LAB" />
              <ComingSoonMenuButton id="work" label="WORK" />
            </nav>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          <div className={glitchSlot === 1 ? 'animate-vhs-glitch' : undefined}>
            <div className="animate-boil flex flex-col items-end gap-1 text-right">
              <div className="flex items-center gap-2 sm:gap-2.5">
                <PlayTransportButton />
                <SineWaveButton />
              </div>
              <TapeCounter />
              <div className="hidden sm:block">
                <ViewportStats />
              </div>
              <AudioMeterButton />
              <ZoomControl />
              <CursorToggleButton />
            </div>
          </div>
          <div className="hidden sm:block">
            <WireframeArtifact externalGlitch={glitchSlot === 4} />
          </div>
        </div>
      </header>

      {/* Bottom row: left music & preferences, right live info */}
      <footer className="animate-vhs-cut-in relative z-10 flex items-end justify-between gap-3 sm:gap-6">
        <div
          className={[
            'min-w-0',
            glitchSlot === 2 ? 'animate-vhs-glitch' : '',
          ].join(' ')}
        >
          <div className="animate-boil flex flex-col items-start gap-1 sm:gap-1.5">
            <MusicHudLine />
            <div className="mt-1 flex flex-col items-start gap-1 sm:mt-1.5 sm:gap-1.5">
              <LocaleToggle />
              <ThemeToggle />
              <PaletteToggle />
            </div>
          </div>
        </div>

        <div
          className={[
            'shrink-0',
            glitchSlot === 3 ? 'animate-vhs-glitch' : '',
          ].join(' ')}
        >
          <div className="animate-boil flex flex-col items-end gap-0.5 text-right text-[10px] uppercase tracking-wider sm:gap-1 sm:text-xs">
            <div className="text-[11px] sm:text-xs">
              <WeatherToggleButton weather={weather} />
            </div>
            <LiveClock />
            <span className="whitespace-nowrap tabular-nums text-foreground/45">
              {COORDINATES}
            </span>
            <span
              aria-label={`Total visits: ${visits}`}
              className="whitespace-nowrap tabular-nums text-foreground/45"
            >
              <span className="mr-1.5 text-foreground/30">VISITS</span>
              {String(visits).padStart(5, '0')}
            </span>
            <span className="whitespace-nowrap tabular-nums text-foreground/45">
              © {year} CEDRIC GOURVILLE
            </span>
          </div>
        </div>
      </footer>
    </main>
  )
}
