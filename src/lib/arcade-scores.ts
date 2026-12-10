import { createServerFn } from '@tanstack/react-start'
import {
  getClientIp,
  hashClientKey,
  isAllowedMutationOrigin,
} from './request-guard'
import type { D1DatabaseLike } from 'cloudflare:workers'

export interface ArcadeScoreEntry {
  initials: string
  score: number
  stage: number
}

const MAX_SCORE = 500_000
const RATE_WINDOW_MS = 10 * 60 * 1000 // 10 minutes
const MAX_SUBMISSIONS_PER_WINDOW = 5

const INIT_SCORES_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS arcade_scores (id INTEGER PRIMARY KEY AUTOINCREMENT, initials TEXT NOT NULL, score INTEGER NOT NULL, stage INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL)'

const INIT_RATE_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS arcade_rate_limits (id INTEGER PRIMARY KEY AUTOINCREMENT, ip_hash TEXT NOT NULL, created_at INTEGER NOT NULL)'

const TOP_SCORES_SQL =
  'SELECT initials, score, stage FROM arcade_scores ORDER BY score DESC, id ASC LIMIT 5'

const INSERT_SCORE_SQL =
  'INSERT INTO arcade_scores (initials, score, stage, created_at) VALUES (?, ?, ?, ?)'

const PRUNE_SCORES_SQL =
  'DELETE FROM arcade_scores WHERE id NOT IN (SELECT id FROM arcade_scores ORDER BY score DESC, id ASC LIMIT 50)'

const COUNT_RECENT_SQL =
  'SELECT COUNT(*) AS cnt FROM arcade_rate_limits WHERE ip_hash = ? AND created_at > ?'

const INSERT_RATE_SQL =
  'INSERT INTO arcade_rate_limits (ip_hash, created_at) VALUES (?, ?)'

const PRUNE_RATE_SQL = 'DELETE FROM arcade_rate_limits WHERE created_at <= ?'

// In-memory fallback for local dev without Cloudflare D1 bound
let memoryScores: Array<ArcadeScoreEntry> = [
  { initials: 'KRD', score: 12400, stage: 3 },
  { initials: 'VHS', score: 8650, stage: 2 },
  { initials: 'CRT', score: 5200, stage: 2 },
  { initials: 'GPU', score: 3100, stage: 1 },
  { initials: 'BYR', score: 1500, stage: 1 },
]
const memoryRateLog = new Map<string, Array<number>>()
let tablesReady = false

async function getDb(): Promise<D1DatabaseLike | null> {
  try {
    const cf = await import('cloudflare:workers')
    return cf.env.VISITS_DB ?? null
  } catch {
    return null
  }
}

function sanitizeInitials(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3)
  return cleaned.padEnd(3, 'A')
}

async function fetchTopScores(
  db: D1DatabaseLike | null,
): Promise<Array<ArcadeScoreEntry>> {
  if (db) {
    const res = await db.prepare(TOP_SCORES_SQL).all<ArcadeScoreEntry>()
    if (Array.isArray(res.results) && res.results.length > 0) {
      return res.results.map((r) => ({
        initials: sanitizeInitials(r.initials),
        score: Number(r.score) || 0,
        stage: Number(r.stage) || 1,
      }))
    }
  }
  return [...memoryScores].sort((a, b) => b.score - a.score).slice(0, 5)
}

async function ensureTables(db: D1DatabaseLike): Promise<void> {
  if (tablesReady) return
  await db.prepare(INIT_SCORES_TABLE_SQL).run()
  await db.prepare(INIT_RATE_TABLE_SQL).run()
  tablesReady = true
}

export const getArcadeScores = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Array<ArcadeScoreEntry>> => {
    const db = await getDb()
    if (db) {
      try {
        await ensureTables(db)
        return await fetchTopScores(db)
      } catch {
        // Fall through to in-memory fallback
      }
    }
    return fetchTopScores(null)
  },
)

export const submitArcadeScore = createServerFn({ method: 'POST' })
  .validator(
    (data: {
      initials: string
      score: number
      stage: number
    }): ArcadeScoreEntry => {
      const score = Math.max(
        0,
        Math.min(MAX_SCORE, Math.floor(Number(data.score) || 0)),
      )
      const stage = Math.max(
        1,
        Math.min(99, Math.floor(Number(data.stage) || 1)),
      )
      return {
        initials: sanitizeInitials(data.initials),
        score,
        stage,
      }
    },
  )
  .handler(async ({ data }): Promise<Array<ArcadeScoreEntry>> => {
    const db = await getDb()

    // Reject cross-origin or zero-score submissions silently by returning current board
    if (!isAllowedMutationOrigin() || data.score <= 0) {
      try {
        if (db) {
          await ensureTables(db)
        }
        return await fetchTopScores(db)
      } catch {
        return fetchTopScores(null)
      }
    }

    const now = Date.now()
    const cutoff = now - RATE_WINDOW_MS
    const ipHash = await hashClientKey('arcade', getClientIp())

    if (db) {
      try {
        await ensureTables(db)

        await db.prepare(PRUNE_RATE_SQL).bind(cutoff).run()
        const recent = await db
          .prepare(COUNT_RECENT_SQL)
          .bind(ipHash, cutoff)
          .first<number>('cnt')

        if ((recent ?? 0) >= MAX_SUBMISSIONS_PER_WINDOW) {
          return await fetchTopScores(db)
        }

        await db.prepare(INSERT_RATE_SQL).bind(ipHash, now).run()
        await db
          .prepare(INSERT_SCORE_SQL)
          .bind(data.initials, data.score, data.stage, now)
          .run()
        await db.prepare(PRUNE_SCORES_SQL).run()

        return await fetchTopScores(db)
      } catch {
        // Fall through to in-memory fallback
      }
    }

    const recentMem = (memoryRateLog.get(ipHash) ?? []).filter(
      (t) => t > cutoff,
    )
    if (recentMem.length >= MAX_SUBMISSIONS_PER_WINDOW) {
      return fetchTopScores(null)
    }
    recentMem.push(now)
    memoryRateLog.set(ipHash, recentMem)

    memoryScores = [...memoryScores, data]
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
    return memoryScores
  })
