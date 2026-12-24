// revolucionstyle.com/decor/scene/pages/pages-keep.ts
//
// THE TABS ARE STICKY (D-47): which tab was left standing, and which of
// Everyone and Chat, is kept as one small document in the hive's own store
// and read back the next time the journal is up. Held in the page as well, so
// a scene made again (an entry walked into and back) stands where it was at
// once. A visitor's store is the page's memory, so for them it holds for the
// visit. A hive with no store, or one that does not read, opens as the first
// time: nothing here throws, and nothing waits for it.
//
// EACH PLACE KEEPS ITS OWN TAB while the page is up: an entry opened from
// everyone's list is read as its page, and walking back finds the list where
// it was left.

import { sceneService } from '../scene-host.js'
import { PAGES_FIRST, standingOf, type JournalTab, type PagesStanding } from './pages-model.js'

/** The pool the standing is kept in: a participant's own preference, never offered. */
export const PAGES_STANDING_MEANING = 'journal:standing'
/** Its record there. Which entry was left open is another (journal/entry/entry-open.ts):
 *  a pool holding records by name holds no unnamed one, so each has its name. */
const TABS_RECORD = 'tabs'

interface StoreShape {
  initialize?(): Promise<void>
  getPool?(meaning: string): Promise<object | null>
  openPool?(meaning: string): Promise<object | null>
  getPoolDoc?(pool: object, subKey?: string): Promise<ArrayBuffer | null>
  putPoolDoc?(pool: object, bytes: ArrayBuffer, subKey?: string, options?: { keep?: 'versions' | 'current' }): Promise<string | null>
}

const store = (): StoreShape | undefined => sceneService<StoreShape>('@hypercomb.social/Store')

let held: PagesStanding | null = null
/** The tab left standing at each place walked to since the page was opened. */
const places = new Map<string, JournalTab>()

/** What stands now, without waiting: as left in this page, else as first opened. */
export const standingNow = (place: string): PagesStanding =>
  held ? { ...held, view: 'page', tab: places.get(place) ?? (places.size ? 'journal' : held.tab) } : PAGES_FIRST

/** What was left standing, read from the store once. */
export async function standingKept(place: string): Promise<PagesStanding> {
  if (held) return standingNow(place)
  try {
    const from = store()
    await from?.initialize?.()
    const pool = await from?.openPool?.(PAGES_STANDING_MEANING)
    const bytes = pool ? await from?.getPoolDoc?.(pool, TABS_RECORD) : null
    // Something chosen while it was being read is newer than what was kept.
    if (!held && bytes) {
      held = standingOf(JSON.parse(new TextDecoder().decode(bytes)))
      places.set(place, held.tab)
    }
  } catch { /* as first opened */ }
  return standingNow(place)
}

/** Leave a standing: held at once, kept behind. */
export function keepStanding(next: PagesStanding, place: string): void {
  // The list of entries is somewhere to go from, never where the journal opens.
  if (next.tab === 'entries') next = { ...next, tab: 'journal' }
  // Nor is the owner's waiting list: the community opens on everyone's.
  if (next.community === 'waiting') next = { ...next, community: 'everyone' }
  places.set(place, next.tab)
  const same = held && held.tab === next.tab && held.community === next.community
  held = next
  if (same) return
  void (async () => {
    const into = store()
    const pool = await into?.getPool?.(PAGES_STANDING_MEANING)
    if (!pool) return
    const bytes = new TextEncoder().encode(JSON.stringify({ tab: next.tab, community: next.community }))
    await into?.putPoolDoc?.(pool, bytes.buffer as ArrayBuffer, TABS_RECORD, { keep: 'current' })
  })().catch(() => undefined)
}

/** Forget what is held in the page (a spec). */
export const forgetStanding = (): void => { held = null; places.clear() }
