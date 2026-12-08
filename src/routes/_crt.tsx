import { useHotkey } from '@tanstack/react-hotkeys'
import {
  Link,
  Outlet,
  createFileRoute,
  useMatch,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { useEffect, useState } from 'react'
import { AsteriskIcon } from '../components/AsteriskIcon'
import { AudioMeterButton } from '../components/AudioMeterButton'
import { CopyEmailButton } from '../components/CopyEmailButton'
import { DevRecorderTrigger } from '../components/DevRecorderWidget'
import { ElasticBarcode } from '../components/ElasticBarcode'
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
import { ScrambleMarquee } from '../components/ScrambleMarquee'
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
  initInitialEnterTransition,
  routeTransitionStore,
  triggerRouteTransition,
} from '../lib/route-transition'
import { m } from '../paraglide/messages.js'
import type { MouseEvent, ReactNode } from 'react'
import type { WeatherCondition } from '../lib/weather'

const SOCIAL_LINKS = [
  { href: '/github', label: 'GITHUB' },
  { href: '/x', label: 'X.COM' },
  { href: '/linkedin', label: 'LINKEDIN' },
] as const

const TIMEZONE_LABEL = 'FRANCE · CET (UTC+1)'
const CHEVRON_SLOTS = Array.from({ length: 18 }, (_, i) => i - 1)
const ROLE_MARQUEE_TEXT =
  'DESIGN & SOFTWARE ENGINEER · FULLSTACK · AI AGENT ORCHESTRATION · '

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
      <span className="text-foreground/35">{m.hud_cursor()}</span>
      <span
        className={showMousePos ? 'text-foreground/65' : 'text-foreground/30'}
      >
        {showMousePos ? 'ON' : 'OFF'}
      </span>
    </button>
  )
}

function HudLine({
  index,
  exiting = false,
  pageOnly = false,
  className = '',
  children,
}: {
  index: number
  exiting?: boolean
  pageOnly?: boolean
  className?: string
  children: ReactNode
}) {
  const anim = pageOnly && exiting ? 'animate-hud-out' : 'animate-hud-in'
  const delay = pageOnly && exiting ? index * 16 : 30 + index * 38
  return (
    <div
      className={[anim, className].filter(Boolean).join(' ')}
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </div>
  )
}

function DossierSpec({
  yearsExp,
  exiting,
}: {
  yearsExp: number
  exiting: boolean
}) {
  return (
    <dl className="flex flex-col items-start gap-1 text-2xs uppercase tracking-wider">
      <HudLine index={1} exiting={exiting} pageOnly>
        <div className="animate-boil flex flex-wrap items-baseline gap-x-1">
          <dt className="text-foreground/35">{m.dossier_name()}</dt>
          <dd className="text-foreground/65">CÉDRIC GOURVILLE</dd>
        </div>
      </HudLine>
      <HudLine index={2} exiting={exiting} pageOnly>
        <div className="flex items-baseline gap-x-1">
          <dt className="animate-boil shrink-0 text-foreground/35">
            {m.dossier_role()}
          </dt>
          <dd
            aria-label="Design & Software Engineer, Fullstack, AI Agent Orchestration"
            className="w-40 overflow-hidden whitespace-nowrap text-foreground/65 [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]"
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
      </HudLine>
      <div className="animate-boil flex flex-col items-start gap-1">
        <HudLine index={3} exiting={exiting} pageOnly>
          <div className="flex flex-wrap items-baseline gap-x-1">
            <dt className="text-foreground/35">{m.dossier_exp()}</dt>
            <dd className="tabular-nums text-foreground/65">
              {yearsExp}
              {m.dossier_exp_suffix()}
            </dd>
          </div>
        </HudLine>
        <HudLine index={4} exiting={exiting} pageOnly>
          <div className="flex flex-wrap items-baseline gap-x-1">
            <dt className="text-foreground/35">{m.dossier_location()}</dt>
            <dd className="text-foreground/65">FRANCE · CET</dd>
          </div>
        </HudLine>
        <HudLine index={5} exiting={exiting} pageOnly>
          <div className="flex items-baseline gap-x-1 whitespace-nowrap">
            <dt className="text-foreground/35">{m.dossier_prev()}</dt>
            <dd className="text-foreground/65">
              {m.dossier_prev_role()}{' '}
              <a
                href="https://www.assessfirst.com"
                target="_blank"
                rel="noreferrer"
                className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch transition-colors hover:text-foreground"
              >
                ASSESSFIRST
              </a>
            </dd>
          </div>
        </HudLine>
        <HudLine index={6} exiting={exiting} pageOnly>
          <div className="flex items-baseline gap-x-1 whitespace-nowrap">
            <dt className="text-foreground/35">{m.dossier_shipped()}</dt>
            <dd className="text-foreground/65">
              <a
                href="https://annuaire-tih.fr"
                target="_blank"
                rel="noreferrer"
                className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch transition-colors hover:text-foreground"
              >
                ANNUAIRE-TIH.FR ↗
              </a>
            </dd>
          </div>
        </HudLine>
        <HudLine index={7} exiting={exiting} pageOnly>
          <div className="flex flex-wrap items-baseline gap-x-1">
            <dt className="text-foreground/35">{m.dossier_focus()}</dt>
            <dd className="text-foreground/65">{m.dossier_focus_value()}</dd>
          </div>
        </HudLine>
        <HudLine index={8} exiting={exiting} pageOnly>
          <div className="flex flex-wrap items-baseline gap-x-1">
            <dt className="text-foreground/35">{m.dossier_exploring()}</dt>
            <dd className="text-foreground/65">
              <a
                href="https://rive.app"
                target="_blank"
                rel="noreferrer"
                className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch transition-colors hover:text-foreground"
              >
                RIVE
              </a>{' '}
              / GAMEDEV
            </dd>
          </div>
        </HudLine>
        <HudLine index={9} exiting={exiting} pageOnly>
          <div className="flex flex-wrap items-baseline gap-x-1">
            <dt className="text-foreground/35">{m.dossier_building()}</dt>
            <dd>
              <RedactedScramble hoverText={m.dossier_coming_soon()} />
            </dd>
          </div>
        </HudLine>
      </div>
    </dl>
  )
}

