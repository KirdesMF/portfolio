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
import { getTheme } from '../lib/theme'
import { MousePosition } from '../components/MousePosition'

export const Route = createRootRoute({
  loader: () => getTheme(),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: m.title() },
    ],
    links: [{ rel: 'stylesheet', href: styleCss }],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
})

function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      <p className="text-sm font-medium text-foreground/60">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">
        {m.not_found_title()}
      </h1>
      <Link
        to="/"
        className="rounded-md border border-foreground/20 px-3 py-1.5 text-sm font-medium hover:bg-foreground hover:text-background"
      >
        {m.back_home()}
      </Link>
    </main>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  const theme = Route.useLoaderData()

  return (
    <html lang={getLocale()} data-theme={theme === 'system' ? undefined : theme}>
      <head>
        <HeadContent />
      </head>
      <body>
        <MousePosition />
        {children}
        <TanStackRouterDevtools />
        <Scripts />
      </body>
    </html>
  )
}
