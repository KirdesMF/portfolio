import { createFileRoute } from '@tanstack/react-router'

const SITEMAP_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml"
>
  <url>
    <loc>https://kirdes.me/</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.me/" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.me/fr" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.me/" />
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://kirdes.me/fr</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.me/" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.me/fr" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.me/" />
    <changefreq>monthly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://kirdes.me/projects</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.me/projects" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.me/fr/projects" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.me/projects" />
    <changefreq>monthly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://kirdes.me/fr/projects</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.me/projects" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.me/fr/projects" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.me/projects" />
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://kirdes.me/about</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.me/about" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.me/fr/about" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.me/about" />
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://kirdes.me/fr/about</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.me/about" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.me/fr/about" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.me/about" />
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://kirdes.me/lab</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.me/lab" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.me/fr/lab" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.me/lab" />
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://kirdes.me/fr/lab</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.me/lab" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.me/fr/lab" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.me/lab" />
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://kirdes.me/play</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.me/play" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.me/fr/play" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.me/play" />
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://kirdes.me/fr/play</loc>
    <xhtml:link rel="alternate" hreflang="en" href="https://kirdes.me/play" />
    <xhtml:link rel="alternate" hreflang="fr" href="https://kirdes.me/fr/play" />
    <xhtml:link rel="alternate" hreflang="x-default" href="https://kirdes.me/play" />
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://kirdes.me/llms.txt</loc>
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
