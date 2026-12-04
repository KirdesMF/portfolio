import { createFileRoute } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { useEffect, useRef, useState } from 'react'
import { HeadSprite } from '../../components/HeadSprite'
import { desktopStore } from '../../lib/desktop-store'
import { gpuTextStore, notifyGpuTextDirty } from '../../lib/gpu-text-layer'
import { getServerDateInfo } from '../../lib/profile'
import { getLocale } from '../../paraglide/runtime.js'

const SITE_URL = 'https://kirdes.me'
const EMAIL = 'hello@kirdes.me'
const CHEVRON_SLOTS = Array.from({ length: 18 }, (_, i) => i - 1)
const POSTER_ROLES = ['DESIGN', 'SOFTWARE', 'CREATIVE'] as const
const POSTER_SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const POSTER_SCRAMBLE_FRAME_MS = 28
const POSTER_ROLE_HOLD_MS = 3400

const POSTER_LINKS = [
  { href: '/linkedin', label: 'LINKEDIN' },
  { href: '/github', label: 'GITHUB' },
  { href: '/x', label: 'X.COM' },
] as const

const WORD_CLASS =
  'font-display whitespace-nowrap text-[clamp(1.6rem,min(7.4vw,7.2vh),4.4rem)] font-normal uppercase leading-[0.88] tracking-[0.01em] text-foreground'

const MICRO_CLASS =
  'font-display self-start whitespace-nowrap pt-[0.08em] text-[clamp(0.62rem,min(2.2vw,2.1vh),1.2rem)] font-normal uppercase leading-none tracking-[0.03em] text-foreground/75'

const ROW_CLASS =
  'flex items-center justify-center gap-[clamp(0.4rem,1.5vw,0.95rem)]'

const POSTER_LINK_CLASS =
  'group cursor-pointer whitespace-nowrap rounded-xs focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground'

const POSTER_LINK_TEXT_CLASS =
  'font-display inline-block text-[clamp(0.95rem,min(3.4vw,3vh),1.65rem)] font-normal uppercase leading-none tracking-[0.04em] text-foreground/60 transition-colors group-hover:text-foreground group-focus-visible:text-foreground'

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
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    notifyGpuTextDirty()
  }, [copied])

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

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
    setCopied(true)
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setCopied(false), 1800)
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
          className={[
            POSTER_LINK_TEXT_CLASS,
            gpuTextActive ? 'opacity-0' : '',
          ].join(' ')}
        >
          {copied ? 'COPIED' : 'EMAIL'}
        </span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? `Email address ${EMAIL} copied to clipboard.` : ''}
      </span>
    </>
  )
}

function PosterRoleScramble() {
  const paused = useStore(desktopStore, (s) => s.paused)
  const speed = useStore(desktopStore, (s) => s.speed)
  const [display, setDisplay] = useState<string>(POSTER_ROLES[0])
  const indexRef = useRef(0)
  const currentRef = useRef<string>(POSTER_ROLES[0])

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
          const nextIdx = (indexRef.current + 1) % POSTER_ROLES.length
          indexRef.current = nextIdx
          const target = POSTER_ROLES[nextIdx]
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
  }, [paused, speed])

  return (
    <span data-gpu-line="" className={WORD_CLASS}>
      {display}
    </span>
  )
}

