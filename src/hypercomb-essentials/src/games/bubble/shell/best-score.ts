// games/bubble/shell/best-score.ts
//
// THE BEST SCORE, KEPT IN THE STORE. One small pool document, `{ "best": n }`,
// under the `bubblebee:best` pool, written the way the software writes what
// it keeps on its own (`keep: 'current'`, as assistant/anatomy/doctrine-record.ts
// does). Never localStorage.
//
// Reading never creates the pool. A hive without a store, or any failure,
// costs nothing but persistence: the best is kept in memory for as long as
// the page lives, and nobody is told. A save never lowers the best: it reads
// what is kept first, and saves run one at a time.
//
// One best per difficulty, each its own document in the same pool: Normal
// keeps sub-key 'best' as it always has, and Easy, Hard and Extreme get
// 'best-easy', 'best-hard' and 'best-extreme'. A save writes only its own
// level's document, so an older build's Normal save never erases the others.

import { declarePoolKind, registerPoolMeaning } from '@hypercomb/core'
import type { Difficulty } from '../engine/types.js'

const STORE_KEY = '@hypercomb.social/Store'
const BEST_SCORE_MEANING = 'bubblebee:best'

// The best's pool is a document pool of its own, known even where the core's
// seed lines have not shipped yet.
declarePoolKind(BEST_SCORE_MEANING, 'document')
void registerPoolMeaning(BEST_SCORE_MEANING)
/** Each level's document inside the pool. */
const BEST_SCORE_DOCUMENTS: Readonly<Record<Difficulty, string>> = Object.freeze({
  easy: 'best-easy',
  normal: 'best',
  hard: 'best-hard',
  extreme: 'best-extreme',
})

type PoolDirectory = FileSystemDirectoryHandle

/** The slice of the Store this file uses; every part may be missing. */
interface BestScoreStore {
  getPool?: (meaning: string) => Promise<PoolDirectory | null>
  openPool?: (meaning: string) => Promise<PoolDirectory | null>
  getPoolDoc?: (pool: PoolDirectory | undefined, subKey?: string) => Promise<ArrayBuffer | null>
  putPoolDoc?: (pool: PoolDirectory, bytes: ArrayBuffer, subKey?: string, options?: { keep?: 'versions' | 'current' }) => Promise<string | null>
}

/** The best this page has seen at each level: the answer when the store cannot give one. */
const remembered: Record<Difficulty, number> = { easy: 0, normal: 0, hard: 0, extreme: 0 }
/** Saves queue behind each other, so a slower, smaller one never lands last. */
let saving: Promise<void> = Promise.resolve()

function storeOf(): BestScoreStore | undefined {
  try {
    if (typeof window === 'undefined') return undefined
    const ioc = (window as unknown as { ioc?: { get?: (key: string) => unknown } }).ioc
    return (ioc?.get?.(STORE_KEY) as BestScoreStore | null | undefined) ?? undefined
  } catch {
    return undefined
  }
}

function bestIn(bytes: ArrayBuffer | null): number {
  if (!bytes) return 0
  try {
    const record = JSON.parse(new TextDecoder().decode(bytes)) as { best?: unknown } | null
    const best = record?.best
    return typeof best === 'number' && Number.isFinite(best) && best > 0 ? Math.floor(best) : 0
  } catch {
    return 0
  }
}

/** The best score kept at a level: the store's, or the one remembered this page. */
export async function loadBestScore(difficulty: Difficulty = 'normal'): Promise<number> {
  const level = levelOf(difficulty)
  const store = storeOf()
  if (!store?.getPoolDoc) return remembered[level]
  try {
    const pool = store.openPool ? await store.openPool(BEST_SCORE_MEANING) : await store.getPool?.(BEST_SCORE_MEANING)
    if (pool) remembered[level] = Math.max(remembered[level], bestIn(await store.getPoolDoc(pool, BEST_SCORE_DOCUMENTS[level])))
  } catch {
    // The store could not answer: the remembered best stands.
  }
  return remembered[level]
}

/** Keep `score` as the level's best, when it beats the best already kept there. */
export function saveBestScore(score: number, difficulty: Difficulty = 'normal'): Promise<void> {
  // Never rejects, so one failure cannot stall every later save in the queue.
  const next = saving.then(() => write(score, levelOf(difficulty))).catch(() => undefined)
  saving = next
  return next
}

/** A level this build knows; anything else is Normal's. */
function levelOf(difficulty: unknown): Difficulty {
  return typeof difficulty === 'string' && Object.prototype.hasOwnProperty.call(BEST_SCORE_DOCUMENTS, difficulty)
    ? difficulty as Difficulty
    : 'normal'
}

async function write(score: number, level: Difficulty): Promise<void> {
  if (!Number.isFinite(score) || score <= 0) return
  const best = Math.floor(score)
  if (best <= await loadBestScore(level)) return
  remembered[level] = best
  const store = storeOf()
  if (!store?.getPool || !store.putPoolDoc) return
  try {
    const pool = await store.getPool(BEST_SCORE_MEANING)
    if (!pool) return
    const encoded = new TextEncoder().encode(JSON.stringify({ best }))
    const bytes = encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength) as ArrayBuffer
    await store.putPoolDoc(pool, bytes, BEST_SCORE_DOCUMENTS[level], { keep: 'current' })
  } catch {
    // Not kept this time; the page still remembers it.
  }
}
