import { createFileRoute } from '@tanstack/react-router'

const SITEMAP_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml"
>
  <url>
    <loc>https://kirdes.dev/</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.dev/" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.dev/fr" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.dev/" />
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://kirdes.dev/fr</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.dev/" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.dev/fr" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.dev/" />
    <changefreq>monthly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://kirdes.dev/lab</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.dev/lab" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.dev/fr/lab" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.dev/lab" />
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://kirdes.dev/fr/lab</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.dev/lab" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.dev/fr/lab" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.dev/lab" />
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://kirdes.dev/play</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.dev/play" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.dev/fr/play" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.dev/play" />
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://kirdes.dev/fr/play</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.dev/play" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.dev/fr/play" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.dev/play" />
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://kirdes.dev/llms.txt</loc>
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
