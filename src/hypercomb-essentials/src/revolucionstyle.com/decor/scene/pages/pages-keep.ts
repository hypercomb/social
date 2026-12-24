// revolucionstyle.com/decor/scene/pages/pages-keep.ts
//
// THE CHOICES ARE STICKY (D-47, D-53): which of Chat and App was left
// standing, and whose entries, is kept as one small document in the hive's
// own store and read back the next time the journal is up. Held in the page
// as well, so a scene made again stands where it was at once. A visitor's
// store is the page's memory, so for them it holds for the visit. A hive with
// no store, or one that does not read, opens as the first time: nothing here
// throws, and nothing waits for it.

import { sceneService } from '../scene-host.js'
import { PAGES_FIRST, standingOf, type PagesStanding } from './pages-model.js'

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

/** What stands now, without waiting: as left in this page, else as first opened. */
export const standingNow = (): PagesStanding => held ?? PAGES_FIRST

/** What was left standing, read from the store once. */
export async function standingKept(): Promise<PagesStanding> {
  if (held) return standingNow()
  try {
    const from = store()
    await from?.initialize?.()
    const pool = await from?.openPool?.(PAGES_STANDING_MEANING)
    const bytes = pool ? await from?.getPoolDoc?.(pool, TABS_RECORD) : null
    // Something chosen while it was being read is newer than what was kept.
    if (!held && bytes) {
      held = standingOf(JSON.parse(new TextDecoder().decode(bytes)))
    }
  } catch { /* as first opened */ }
  return standingNow()
}

/** Leave a standing: held at once, kept behind. */
export function keepStanding(next: PagesStanding): void {
  // The owner's waiting list is somewhere to go, never where the journal opens.
  if (next.show === 'waiting') next = { ...next, show: 'all' }
  const same = held && held.add === next.add && held.show === next.show
  held = next
  if (same) return
  void (async () => {
    const into = store()
    const pool = await into?.getPool?.(PAGES_STANDING_MEANING)
    if (!pool) return
    const bytes = new TextEncoder().encode(JSON.stringify({ add: next.add, show: next.show }))
    await into?.putPoolDoc?.(pool, bytes.buffer as ArrayBuffer, TABS_RECORD, { keep: 'current' })
  })().catch(() => undefined)
}

/** Forget what is held in the page (a spec). */
export const forgetStanding = (): void => { held = null }
