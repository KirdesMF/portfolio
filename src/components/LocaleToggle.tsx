import { getLocale, setLocale } from '../paraglide/runtime.js'
import { m } from '../paraglide/messages.js'

const ORDERED_LOCALES = ['fr', 'en'] as const

export function LocaleToggle() {
  const currentLocale = getLocale()

  return (
    <div
      role="group"
      aria-label={m.language_label()}
      className="flex items-center gap-3 text-xs uppercase tracking-wider"
    >
      {ORDERED_LOCALES.map((locale) => {
        const isActive = currentLocale === locale
        return (
          <button
            key={locale}
            type="button"
            aria-pressed={isActive}
            data-selected={isActive || undefined}
            onClick={() => void setLocale(locale)}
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
    </div>
  )
}
