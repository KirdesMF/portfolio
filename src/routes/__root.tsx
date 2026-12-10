import {
  HeadContent,
  Link,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router'
import { VhsOverlay } from '../components/VhsOverlay'
import { REDIRECTS } from '../lib/redirects'
import { getPreferences } from '../lib/theme'
import { m } from '../paraglide/messages.js'
import { getLocale } from '../paraglide/runtime.js'
import styleCss from '../styles.css?url'
import type { ReactNode } from 'react'

const SITE_URL = 'https://kirdes.dev'
const OG_IMAGE_URL = `${SITE_URL}/og.jpg`

const SEO_COPY = {
  en: {
    title: 'KIRDES.DEV — Cédric Gourville | Software & Design Engineer',
    description:
      'Cédric Gourville (kirdes) — Design-minded software engineer based in France crafting fullstack web & mobile apps, interactive motion, and AI agent workflows.',
    ogLocale: 'en_US',
    ogLocaleAlternate: 'fr_FR',
    ogImageAlt:
      'KIRDES.DEV — Cédric Gourville, Software & Design Engineer CRT portfolio',
    canonical: `${SITE_URL}/`,
  },
  fr: {
    title: 'KIRDES.DEV — Cédric Gourville | Ingénieur Software & Design',
    description:
      'Cédric Gourville (kirdes) — Ingénieur logiciel à sensibilité design basé en France, concevant des apps web & mobiles fullstack, du motion interactif et des workflows d’agents IA.',
    ogLocale: 'fr_FR',
    ogLocaleAlternate: 'en_US',
    ogImageAlt:
      'KIRDES.DEV — Cédric Gourville, portfolio CRT Ingénieur Software & Design',
    canonical: `${SITE_URL}/fr`,
  },
} as const

const STRUCTURED_DATA = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Person',
      '@id': `${SITE_URL}/#person`,
      name: 'Cédric Gourville',
      alternateName: 'kirdes',
      url: SITE_URL,
      image: OG_IMAGE_URL,
      email: 'mailto:hello@kirdes.dev',
      jobTitle: 'Software & Design Engineer',
      description: SEO_COPY.en.description,
      address: {
        '@type': 'PostalAddress',
        addressCountry: 'FR',
      },
      knowsLanguage: ['en', 'fr'],
      knowsAbout: [
        'TypeScript',
        'React',
        'TanStack Start',
        'Fullstack Web Development',
        'Mobile Apps',
        'Design Engineering',
        'Frontend Architecture',
        'Interactive Motion',
        'AI Agent Orchestration',
      ],
      sameAs: Object.values(REDIRECTS),
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: 'KIRDES.DEV',
      url: SITE_URL,
      author: { '@id': `${SITE_URL}/#person` },
      inLanguage: ['en', 'fr'],
    },
    {
      '@type': 'ProfilePage',
      '@id': `${SITE_URL}/#profilepage`,
      url: SITE_URL,
      name: SEO_COPY.en.title,
      isPartOf: { '@id': `${SITE_URL}/#website` },
      mainEntity: { '@id': `${SITE_URL}/#person` },
      inLanguage: ['en', 'fr'],
    },
  ],
})

