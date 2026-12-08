import { createFileRoute } from '@tanstack/react-router'
import { getLocale } from '../../paraglide/runtime.js'

const SITE_URL = 'https://kirdes.me'

export const Route = createFileRoute('/_crt/projects')({
  head: () => {
    const locale = getLocale() === 'fr' ? 'fr' : 'en'
    const isFr = locale === 'fr'
    const title = isFr
      ? 'PROJETS — KIRDES.ME | Cédric Gourville'
      : 'PROJECTS — KIRDES.ME | Cédric Gourville'
    const description = isFr
      ? 'Projets sélectionnés par Cédric Gourville (kirdes).'
      : 'Selected projects by Cédric Gourville (kirdes).'
    const canonical = isFr ? `${SITE_URL}/fr/projects` : `${SITE_URL}/projects`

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
        { rel: 'alternate', hrefLang: 'en', href: `${SITE_URL}/projects` },
        { rel: 'alternate', hrefLang: 'fr', href: `${SITE_URL}/fr/projects` },
        { rel: 'alternate', hrefLang: 'x-default', href: `${SITE_URL}/projects` },
      ],
    }
  },
  component: ProjectsPage,
})

function ProjectsPage() {
  return (
    <section
      aria-label="Projects"
      className="pointer-events-none relative z-10 flex min-h-0 flex-1"
    >
      <h2 className="sr-only">Projects</h2>
    </section>
  )
}
