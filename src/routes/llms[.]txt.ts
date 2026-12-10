import { createFileRoute } from '@tanstack/react-router'
import { LAB_EXPERIMENTS } from '../lib/lab-registry'
import { REDIRECTS } from '../lib/redirects'

const LAB_LIST = LAB_EXPERIMENTS.map(
  (exp) =>
    `- ${exp.index} ${exp.title} (https://kirdes.dev/lab/${exp.slug}) — ${exp.summaryEn}`,
).join('\n')

const LLMS_TXT = `# KIRDES.DEV — Cédric Gourville

> Design-minded software engineer based in France. Crafting fullstack web & mobile apps, interactive motion, and AI agent workflows.

## About

- Name: Cédric Gourville (kirdes)
- Role: Software & Design Engineer (Fullstack, Frontend Architecture, Creative Development)
- Experience: 6+ years exploring and shipping on the web (since 2019); previously Frontend Engineer at AssessFirst (https://www.assessfirst.com); built the entire Annuaire-TIH.fr platform end-to-end (https://annuaire-tih.fr)
- Focus: Design engineering, interactive motion, AI agent orchestration & tooling
- Exploring: Rive (https://rive.app), gamedev
- Location: France (Europe/Paris, CET/CEST)
- Status: Open to work — freelance or full-time, remote or on-site
- Languages: English, French

## Links

- Website: https://kirdes.dev
- Lab (Interactive Experiments): https://kirdes.dev/lab
- Signal Galaga (Arcade): https://kirdes.dev/play
- GitHub: ${REDIRECTS['/github']}
- X (Twitter): ${REDIRECTS['/x']}
- LinkedIn: ${REDIRECTS['/linkedin']}
- Email: mailto:hello@kirdes.dev

## Lab Experiments

${LAB_LIST}

## Portfolio Architecture

KIRDES.DEV is a minimalist retro CRT / VHS interactive portfolio built with:
- TanStack Start (React 19, SSR) deployed on Cloudflare Workers & D1
- TypeGPU / WebGPU custom 3D artifacts, depth-parallax smoke, velocity refractive lens, CRT magnet & degauss, and 4 live raster modes (Bayer, Halftone, ASCII, Contour)
- GPU-warped center-stage text layer with semantic DOM fallback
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