export const Route = createFileRoute('/_crt')({
  component: CrtLayout,
})

function CrtLayout() {
  const homeMatch = useMatch({ from: '/_crt/', shouldThrow: false })
  const projectsMatch = useMatch({ from: '/_crt/projects', shouldThrow: false })
  const aboutMatch = useMatch({ from: '/_crt/about', shouldThrow: false })
  const labMatch = useMatch({ from: '/_crt/lab', shouldThrow: false })
  const labIndexMatch = useMatch({ from: '/_crt/lab/', shouldThrow: false })
  const playMatch = useMatch({ from: '/_crt/play', shouldThrow: false })
  const isHome = Boolean(homeMatch)
  const isProjects = Boolean(projectsMatch)
  const isAbout = Boolean(aboutMatch)
  const isLab = Boolean(labMatch)
  const isLabIndex = Boolean(labIndexMatch)
  const isPlay = Boolean(playMatch)
  const homeData = homeMatch?.loaderData
  const aboutData = aboutMatch?.loaderData

  const navLinks = [
    { to: '/' as const, label: m.nav_home() },
    { to: '/about' as const, label: m.nav_about() },
    { to: '/projects' as const, label: m.nav_projects() },
    { to: '/lab' as const, label: m.nav_lab() },
  ]

  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const navigate = useNavigate()
  const paused = useStore(desktopStore, (s) => s.paused)
  const transitionPhase = useStore(routeTransitionStore, (s) => s.phase)
  const transitionIntent = useStore(routeTransitionStore, (s) => s.intent)
  const isExiting = transitionPhase === 'exiting'
  const exitingToGame = isExiting && transitionIntent === 'to-game'
  const enteringFromGame =
    transitionPhase === 'entering' && transitionIntent === 'from-game'
  const pageAnimClass = isExiting ? 'animate-hud-out' : 'animate-hud-in'
  const hasOpenWidget = useStore(desktopStore, (s) =>
    Object.values(s.widgets).some(Boolean),
  )
  const [glitchSlot, setGlitchSlot] = useState<number | null>(null)
  const [brandHovered, setBrandHovered] = useState(false)

  useHotkey('S', () => toggleWidget('osc'), { enabled: !isPlay })
  useHotkey('Escape', closeFocusedWidget, {
    enabled: hasOpenWidget && !isPlay,
  })

  useEffect(() => {
    initDesktopDom()
    initInitialEnterTransition()
    return cleanupDesktopDom
  }, [])

  const handleNavClick = (
    e: MouseEvent<HTMLAnchorElement>,
    to: '/' | '/projects' | '/about' | '/lab' | '/play',
    active: boolean,
  ) => {
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return
    }
    e.preventDefault()
    if (active) return
    if (to === '/play') {
      closeFocusedWidget()
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur()
      }
      triggerRouteTransition(() => {
        void navigate({ to })
      }, 'to-game')
      return
    }
    triggerRouteTransition(() => {
      void navigate({ to })
    })
  }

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
    <main
      className={[
        'relative flex flex-col justify-between p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-8',
        isProjects || isAbout || isLab || isPlay ? 'h-dvh overflow-hidden' : 'min-h-dvh',
      ].join(' ')}
    >
      <GpuBackdrop
        showArtifact={isHome && !exitingToGame}
        showLabGrid={isLabIndex && !exitingToGame}
        routeKey={pathname}
        onLabOpen={(slug) => {
          triggerRouteTransition(() => {
            void navigate({ to: '/lab/$slug', params: { slug } })
          })
        }}
      />
      {!isPlay && !exitingToGame && <MousePosition glitching={glitchSlot === 5} />}
      {!isPlay && !exitingToGame && <WidgetDock />}

      {/* Persistent top row (slides out smoothly before /play enters) */}
      {!isPlay && (
        <div
          className={[
            'relative z-20 shrink-0',
            exitingToGame
              ? 'animate-hud-edge-out-up pointer-events-none'
              : enteringFromGame
                ? 'animate-hud-edge-in-up'
                : '',
          ].join(' ')}
        >
          <header
            inert={exitingToGame}
            className="animate-vhs-cut-in grid grid-cols-2 items-start gap-x-3 gap-y-2 sm:grid-cols-[1fr_auto_1fr]"
          >
        <div
          className={[
            'relative min-w-0 justify-self-start',
            glitchSlot === 0 ? 'animate-vhs-glitch' : '',
          ].join(' ')}
        >
          <div className="flex flex-col items-start gap-1.5 text-left sm:gap-3">
            <HudLine index={0}>
              <div className="flex items-center gap-2.5">
                <h1 className="text-3xs font-medium uppercase tracking-widest sm:text-2xs">
                  <Link
                    to="/"
                    onClick={(e) => handleNavClick(e, '/', isHome)}
                    onMouseEnter={() => setBrandHovered(true)}
                    onMouseLeave={() => setBrandHovered(false)}
                    onFocus={() => setBrandHovered(true)}
                    onBlur={() => setBrandHovered(false)}
                    className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch inline-flex items-center gap-1.5 transition-opacity hover:opacity-80"
                  >
                    <span className="sr-only">Cédric Gourville</span>
                    <span className="animate-boil inline-flex shrink-0">
                      <AsteriskIcon className="animate-vhs-step-spin h-2 w-2 text-accent sm:h-2.5 sm:w-2.5" />
                    </span>
                    <RedactedScramble
                      idleText="CÉDRIC GOURVILLE"
                      hoverText="KIRDES.ME"
                      revealed={brandHovered}
                      className="animate-boil whitespace-nowrap text-ink"
                    />
                    <span
                      aria-hidden="true"
                      className="inline-flex h-2 w-10 shrink-0 overflow-hidden text-accent/35 [mask-image:linear-gradient(90deg,transparent,black_14%,black_86%,transparent)] sm:h-2.5 sm:w-12"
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
                {import.meta.env.DEV && isLab && <DevRecorderTrigger />}
              </div>
            </HudLine>

            {isHome && (
              <nav
                aria-label="Social"
                className="animate-boil flex flex-col items-start gap-0.5 text-3xs uppercase tracking-wider sm:gap-1 sm:text-2xs"
              >
                {SOCIAL_LINKS.map(({ href, label }, i) => (
                  <HudLine key={href} index={i + 1} exiting={isExiting} pageOnly>
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-foreground/55 transition-colors hover:text-foreground"
                    >
                      <span>{label}</span>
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
                  </HudLine>
                ))}
                <HudLine
                  index={SOCIAL_LINKS.length + 1}
                  exiting={isExiting}
                  pageOnly
                >
                  <CopyEmailButton />
                </HudLine>
              </nav>
            )}

            {isAbout && aboutData && (
              <aside
                aria-label="Profile specifications"
                className="hidden lg:block lg:absolute lg:top-full lg:left-0 lg:mt-4"
              >
                <DossierSpec
                  yearsExp={Math.max(1, aboutData.year - 2019)}
                  exiting={isExiting}
                />
              </aside>
            )}
          </div>
        </div>

        {/* Top-center on desktop, upright vertical right-aligned stack on mobile */}
        <nav
          aria-label="Primary"
          className="animate-boil col-start-2 row-start-1 flex flex-col items-end justify-self-end gap-0.5 text-3xs uppercase tracking-widest sm:flex-row sm:items-center sm:justify-self-center sm:gap-5 sm:text-2xs"
        >
          {navLinks.map(({ to, label }, i) => {
            const active =
              (to === '/' && isHome) ||
              (to === '/projects' && isProjects) ||
              (to === '/about' && isAbout) ||
              (to === '/lab' && isLab)
            const exact =
              (to === '/' && isHome) ||
              (to === '/projects' && isProjects) ||
              (to === '/about' && isAbout) ||
              (to === '/lab' && isLabIndex)
            return (
              <HudLine key={to} index={i + 1}>
                <Link
                  to={to}
                  onClick={(e) => handleNavClick(e, to, exact)}
                  aria-current={active ? 'page' : undefined}
                  className={[
                    'group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch transition-colors',
                    active
                      ? 'text-ink'
                      : 'text-ink/45 hover:text-ink',
                  ].join(' ')}
                >
                  {active ? (
                    <span className="inline-flex items-center gap-1">
                      <span>[</span>
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        className="animate-vhs-step-spin h-2 w-2 shrink-0 text-accent"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="butt"
                      >
                        <line x1="8" y1="1.5" x2="8" y2="14.5" />
                        <line x1="2.4" y1="4.75" x2="13.6" y2="11.25" />
                        <line x1="13.6" y1="4.75" x2="2.4" y2="11.25" />
                      </svg>
                      <span>{label}</span>
                      <span>]</span>
                    </span>
                  ) : (
                    <span>{label}</span>
                  )}
                </Link>
              </HudLine>
            )
          })}
        </nav>

        <div className="hidden shrink-0 flex-col items-end gap-2 justify-self-end sm:col-start-3 sm:row-start-1 sm:flex">
          <div className={glitchSlot === 1 ? 'animate-vhs-glitch' : undefined}>
            <div className="animate-boil flex flex-col items-end gap-1 text-right">
              <HudLine index={0} className="hidden sm:block">
                <div className="flex items-center gap-2 sm:gap-2.5">
                  <PlayTransportButton />
                  <SineWaveButton />
                </div>
              </HudLine>
              <HudLine index={1} className="hidden sm:block">
                <TapeCounter />
              </HudLine>
              {isHome && (
                <HudLine
                  index={2}
                  exiting={isExiting}
                  pageOnly
                  className="hidden sm:block"
                >
                  <ViewportStats />
                </HudLine>
              )}
              <HudLine index={3}>
                <AudioMeterButton />
              </HudLine>
              {isHome && (
                <HudLine
                  index={4}
                  exiting={isExiting}
                  pageOnly
                  className="hidden sm:block"
                >
                  <ZoomControl />
                </HudLine>
              )}
              <HudLine index={5}>
                <CursorToggleButton />
              </HudLine>
            </div>
          </div>
          {isHome && (
            <HudLine
              index={6}
              exiting={isExiting}
              pageOnly
              className="hidden sm:block"
            >
              <WireframeArtifact externalGlitch={glitchSlot === 4} />
            </HudLine>
          )}
        </div>
          </header>
        </div>
      )}

      {/* Active route center stage */}
      <Outlet />

      {/* Right-edge vertical copyright (home desktop only) */}
      {isHome && homeData && (
        <aside
          className={`pointer-events-none fixed top-1/2 right-3 z-10 hidden -translate-y-1/2 sm:block ${pageAnimClass}`}
        >
          <span className="animate-boil vertical-rl block rotate-180 whitespace-nowrap text-3xs uppercase tabular-nums tracking-widest text-foreground/40">
            © {homeData.year} CÉDRIC GOURVILLE
          </span>
        </aside>
      )}

      {/* Persistent bottom row (slides out smoothly before /play enters) */}
      {!isPlay && (
        <div
          className={[
            'relative z-20 shrink-0',
            exitingToGame
              ? 'animate-hud-edge-out-down pointer-events-none'
              : enteringFromGame
                ? 'animate-hud-edge-in-down'
                : '',
          ].join(' ')}
        >
          <footer
            inert={exitingToGame}
            className="flex items-end justify-between gap-3 sm:gap-6"
          >
        <div
          className={[
            'min-w-0',
            glitchSlot === 2 ? 'animate-vhs-glitch' : '',
          ].join(' ')}
        >
          <div className="flex flex-col items-start gap-0.5 sm:gap-1">
            <div className="animate-boil flex flex-col items-start gap-0.5 sm:gap-1">
              <HudLine index={0} className="sm:hidden">
                <AudioMeterButton />
              </HudLine>
              {isHome && (
                <HudLine index={0} exiting={isExiting} pageOnly>
                  <MagnetChargeHint />
                </HudLine>
              )}
              <div className="mt-0.5 flex flex-col items-start gap-0.5 sm:mt-1 sm:gap-1">
                <HudLine index={1}>
                  <LocaleToggle />
                </HudLine>
                <HudLine index={2}>
                  <ThemeToggle />
                </HudLine>
                <HudLine index={3}>
                  <PaletteToggle />
                </HudLine>
                <HudLine index={4}>
                  <RasterToggle />
                </HudLine>
              </div>
            </div>
            <HudLine index={5}>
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
            </HudLine>
          </div>
        </div>

        <div
          className={[
            'flex shrink-0 flex-col items-end gap-1.5 sm:gap-2',
            glitchSlot === 3 ? 'animate-vhs-glitch' : '',
          ].join(' ')}
        >
          {isHome && homeData && (
            <div className="flex flex-col items-end gap-1.5 sm:gap-2">
              <HudLine index={0} exiting={isExiting} pageOnly>
                <HeadSprite className="h-9 w-9 shrink-0 opacity-75 sm:h-[46px] sm:w-[46px]" />
              </HudLine>
              <HudLine index={1} exiting={isExiting} pageOnly>
                <ScrambleMarquee
                  text={m.availability_marquee()}
                  ariaLabel={m.availability_marquee()}
                  className="w-32 text-3xs uppercase tracking-wider text-ink sm:w-44 sm:text-2xs"
                />
              </HudLine>
              <div className="animate-boil flex flex-col items-end gap-0.5 text-right text-3xs uppercase tracking-wider sm:gap-1 sm:text-2xs">
                <HudLine index={2} exiting={isExiting} pageOnly>
                  <span className="block whitespace-nowrap tabular-nums text-foreground/85">
                    {getConditionLabel(homeData.weather?.condition ?? null)} ·{' '}
                    {homeData.weather
                      ? `${homeData.weather.temperature}°C`
                      : '--°C'}
                  </span>
                </HudLine>
                <HudLine index={3} exiting={isExiting} pageOnly>
                  <LiveClock />
                </HudLine>
                <HudLine
                  index={4}
                  exiting={isExiting}
                  pageOnly
                  className="hidden sm:block"
                >
                  <span className="block whitespace-nowrap tabular-nums text-foreground/45">
                    {TIMEZONE_LABEL}
                  </span>
                </HudLine>
                <HudLine index={5} exiting={isExiting} pageOnly>
                  <span
                    aria-label={`${m.hud_visits()}: ${homeData.visits}`}
                    className="block whitespace-nowrap tabular-nums text-foreground/45"
                  >
                    <span className="mr-1.5 text-foreground/30">
                      {m.hud_visits()}
                    </span>
                    {String(homeData.visits).padStart(5, '0')}
                  </span>
                </HudLine>
                <HudLine index={6} exiting={isExiting} pageOnly>
                  <a
                    href="/llms.txt"
                    className="group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch whitespace-nowrap text-foreground/45 transition-colors hover:text-foreground"
                  >
                    LLMS.TXT
                  </a>
                </HudLine>
                <HudLine index={7} exiting={isExiting} pageOnly>
                  <Link
                    to="/play"
                    onClick={(e) => handleNavClick(e, '/play', isPlay)}
                    className="group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch inline-flex items-center gap-1.5 whitespace-nowrap uppercase transition-opacity hover:opacity-100"
                  >
                    <AsteriskIcon shine className="h-2.5 w-2.5 shrink-0" />
                    <span className="animate-play-shine font-medium">
                      GALAGAXX
                    </span>
                  </Link>
                </HudLine>
              </div>
            </div>
          )}
          {isAbout && (
            <HudLine
              index={1}
              exiting={isExiting}
              pageOnly
              className="hidden sm:block"
            >
              <ElasticBarcode code="17708101985" />
            </HudLine>
          )}
        </div>
          </footer>
        </div>
      )}
    </main>
  )
}
