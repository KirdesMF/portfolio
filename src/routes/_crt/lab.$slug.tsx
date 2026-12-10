import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { ActionIsland } from '../../components/lab/ActionIsland'
import { ElasticTrailsSvg } from '../../components/lab/ElasticTrailsSvg'
import { HolographicCard } from '../../components/lab/HolographicCard'
import { LiquidGlassSlider } from '../../components/lab/LiquidGlassSlider'
import { OrbitalTypeCanvas } from '../../components/lab/OrbitalTypeCanvas'
import { ParallaxCard } from '../../components/lab/ParallaxCard'
import { RotaryDetentDial } from '../../components/lab/RotaryDetentDial'
import { SineTypeCanvas } from '../../components/lab/SineTypeCanvas'
import { LAB_EXPERIMENTS, getLabExperiment } from '../../lib/lab-registry'
import {
  routeTransitionStore,
  triggerRouteTransition,
} from '../../lib/route-transition'
import { vhsAudio } from '../../lib/vhs-audio'
import { m } from '../../paraglide/messages.js'
import { getLocale } from '../../paraglide/runtime.js'

const SITE_URL = 'https://kirdes.dev'

export const Route = createFileRoute('/_crt/lab/$slug')({
  head: ({ params }) => {
    const exp = getLabExperiment(params.slug)
    const isFr = getLocale() === 'fr'
    const title = exp ? `${exp.title} — LAB | KIRDES.DEV` : 'LAB — KIRDES.DEV'
    const description = exp
      ? isFr
        ? exp.summaryFr
        : exp.summaryEn
      : 'Interactive WebGPU lab experiment on KIRDES.DEV.'
    const path = `/lab/${params.slug}`
    const canonical = isFr ? `${SITE_URL}/fr${path}` : `${SITE_URL}${path}`

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: canonical },
      ],
      links: [
        { rel: 'canonical', href: canonical },
        { rel: 'alternate', hrefLang: 'en', href: `${SITE_URL}${path}` },
        { rel: 'alternate', hrefLang: 'fr', href: `${SITE_URL}/fr${path}` },
        { rel: 'alternate', hrefLang: 'x-default', href: `${SITE_URL}${path}` },
      ],
    }
  },
  component: LabExperimentPage,
})

function LabExperimentPage() {
  const { slug } = Route.useParams()
  const navigate = useNavigate()
  const isExiting = useStore(
    routeTransitionStore,
    (s) => s.phase === 'exiting',
  )
  const experiment = getLabExperiment(slug)

  const goBack = () => {
    vhsAudio.playWidget(false)
    triggerRouteTransition(() => {
      void navigate({ to: '/lab' })
    })
  }

  if (!experiment) {
    return (
      <section className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center">
        <p className="text-2xs uppercase tracking-[0.22em] text-foreground/45">
          NO SIGNAL
        </p>
        <button
          type="button"
          onClick={goBack}
          className="hover:animate-vhs-glitch cursor-pointer text-2xs uppercase tracking-widest text-foreground/75 transition-colors hover:text-foreground"
        >
          ← LAB
        </button>
      </section>
    )
  }

  const isFr = getLocale() === 'fr'
  const summary = isFr ? experiment.summaryFr : experiment.summaryEn
  const currentIdx = LAB_EXPERIMENTS.findIndex((item) => item.slug === slug)
  const prevExp =
    LAB_EXPERIMENTS[
      (currentIdx - 1 + LAB_EXPERIMENTS.length) % LAB_EXPERIMENTS.length
    ]
  const nextExp = LAB_EXPERIMENTS[(currentIdx + 1) % LAB_EXPERIMENTS.length]

  const goToExperiment = (targetSlug: string) => {
    vhsAudio.playWidget(true)
    triggerRouteTransition(() => {
      void navigate({ to: '/lab/$slug', params: { slug: targetSlug } })
    })
  }

  return (
    <section
      aria-label={experiment.title}
      className="relative z-10 mx-auto flex min-h-0 w-full max-w-[760px] flex-1 flex-col justify-center gap-3.5 py-3 sm:gap-4 sm:py-4"
    >
      <header
        className={[
          'flex flex-col gap-2',
          isExiting ? 'animate-hud-out' : 'animate-hud-in',
        ].join(' ')}
        style={{ animationDelay: isExiting ? '0ms' : '150ms' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-3xs uppercase tracking-[0.2em] text-ink sm:text-2xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goBack}
              className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer text-ink/55 transition-colors hover:text-ink"
            >
              ← {m.lab_back()}
            </button>
            <span className="text-ink/25" aria-hidden="true">
              /
            </span>
            <span className="tabular-nums text-ink/40">
              {experiment.index}
            </span>
            <h2 className="font-normal">{experiment.title}</h2>
            <span className="tabular-nums text-ink/40">
              // {experiment.year}
            </span>
          </div>

          <ul className="flex flex-wrap items-center gap-1.5">
            {experiment.tags.map((tag) => (
              <li
                key={tag}
                className="border border-ink/15 px-1.5 py-0.5 text-3xs tracking-wider text-ink/60"
              >
                {tag}
              </li>
            ))}
          </ul>
        </div>

        <p className="font-switzer max-w-[58ch] text-xs leading-relaxed text-ink/65">
          {summary}
        </p>
      </header>

      {experiment.slug === 'sine-type' && <SineTypeCanvas />}
      {experiment.slug === 'elastic-trails' && <ElasticTrailsSvg />}
      {experiment.slug === 'liquid-glass' && <LiquidGlassSlider />}
      {experiment.slug === 'orbital-type' && <OrbitalTypeCanvas />}
      {experiment.slug === 'holographic-card' && <HolographicCard />}
      {experiment.slug === 'parallax-card' && <ParallaxCard />}
      {experiment.slug === 'rotary-dial' && <RotaryDetentDial />}
      {experiment.slug === 'action-island' && <ActionIsland />}

      <nav
        aria-label="Experiment navigation"
        className={[
          'flex items-center justify-between text-3xs uppercase tracking-[0.2em] text-ink/55 sm:text-2xs',
          isExiting ? 'animate-hud-out' : 'animate-hud-in',
        ].join(' ')}
        style={{ animationDelay: isExiting ? '0ms' : '220ms' }}
      >
        <button
          type="button"
          onClick={() => goToExperiment(prevExp.slug)}
          className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer transition-colors hover:text-ink"
        >
          ← {m.lab_prev()} · {prevExp.title}
        </button>
        <button
          type="button"
          onClick={() => goToExperiment(nextExp.slug)}
          className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer transition-colors hover:text-ink"
        >
          {nextExp.title} · {m.lab_next()} →
        </button>
      </nav>
    </section>
  )
}
