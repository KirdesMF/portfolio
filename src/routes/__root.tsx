import type { ReactNode } from 'react'
import {
  HeadContent,
  Link,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'
import styleCss from '../styles.css?url'
import { getLocale } from '../paraglide/runtime.js'
import { m } from '../paraglide/messages.js'
import { getPreferences } from '../lib/theme'
import { VhsOverlay } from '../components/VhsOverlay'

export const Route = createRootRoute({
  loader: () => getPreferences(),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'KIRDES.ME' },
    ],
    links: [{ rel: 'stylesheet', href: styleCss }],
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
                  numOctaves="2"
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
        <TanStackRouterDevtools />
        <Scripts />
      </body>
    </html>
  )
}
