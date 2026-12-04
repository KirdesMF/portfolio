import { createServerFn } from '@tanstack/react-start'
import {
  deleteCookie,
  getCookie,
  setCookie,
} from '@tanstack/react-start/server'

export type Theme = 'light' | 'dark' | 'system'

export const PALETTES = [
  'mono',
  'phosphor',
  'amber',
  'cobalt',
  'crimson',
  'violet',
  'riso',
  'zine',
  'prism',
] as const

export type Palette = (typeof PALETTES)[number]

export interface Preferences {
  theme: Theme
  palette: Palette
}

export const DEFAULT_PALETTE: Palette = 'mono'

const THEME_COOKIE = 'theme'
const PALETTE_COOKIE = 'palette'

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark' || value === 'system'
}

function isPalette(value: unknown): value is Palette {
  return (
    typeof value === 'string' &&
    (PALETTES as ReadonlyArray<string>).includes(value)
  )
}

export const getPreferences = createServerFn({ method: 'GET' }).handler(
  (): Preferences => {
    const rawTheme = getCookie(THEME_COOKIE)
    const rawPalette = getCookie(PALETTE_COOKIE)

    return {
      theme: rawTheme === 'light' || rawTheme === 'dark' ? rawTheme : 'system',
      palette: isPalette(rawPalette) ? rawPalette : DEFAULT_PALETTE,
    }
  },
)

export const setTheme = createServerFn({ method: 'POST' })
  .validator((data: Theme): Theme => {
    if (!isTheme(data)) {
      throw new Error('Invalid theme')
    }
    return data
  })
  .handler(({ data }) => {
    if (data === 'system') {
      deleteCookie(THEME_COOKIE, { path: '/' })
    } else {
      setCookie(THEME_COOKIE, data, {
        path: '/',
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 365,
      })
    }
    return data
  })

export const setPalette = createServerFn({ method: 'POST' })
  .validator((data: Palette): Palette => {
    if (!isPalette(data)) {
      throw new Error('Invalid palette')
    }
    return data
  })
  .handler(({ data }) => {
    if (data === DEFAULT_PALETTE) {
      deleteCookie(PALETTE_COOKIE, { path: '/' })
    } else {
      setCookie(PALETTE_COOKIE, data, {
        path: '/',
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 365,
      })
    }
    return data
  })
