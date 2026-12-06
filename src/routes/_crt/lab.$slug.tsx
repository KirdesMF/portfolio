import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { useState } from 'react'
import { PhosphorFlowCanvas } from '../../components/lab/PhosphorFlowCanvas'
import { ReactionDiffusionCanvas } from '../../components/lab/ReactionDiffusionCanvas'
import { recordLabPreview } from '../../lib/lab-capture'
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
  const [recState, setRecState] = useState<'idle' | 'rec' | 'saved' | 'err'>(
    'idle',
  )

  const handleDevCapture = async () => {
    if (!experiment || recState === 'rec') return
    setRecState('rec')
    try {
      await recordLabPreview(experiment.slug, 4000)
      setRecState('saved')
      window.setTimeout(() => setRecState('idle'), 2600)
    } catch {
      setRecState('err')
      window.setTimeout(() => setRecState('idle'), 2600)
    }
  }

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

  return (
    <section
      aria-label={experiment.title}
      className="relative z-10 flex min-h-0 flex-1 flex-col gap-2 py-2 sm:py-3"
    >
      <div
        role="group"
        className={[
          'flex items-center justify-between gap-3 text-3xs uppercase tracking-[0.2em] sm:text-2xs',
          isExiting ? 'animate-hud-out' : 'animate-hud-in',
        ].join(' ')}
        style={{ animationDelay: isExiting ? '0ms' : '150ms' }}
      >
        <button
          type="button"
          onClick={goBack}
          className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer text-foreground/55 transition-colors hover:text-foreground"
        >
          ← LAB
        </button>
        <div className="flex items-center gap-2 text-foreground/75">
          <span className="tabular-nums text-foreground/35">
            {experiment.index}
          </span>
          <span>{experiment.title}</span>
        </div>
        <div className="flex items-center gap-3">
          {import.meta.env.DEV && (
            <button
              type="button"
              onClick={() => void handleDevCapture()}
              disabled={recState === 'rec'}
              className="hover:animate-vhs-glitch cursor-pointer text-foreground/65 transition-colors hover:text-foreground disabled:cursor-wait"
            >
              {recState === 'rec'
                ? '[ ● REC... ]'
                : recState === 'saved'
                  ? '[ SAVED ✓ ]'
                  : recState === 'err'
                    ? '[ REC ERR ]'
                    : '[ ● REC 4S ]'}
            </button>
          )}
          <span className="tabular-nums text-foreground/35">
            {experiment.year}
          </span>
        </div>
      </div>

      <div
        className={[
          'relative min-h-0 flex-1 overflow-hidden border border-foreground/15',
          isExiting ? 'animate-crt-collapse' : 'animate-crt-unfold',
        ].join(' ')}
      >
        {experiment.slug === 'reaction-diffusion' && (
          <ReactionDiffusionCanvas />
        )}
        {experiment.slug === 'phosphor-flow' && <PhosphorFlowCanvas />}
      </div>
    </section>
  )
}
