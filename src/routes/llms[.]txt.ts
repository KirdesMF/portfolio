import { createFileRoute } from '@tanstack/react-router'
import { REDIRECTS } from '../lib/redirects'

const LLMS_TXT = `# KIRDES.ME — Cédric Gourville

> Design-minded software engineer based in France. Crafting fullstack web & mobile apps with mindful, interactive motion.

## About

- Name: Cédric Gourville (kirdes)
- Role: Software Engineer / Design Engineer / Fullstack Engineer / Creative Developer
- Experience: Previously Frontend Engineer at AssessFirst (https://www.assessfirst.com)
- Exploring: Rive (https://rive.app), interactive motion, gaming
- Location: France (Europe/Paris timezone)
- Status: Open to work — freelance or full-time, remote
- Languages: English, French

## Links

- Website: https://kirdes.me
- Signal Galaga (Arcade): https://kirdes.me/play
- GitHub: ${REDIRECTS['/github']}
- X (Twitter): ${REDIRECTS['/x']}
- LinkedIn: ${REDIRECTS['/linkedin']}
- Email: mailto:hello@kirdes.me

## Portfolio Architecture

KIRDES.ME is a minimalist retro CRT / VHS interactive portfolio built with:
- TanStack Start (React 19, SSR) deployed on Cloudflare Workers & D1
- TypeGPU / WebGPU custom 3D artifacts, depth-parallax smoke, velocity refractive lens, CRT magnet & degauss, and 4 live raster modes (Bayer, Halftone, ASCII, Contour)
- GPU-warped center-stage text & graffiti layer with semantic DOM fallback
- Tailwind CSS v4 with OKLCH light-dark() themes (including 2-ink Zine & Prism palettes) & SSR cookie persistence
- Paraglide JS internationalization (English & French)
- Procedural Web Audio API CRT/VHS sound engine & live oscilloscope signal modulator
- Fullscreen WebGPU-rasterized Galaga arcade game (/play) with 4 live raster modes, dynamic cloud lighting, procedural VHS arcade audio, and Cloudflare D1 high-score leaderboard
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
