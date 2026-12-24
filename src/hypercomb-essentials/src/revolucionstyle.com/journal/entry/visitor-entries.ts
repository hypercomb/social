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

import { isSignature } from '@hypercomb/core'
import { keepBrought, liveEntryHive } from './entry-create.js'
import { JOURNAL_SLOT, journalSignatures, parseJournalDocument, type JournalAtom } from './journal-document.js'
import { slotReach } from './journal-store.js'

const DATABASE = 'hc-journal-desk'
const TABLE = 'entries'
/** A run of keeps is one hold. */
const SOON_MS = 250

interface HeldAtom { readonly sig: string; readonly bytes: Uint8Array }

/** An entry sent to the site's waiting list: where, by which key, and as what. */
export interface VisitorSent {
  readonly pool: string
  readonly address: string
  readonly by: string
  readonly until: number
  /** Which entry of that key's it is. */
  readonly page: string
  /** The secret drawn for this one entry, and the key it signs as. */
  readonly key: string
  readonly signer: string
  /** The document as it was sent. */
  readonly sig: string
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
let failed = false

/** An entry's document and all it names, as its tile holds them now. */
async function whole(entry: readonly string[]): Promise<{ sig: string; bytes: Uint8Array; atoms: HeldAtom[] } | null> {
  const hive = liveEntryHive()
  if (!hive) return null
  const read = async (sig: string): Promise<Blob | null | undefined> => hive.store.getResource?.(sig)
  const layer = await hive.history.currentLayerAt(await hive.history.sign({ explorerSegments: () => [...entry] }))
  const reached = await slotReach(read, layer?.[JOURNAL_SLOT])
  if (!reached?.sig || !reached.bytes) return null
  const parsed = await parseJournalDocument(reached.bytes, reached.sig)
  if (!parsed.ok) return null
  const atoms: HeldAtom[] = []
  for (const sig of journalSignatures(parsed.journal)) {
    const blob = await read(sig)
    if (blob) atoms.push({ sig, bytes: new Uint8Array(await blob.arrayBuffer()) })
  }
  return { sig: reached.sig, bytes: reached.bytes, atoms }
}

async function hold(entry: readonly string[]): Promise<void> {
  const found = await whole(entry)
  if (!found) return
  const key = keyOf(entry)
  // Taken off while it was being read.
  const id = ids.get(key)
  if (!id) return
  const sent = sends.get(key)
  const row: HeldEntry = { id, home: keyOf(entry.slice(0, -1)), ...found, at: Date.now(), ...(sent ? { sent } : {}) }
  failed = await run('readwrite', table => table.put(row)) === null
}

const rowsAt = async (home: readonly string[]): Promise<HeldEntry[]> =>
  ((await run<HeldEntry[]>('readonly', table => table.getAll()) ?? [])).filter(row => row.home === keyOf(home) && isSignature(row.sig))

export const visitorEntries = {
  /** Whether the last hold failed: what is written lasts only for the visit. */
  get failed(): boolean { return failed },

  /** Hold an entry as it is kept now, soon. */
  hold(entry: readonly string[]): void {
    const key = keyOf(entry)
    if (!ids.has(key)) ids.set(key, crypto.randomUUID())
    clearTimeout(timers.get(key))
    timers.set(key, setTimeout(() => { timers.delete(key); void hold(entry).catch(() => { failed = true }) }, SOON_MS))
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

  /** Let go of an entry; put it back with `hold`. */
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
      const rows = (await rowsAt(home)).sort((a, b) => a.at - b.at)
      if (!rows.length) return null
      const entries = await Promise.all(rows.map(async row => {
        const parsed = await parseJournalDocument(row.bytes, row.sig)
        const cigar = parsed.ok ? parsed.journal.cigar : undefined
        const closure = row.atoms.map((atom): JournalAtom => ({ of: atom.sig === cigar ? 'cigar' : 'words', sig: atom.sig, bytes: atom.bytes }))
        return { sig: row.sig, bytes: row.bytes, closure }
      }))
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
