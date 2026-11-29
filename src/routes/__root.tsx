import type { ReactNode } from 'react'
import {
  HeadContent,
  Link,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router'
import styleCss from '../styles.css?url'
import { getLocale } from '../paraglide/runtime.js'
import { m } from '../paraglide/messages.js'
import { getPreferences } from '../lib/theme'
import { REDIRECTS } from '../lib/redirects'
import { VhsOverlay } from '../components/VhsOverlay'

const SITE_DESCRIPTION =
  'Cédric Gourville (kirdes) — Design-minded software engineer based in France crafting fullstack web apps, shaders & interactive motion.'

const STRUCTURED_DATA = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Person',
      '@id': 'https://kirdes.me/#person',
      name: 'Cédric Gourville',
      alternateName: 'kirdes',
      url: 'https://kirdes.me',
      email: 'mailto:hello@kirdes.me',
      jobTitle: 'Software Engineer',
      description: SITE_DESCRIPTION,
      address: {
        '@type': 'PostalAddress',
        addressCountry: 'FR',
      },
      knowsLanguage: ['en', 'fr'],
      sameAs: Object.values(REDIRECTS),
    },
    {
      '@type': 'WebSite',
      '@id': 'https://kirdes.me/#website',
      name: 'KIRDES.ME',
      url: 'https://kirdes.me',
      author: { '@id': 'https://kirdes.me/#person' },
      inLanguage: ['en', 'fr'],
    },
  ],
})

export const Route = createRootRoute({
  loader: () => getPreferences(),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'KIRDES.ME' },
      { name: 'description', content: SITE_DESCRIPTION },
    ],
    links: [
      { rel: 'stylesheet', href: styleCss },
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
  }),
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
        className="hover-vhs text-xs uppercase tracking-wider text-foreground/60 hover:text-foreground"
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
            <filter id="vhs-hover-1" x="-20%" y="-10%" width="140%" height="120%">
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
            <filter id="vhs-hover-2" x="-20%" y="-10%" width="140%" height="120%">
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
          className="bg-grain pointer-events-none fixed inset-0 z-40"
        />
        <div
          aria-hidden="true"
          className="vhs-scanlines pointer-events-none fixed inset-x-0 -inset-y-2 z-40"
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
