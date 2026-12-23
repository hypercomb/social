// games/bubble/shell/honey-jar.ts
//
// THE HONEY JAR, KEPT IN THE STORE. One small pool document,
// `{ "honey": n, "charms": { "coral": n, … } }`, under the `bubblebee:honey`
// pool, written as shell/best-score.ts writes the best (`keep: 'current'`).
// Never localStorage. Both bees fill one jar and spend from it at the shop,
// so a save writes the honey it is given: spending lowers the jar. The
// overlay works out that value from what this file loaded, never from the
// game's own count (BUILD3 §1.23).
//
// The same document counts the charms taken, by colour (§1.191). Counts only
// grow: a save keeps, for each colour, the larger of what it is given and
// what the document holds, and a save of the honey alone keeps the counts.
// A document from before the counts reads as none taken. What the counts
// unlock is worked out from them, so an unlock is kept for good.
//
// Reading never creates the pool. A hive without a store, or any failure,
// costs nothing but persistence: the jar is kept in memory for as long as the
// page lives, and nobody is told. Saves run one at a time, in order.

import { declarePoolKind, registerPoolMeaning } from '@hypercomb/core'
import { CHARM_UNLOCKS, HONEY_JAR_MAX } from '../engine/constants.js'
import { CHARM_COLOURS } from '../engine/types.js'
import type { CharmColour, CharmUnlock, CharmUnlockRow } from '../engine/types.js'

const STORE_KEY = '@hypercomb.social/Store'
const HONEY_MEANING = 'bubblebee:honey'
/** The document's sub-key inside the pool. */
const HONEY_DOCUMENT = 'honey'

// The jar's pool is a document pool of its own, known before the core's seed
// lines ship (a core build and a web deploy carry those).
declarePoolKind(HONEY_MEANING, 'document')
void registerPoolMeaning(HONEY_MEANING)

type PoolDirectory = FileSystemDirectoryHandle

/** The slice of the Store this file uses; every part may be missing. */
interface HoneyStore {
  getPool?: (meaning: string) => Promise<PoolDirectory | null>
  openPool?: (meaning: string) => Promise<PoolDirectory | null>
  getPoolDoc?: (pool: PoolDirectory | undefined, subKey?: string) => Promise<ArrayBuffer | null>
  putPoolDoc?: (pool: PoolDirectory, bytes: ArrayBuffer, subKey?: string, options?: { keep?: 'versions' | 'current' }) => Promise<string | null>
}

/** Charms taken in all, by colour. */
export type CharmCounts = Readonly<Record<CharmColour, number>>

/** The jar's whole document: its honey and the charms counted beside it. */
export interface HoneyJarRecord {
  readonly honey: number
  readonly charms: CharmCounts
}

/** Each colour's name, as the title's Charms row says it. */
export const CHARM_COLOUR_NAMES: Readonly<Record<CharmColour, string>> = {
  coral: 'coral', saffron: 'saffron', jade: 'jade', azure: 'azure', violet: 'violet',
}

/** What each unlock gives, in a few words. */
export const CHARM_UNLOCK_WORDS: Readonly<Record<CharmUnlock, string>> = {
  'shop-slot': 'a fourth shop shelf',
  'second-look': 'a second look for the bee',
  'gem-key': 'the gem room key at each world\'s start',
  'climb-practice': 'practice on climbs already beaten',
  'extreme-keepsake': 'Extreme\'s bonus keepsake',
}

/** No charm of any colour taken yet. */
export function noCharms(): Record<CharmColour, number> {
  return { coral: 0, saffron: 0, jade: 0, azure: 0, violet: 0 }
}

/** The unlocks these counts have reached, in the table's order. */
export function charmUnlocksReached(counts: CharmCounts, rows: readonly CharmUnlockRow[] = CHARM_UNLOCKS): CharmUnlock[] {
  return rows.filter(row => counts[row.colour] >= row.count).map(row => row.unlock)
}

/** The first row in the table these counts have not reached; null when all are. */
export function nextCharmUnlock(counts: CharmCounts, rows: readonly CharmUnlockRow[] = CHARM_UNLOCKS): CharmUnlockRow | null {
  return rows.find(row => counts[row.colour] < row.count) ?? null
}

