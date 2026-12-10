import { createServerFn } from '@tanstack/react-start'
import {
  getCookie,
  getRequestHeader,
  setCookie,
} from '@tanstack/react-start/server'
import { getClientIp, hashClientKey } from './request-guard'
import type { D1DatabaseLike } from 'cloudflare:workers'

const SEEN_COOKIE = 'kirdes_seen'

const BOT_UA_RE =
  /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|whatsapp|telegrambot|discordbot|linkedinbot|twitterbot|slackbot|headless|lighthouse|playwright|puppeteer|selenium|curl|wget|python|go-http-client|java\/|axios|node-fetch|undici|httpclient|zgrab|censys|shodan|masscan|nikto|nmap|uptime|monitor|probe|bytespider|claudebot|gptbot|chatgpt|ahrefs|semrush|petalbot|mj12/i

const INIT_VISITS_SQL =
  'CREATE TABLE IF NOT EXISTS visits (id INTEGER PRIMARY KEY CHECK (id = 1), count INTEGER NOT NULL DEFAULT 0);'

const INIT_DAILY_HASHES_SQL =
  'CREATE TABLE IF NOT EXISTS visit_daily_hashes (day TEXT NOT NULL, ip_hash TEXT NOT NULL, PRIMARY KEY (day, ip_hash));'

const INSERT_HASH_SQL =
  'INSERT OR IGNORE INTO visit_daily_hashes (day, ip_hash) VALUES (?, ?)'

const PRUNE_HASHES_SQL = 'DELETE FROM visit_daily_hashes WHERE day < ?'

const INCREMENT_SQL =
  'INSERT INTO visits (id, count) VALUES (1, 1) ON CONFLICT(id) DO UPDATE SET count = count + 1 RETURNING count'

const SELECT_SQL = 'SELECT count FROM visits WHERE id = 1'

// Graceful fallback when VISITS_DB is not yet bound (local dev without D1)
let memoryVisits = 0
const memorySeenToday = new Set<string>()
let memoryDay = ''
let tablesReady = false
let lastPrunedDay = ''

async function getVisitsDb(): Promise<D1DatabaseLike | null> {
  try {
    const cf = await import('cloudflare:workers')
    return cf.env.VISITS_DB ?? null
  } catch {
    return null
  }
}

function isLikelyHumanBrowser(): boolean {
  const ua = getRequestHeader('user-agent')?.trim() ?? ''
  if (!ua || !ua.includes('Mozilla/5.0') || BOT_UA_RE.test(ua)) {
    return false
  }

  // Real browsers always send Accept-Language on page navigations
  const acceptLang = getRequestHeader('accept-language')?.trim() ?? ''
  if (!acceptLang) {
    return false
  }

  // Ignore browser link prefetches / previews
  const purpose = (
    getRequestHeader('sec-purpose') ??
    getRequestHeader('purpose') ??
    getRequestHeader('x-purpose') ??
    ''
  ).toLowerCase()
  if (purpose.includes('prefetch') || purpose.includes('preview')) {
    return false
  }

  return true
}

export const getVisitCount = createServerFn({ method: 'GET' }).handler(
  async (): Promise<number> => {
    const today = new Date().toISOString().slice(0, 10)
    const alreadyCountedToday = getCookie(SEEN_COOKIE) === today
    const shouldTryIncrement = !alreadyCountedToday && isLikelyHumanBrowser()
    const ipHash = shouldTryIncrement
      ? await hashClientKey(`visit:${today}`, getClientIp())
      : ''

    const db = await getVisitsDb()

    if (db) {
      try {
        if (!tablesReady) {
          await db.exec(`${INIT_VISITS_SQL} ${INIT_DAILY_HASHES_SQL}`)
          tablesReady = true
        }

        if (shouldTryIncrement) {
          // Prune stale daily IP hashes once per UTC day
          if (lastPrunedDay !== today) {
            lastPrunedDay = today
            await db.prepare(PRUNE_HASHES_SQL).bind(today).run()
          }

          const hashRes = (await db
            .prepare(INSERT_HASH_SQL)
            .bind(today, ipHash)
            .run()) as { meta?: { changes?: number } } | null

          setCookie(SEEN_COOKIE, today, {
            path: '/',
            sameSite: 'lax',
            httpOnly: true,
            secure: true,
            maxAge: 60 * 60 * 24,
          })

          const isNewIpToday = (hashRes?.meta?.changes ?? 0) > 0
          if (isNewIpToday) {
            const next = await db
              .prepare(INCREMENT_SQL)
              .first<number>('count')
            return typeof next === 'number' && Number.isFinite(next) ? next : 1
          }
        }

        const current = await db.prepare(SELECT_SQL).first<number>('count')
        return typeof current === 'number' && Number.isFinite(current)
          ? current
          : 0
      } catch {
        // Fall through to in-memory fallback if D1 query fails
      }
    }

    if (shouldTryIncrement) {
      if (memoryDay !== today) {
        memoryDay = today
        memorySeenToday.clear()
      }
      if (!memorySeenToday.has(ipHash)) {
        memorySeenToday.add(ipHash)
        memoryVisits += 1
      }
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
