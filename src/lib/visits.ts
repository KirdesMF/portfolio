import type { D1DatabaseLike } from 'cloudflare:workers'
import { createServerFn } from '@tanstack/react-start'
import {
  getCookie,
  getRequestHeader,
  setCookie,
} from '@tanstack/react-start/server'

const SEEN_COOKIE = 'kirdes_seen'
const BOT_UA_RE =
  /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|whatsapp|telegrambot|discordbot|linkedinbot|twitterbot|slackbot|headless|lighthouse/i

const INIT_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS visits (id INTEGER PRIMARY KEY CHECK (id = 1), count INTEGER NOT NULL DEFAULT 0);'

const INCREMENT_SQL =
  'INSERT INTO visits (id, count) VALUES (1, 1) ON CONFLICT(id) DO UPDATE SET count = count + 1 RETURNING count'

const SELECT_SQL = 'SELECT count FROM visits WHERE id = 1'

// Graceful fallback when VISITS_DB is not yet bound (local dev without D1)
let memoryVisits = 0
let tableReady = false

async function getVisitsDb(): Promise<D1DatabaseLike | null> {
  try {
    const cf = await import('cloudflare:workers')
    return cf.env?.VISITS_DB ?? null
  } catch {
    return null
  }
}

export const getVisitCount = createServerFn({ method: 'GET' }).handler(
  async (): Promise<number> => {
    const ua = getRequestHeader('user-agent') ?? ''
    const isBot = BOT_UA_RE.test(ua)
    const today = new Date().toISOString().slice(0, 10)
    const alreadyCountedToday = getCookie(SEEN_COOKIE) === today
    const shouldIncrement = !isBot && !alreadyCountedToday

    const db = await getVisitsDb()

    if (db) {
      try {
        if (!tableReady) {
          await db.exec(INIT_TABLE_SQL)
          tableReady = true
        }

        if (shouldIncrement) {
          const next = await db.prepare(INCREMENT_SQL).first<number>('count')
          setCookie(SEEN_COOKIE, today, {
            path: '/',
            sameSite: 'lax',
            httpOnly: true,
            maxAge: 60 * 60 * 24,
          })
          return typeof next === 'number' && Number.isFinite(next) ? next : 1
        }

        const current = await db.prepare(SELECT_SQL).first<number>('count')
        return typeof current === 'number' && Number.isFinite(current)
          ? current
          : 0
      } catch {
        // Fall through to in-memory fallback if D1 query fails
      }
    }

    if (shouldIncrement) {
      memoryVisits += 1
      setCookie(SEEN_COOKIE, today, {
        path: '/',
        sameSite: 'lax',
        httpOnly: true,
        maxAge: 60 * 60 * 24,
      })
    }

    return Math.max(1, memoryVisits)
  },
)
