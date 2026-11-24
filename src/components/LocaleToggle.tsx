import { getLocale, locales, setLocale } from '../paraglide/runtime.js'
import { m } from '../paraglide/messages.js'

export function LocaleToggle() {
  const currentLocale = getLocale()

  return (
    <div
      role="group"
      aria-label={m.language_label()}
      className="inline-flex items-center gap-1 rounded-md border border-foreground/20 p-1"
    >
      {locales.map((locale) => {
        const isActive = currentLocale === locale
        return (
          <button
            key={locale}
            type="button"
            aria-pressed={isActive}
            onClick={() => void setLocale(locale)}
            className={
              isActive
                ? 'cursor-pointer rounded px-2.5 py-1 text-sm font-medium uppercase bg-foreground text-background'
                : 'cursor-pointer rounded px-2.5 py-1 text-sm font-medium uppercase text-foreground/70 hover:text-foreground'
            }
          >
            {locale}
          </button>
        )
      })}
    </div>
  )
}
