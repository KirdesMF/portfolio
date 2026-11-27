import { useEffect, useState } from 'react'
import { useLoaderData, useRouter } from '@tanstack/react-router'
import { setTheme, type Theme } from '../lib/theme'
import { m } from '../paraglide/messages.js'

export function ThemeToggle() {
  const { theme: initialTheme } = useLoaderData({ from: '__root__' })
  const router = useRouter()
  const [activeTheme, setActiveTheme] = useState<Theme>(initialTheme)

  useEffect(() => {
    setActiveTheme(initialTheme)
  }, [initialTheme])

  const themes: readonly { value: Theme; label: string }[] = [
    { value: 'light', label: m.theme_light() },
    { value: 'dark', label: m.theme_dark() },
    { value: 'system', label: m.theme_system() },
  ]

  async function handleSelect(next: Theme) {
    setActiveTheme(next)

    if (next === 'system') {
      delete document.documentElement.dataset.theme
    } else {
      document.documentElement.dataset.theme = next
    }

    await setTheme({ data: next })
    await router.invalidate()
  }

  return (
    <div
      role="group"
      aria-label={m.theme_label()}
      className="flex flex-wrap items-center gap-3 text-xs uppercase tracking-wider"
    >
      {themes.map(({ value, label }) => {
        const isActive = activeTheme === value
        return (
          <button
            key={value}
            type="button"
            aria-pressed={isActive}
            data-selected={isActive || undefined}
            onClick={() => void handleSelect(value)}
            className={
              isActive
                ? 'hover-vhs cursor-pointer uppercase text-foreground'
                : 'hover-vhs cursor-pointer uppercase text-foreground/45 transition-colors hover:text-foreground'
            }
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}
