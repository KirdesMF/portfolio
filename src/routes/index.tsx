import { useHotkey } from '@tanstack/react-hotkeys'
import { Link, createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useStore } from '@tanstack/react-store'
import { useEffect, useState } from 'react'
import { AmbientQuotes } from '../components/AmbientQuotes'
import { AudioMeterButton } from '../components/AudioMeterButton'
import { BioScramble } from '../components/BioScramble'
import { CopyEmailButton } from '../components/CopyEmailButton'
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
import { RedactedScramble } from '../components/RedactedScramble'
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
const BIRTH_YEAR = 1985
const BIRTH_MONTH = 10
const BIRTH_DAY = 8
const ROLE_MARQUEE_TEXT =
  'SOFTWARE ENGINEER · DESIGN ENGINEER · FULLSTACK ENGINEER · CREATIVE DEVELOPER · '
const CHEVRON_SLOTS = Array.from({ length: 18 }, (_, i) => i - 1)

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

const getServerDateInfo = createServerFn({ method: 'GET' }).handler(() => {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth() + 1
  const day = now.getDate()
  let age = year - BIRTH_YEAR
  if (month < BIRTH_MONTH || (month === BIRTH_MONTH && day < BIRTH_DAY)) {
    age -= 1
  }
  return { year, age }
})

export const Route = createFileRoute('/')({
  loader: async () => {
    const [weather, dateInfo, visits] = await Promise.all([
      getWeather(),
      getServerDateInfo(),
      getVisitCount(),
    ])
    return { weather, year: dateInfo.year, age: dateInfo.age, visits }
  },
  component: Home,
})

