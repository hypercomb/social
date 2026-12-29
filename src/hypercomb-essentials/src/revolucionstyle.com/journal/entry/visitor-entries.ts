// revolucionstyle.com/journal/entry/visitor-entries.ts
//
// A VISITOR'S ENTRIES, HELD ON THEIR OWN DEVICE (D-51).
//
// The shell a visitor is served keeps its whole store in the page's memory
// (hypercomb-web setup/memory-filesystem.ts): a refresh drops it. What a
// person wrote about their smoke is theirs and must not go with it, so each
// entry kept on a visitor's desk is held here as well, whole: its document
// and everything the document names, by signature, in the browser's own
// database for this address. Opened again, each is put back as an entry
// brought from elsewhere is (entry-create.ts `keepBrought`): checked by its
// own bytes, under its own signature.
//
// NOTHING LEAVES THE DEVICE by this. An entry its writer sent to the site
// (journal/desk/desk-send.ts) has beside it what takes it back. Where the browser keeps no database (a
// private window), entries last for the visit, as they did.
//
// ITS CLIPS ARE HELD APART (D-55). A video or a voice note an entry names is
// megabytes and never changes, and an entry's row is written again on every
// change to its words: so a clip has a row of its own, in a database of its
// own (journal/clips/visitor-clips.ts), written once, before any entry names
// it. An entry's row here carries the clip's name and nothing of the clip.
// A clip's row goes only by `dropClips`, for a clip someone took off or
// recorded again, and only when every entry held here was read and none of
// them names it: nothing is cleaned up by a clock, and a list that could not
// be read is never taken for an empty one. THE ENTRY'S ROW FIRST: a hold
// that still waits is written before anything is asked, so the row that
// named the clip no longer does by the time the clip's own row goes. A tab
// closed between the two leaves a clip nothing names, never an entry that
// names a clip which is gone.
//
// AN ENTRY THIS BUILD CANNOT READ IS STILL THEIR ENTRY. One written by a
// newer version of the journal (a field this build does not know) cannot be
// put back on the desk. It is left in the database exactly as it is, and
// listed (`newer`), so the page can say it needs a newer version instead of
// showing a journal with an entry missing.

import { isSignature } from '@hypercomb/core'
import type { WaitingSent } from '../../../pools/waiting-send.js'
import { CLIP_RECORD_LIMITS, parseClipRecord } from '../clips/clip-record.js'
import { visitorClips } from '../clips/visitor-clips.js'
import { keepBrought, liveEntryHive } from './entry-create.js'
import { JOURNAL_SLOT, journalClips, journalSignatures, parseJournalDocument, type Journal, type JournalAtom } from './journal-document.js'
import { slotReach } from './journal-store.js'

const DATABASE = 'hc-journal-desk'
const TABLE = 'entries'
/** A run of keeps is one hold. */
const SOON_MS = 250

interface HeldAtom { readonly sig: string; readonly bytes: Uint8Array }

/** An entry sent to the site's waiting list: where, by which key, and as what. */
export type VisitorSent = WaitingSent

/** An entry held here that this build cannot read: it was written by a newer version of the journal. */
export interface VisitorNewer {
  /** Its document, as it is held. */
  readonly sig: string
  /** When it was last kept or opened, in milliseconds. */
  readonly at: number
}

interface HeldEntry extends HeldAtom {
  readonly id: string
  readonly home: string
  readonly atoms: readonly HeldAtom[]
  /** When it was last kept or opened: the latest is the one open. */
  readonly at: number
  /** The person left a new page open after this one. */
  readonly closed?: boolean
  readonly sent?: VisitorSent | undefined
}

let database: Promise<IDBDatabase | null> | null = null
const opened = (): Promise<IDBDatabase | null> => database ??= new Promise(done => {
  try {
    const asked = indexedDB.open(DATABASE, 1)
    asked.onupgradeneeded = () => { asked.result.createObjectStore(TABLE, { keyPath: 'id' }) }
    asked.onsuccess = () => done(asked.result)
    asked.onerror = () => done(null)
    asked.onblocked = () => done(null)
  } catch { done(null) }
})

