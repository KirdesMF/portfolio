import { useHotkey } from '@tanstack/react-hotkeys'
import { useLoaderData } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { runThemeTransition } from '../lib/theme-transition'
import { m } from '../paraglide/messages.js'
import type { Theme } from '../lib/theme'

const THEME_ORDER: ReadonlyArray<Theme> = ['light', 'dark', 'system']

function persistThemeCookie(next: Theme) {
  if (next === 'system') {
    document.cookie = 'theme=; path=/; SameSite=Lax; Max-Age=0'
  } else {
    document.cookie = `theme=${next}; path=/; SameSite=Lax; Max-Age=31536000`
  }
}

export function ThemeToggle() {
  const { theme: initialTheme } = useLoaderData({ from: '__root__' })
  const [activeTheme, setActiveTheme] = useState<Theme>(initialTheme)

  useEffect(() => {
    setActiveTheme(initialTheme)
  }, [initialTheme])

  const themes: ReadonlyArray<{ value: Theme; label: string }> = [
    { value: 'light', label: m.theme_light() },
    { value: 'dark', label: m.theme_dark() },
    { value: 'system', label: m.theme_system() },
  ]

  function handleSelect(next: Theme) {
    if (next === activeTheme) return

    persistThemeCookie(next)

    runThemeTransition(() => {
      setActiveTheme(next)

      if (next === 'system') {
        delete document.documentElement.dataset.theme
      } else {
        document.documentElement.dataset.theme = next
      }
    })
  }

  useHotkey('M', () => {
    const next =
      THEME_ORDER[(THEME_ORDER.indexOf(activeTheme) + 1) % THEME_ORDER.length]
    handleSelect(next)
  })

  return (
    <div
      role="group"
      aria-label={m.theme_label()}
      aria-keyshortcuts="m"
      className="group/row flex flex-wrap items-center gap-x-2 gap-y-0.5 text-2xs uppercase tracking-wider sm:gap-3"
    >
      {themes.map(({ value, label }) => {
        const isActive = activeTheme === value
        return (
          <button
            key={value}
            type="button"
            aria-pressed={isActive}
            data-selected={isActive || undefined}
            onClick={() => handleSelect(value)}
            className={
              isActive
                ? 'vhs-strike hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer uppercase text-foreground'
                : 'vhs-strike hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer uppercase text-foreground/45 transition-colors hover:text-foreground'
            }
          >
            {label}
          </button>
        )
      })}
      <kbd
        aria-hidden="true"
        className="pointer-events-none hidden select-none font-mono text-foreground/40 opacity-0 transition-opacity duration-150 group-hover/row:opacity-100 group-focus-within/row:opacity-100 motion-reduce:transition-none sm:inline"
      >
        [M]
      </kbd>
    </div>
  )
}
