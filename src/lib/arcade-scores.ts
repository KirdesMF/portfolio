import { createServerFn } from '@tanstack/react-start'
import type { D1DatabaseLike } from 'cloudflare:workers'

export interface ArcadeScoreEntry {
  initials: string
  score: number
  stage: number
}

const INIT_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS arcade_scores (id INTEGER PRIMARY KEY AUTOINCREMENT, initials TEXT NOT NULL, score INTEGER NOT NULL, stage INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);'

const TOP_SCORES_SQL =
  'SELECT initials, score, stage FROM arcade_scores ORDER BY score DESC, id ASC LIMIT 5'

const INSERT_SCORE_SQL =
  'INSERT INTO arcade_scores (initials, score, stage, created_at) VALUES (?, ?, ?, ?)'

// In-memory fallback for local dev without Cloudflare D1 bound
let memoryScores: Array<ArcadeScoreEntry> = [
  { initials: 'KRD', score: 12400, stage: 3 },
  { initials: 'VHS', score: 8650, stage: 2 },
  { initials: 'CRT', score: 5200, stage: 2 },
  { initials: 'GPU', score: 3100, stage: 1 },
  { initials: 'BYR', score: 1500, stage: 1 },
]
let tableReady = false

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

export const getArcadeScores = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Array<ArcadeScoreEntry>> => {
    const db = await getDb()
    if (db) {
      try {
        if (!tableReady) {
          await db.exec(INIT_TABLE_SQL)
          tableReady = true
        }
        const res = await db.prepare(TOP_SCORES_SQL).all<ArcadeScoreEntry>()
        if (Array.isArray(res.results) && res.results.length > 0) {
          return res.results.map((r) => ({
            initials: sanitizeInitials(r.initials),
            score: Number(r.score) || 0,
            stage: Number(r.stage) || 1,
          }))
        }
      } catch {
        // Fall through to in-memory fallback
      }
    }
    return [...memoryScores].sort((a, b) => b.score - a.score).slice(0, 5)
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
        Math.min(9_999_999, Math.floor(Number(data.score) || 0)),
      )
      const stage = Math.max(1, Math.min(99, Math.floor(Number(data.stage) || 1)))
      return {
        initials: sanitizeInitials(data.initials),
        score,
        stage,
      }
    },
  )
  .handler(async ({ data }): Promise<Array<ArcadeScoreEntry>> => {
    const db = await getDb()
    if (db) {
      try {
        if (!tableReady) {
          await db.exec(INIT_TABLE_SQL)
          tableReady = true
        }
        await db
          .prepare(INSERT_SCORE_SQL)
          .bind(data.initials, data.score, data.stage, Date.now())
          .run()
        const res = await db.prepare(TOP_SCORES_SQL).all<ArcadeScoreEntry>()
        if (Array.isArray(res.results)) {
          return res.results.map((r) => ({
            initials: sanitizeInitials(r.initials),
            score: Number(r.score) || 0,
            stage: Number(r.stage) || 1,
          }))
        }
      } catch {
        // Fall through to in-memory fallback
      }
    }

    memoryScores = [...memoryScores, data]
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
    return memoryScores
  })
