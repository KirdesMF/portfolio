import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { ElasticTrailsSvg } from '../../components/lab/ElasticTrailsSvg'
import { LiquidGlassSlider } from '../../components/lab/LiquidGlassSlider'
import { OrbitalTypeCanvas } from '../../components/lab/OrbitalTypeCanvas'
import { SineTypeCanvas } from '../../components/lab/SineTypeCanvas'
import { getLabExperiment } from '../../lib/lab-registry'
import {
  routeTransitionStore,
  triggerRouteTransition,
} from '../../lib/route-transition'
import { vhsAudio } from '../../lib/vhs-audio'
import { getLocale } from '../../paraglide/runtime.js'

const SITE_URL = 'https://kirdes.me'

export const Route = createFileRoute('/_crt/lab/$slug')({
  head: ({ params }) => {
    const exp = getLabExperiment(params.slug)
    const isFr = getLocale() === 'fr'
    const title = exp ? `${exp.title} — LAB | KIRDES.ME` : 'LAB — KIRDES.ME'
    const description = exp
      ? isFr
        ? exp.summaryFr
        : exp.summaryEn
      : 'Interactive WebGPU lab experiment on KIRDES.ME.'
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

  return (
    <section
      aria-label={experiment.title}
      className="relative z-10 mx-auto flex min-h-0 w-full max-w-[760px] flex-1 flex-col justify-center gap-3.5 py-3 sm:gap-4 sm:py-4"
    >
      <header
        className={[
          'flex flex-col gap-1.5',
          isExiting ? 'animate-hud-out' : 'animate-hud-in',
        ].join(' ')}
        style={{ animationDelay: isExiting ? '0ms' : '150ms' }}
      >
        <div className="flex items-center gap-2 text-3xs uppercase tracking-[0.2em] text-ink sm:text-2xs">
          <span className="tabular-nums text-ink/40">
            {experiment.index}
          </span>
          <h2 className="font-normal">{experiment.title}</h2>
          <span className="tabular-nums text-ink/40">
            // {experiment.year}
          </span>
        </div>

        <p className="font-switzer max-w-[58ch] text-xs leading-relaxed text-ink/65">
          {summary}
        </p>
      </header>

      {experiment.slug === 'sine-type' && <SineTypeCanvas />}
      {experiment.slug === 'elastic-trails' && <ElasticTrailsSvg />}
      {experiment.slug === 'liquid-glass' && <LiquidGlassSlider />}
      {experiment.slug === 'orbital-type' && <OrbitalTypeCanvas />}
    </section>
  )
}
