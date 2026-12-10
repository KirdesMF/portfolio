import { createFileRoute } from '@tanstack/react-router'
import { LAB_EXPERIMENTS } from '../lib/lab-registry'

const SITE_URL = 'https://kirdes.dev'

function buildUrlEntry(
  path: string,
  priorityEn: string,
  priorityFr: string,
  changefreq = 'monthly',
): string {
  const enHref = `${SITE_URL}${path}`
  const frHref = path === '/' ? `${SITE_URL}/fr` : `${SITE_URL}/fr${path}`
  const alternates = `    <xhtml:link rel="alternate" hreflang="en" href="${enHref}" />
    <xhtml:link rel="alternate" hreflang="fr" href="${frHref}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${enHref}" />`

  return `  <url>
    <loc>${enHref}</loc>
${alternates}
    <changefreq>${changefreq}</changefreq>
    <priority>${priorityEn}</priority>
  </url>
  <url>
    <loc>${frHref}</loc>
${alternates}
    <changefreq>${changefreq}</changefreq>
    <priority>${priorityFr}</priority>
  </url>`
}

const STATIC_ENTRIES = [
  buildUrlEntry('/', '1.0', '0.9'),
  buildUrlEntry('/lab', '0.8', '0.7'),
  buildUrlEntry('/play', '0.7', '0.6'),
]

const LAB_ENTRIES = LAB_EXPERIMENTS.map((exp) =>
  buildUrlEntry(`/lab/${exp.slug}`, '0.7', '0.6'),
)

const SITEMAP_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml"
>
${STATIC_ENTRIES.join('\n')}
${LAB_ENTRIES.join('\n')}
  <url>
    <loc>${SITE_URL}/llms.txt</loc>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
</urlset>
`

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: () =>
        new Response(SITEMAP_XML, {
          status: 200,
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
          },
        }),
    },
  },
})
