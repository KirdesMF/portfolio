import { useEffect, useState } from 'react'
import { useLoaderData, useRouter } from '@tanstack/react-router'
import { setTheme, type Theme } from '../lib/theme'
import { m } from '../paraglide/messages.js'

export function ThemeToggle() {
  const initialTheme = useLoaderData({ from: '__root__' })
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
      className="inline-flex items-center gap-1 rounded-md border border-foreground/20 p-1"
    >
      {themes.map(({ value, label }) => {
        const isActive = activeTheme === value
        return (
          <button
            key={value}
            type="button"
            aria-pressed={isActive}
            onClick={() => void handleSelect(value)}
            className={
              isActive
                ? 'cursor-pointer rounded px-2.5 py-1 text-sm font-medium bg-foreground text-background'
                : 'cursor-pointer rounded px-2.5 py-1 text-sm font-medium text-foreground/70 hover:text-foreground'
            }
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}
