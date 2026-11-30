import { createFileRoute } from '@tanstack/react-router'
import { REDIRECTS } from '../lib/redirects'

const LLMS_TXT = `# KIRDES.ME — Cédric Gourville

> Design-minded software engineer based in France. Crafting fullstack web & mobile apps with mindful, interactive motion.

## About

- Name: Cédric Gourville (kirdes)
- Role: Software Engineer / Design Engineer / Fullstack Engineer / Creative Developer
- Experience: Previously Frontend Engineer at AssessFirst (3 years)
- Location: France (Europe/Paris timezone)
- Status: Looking for next full-time role or freelance mission
- Languages: English, French

## Links

- Website: https://kirdes.me
- GitHub: ${REDIRECTS['/github']}
- X (Twitter): ${REDIRECTS['/x']}
- LinkedIn: ${REDIRECTS['/linkedin']}
- Email: mailto:hello@kirdes.me

## Portfolio Architecture

KIRDES.ME is a minimalist retro CRT / VHS interactive portfolio built with:
- TanStack Start (React 19, SSR) deployed on Cloudflare Workers
- TypeGPU / WebGPU custom Bayer-dithered 3D eyeball & depth-parallax smoke shader
- Tailwind CSS v4 with OKLCH light-dark() themes & SSR cookie persistence
- Paraglide JS internationalization (English & French)
- Procedural Web Audio API CRT/VHS sound engine & live oscilloscope signal modulator
`

export const Route = createFileRoute('/llms.txt')({
  server: {
    handlers: {
      GET: () =>
        new Response(LLMS_TXT, {
          status: 200,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
          },
        }),
    },
  },
})
