import { useHotkey } from '@tanstack/react-hotkeys'
import { vhsAudio } from '../lib/vhs-audio'
import { getLocale, setLocale } from '../paraglide/runtime.js'
import { m } from '../paraglide/messages.js'

const ORDERED_LOCALES = ['fr', 'en'] as const

export function LocaleToggle() {
  const currentLocale = getLocale()

  const handleSelect = (locale: (typeof ORDERED_LOCALES)[number]) => {
    vhsAudio.playClick(1040)
    void setLocale(locale)
  }

  useHotkey('L', () => {
    handleSelect(currentLocale === 'fr' ? 'en' : 'fr')
  })

  return (
    <div
      role="group"
      aria-label={m.language_label()}
      aria-keyshortcuts="l"
      className="group flex items-center gap-2.5 text-[11px] uppercase tracking-wider sm:gap-3 sm:text-xs"
    >
      {ORDERED_LOCALES.map((locale) => {
        const isActive = currentLocale === locale
        return (
          <button
            key={locale}
            type="button"
            aria-pressed={isActive}
            data-selected={isActive || undefined}
            onClick={() => handleSelect(locale)}
            className={
              isActive
                ? 'hover-vhs cursor-pointer uppercase text-foreground'
                : 'hover-vhs cursor-pointer uppercase text-foreground/45 transition-colors hover:text-foreground'
            }
          >
            {locale.toUpperCase()}
          </button>
        )
      })}
      <kbd
        aria-hidden="true"
        className="pointer-events-none hidden select-none font-mono text-foreground/40 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none sm:inline"
      >
        [L]
      </kbd>
    </div>
  )
}