async function run<T>(mode: IDBTransactionMode, act: (table: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const from = await opened()
  if (!from) return null
  return new Promise(done => {
    try {
      const work = from.transaction(TABLE, mode)
      const asked = act(work.objectStore(TABLE))
      work.oncomplete = () => done(asked.result)
      work.onerror = work.onabort = () => done(null)
    } catch { done(null) }
  })
}

const keyOf = (at: readonly string[]): string => at.join('/')
/** Each entry's id in the database, by its tile. */
const ids = new Map<string, string>()
const sends = new Map<string, VisitorSent>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()
/** The entries held for each journal that this build cannot read, as the last `restore` found them. */
const newer = new Map<string, readonly VisitorNewer[]>()
let failed = false

/** The refusals that mean "written by a newer version": the format's number, or a field this build does not know. */
const NEWER: ReadonlySet<string> = new Set(['version', 'unknownField'])
const SIG_IN_TEXT = /"([0-9a-f]{64})"/g

type Read = (sig: string) => Promise<Blob | null | undefined>
const storeRead = (): Read | null => {
  const hive = liveEntryHive()
  return hive ? async sig => hive.store.getResource?.(sig) : null
}

/** An entry's document and all it names but its clips, as its tile holds them now. */
async function whole(entry: readonly string[]): Promise<{ sig: string; bytes: Uint8Array; atoms: HeldAtom[]; journal: Journal } | null> {
  const hive = liveEntryHive()
  const read = storeRead()
  if (!hive || !read) return null
  const layer = await hive.history.currentLayerAt(await hive.history.sign({ explorerSegments: () => [...entry] }))
  const reached = await slotReach(read, layer?.[JOURNAL_SLOT])
  if (!reached?.sig || !reached.bytes) return null
  const parsed = await parseJournalDocument(reached.bytes, reached.sig)
  if (!parsed.ok) return null
  const atoms: HeldAtom[] = []
  // A clip is held once, in its own row (journal/clips/visitor-clips.ts): never written again with the entry.
  const clips = new Set(journalClips(parsed.journal))
  for (const sig of journalSignatures(parsed.journal)) {
    if (clips.has(sig)) continue
    const blob = await read(sig)
    if (blob) atoms.push({ sig, bytes: new Uint8Array(await blob.arrayBuffer()) })
  }
  return { sig: reached.sig, bytes: reached.bytes, atoms, journal: parsed.journal }
}

/**
 * THE CLIP BEFORE THE ENTRY THAT NAMES IT. Each clip the entry names has its
 * own row before the entry's row is written. One kept on this desk has it
 * already (journal/clips/clip-store.ts writes it before it answers the
 * clip's name). One that has none yet, because the entry was brought here
 * with it, is written now from what the page holds. Nothing here is media
 * written twice: a clip that has its row is not read at all.
 */
async function clipsFirst(journal: Journal): Promise<void> {
  const read = storeRead()
  if (!read) return
  const bytesOf = async (sig: string): Promise<Uint8Array | null> => {
    const blob = await read(sig).catch(() => null)
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null
  }
  for (const sig of journalClips(journal)) {
    if (await visitorClips.has(sig)) continue
    const record = await bytesOf(sig)
    const parsed = record && record.byteLength <= CLIP_RECORD_LIMITS.recordBytes ? await parseClipRecord(record, sig) : null
    if (!record || !parsed?.ok) continue
    const media = await bytesOf(parsed.record.media)
    if (!media || media.byteLength !== parsed.record.bytes) continue
    const still = parsed.record.still ? await bytesOf(parsed.record.still) : null
    await visitorClips.hold({ sig, record, media, ...(still ? { still } : {}) })
  }
}

async function hold(entry: readonly string[]): Promise<void> {
  const found = await whole(entry)
  if (!found) return
  const key = keyOf(entry)
  // Taken off while it was being read.
  const id = ids.get(key)
  if (!id) return
  await clipsFirst(found.journal).catch(() => undefined)
  const sent = sends.get(key)
  const row: HeldEntry = { id, home: keyOf(entry.slice(0, -1)), sig: found.sig, bytes: found.bytes, atoms: found.atoms, at: Date.now(), ...(sent ? { sent } : {}) }
  failed = await run('readwrite', table => table.put(row)) === null
}

/** The holds being written now. */
const writing = new Set<Promise<void>>()
const write = (entry: readonly string[]): Promise<void> => {
  const work = hold(entry).catch(() => { failed = true })
  writing.add(work)
  void work.then(() => { writing.delete(work) })
  return work
}

/** Every hold that waits is written now, and every one under way has landed: the rows say what the entries say. */
async function landed(): Promise<void> {
  for (const [key, timer] of [...timers]) {
    clearTimeout(timer)
    timers.delete(key)
    void write(key.split('/'))
  }
  await Promise.all([...writing])
}

const rowsAt = async (home: readonly string[]): Promise<HeldEntry[]> =>
  ((await run<HeldEntry[]>('readonly', table => table.getAll()) ?? [])).filter(row => row.home === keyOf(home) && isSignature(row.sig))

/**
 * Every signature any entry held on this device names, whichever journal it
 * is in: read from each row as it is held (a row this build cannot read as
 * an entry still says what it names), and from each entry on the desk as it
 * stands now, which its row may be a moment behind. Null where any of them
 * could not be read: what is not known to be unnamed is never let go.
 */
async function everyNamed(): Promise<ReadonlySet<string> | null> {
  const rows = await run<HeldEntry[]>('readonly', table => table.getAll())
  if (!rows) return null
  const named = new Set<string>()
  try {
    for (const row of rows) {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(row.bytes)
      JSON.parse(text)
      for (const found of text.matchAll(SIG_IN_TEXT)) named.add(found[1]!)
    }
    const hive = liveEntryHive()
    const read = storeRead()
    if (ids.size && (!hive || !read)) return null
    for (const key of ids.keys()) {
      const layer = await hive!.history.currentLayerAt(await hive!.history.sign({ explorerSegments: () => key.split('/') }))
      const slot = layer?.[JOURNAL_SLOT]
      // Nothing written on it yet: it names nothing.
      if (slot === undefined || slot === null) continue
      const reached = await slotReach(read!, slot)
      if (!reached?.bytes) return null
      for (const found of new TextDecoder().decode(reached.bytes).matchAll(SIG_IN_TEXT)) named.add(found[1]!)
    }
  } catch { return null }
  return named
}

export const visitorEntries = {
  /** Whether the last hold failed: what is written lasts only for the visit. */
  get failed(): boolean { return failed },

  /** Hold an entry as it is kept now, soon. */
  hold(entry: readonly string[]): void {
    const key = keyOf(entry)
    if (!ids.has(key)) ids.set(key, crypto.randomUUID())
    clearTimeout(timers.get(key))
    timers.set(key, setTimeout(() => { timers.delete(key); void write(entry) }, SOON_MS))
  },

  /** Which entry is open: the one to open next time. Null: a new page. */
  async opened(home: readonly string[], entry: readonly string[] | null): Promise<void> {
    const id = entry ? ids.get(keyOf(entry)) : undefined
    const latest = Math.max(0, ...(await rowsAt(home)).map(row => row.at))
    for (const row of await rowsAt(home)) {
      if (row.id === id) await run('readwrite', table => table.put({ ...row, at: Date.now(), closed: false }))
      else if (!entry && row.at === latest) await run('readwrite', table => table.put({ ...row, closed: true }))
    }
  },

  /**
   * Every hold that waits is written now, and every one under way has ended:
   * the rows in the browser's database say what the entries say, or `failed`
   * says the last of them could not be written. Never rejects.
   */
  async landed(): Promise<void> { await landed().catch(() => undefined) },

  /** How an entry was sent to the site; undefined where it was not. */
  sent: (entry: readonly string[]): VisitorSent | undefined => sends.get(keyOf(entry)),

  /** Hold how an entry was sent, or that it is there no longer. */
  async keepSent(entry: readonly string[], sent: VisitorSent | null): Promise<void> {
    const key = keyOf(entry), id = ids.get(key)
    if (sent) sends.set(key, sent)
    else sends.delete(key)
    // One transaction: a hold of the words at the same moment is not undone.
    if (id) await run('readwrite', table => {
      const asked = table.get(id) as IDBRequest<HeldEntry | undefined>
      asked.onsuccess = () => { if (asked.result) table.put({ ...asked.result, sent: sent ?? undefined }) }
      return asked
    })
  },

  /** The entries held for a journal that this build cannot read, as the last `restore` found them: each needs a newer version of the journal. Never touched. */
  newer: (home: readonly string[]): readonly VisitorNewer[] => newer.get(keyOf(home)) ?? [],

  /**
   * Let go of clips someone took off or recorded again, once the undo has
   * passed or their entry was removed for good. One goes only when no entry
   * held on this device names it; where any held entry could not be read,
   * none goes. An entry's hold that still waits is written first, so its row
   * is never behind what it says. Answers the ones that went. Never rejects.
   */
  async dropClips(sigs: readonly string[]): Promise<string[]> {
    const asked = [...new Set(sigs.filter(sig => isSignature(sig)))]
    if (!asked.length) return []
    await landed().catch(() => undefined)
    const named = await everyNamed().catch(() => null)
    if (!named) return []
    const gone = asked.filter(sig => !named.has(sig))
    for (const sig of gone) await visitorClips.drop(sig)
    return gone
  },

  /** Let go of an entry; put it back with `hold`. Its clips stay until `dropClips` is asked for them. */
  async drop(entry: readonly string[]): Promise<void> {
    const key = keyOf(entry), id = ids.get(key)
    clearTimeout(timers.get(key))
    ids.delete(key)
    sends.delete(key)
    if (id) await run('readwrite', table => table.delete(id))
  },

  /** Put every entry held for a journal back under it; answers the one that
   *  was open. Never rejects. */
  async restore(home: readonly string[]): Promise<readonly string[] | null> {
    try {
      const held = (await rowsAt(home)).sort((a, b) => a.at - b.at)
      const read = await Promise.all(held.map(row => parseJournalDocument(row.bytes, row.sig)))
      // Written by a newer version of the journal: left exactly as it is held, and listed, never put back half read.
      const later = (at: number): boolean => { const one = read[at]!; return !one.ok && NEWER.has(one.refusal.code) }
      newer.set(keyOf(home), held.filter((_, at) => later(at)).map(row => ({ sig: row.sig, at: row.at })))
      const rows = held.filter((_, at) => !later(at))
      if (!rows.length) return null
      const entries = rows.map(row => {
        const parsed = read[held.indexOf(row)]!
        const cigar = parsed.ok ? parsed.journal.cigar : undefined
        const closure = row.atoms.map((atom): JournalAtom => ({ of: atom.sig === cigar ? 'cigar' : 'words', sig: atom.sig, bytes: atom.bytes }))
        return { sig: row.sig, bytes: row.bytes, closure }
      })
      const made = await keepBrought({ press: { at: Date.now() }, journal: home, entries }, { announce: () => undefined })
      let last: readonly string[] | null = null
      made.forEach((one, index) => {
        if (!one.ok) { console.warn('[journal] an entry held on this device could not be put back:', one.refusal); return }
        ids.set(keyOf(one.segments), rows[index]!.id)
        if (rows[index]!.sent) sends.set(keyOf(one.segments), rows[index]!.sent!)
        last = index === rows.length - 1 && !rows[index]!.closed ? one.segments : null
      })
      return last
    } catch (error) {
      console.warn('[journal] the entries held on this device could not be read:', error)
      return null
    }
  },
}
