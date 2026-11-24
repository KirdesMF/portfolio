import { createFileRoute } from '@tanstack/react-router'
import { LocaleToggle } from '../components/LocaleToggle'
import { ThemeToggle } from '../components/ThemeToggle'
import { m } from '../paraglide/messages.js'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main className="min-h-screen p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{m.title()}</h1>
        <div className="flex items-center gap-2">
          <LocaleToggle />
          <ThemeToggle />
        </div>
      </header>
    </main>
  )
}
