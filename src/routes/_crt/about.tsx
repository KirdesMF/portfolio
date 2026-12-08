import { createFileRoute } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { useEffect, useRef, useState } from 'react'
import { AsteriskIcon } from '../../components/AsteriskIcon'
import { HeadSprite } from '../../components/HeadSprite'
import { desktopStore } from '../../lib/desktop-store'
import { gpuTextStore, notifyGpuTextDirty } from '../../lib/gpu-text-layer'
import { getServerDateInfo } from '../../lib/profile'
import { m } from '../../paraglide/messages.js'
import { getLocale } from '../../paraglide/runtime.js'

const SITE_URL = 'https://kirdes.me'
const EMAIL = 'hello@kirdes.me'
const CHEVRON_SLOTS = Array.from({ length: 18 }, (_, i) => i - 1)
const POSTER_SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const POSTER_SCRAMBLE_FRAME_MS = 28
const POSTER_ROLE_HOLD_MS = 3400

const POSTER_LINKS = [
  { href: '/linkedin', label: 'LINKEDIN' },
  { href: '/github', label: 'GITHUB' },
  { href: '/x', label: 'X.COM' },
] as const

const WORD_CLASS =
  'font-display whitespace-nowrap text-[clamp(1.4rem,min(6.4vw,6.4vh),3.85rem)] font-black uppercase leading-[0.88] tracking-[0.03em] text-foreground'

const MICRO_BASE_CLASS =
  'font-display self-start whitespace-nowrap pt-[0.08em] text-[clamp(0.58rem,min(2vw,1.95vh),1.1rem)] font-bold leading-none tracking-[0.05em] text-ink'

const MICRO_CLASS = `${MICRO_BASE_CLASS} uppercase`

const ROW_CLASS =
  'flex items-center justify-center gap-[clamp(0.4rem,1.5vw,0.95rem)]'

const POSTER_LINK_CLASS =
  'group cursor-pointer whitespace-nowrap rounded-xs focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink'

const POSTER_LINK_TEXT_CLASS =
  'font-display inline-block text-[clamp(0.85rem,min(2.7vw,2.5vh),1.35rem)] font-bold uppercase leading-none tracking-[0.05em] text-ink/85 transition-colors group-hover:text-ink group-focus-visible:text-ink'

const POSTER_SUBTEXT_CLASS =
  'font-display whitespace-nowrap text-[clamp(0.85rem,min(2.7vw,2.5vh),1.35rem)] font-bold uppercase leading-none tracking-[0.05em] text-foreground/45'

export const Route = createFileRoute('/_crt/about')({
  loader: async () => getServerDateInfo(),
  head: () => {
    const locale = getLocale() === 'fr' ? 'fr' : 'en'
    const isFr = locale === 'fr'
    const title = isFr
      ? 'À PROPOS — KIRDES.ME | Cédric Gourville'
      : 'ABOUT — KIRDES.ME | Cédric Gourville'
    const description = isFr
      ? 'Cédric Gourville (kirdes) — Ingénieur Design & Software basé en France, ex-AssessFirst.'
      : 'Cédric Gourville (kirdes) — Design & Software Engineer based in France, previously at AssessFirst.'
    const canonical = isFr ? `${SITE_URL}/fr/about` : `${SITE_URL}/about`

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: canonical },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
      ],
      links: [
        { rel: 'canonical', href: canonical },
        { rel: 'alternate', hrefLang: 'en', href: `${SITE_URL}/about` },
        { rel: 'alternate', hrefLang: 'fr', href: `${SITE_URL}/fr/about` },
        { rel: 'alternate', hrefLang: 'x-default', href: `${SITE_URL}/about` },
      ],
    }
  },
  component: AboutPage,
})

