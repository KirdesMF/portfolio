import { createFileRoute } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { useEffect } from 'react'
import { gpuTextStore, notifyGpuTextDirty } from '../../lib/gpu-text-layer'
import { getLocale } from '../../paraglide/runtime.js'

const SITE_URL = 'https://kirdes.me'

export const Route = createFileRoute('/_crt/lab')({
  head: () => {
    const locale = getLocale() === 'fr' ? 'fr' : 'en'
    const isFr = locale === 'fr'
    const title = isFr
      ? 'LAB — KIRDES.ME | Expériences & Démos'
      : 'LAB — KIRDES.ME | Experiments & Demos'
    const description = isFr
      ? 'Expériences interactives, shaders WebGPU, Rive et études de motion par Cédric Gourville (kirdes).'
      : 'Interactive experiments, WebGPU shaders, Rive, and motion studies by Cédric Gourville (kirdes).'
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
  component: LabPage,
})

function LabPage() {
  const gpuTextActive = useStore(gpuTextStore, (s) => s.active)

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => notifyGpuTextDirty())
    return () => window.cancelAnimationFrame(raf)
  }, [gpuTextActive])

  return (
    <section
      aria-labelledby="lab-heading"
      className="pointer-events-none relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 text-center"
    >
      <h2 id="lab-heading" className="sr-only">
        Lab — Interactive experiments, shaders, and motion demos
      </h2>

      <div
        aria-hidden="true"
        data-gpu-text="poster"
        className={[
          'flex flex-col items-center gap-3',
          gpuTextActive ? 'opacity-0' : '',
        ].join(' ')}
      >
        <div data-gpu-row="0">
          <span
            data-gpu-line=""
            className="font-display whitespace-nowrap text-[clamp(3rem,min(16vw,14vh),8.5rem)] font-normal uppercase leading-[0.88] tracking-[0.02em] text-foreground"
          >
            LAB
          </span>
        </div>
        <div data-gpu-row="1">
          <span
            data-gpu-line=""
            className="text-3xs uppercase tracking-[0.22em] text-foreground/45 sm:text-2xs"
          >
            CH 00 · EXPERIMENTS · SHADERS · MOTION
          </span>
        </div>
      </div>
    </section>
  )
}
