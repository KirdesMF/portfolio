import { useHotkey } from '@tanstack/react-hotkeys'
import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useStore } from '@tanstack/react-store'
import { useEffect, useState } from 'react'
import { AmbientQuotes } from '../components/AmbientQuotes'
import { AudioMeterButton } from '../components/AudioMeterButton'
import { BioScramble } from '../components/BioScramble'
import { CopyEmailButton } from '../components/CopyEmailButton'
import { DisabledMenuItem } from '../components/DisabledMenuItem'
import { GlitchGraffiti } from '../components/GlitchGraffiti'
import { GpuBackdrop } from '../components/GpuBackdrop'
import { HeadSprite } from '../components/HeadSprite'
import { LiveClock } from '../components/LiveClock'
import { LocaleToggle } from '../components/LocaleToggle'
import { MagnetChargeHint } from '../components/MagnetChargeHint'
import { MousePosition } from '../components/MousePosition'
import { PaletteToggle } from '../components/PaletteToggle'
import { PlayTransportButton } from '../components/PlayTransportButton'
import { RasterToggle } from '../components/RasterToggle'
import { RoleScramble } from '../components/RoleScramble'
import { SineWaveButton } from '../components/SineWaveButton'
import { StatusScramble } from '../components/StatusScramble'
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
import { gpuTextStore } from '../lib/gpu-text-layer'
import { getVisitCount } from '../lib/visits'
import { getWeather } from '../lib/weather'
import { m } from '../paraglide/messages.js'
import type { WeatherCondition } from '../lib/weather'

const SOCIAL_LINKS = [
  { href: '/github', label: 'GITHUB' },
  { href: '/x', label: 'X.COM' },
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

function CursorToggleButton() {
  const showMousePos = useStore(desktopStore, (s) => s.showMousePos)
  return (
    <button
      type="button"
      aria-pressed={showMousePos}
      onClick={toggleMousePos}
      className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch hidden cursor-pointer select-none items-center gap-1.5 text-2xs uppercase tabular-nums tracking-wider text-foreground/45 transition-colors hover:text-foreground pointer-fine:flex"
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
  const gpuTextActive = useStore(gpuTextStore, (s) => s.active)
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
      <WidgetDock />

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
              <h1 className="text-2xs font-medium uppercase tracking-widest">
                KIRDES.ME
              </h1>
              <RoleScramble />
            </div>
            <nav
              aria-label="Social"
              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs uppercase tracking-wider sm:flex-col sm:items-start sm:gap-1"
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
              className="mt-1 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-2xs uppercase tracking-wider sm:mt-3 sm:flex-col sm:items-start sm:gap-1"
            >
              <DisabledMenuItem label="ABOUT" />
              <DisabledMenuItem label="WORKS" />
              <DisabledMenuItem label="LAB" />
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

      {/* Center stage: pure CSS Grid anchored around the 3D object's center footprint */}
      <div className="pointer-events-none relative z-10 flex w-full flex-1 flex-col items-center justify-center sm:grid sm:grid-cols-[1fr_min(20vmin,9.5rem)_1fr] sm:items-center">
        <AmbientQuotes />

        {/* Static bio intro: left of the 3D object on desktop, cleanly below on mobile */}
        <div
          className={[
            'order-2 mt-4 max-w-72 text-center sm:order-1 sm:col-start-1 sm:mt-0 sm:max-w-72 sm:justify-self-end sm:pr-4 sm:text-right',
            gpuTextActive ? 'opacity-0' : '',
          ].join(' ')}
        >
          <BioScramble />
        </div>

        {/* Center 3D object footprint spacer on mobile */}
        <div
          aria-hidden="true"
          className="order-1 h-[min(22vmin,9.5rem)] w-[min(22vmin,9.5rem)] shrink-0 sm:hidden"
        />

        {/* Periodic scrambled status: top-right shoulder of the 3D object */}
        <div className="order-0 mb-2 flex items-start sm:order-2 sm:col-start-3 sm:mb-0 sm:h-[min(20vmin,9.5rem)] sm:justify-self-start sm:pl-4">
          <StatusScramble />
        </div>
      </div>

      {/* Right-edge vertical copyright */}
      <aside className="animate-vhs-cut-in pointer-events-none fixed top-1/2 right-2 z-10 -translate-y-1/2 sm:right-3">
        <span className="animate-boil vertical-rl block rotate-180 whitespace-nowrap text-3xs uppercase tabular-nums tracking-widest text-foreground/40">
          © {year} CEDRIC GOURVILLE
        </span>
      </aside>

      {/* Bottom row: left music & preferences, right live info */}
      <footer className="animate-vhs-cut-in relative z-10 flex items-end justify-between gap-3 sm:gap-6">
        <div
          className={[
            'min-w-0',
            glitchSlot === 2 ? 'animate-vhs-glitch' : '',
          ].join(' ')}
        >
          <div className="animate-boil flex flex-col items-start gap-0.5 sm:gap-1">
            <MagnetChargeHint />
            <div className="mt-0.5 flex flex-col items-start gap-0.5 sm:mt-1 sm:gap-1">
              <LocaleToggle />
              <ThemeToggle />
              <PaletteToggle />
              <RasterToggle />
            </div>
          </div>
        </div>

        <div
          className={[
            'flex shrink-0 flex-col items-end gap-1.5 sm:gap-2',
            glitchSlot === 3 ? 'animate-vhs-glitch' : '',
          ].join(' ')}
        >
          <HeadSprite size={46} className="shrink-0 opacity-75" />
          <div className="animate-boil flex flex-col items-end gap-0.5 text-right text-2xs uppercase tracking-wider sm:gap-1">
            <span className="whitespace-nowrap tabular-nums text-foreground/85">
              {getConditionLabel(weather?.condition ?? null)} ·{' '}
              {weather ? `${weather.temperature}°C` : '--°C'}
            </span>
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
            <a
              href="/llms.txt"
              className="group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch whitespace-nowrap text-foreground/45 transition-colors hover:text-foreground"
            >
              <span className="vhs-strike">LLMS.TXT</span>
            </a>
          </div>
        </div>
      </footer>
    </main>
  )
}