function PosterEmailLink({ gpuTextActive }: { gpuTextActive: boolean }) {
  const speed = useStore(desktopStore, (s) => s.speed)
  const [copied, setCopied] = useState(false)
  const [display, setDisplay] = useState('EMAIL')
  const currentRef = useRef('EMAIL')
  const intervalRef = useRef<number | null>(null)
  const timeoutRef = useRef<number | null>(null)

  const clearIntervalOnly = () => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }

  const clearAllTimers = () => {
    clearIntervalOnly()
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }

  useEffect(() => clearAllTimers, [])

  useEffect(() => {
    notifyGpuTextDirty()
  }, [display])

  const scrambleTo = (target: string, onDone?: () => void) => {
    clearIntervalOnly()

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      currentRef.current = target
      setDisplay(target)
      onDone?.()
      return
    }

    const startLen = currentRef.current.length
    const endLen = target.length
    const totalTicks = Math.max(startLen, endLen) + 6
    let tick = 0

    intervalRef.current = window.setInterval(
      () => {
        tick += 1
        const progress = Math.min(1, tick / totalTicks)
        const resolvedCount = Math.floor(progress * endLen)
        const currentLen = Math.round(startLen + (endLen - startLen) * progress)

        let next = ''
        for (let i = 0; i < currentLen; i++) {
          if (i < resolvedCount && i < endLen) {
            next += target[i]
          } else {
            next +=
              POSTER_SCRAMBLE_CHARS[
                Math.floor(Math.random() * POSTER_SCRAMBLE_CHARS.length)
              ]
          }
        }

        currentRef.current = next
        setDisplay(next)

        if (tick >= totalTicks) {
          clearIntervalOnly()
          currentRef.current = target
          setDisplay(target)
          onDone?.()
        }
      },
      Math.max(14, POSTER_SCRAMBLE_FRAME_MS / Math.max(0.5, speed)),
    )
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = EMAIL
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      textarea.remove()
    }
    clearAllTimers()
    setCopied(true)
    scrambleTo(m.about_email_copied(), () => {
      timeoutRef.current = window.setTimeout(() => {
        setCopied(false)
        scrambleTo('EMAIL')
      }, 1800)
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleCopy()}
        onMouseEnter={() => notifyGpuTextDirty()}
        onMouseLeave={() => notifyGpuTextDirty()}
        onFocus={() => notifyGpuTextDirty()}
        onBlur={() => notifyGpuTextDirty()}
        aria-label={`Copy email address ${EMAIL}`}
        className={POSTER_LINK_CLASS}
      >
        <span
          data-gpu-line=""
          data-gpu-underline=""
          data-gpu-ink=""
          className={[
            POSTER_LINK_TEXT_CLASS,
            gpuTextActive ? 'opacity-0' : '',
          ].join(' ')}
        >
          {display}
        </span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? `Email address ${EMAIL} copied to clipboard.` : ''}
      </span>
    </>
  )
}

function PosterRoleScramble({
  roles,
}: {
  roles: ReadonlyArray<string>
}) {
  const paused = useStore(desktopStore, (s) => s.paused)
  const speed = useStore(desktopStore, (s) => s.speed)
  const [display, setDisplay] = useState<string>(roles[0])
  const indexRef = useRef(0)
  const currentRef = useRef<string>(roles[0])
  const rolesKey = roles.join('|')

  useEffect(() => {
    indexRef.current = 0
    currentRef.current = roles[0]
    setDisplay(roles[0])
  }, [rolesKey])

  useEffect(() => {
    notifyGpuTextDirty()
  }, [display])

  useEffect(() => {
    if (paused) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let holdId = 0
    let scrambleId = 0

    const scheduleNext = () => {
      holdId = window.setTimeout(
        () => {
          const nextIdx = (indexRef.current + 1) % roles.length
          indexRef.current = nextIdx
          const target = roles[nextIdx]
          const startLen = currentRef.current.length
          const endLen = target.length
          const totalTicks = Math.max(startLen, endLen) + 6
          let tick = 0

          scrambleId = window.setInterval(
            () => {
              tick += 1
              const progress = Math.min(1, tick / totalTicks)
              const resolvedCount = Math.floor(progress * endLen)
              const currentLen = Math.round(
                startLen + (endLen - startLen) * progress,
              )

              let next = ''
              for (let i = 0; i < currentLen; i++) {
                if (i < resolvedCount && i < endLen) {
                  next += target[i]
                } else {
                  next +=
                    POSTER_SCRAMBLE_CHARS[
                      Math.floor(Math.random() * POSTER_SCRAMBLE_CHARS.length)
                    ]
                }
              }

              currentRef.current = next
              setDisplay(next)

              if (tick >= totalTicks) {
                window.clearInterval(scrambleId)
                scrambleId = 0
                currentRef.current = target
                setDisplay(target)
                scheduleNext()
              }
            },
            Math.max(14, POSTER_SCRAMBLE_FRAME_MS / Math.max(0.5, speed)),
          )
        },
        POSTER_ROLE_HOLD_MS / Math.max(0.5, speed),
      )
    }

    scheduleNext()

    return () => {
      window.clearTimeout(holdId)
      window.clearInterval(scrambleId)
    }
  }, [paused, speed, rolesKey])

  return (
    <span data-gpu-line="" className={WORD_CLASS}>
      {display}
    </span>
  )
}

