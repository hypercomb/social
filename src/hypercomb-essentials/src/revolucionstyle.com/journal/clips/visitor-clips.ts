// revolucionstyle.com/journal/clips/visitor-clips.ts
//
// A VISITOR'S CLIPS, HELD ON THEIR OWN DEVICE (D-55; D-51 for their entries).
//
// The shell a visitor is served keeps its whole store in the page's memory:
// a refresh drops it. Their entries are held beside it in the browser's own
// database for this address (journal/entry/visitor-entries.ts). A video or a
// voice note is held here, in a SECOND database, one row per clip:
//
//   · An entry's row is written again on every change to its words. A clip is
//     megabytes, and it never changes: it is written once, here, and an edit
//     of the entry writes no media again.
//   · A second database needs no upgrade of the first, which another open tab
//     of the same site could hold up for good.
//
// A row is a clip whole: its record's bytes, its media and a video's still,
// under the record's signature (the name an entry holds).
//
// NOTHING LEAVES THE DEVICE by this, and a visitor's clip is never sent with
// their entry: only words and answers are (journal/desk/desk-send.ts).
//
// A ROW GOES ONLY WHEN SOMEONE TOOK THE CLIP OFF. Nothing here is cleaned up
// by a clock: a list of entries that could not be opened or read looks the
// same as an empty one, and a sweep on its word would delete what a person
// recorded. `drop` is called for one clip, by name, once it was taken off and
// its undo has passed, or its entry was removed for good; whether any other
// entry still names it is asked first by whoever calls
// (visitor-entries.ts `dropClips`).
//
// THE CLIP BEFORE THE ENTRY THAT NAMES IT. `hold` answers true only once the
// row is written, and a clip's signature is handed on only after that
// (clip-store.ts `keepClip`): no entry's row ever names a clip that is not
// here. Where the browser keeps no database (a private window) it answers
// false, and the clip lasts for the visit, as an entry does.

import { isSignature } from '@hypercomb/core'

const DATABASE = 'hc-journal-clips'
const TABLE = 'clips'

/** One clip, whole. */
export interface VisitorClip {
  /** The clip record's signature: the row's key. */
  readonly sig: string
  /** The record's bytes (clip-record.ts). */
  readonly record: Uint8Array
  /** The media's bytes. What they are is in the record. */
  readonly media: Uint8Array
  /** A video's still. */
  readonly still?: Uint8Array
}

interface HeldClip extends VisitorClip {
  /** When it was kept. */
  readonly at: number
}

let database: Promise<IDBDatabase | null> | null = null
const opened = (): Promise<IDBDatabase | null> => database ??= new Promise(done => {
  try {
    const asked = indexedDB.open(DATABASE, 1)
    asked.onupgradeneeded = () => { asked.result.createObjectStore(TABLE, { keyPath: 'sig' }) }
    asked.onsuccess = () => done(asked.result)
    asked.onerror = () => done(null)
    asked.onblocked = () => done(null)
  } catch { done(null) }
})

/** One piece of work on the table. `undefined` where it could not be done at all: never taken for "nothing there". */
async function run<T>(mode: IDBTransactionMode, act: (table: IDBObjectStore) => IDBRequest<T>): Promise<{ readonly result: T } | undefined> {
  const from = await opened()
  if (!from) return undefined
  return new Promise(done => {
    try {
      const work = from.transaction(TABLE, mode)
      const asked = act(work.objectStore(TABLE))
      work.oncomplete = () => done({ result: asked.result })
      work.onerror = work.onabort = () => done(undefined)
    } catch { done(undefined) }
  })
}

let failed = false

const isBytes = (value: unknown): value is Uint8Array =>
  value instanceof Uint8Array || Object.prototype.toString.call(value) === '[object Uint8Array]'

const whole = (row: unknown): VisitorClip | null => {
  const held = row as Partial<HeldClip> | null | undefined
  if (!held || !isSignature(held.sig) || !isBytes(held.record) || !isBytes(held.media)) return null
  return { sig: held.sig, record: held.record, media: held.media, ...(isBytes(held.still) ? { still: held.still } : {}) }
}

export const visitorClips = {
  /** Whether the last hold failed: that clip lasts only for the visit. */
  get failed(): boolean { return failed },

  /** Hold a clip. True only once its row is written: say its name to nothing before that. */
  async hold(clip: VisitorClip): Promise<boolean> {
    if (!isSignature(clip?.sig) || !isBytes(clip.record) || !isBytes(clip.media)) return false
    const row: HeldClip = { sig: clip.sig, record: clip.record, media: clip.media, ...(clip.still ? { still: clip.still } : {}), at: Date.now() }
    const done = await run('readwrite', table => table.put(row))
    failed = done === undefined
    return !failed
  },

  /** Whether a clip has its row here. False where there is none, or the database could not be asked. */
  async has(sig: string): Promise<boolean> {
    if (!isSignature(sig)) return false
    return ((await run<number>('readonly', table => table.count(sig)))?.result ?? 0) > 0
  },

  /** A clip held here, whole; null where there is none, or it could not be read. */
  async read(sig: string): Promise<VisitorClip | null> {
    if (!isSignature(sig)) return null
    return whole((await run<unknown>('readonly', table => table.get(sig)))?.result)
  },

  /** Every clip held here, by name. Null where the database could not be read, which is never "none". */
  async held(): Promise<string[] | null> {
    const keys = await run<IDBValidKey[]>('readonly', table => table.getAllKeys())
    return keys ? keys.result.filter((key): key is string => isSignature(key)) : null
  },

  /** Let go of one clip, by name. Asked only for a clip someone took off (see the head of this file). */
  async drop(sig: string): Promise<void> {
    if (isSignature(sig)) await run('readwrite', table => table.delete(sig))
  },
}
