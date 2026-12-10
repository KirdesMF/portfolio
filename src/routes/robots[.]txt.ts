import { createFileRoute } from '@tanstack/react-router'

const ROBOTS_TXT = `User-agent: *
Allow: /

Sitemap: https://kirdes.dev/sitemap.xml
`

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: () =>
        new Response(ROBOTS_TXT, {
          status: 200,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, max-age=86400',
          },
        }),
    },
  },
})
