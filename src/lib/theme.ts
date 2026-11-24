import { createServerFn } from '@tanstack/react-start'
import {
  deleteCookie,
  getCookie,
  setCookie,
} from '@tanstack/react-start/server'

export type Theme = 'light' | 'dark' | 'system'

const THEME_COOKIE = 'theme'

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark' || value === 'system'
}

export const getTheme = createServerFn({ method: 'GET' }).handler((): Theme => {
  const value = getCookie(THEME_COOKIE)
  return value === 'light' || value === 'dark' ? value : 'system'
})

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