function AboutPage() {
  const { year } = Route.useLoaderData()
  const yearsExp = Math.max(1, year - 2019)
  const gpuTextActive = useStore(gpuTextStore, (s) => s.active)
  const locale = getLocale()
  const isFr = locale === 'fr'
  const roles = [m.about_role_1(), m.about_role_2(), m.about_role_3()]

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => notifyGpuTextDirty())
    let cancelled = false
    if ('fonts' in document) {
      void Promise.all([
        document.fonts.load(`900 48px 'Swissposters'`, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'),
        document.fonts.load(`700 24px 'Swissposters'`, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'),
      ]).then(() => {
        if (!cancelled) notifyGpuTextDirty()
      })
    }
    return () => {
      cancelled = true
      window.cancelAnimationFrame(raf)
    }
  }, [gpuTextActive, locale])

  return (
    <section
      aria-labelledby="about-manifesto"
      className="pointer-events-none relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-[clamp(0.9rem,3vh,2rem)] px-1"
    >
      <h2 id="about-manifesto" className="sr-only">
        {m.about_sr_manifesto()}
      </h2>

      <div
        aria-hidden="true"
        data-gpu-text="poster"
        className={[
          'flex max-w-[min(96vw,64rem)] flex-col items-center gap-[clamp(0.32rem,1.1vh,0.75rem)]',
          gpuTextActive ? 'opacity-0' : '',
        ].join(' ')}
      >
        {/* Line 1: CÉDRIC AKA KIRDES * IS A / EST UN */}
        <div data-gpu-row="0" className={ROW_CLASS}>
          <span data-gpu-line="" className={WORD_CLASS}>
            CÉDRIC
          </span>
          <span
            data-gpu-line=""
            data-gpu-underline=""
            data-gpu-ink=""
            className={MICRO_BASE_CLASS}
          >
            aka
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            KIRDES
          </span>
          <span
            aria-hidden="true"
            data-gpu-glyph="asterisk"
            data-gpu-ink=""
            className="inline-flex h-[clamp(1.25rem,min(5.6vw,5.4vh),3.2rem)] w-[clamp(1.25rem,min(5.6vw,5.4vh),3.2rem)] shrink-0 items-center justify-center text-ink"
          >
            <AsteriskIcon className="h-full w-full" />
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            {m.about_is()}
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            {m.about_a()}
          </span>
        </div>

        {/* Line 2: DESIGN ───→ ENGINEER (EN) / INGÉNIEUR ───→ DESIGN (FR) */}
        <div data-gpu-row="1" className={ROW_CLASS}>
          {isFr ? (
            <span data-gpu-line="" className={WORD_CLASS}>
              {m.about_engineer()}
            </span>
          ) : (
            <PosterRoleScramble roles={roles} />
          )}
          <span
            aria-hidden="true"
            data-gpu-glyph="arrow"
            data-gpu-ink=""
            className="inline-flex h-[clamp(1.25rem,min(5.6vw,5.4vh),3.2rem)] w-[clamp(3.2rem,min(14vw,13vh),7.5rem)] shrink-0 items-center text-ink"
          >
            <svg viewBox="0 0 120 32" className="h-full w-full" fill="none">
              <line x1="2" y1="16" x2="104" y2="16" stroke="currentColor" strokeWidth="3.5" />
              <polygon points="118,16 96,7 101,16 96,25" fill="currentColor" />
            </svg>
          </span>
          {isFr ? (
            <PosterRoleScramble roles={roles} />
          ) : (
            <span data-gpu-line="" className={WORD_CLASS}>
              {m.about_engineer()}
            </span>
          )}
        </div>

        {/* Line 3: BASED IN FRANCE, / BASÉ EN FRANCE, */}
        <div data-gpu-row="2" className={ROW_CLASS}>
          <span data-gpu-line="" className={WORD_CLASS}>
            {m.about_based()}
          </span>
          <span
            data-gpu-line=""
            data-gpu-underline=""
            data-gpu-ink=""
            className={MICRO_CLASS}
          >
            {m.about_in()}
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            FRANCE,
          </span>
        </div>

        {/* Line 4: EXPLORING THE WEB >>> SINCE 2019, */}
        <div data-gpu-row="3" className={ROW_CLASS}>
          <span data-gpu-line="" className={WORD_CLASS}>
            {m.about_exploring()}
          </span>
          <span
            data-gpu-line=""
            data-gpu-underline=""
            data-gpu-ink=""
            className={MICRO_CLASS}
          >
            {m.about_the()}
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            WEB
          </span>
          <span
            aria-hidden="true"
            data-gpu-glyph="chevrons"
            data-gpu-ink=""
            className="inline-flex h-[clamp(1rem,min(4.2vw,4.2vh),2.4rem)] w-[clamp(2.4rem,min(10vw,10vh),5.6rem)] shrink-0 overflow-hidden text-ink [mask-image:linear-gradient(90deg,transparent,black_14%,black_86%,transparent)]"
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
          <span data-gpu-line="" className={WORD_CLASS}>
            {m.about_since()}
          </span>
          <span data-gpu-line="" className={`${WORD_CLASS} tabular-nums`}>
            2019,
          </span>
        </div>

        {/* Line 5: CRAFTING ○○○ INTERFACES WITH (EN) / CRÉANT ○○○ DES INTERFACES (FR) */}
        <div data-gpu-row="4" className={ROW_CLASS}>
          <span data-gpu-line="" className={WORD_CLASS}>
            {m.about_crafting()}
          </span>
          <span
            aria-hidden="true"
            data-gpu-glyph="rings"
            data-gpu-ink=""
            className="inline-flex h-[clamp(1.25rem,min(5.6vw,5.4vh),3.2rem)] w-[clamp(2.8rem,min(11vw,10.5vh),6rem)] shrink-0 items-center justify-center text-ink"
          >
            <svg viewBox="0 0 96 36" className="h-full w-full" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="30" cy="18" r="13" />
              <circle cx="48" cy="18" r="13" />
              <circle cx="66" cy="18" r="13" />
            </svg>
          </span>
          {isFr ? (
            <>
              <span
                data-gpu-line=""
                data-gpu-underline=""
                data-gpu-ink=""
                className={MICRO_CLASS}
              >
                {m.about_with()}
              </span>
              <span data-gpu-line="" className={WORD_CLASS}>
                INTERFACES
              </span>
            </>
          ) : (
            <>
              <span data-gpu-line="" className={WORD_CLASS}>
                INTERFACES
              </span>
              <span data-gpu-line="" className={WORD_CLASS}>
                {m.about_with()}
              </span>
            </>
          )}
        </div>

        {/* Line 6: MINDFUL MOTION AND TASTE. [HEAD] / AVEC GOÛT ET MOTION SOIGNÉ. [HEAD] */}
        <div data-gpu-row="5" className={ROW_CLASS}>
          <span data-gpu-line="" className={WORD_CLASS}>
            {m.about_line6_a()}
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            {m.about_line6_b()}
          </span>
          <span
            data-gpu-line=""
            data-gpu-underline=""
            data-gpu-ink=""
            className={MICRO_CLASS}
          >
            {m.about_and()}
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            {m.about_line6_c()}
          </span>
          <span
            aria-hidden="true"
            data-gpu-glyph="head"
            className="inline-flex h-[clamp(1.75rem,min(7.6vw,7.4vh),4.4rem)] w-[clamp(1.75rem,min(7.6vw,7.4vh),4.4rem)] shrink-0 items-center justify-center text-foreground"
          >
            <HeadSprite className="h-full w-full" />
          </span>
        </div>
      </div>

      {/* Contact & social sentence rendered in the GPU canvas with accessible DOM & focus rings */}
      <nav
        aria-label="Contact and social links"
        data-gpu-text="poster"
        data-gpu-row="6"
        className="pointer-events-auto flex max-w-[min(92vw,42rem)] flex-wrap items-center justify-center gap-x-[clamp(0.32rem,1vw,0.55rem)] gap-y-2"
      >
        <span
          data-gpu-line=""
          className={[
            POSTER_SUBTEXT_CLASS,
            gpuTextActive ? 'opacity-0' : '',
          ].join(' ')}
        >
          {m.about_reach_prefix()}
        </span>
        <PosterEmailLink gpuTextActive={gpuTextActive} />
        <span
          data-gpu-line=""
          className={[
            POSTER_SUBTEXT_CLASS,
            gpuTextActive ? 'opacity-0' : '',
          ].join(' ')}
        >
          {m.about_reach_mid()}
        </span>
        <a
          href={POSTER_LINKS[0].href}
          target="_blank"
          rel="noreferrer"
          aria-label="LINKEDIN (opens in a new tab)"
          onMouseEnter={() => notifyGpuTextDirty()}
          onMouseLeave={() => notifyGpuTextDirty()}
          onFocus={() => notifyGpuTextDirty()}
          onBlur={() => notifyGpuTextDirty()}
          className={POSTER_LINK_CLASS}
        >
          <span
            data-gpu-line=""
            data-gpu-underline=""
            data-gpu-ink=""
            className={[
              POSTER_LINK_TEXT_CLASS,
              gpuTextActive ? 'opacity-0' : '',
            ].join(' ')}
          >
            {POSTER_LINKS[0].label}
          </span>
        </a>
        <span
          aria-hidden="true"
          data-gpu-line=""
          className={[
            POSTER_SUBTEXT_CLASS,
            '-ml-1',
            gpuTextActive ? 'opacity-0' : '',
          ].join(' ')}
        >
          ,
        </span>
        <a
          href={POSTER_LINKS[1].href}
          target="_blank"
          rel="noreferrer"
          aria-label="GITHUB (opens in a new tab)"
          onMouseEnter={() => notifyGpuTextDirty()}
          onMouseLeave={() => notifyGpuTextDirty()}
          onFocus={() => notifyGpuTextDirty()}
          onBlur={() => notifyGpuTextDirty()}
          className={POSTER_LINK_CLASS}
        >
          <span
            data-gpu-line=""
            data-gpu-underline=""
            data-gpu-ink=""
            className={[
              POSTER_LINK_TEXT_CLASS,
              gpuTextActive ? 'opacity-0' : '',
            ].join(' ')}
          >
            {POSTER_LINKS[1].label}
          </span>
        </a>
        <span
          data-gpu-line=""
          className={[
            POSTER_SUBTEXT_CLASS,
            gpuTextActive ? 'opacity-0' : '',
          ].join(' ')}
        >
          {m.about_reach_and()}
        </span>
        <a
          href={POSTER_LINKS[2].href}
          target="_blank"
          rel="noreferrer"
          aria-label="X.COM (opens in a new tab)"
          onMouseEnter={() => notifyGpuTextDirty()}
          onMouseLeave={() => notifyGpuTextDirty()}
          onFocus={() => notifyGpuTextDirty()}
          onBlur={() => notifyGpuTextDirty()}
          className={POSTER_LINK_CLASS}
        >
          <span
            data-gpu-line=""
            data-gpu-underline=""
            data-gpu-ink=""
            className={[
              POSTER_LINK_TEXT_CLASS,
              gpuTextActive ? 'opacity-0' : '',
            ].join(' ')}
          >
            {POSTER_LINKS[2].label}
          </span>
        </a>
        <span
          aria-hidden="true"
          data-gpu-line=""
          className={[
            POSTER_SUBTEXT_CLASS,
            '-ml-1',
            gpuTextActive ? 'opacity-0' : '',
          ].join(' ')}
        >
          .
        </span>
      </nav>

      {/* Compact experience summary on mobile/tablet where the desktop DossierSpec is hidden */}
      <p className="pointer-events-auto flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-center text-3xs uppercase tracking-wider text-foreground/50 lg:hidden">
        <span>
          {m.dossier_prev()}{' '}
          <a
            href="https://www.assessfirst.com"
            target="_blank"
            rel="noreferrer"
            className="text-ink/80 underline-offset-2 hover:underline"
          >
            {m.dossier_prev_role()} ASSESSFIRST
          </a>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          {m.dossier_shipped()}{' '}
          <a
            href="https://annuaire-tih.fr"
            target="_blank"
            rel="noreferrer"
            className="text-ink/80 underline-offset-2 hover:underline"
          >
            ANNUAIRE-TIH.FR ↗
          </a>
        </span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">
          {yearsExp}
          {m.dossier_exp_suffix()}
        </span>
        <span aria-hidden="true">·</span>
        <span>{m.dossier_focus_value()}</span>
      </p>
    </section>
  )
}
