import { Link, createFileRoute } from '@tanstack/react-router'
import { LAB_EXPERIMENTS } from '../../lib/lab-registry'
import { getLocale } from '../../paraglide/runtime.js'

const SITE_URL = 'https://kirdes.dev'

export const Route = createFileRoute('/_crt/lab/')({
  head: () => {
    const locale = getLocale() === 'fr' ? 'fr' : 'en'
    const isFr = locale === 'fr'
    const title = isFr
      ? 'LAB — KIRDES.DEV | Expériences & Démos'
      : 'LAB — KIRDES.DEV | Experiments & Demos'
    const description = isFr
      ? 'Expériences interactives, shaders WebGPU, SVG et études de motion par Cédric Gourville (kirdes).'
      : 'Interactive experiments, WebGPU shaders, SVG, and motion studies by Cédric Gourville (kirdes).'
    const canonical = isFr ? `${SITE_URL}/fr/lab` : `${SITE_URL}/lab`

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
        { rel: 'alternate', hrefLang: 'en', href: `${SITE_URL}/lab` },
        { rel: 'alternate', hrefLang: 'fr', href: `${SITE_URL}/fr/lab` },
        { rel: 'alternate', hrefLang: 'x-default', href: `${SITE_URL}/lab` },
      ],
    }
  },
  component: LabIndexPage,
})

function LabIndexPage() {
  return (
    <section
      aria-label="Lab — Interactive experiments"
      className="pointer-events-none relative z-10 flex min-h-0 flex-1"
    >
      <h2 className="sr-only">Lab — Interactive experiments</h2>
      <nav aria-label="Lab experiments" className="sr-only">
        <ul>
          {LAB_EXPERIMENTS.map((exp) => (
            <li key={exp.slug}>
              <Link to="/lab/$slug" params={{ slug: exp.slug }}>
                {exp.index} — {exp.title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  )
}