function AboutPage() {
  const gpuTextActive = useStore(gpuTextStore, (s) => s.active)

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => notifyGpuTextDirty())
    return () => window.cancelAnimationFrame(raf)
  }, [gpuTextActive])

  return (
    <section
      aria-labelledby="about-manifesto"
      className="pointer-events-none relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-[clamp(0.9rem,3vh,2rem)] px-1"
    >
      <h2 id="about-manifesto" className="sr-only">
        Cédric Gourville is a design, software, and creative engineer based in
        France, shaping web and mobile apps with mindful, interactive motion.
      </h2>

      <div
        aria-hidden="true"
        data-gpu-text="poster"
        className={[
          'flex max-w-[min(94vw,52rem)] flex-col items-center gap-[clamp(0.32rem,1.1vh,0.75rem)]',
          gpuTextActive ? 'opacity-0' : '',
        ].join(' ')}
      >
        {/* Line 1: CEDRIC * GOURVILLE IS A */}
        <div className={ROW_CLASS}>
          <span data-gpu-line="" className={WORD_CLASS}>
            CEDRIC
          </span>
          <span
            aria-hidden="true"
            data-gpu-glyph="asterisk"
            className="inline-flex h-[clamp(1.25rem,min(5.6vw,5.4vh),3.2rem)] w-[clamp(1.25rem,min(5.6vw,5.4vh),3.2rem)] shrink-0 items-center justify-center text-foreground"
          >
            <svg viewBox="0 0 40 40" className="h-full w-full" stroke="currentColor" strokeWidth="4.2">
              <line x1="20" y1="3" x2="20" y2="37" />
              <line x1="5" y1="11.5" x2="35" y2="28.5" />
              <line x1="35" y1="11.5" x2="5" y2="28.5" />
            </svg>
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            GOURVILLE
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            IS
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            A
          </span>
        </div>

        {/* Line 2: DESIGN / SOFTWARE / CREATIVE ───→ ENGINEER */}
        <div className={ROW_CLASS}>
          <PosterRoleScramble />
          <span
            aria-hidden="true"
            data-gpu-glyph="arrow"
            className="inline-flex h-[clamp(1.25rem,min(5.6vw,5.4vh),3.2rem)] w-[clamp(3.2rem,min(14vw,13vh),7.5rem)] shrink-0 items-center text-foreground"
          >
            <svg viewBox="0 0 120 32" className="h-full w-full" fill="none">
              <line x1="2" y1="16" x2="104" y2="16" stroke="currentColor" strokeWidth="3.5" />
              <polygon points="118,16 96,7 101,16 96,25" fill="currentColor" />
            </svg>
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            ENGINEER
          </span>
        </div>

        {/* Line 3: BASED IN FRANCE, SHAPING */}
        <div className={ROW_CLASS}>
          <span data-gpu-line="" className={WORD_CLASS}>
            BASED
          </span>
          <span
            data-gpu-line=""
            data-gpu-underline=""
            className={MICRO_CLASS}
          >
            IN
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            FRANCE,
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            SHAPING
          </span>
        </div>

        {/* Line 4: WEB >>> AND MOBILE APPS */}
        <div className={ROW_CLASS}>
          <span data-gpu-line="" className={WORD_CLASS}>
            WEB
          </span>
          <span
            aria-hidden="true"
            data-gpu-glyph="chevrons"
            className="inline-flex h-[clamp(1.1rem,min(4.6vw,4.5vh),2.6rem)] w-[clamp(3.2rem,min(13vw,12vh),7rem)] shrink-0 overflow-hidden text-foreground [mask-image:linear-gradient(90deg,transparent,black_14%,black_86%,transparent)]"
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
          <span
            data-gpu-line=""
            data-gpu-underline=""
            className={MICRO_CLASS}
          >
            AND
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            MOBILE
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            APPS
          </span>
        </div>

        {/* Line 5: WITH ○○○ MINDFUL */}
        <div className={ROW_CLASS}>
          <span data-gpu-line="" className={WORD_CLASS}>
            WITH
          </span>
          <span
            aria-hidden="true"
            data-gpu-glyph="rings"
            className="inline-flex h-[clamp(1.25rem,min(5.6vw,5.4vh),3.2rem)] w-[clamp(3rem,min(12vw,11vh),6.5rem)] shrink-0 items-center justify-center text-foreground"
          >
            <svg viewBox="0 0 96 36" className="h-full w-full" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="30" cy="18" r="13" />
              <circle cx="48" cy="18" r="13" />
              <circle cx="66" cy="18" r="13" />
            </svg>
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            MINDFUL
          </span>
        </div>

        {/* Line 6: INTERACTIVE MOTION. [HEAD SPRITE] */}
        <div className={ROW_CLASS}>
          <span data-gpu-line="" className={WORD_CLASS}>
            INTERACTIVE
          </span>
          <span data-gpu-line="" className={WORD_CLASS}>
            MOTION.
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

      {/* Contact & social links rendered in the GPU canvas with accessible DOM & focus rings */}
      <nav
        aria-label="Contact and social links"
        data-gpu-text="poster"
        className="pointer-events-auto flex flex-wrap items-center justify-center gap-x-[clamp(0.9rem,3vw,2.1rem)] gap-y-2"
      >
        <PosterEmailLink gpuTextActive={gpuTextActive} />
        {POSTER_LINKS.map(({ href, label }) => (
          <a
            key={href}
            href={href}
            target="_blank"
            rel="noreferrer"
            aria-label={`${label} (opens in a new tab)`}
            onMouseEnter={() => notifyGpuTextDirty()}
            onMouseLeave={() => notifyGpuTextDirty()}
            onFocus={() => notifyGpuTextDirty()}
            onBlur={() => notifyGpuTextDirty()}
            className={POSTER_LINK_CLASS}
          >
            <span
              data-gpu-line=""
              data-gpu-underline=""
              className={[
                POSTER_LINK_TEXT_CLASS,
                gpuTextActive ? 'opacity-0' : '',
              ].join(' ')}
            >
              {label}
            </span>
          </a>
        ))}
      </nav>
    </section>
  )
}