export const Route = createRootRoute({
  loader: () => getPreferences(),
  head: () => {
    const locale = getLocale() === 'fr' ? 'fr' : 'en'
    const seo = SEO_COPY[locale]

    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { title: seo.title },
        { name: 'description', content: seo.description },
        { name: 'author', content: 'Cédric Gourville' },
        { name: 'robots', content: 'index, follow' },
        {
          name: 'theme-color',
          content: '#ffffff',
          media: '(prefers-color-scheme: light)',
        },
        {
          name: 'theme-color',
          content: '#1c1c1c',
          media: '(prefers-color-scheme: dark)',
        },
        // Open Graph
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'KIRDES.DEV' },
        { property: 'og:title', content: seo.title },
        { property: 'og:description', content: seo.description },
        { property: 'og:url', content: seo.canonical },
        { property: 'og:locale', content: seo.ogLocale },
        { property: 'og:locale:alternate', content: seo.ogLocaleAlternate },
        { property: 'og:image', content: OG_IMAGE_URL },
        { property: 'og:image:type', content: 'image/jpeg' },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:image:alt', content: seo.ogImageAlt },
        // Twitter / X Card
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:site', content: '@kirdes_me' },
        { name: 'twitter:creator', content: '@kirdes_me' },
        { name: 'twitter:title', content: seo.title },
        { name: 'twitter:description', content: seo.description },
        { name: 'twitter:image', content: OG_IMAGE_URL },
        { name: 'twitter:image:alt', content: seo.ogImageAlt },
      ],
      links: [
        { rel: 'stylesheet', href: styleCss },
        { rel: 'canonical', href: seo.canonical },
        { rel: 'alternate', hrefLang: 'en', href: `${SITE_URL}/` },
        { rel: 'alternate', hrefLang: 'fr', href: `${SITE_URL}/fr` },
        { rel: 'alternate', hrefLang: 'x-default', href: `${SITE_URL}/` },
        {
          rel: 'icon',
          type: 'image/png',
          sizes: '96x96',
          href: '/favicon-head-light.png',
          media: '(prefers-color-scheme: light)',
        },
        {
          rel: 'icon',
          type: 'image/png',
          sizes: '96x96',
          href: '/favicon-head-dark.png',
          media: '(prefers-color-scheme: dark)',
        },
        { rel: 'manifest', href: '/site.webmanifest' },
        {
          rel: 'alternate',
          type: 'text/plain',
          href: '/llms.txt',
          title: 'LLMs',
        },
      ],
      scripts: [
        {
          type: 'application/ld+json',
          children: STRUCTURED_DATA,
        },
      ],
    }
  },
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
})

function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      <p className="text-xs text-foreground/50">404</p>
      <h1 className="text-sm uppercase tracking-widest">
        {m.not_found_title()}
      </h1>
      <Link
        to="/"
        className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-xs uppercase tracking-wider text-foreground/60 hover:text-foreground"
      >
        {m.back_home()}
      </Link>
    </main>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  const { theme, palette } = Route.useLoaderData()

  return (
    <html
      lang={getLocale()}
      data-theme={theme === 'system' ? undefined : theme}
      data-palette={palette === 'mono' ? undefined : palette}
    >
      <head>
        <HeadContent />
      </head>
      <body>
        <svg
          aria-hidden="true"
          className="pointer-events-none fixed h-0 w-0 overflow-hidden"
        >
          <defs>
            {[1, 2, 3, 4].map((seed) => (
              <filter key={seed} id={`boil-${seed}`}>
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.032"
                  numOctaves="1"
                  seed={seed}
                  result="noise"
                />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="noise"
                  scale="2"
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              </filter>
            ))}
            <filter
              id="vhs-hover-1"
              x="-20%"
              y="-10%"
              width="140%"
              height="120%"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.001 0.38"
                numOctaves="1"
                seed="11"
                result="slice"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="slice"
                scale="6"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
            <filter
              id="vhs-hover-2"
              x="-20%"
              y="-10%"
              width="140%"
              height="120%"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.001 0.55"
                numOctaves="1"
                seed="29"
                result="slice"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="slice"
                scale="10"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>
        <div
          aria-hidden="true"
          className="bg-grain pointer-events-none fixed inset-0 z-40 opacity-4"
        />
        <div
          aria-hidden="true"
          className="vhs-scanlines animate-vhs-scanlines pointer-events-none fixed inset-x-0 -inset-y-2 z-40 will-change-transform"
        />
        <VhsOverlay />
        <div
          aria-hidden="true"
          className="vhs-vignette pointer-events-none fixed inset-0 z-40"
        />
        <div className="vhs-content">{children}</div>
        <Scripts />
      </body>
    </html>
  )
}