/** The Charms row's last words: the next unlock and how far there is to go. */
export function charmNextText(counts: CharmCounts, rows: readonly CharmUnlockRow[] = CHARM_UNLOCKS): string {
  const next = nextCharmUnlock(counts, rows)
  if (!next) return 'Every charm unlock kept'
  return `Next: ${CHARM_UNLOCK_WORDS[next.unlock]} (${counts[next.colour]}/${next.count} ${CHARM_COLOUR_NAMES[next.colour]})`
}

/** The jar this page last knew: the answer when the store cannot give one. */
let remembered = 0
/** The charm counts this page last knew. */
let rememberedCharms: CharmCounts = noCharms()
/** Saves queue behind each other, so they land in the order they were made. */
let saving: Promise<void> = Promise.resolve()

function storeOf(): HoneyStore | undefined {
  try {
    if (typeof window === 'undefined') return undefined
    const ioc = (window as unknown as { ioc?: { get?: (key: string) => unknown } }).ioc
    return (ioc?.get?.(STORE_KEY) as HoneyStore | null | undefined) ?? undefined
  } catch {
    return undefined
  }
}

/** A jar's count, or 0 for anything that is not a whole count the jar can hold. */
function jarValue(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= HONEY_JAR_MAX ? value : 0
}

/** A colour's count, or 0 for anything that is not a whole count. */
function charmValue(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0
}

/** The counts a document holds, read strictly: each colour a whole count, else 0. */
function charmsIn(value: unknown): CharmCounts {
  const counts = noCharms()
  if (!value || typeof value !== 'object' || Array.isArray(value)) return counts
  for (const colour of CHARM_COLOURS) counts[colour] = charmValue((value as Record<string, unknown>)[colour])
  return counts
}

/** Each colour's larger count: counts only grow. */
function largerCounts(a: CharmCounts, b: CharmCounts): CharmCounts {
  const counts = noCharms()
  for (const colour of CHARM_COLOURS) counts[colour] = Math.max(a[colour], b[colour])
  return counts
}

function recordIn(bytes: ArrayBuffer | null | undefined): HoneyJarRecord {
  if (!bytes) return { honey: 0, charms: noCharms() }
  try {
    const record = JSON.parse(new TextDecoder().decode(bytes)) as { honey?: unknown; charms?: unknown } | null
    return { honey: jarValue(record?.honey), charms: charmsIn(record?.charms) }
  } catch {
    return { honey: 0, charms: noCharms() }
  }
}

/** The jar's whole document: its honey and the charm counts. Never creates the pool; never rejects. */
export async function loadJar(): Promise<HoneyJarRecord> {
  const store = storeOf()
  if (store?.getPoolDoc) {
    try {
      const pool = store.openPool ? await store.openPool(HONEY_MEANING) : await store.getPool?.(HONEY_MEANING)
      if (pool) {
        const record = recordIn(await store.getPoolDoc(pool, HONEY_DOCUMENT))
        remembered = record.honey
        rememberedCharms = record.charms
      }
    } catch {
      // The store could not answer: the remembered jar stands.
    }
  }
  return { honey: remembered, charms: rememberedCharms }
}

/** The honey kept in the jar. Never creates the pool; never rejects. */
export async function loadHoney(): Promise<number> {
  return (await loadJar()).honey
}

/** Keep `jar` as the honey in the jar, and `charms` as the counts when given
 *  (each colour never lowered). Never rejects. */
export function saveHoney(jar: number, charms?: CharmCounts): Promise<void> {
  const next = saving.then(() => write(jar, charms)).catch(() => undefined)
  saving = next
  return next
}

async function write(jar: number, charms: CharmCounts | undefined): Promise<void> {
  const honey = jarValue(jar)
  remembered = honey
  if (charms) rememberedCharms = largerCounts(rememberedCharms, charmsIn(charms))
  const store = storeOf()
  if (!store?.getPool || !store.putPoolDoc) return
  try {
    const pool = await store.getPool(HONEY_MEANING)
    if (!pool) return
    // The counts already kept stand: a save never lowers one.
    const kept = store.getPoolDoc ? recordIn(await store.getPoolDoc(pool, HONEY_DOCUMENT)).charms : noCharms()
    rememberedCharms = largerCounts(rememberedCharms, kept)
    const encoded = new TextEncoder().encode(JSON.stringify({ honey, charms: rememberedCharms }))
    const bytes = encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength) as ArrayBuffer
    await store.putPoolDoc(pool, bytes, HONEY_DOCUMENT, { keep: 'current' })
  } catch {
    // Not kept this time; the page still remembers it.
  }
}