function Home() {
  const { weather, year, age, visits } = Route.useLoaderData()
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
    <main className="relative flex min-h-dvh flex-col justify-between p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-8">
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
          <div className="flex flex-col items-start gap-1.5 text-left sm:gap-3">
            <h1 className="text-hud font-medium uppercase tracking-widest sm:text-xs">
              <Link
                to="/"
                className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch inline-flex items-center gap-2 transition-opacity hover:opacity-80"
              >
                <span className="animate-boil">KIRDES.ME</span>
                <span
                  aria-hidden="true"
                  className="inline-flex h-2 w-10 shrink-0 overflow-hidden text-accent/85 [mask-image:linear-gradient(90deg,transparent,black_14%,black_86%,transparent)] sm:h-2.5 sm:w-12"
                >
                  <svg
                    viewBox="0 0 80 10"
                    className="animate-vhs-chevrons h-full w-[200%] shrink-0 will-change-transform"
                    preserveAspectRatio="none"
                    fill="currentColor"
                  >
                    {CHEVRON_SLOTS.map((i) => {
                      const x = i * 5
                      return (
                        <polygon
                          key={i}
                          points={`${x},1 ${x + 3.2},1 ${x + 6.4},5 ${x + 3.2},9 ${x},9 ${x + 3.2},5`}
                        />
                      )
                    })}
                  </svg>
                </span>
              </Link>
            </h1>
            <nav
              aria-label="Social"
              className="animate-boil flex flex-col items-start gap-0.5 text-3xs uppercase tracking-wider sm:gap-1 sm:text-2xs"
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

            <dl className="mt-0.5 flex flex-col items-start gap-0.5 text-3xs uppercase tracking-wider sm:mt-3 sm:gap-1 sm:text-2xs">
              <div className="animate-boil flex flex-wrap items-baseline gap-x-1">
                <dt className="text-foreground/35">NAME:</dt>
                <dd className="text-foreground/60">CEDRIC GOURVILLE</dd>
              </div>
              <div className="flex items-baseline gap-x-1">
                <dt className="animate-boil shrink-0 text-foreground/35">
                  ROLE:
                </dt>
                <dd
                  aria-label="Software Engineer, Design Engineer, Fullstack Engineer, Creative Developer"
                  className="w-36 overflow-hidden whitespace-nowrap text-foreground/60 [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)] sm:w-44"
                >
                  <span
                    aria-hidden="true"
                    style={{
                      animationDuration: 'calc(18s / var(--vhs-speed, 1))',
                    }}
                    className="animate-vhs-marquee inline-flex w-max will-change-transform"
                  >
                    <span className="pr-1">{ROLE_MARQUEE_TEXT}</span>
                    <span className="pr-1">{ROLE_MARQUEE_TEXT}</span>
                  </span>
                </dd>
              </div>
              <div className="animate-boil flex flex-col items-start gap-0.5 sm:gap-1">
                <div className="flex flex-wrap items-baseline gap-x-1">
                  <dt className="text-foreground/35">AGE:</dt>
                  <dd className="tabular-nums text-foreground/60">{age}</dd>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-1">
                  <dt className="text-foreground/35">LOCATION:</dt>
                  <dd className="text-foreground/60">FRANCE</dd>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-1">
                  <dt className="text-foreground/35">PREVIOUS:</dt>
                  <dd className="text-foreground/60">
                    FRONTEND AT{' '}
                    <a
                      href="https://www.assessfirst.com"
                      target="_blank"
                      rel="noreferrer"
                      className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch transition-colors hover:text-foreground"
                    >
                      <span className="vhs-strike">ASSESSFIRST</span>
                    </a>
                  </dd>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-1">
                  <dt className="text-foreground/35">EXPLORING:</dt>
                  <dd className="text-foreground/60">
                    <a
                      href="https://rive.app"
                      target="_blank"
                      rel="noreferrer"
                      className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch transition-colors hover:text-foreground"
                    >
                      <span className="vhs-strike">RIVE</span>
                    </a>{' '}
                    / GAMING
                  </dd>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-1">
                  <dt className="text-foreground/35">BUILDING:</dt>
                  <dd>
                    <RedactedScramble />
                  </dd>
                </div>
              </div>
            </dl>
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
              <div className="hidden sm:block">
                <ZoomControl />
              </div>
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
            'order-2 mt-3 max-w-60 text-center sm:order-1 sm:col-start-1 sm:mt-0 sm:max-w-72 sm:justify-self-end sm:pr-4 sm:text-right',
            gpuTextActive ? 'opacity-0' : '',
          ].join(' ')}
        >
          <BioScramble />
        </div>

        {/* Center 3D object footprint spacer on mobile */}
        <div
          aria-hidden="true"
          className="order-1 h-[min(28vmin,8.5rem)] w-[min(28vmin,8.5rem)] shrink-0 sm:hidden"
        />

        {/* Periodic scrambled status: top-right shoulder of the 3D object */}
        <div className="order-0 mb-3 flex items-start sm:order-2 sm:col-start-3 sm:mb-0 sm:h-[min(20vmin,9.5rem)] sm:justify-self-start sm:pl-4">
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
          <div className="flex flex-col items-start gap-0.5 sm:gap-1">
            <div className="animate-boil flex flex-col items-start gap-0.5 sm:gap-1">
              <MagnetChargeHint />
              <div className="mt-0.5 flex flex-col items-start gap-0.5 sm:mt-1 sm:gap-1">
                <LocaleToggle />
                <ThemeToggle />
                <PaletteToggle />
                <RasterToggle />
              </div>
            </div>
            <span
              aria-hidden="true"
              className="mt-1 inline-flex h-2 w-16 shrink-0 overflow-hidden text-foreground/35 [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)] sm:mt-1.5 sm:h-2.5 sm:w-20"
            >
              <svg
                viewBox="0 0 80 10"
                className="animate-vhs-chevrons h-full w-[200%] shrink-0 will-change-transform"
                preserveAspectRatio="none"
                fill="currentColor"
              >
                {CHEVRON_SLOTS.map((i) => {
                  const x = i * 5
                  return (
                    <polygon
                      key={i}
                      points={`${x + 2.6},1 ${x + 5.6},1 ${x + 3},9 ${x},9`}
                    />
                  )
                })}
              </svg>
            </span>
          </div>
        </div>

        <div
          className={[
            'flex shrink-0 flex-col items-end gap-1.5 sm:gap-2',
            glitchSlot === 3 ? 'animate-vhs-glitch' : '',
          ].join(' ')}
        >
          <HeadSprite className="h-9 w-9 shrink-0 opacity-75 sm:h-[46px] sm:w-[46px]" />
          <div className="animate-boil flex flex-col items-end gap-0.5 text-right text-3xs uppercase tracking-wider sm:gap-1 sm:text-2xs">
            <span className="whitespace-nowrap tabular-nums text-foreground/85">
              {getConditionLabel(weather?.condition ?? null)} ·{' '}
              {weather ? `${weather.temperature}°C` : '--°C'}
            </span>
            <LiveClock />
            <span className="hidden whitespace-nowrap tabular-nums text-foreground/45 sm:inline">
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
