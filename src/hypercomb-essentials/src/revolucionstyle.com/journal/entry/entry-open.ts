// revolucionstyle.com/journal/entry/entry-open.ts
//
// THE ENTRY A JOURNAL HAS OPEN (D-51, jwize 2026-12-23: "Make sure saving and
// managing journals works").
//
// The journal is one tile; each smoke is an entry tile under it. A person
// stands at the journal and writes there, so something has to say WHICH entry
// the page, the marks and the pictures are. This is that one answer:
//
//   · on an entry's own tile, that entry, always (`fixed`);
//   · at the journal, the entry left open there last, or none yet (`entry`
//     null): the first thing kept makes it (`make`), once, however many hands
//     ask at the same moment;
//   · at a journal nobody opened an entry at, the journal's own tile: a page
//     written before this build lies there, and is shown until something is
//     kept, when it is carried into an entry of its own.
//
// ONE RECORD PER OPENING. `turn` puts another record in its place and never
// changes the old one, so a keep still on its way lands on the entry it was
// written for, whatever has been opened since.
//
// Which one was open is a small document in the hive's own store. On a
// visitor's desk (journal/door/door-reads.ts) the store is the page's memory:
// there the entries themselves are held on the device (visitor-entries.ts)
// and are put back the first time the journal is opened.

import { EffectBus, hypercomb } from '@hypercomb/core'
import { JOURNAL_SLOT } from './journal-document.js'
import { createEntry, liveEntryHive } from './entry-create.js'
import { journalVisitorsDesk } from '../door/door-reads.js'
import { visitorDesk } from './visitor-desk.js'
import { visitorEntries } from './visitor-entries.js'

/** Which entry was left open is kept beside which tab was (decor/scene/pages/pages-keep.ts), as a record of its own. */
const STANDING_MEANING = 'journal:standing'
const OPEN_RECORD = 'open-entry'

/** An entry's tile is on its page: said to the hive, and not in its activity log, since the journal shows its own list. */
export const announceEntry = (journal: readonly string[], name: string): void => {
  if (visitorDesk.has([...journal, name])) return
  EffectBus.emit('cell:added', { cell: name, segments: [...journal], viaUpdate: true, quiet: true })
  EffectBus.emitTransient('cell:committed', { cell: name, segments: [...journal] })
  void new hypercomb().act()
}

export interface OpenEntry {
  readonly home: readonly string[]
  /** The entry's tile; the journal's own where nothing was opened; null: a new one, not made yet. */
  readonly entry: readonly string[] | null
  /** The journal's tile is itself the entry stood on. */
  readonly fixed: boolean
}

export interface OpenEntryListener {
  /** Another entry is about to be opened: keep what is owed to this one. */
  leaving?(): void
  /** Another entry is open now. */
  turned?(): void
  /** The one open was new, and has just been made. */
  made?(): void
}

type Held = { home: readonly string[]; entry: readonly string[] | null; fixed: boolean; making: Promise<readonly string[] | null> | null; begun?: number; before?: true }

interface StoreShape {
  initialize?(): Promise<void>
  getPool?(meaning: string): Promise<object | null>
  openPool?(meaning: string): Promise<object | null>
  getPoolDoc?(pool: object, subKey?: string): Promise<ArrayBuffer | null>
  putPoolDoc?(pool: object, bytes: ArrayBuffer, subKey?: string, options?: { keep?: 'versions' | 'current' }): Promise<string | null>
}

const store = (): StoreShape | undefined => {
  try { return (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.('@hypercomb.social/Store') as StoreShape | undefined } catch { return undefined }
}

const keyOf = (at: readonly string[]): string => at.join('/')
const same = (a: readonly string[] | null, b: readonly string[]): boolean => !!a && keyOf(a) === keyOf(b)

const open = new Map<string, Held>()
const settling = new Map<string, Promise<void>>()
const listeners = new Map<string, Set<OpenEntryListener>>()
/** Which was left open at each journal: an entry's name, or null for a new page. */
let left: Record<string, string | null> | null = null

const tell = (home: string, what: keyof OpenEntryListener): void => {
  for (const one of [...listeners.get(home) ?? []]) {
    try { one[what]?.() } catch (error) { console.warn('[journal] a listener to the open entry failed:', error) }
  }
}

function held(home: readonly string[]): Held {
  const key = keyOf(home)
  let one = open.get(key)
  if (!one) open.set(key, one = { home: [...home], entry: [...home], fixed: false, making: null })
  return one
}

async function leftOpen(): Promise<Record<string, string | null>> {
  if (left) return left
  let read: Record<string, string | null> = {}
  try {
    const from = store()
    await from?.initialize?.()
    const pool = await from?.openPool?.(STANDING_MEANING)
    const bytes = pool ? await from?.getPoolDoc?.(pool, OPEN_RECORD) : null
    const parsed: unknown = bytes ? JSON.parse(new TextDecoder().decode(bytes)) : null
    if (parsed && typeof parsed === 'object') {
      read = Object.fromEntries(Object.entries(parsed).filter((pair): pair is [string, string | null] => pair[1] === null || typeof pair[1] === 'string'))
    }
  } catch { /* as if nothing was left open */ }
  return left ??= read
}

function leave(one: Held): void {
  if (one.fixed) return
  const name = one.entry && !same(one.entry, one.home) ? one.entry.at(-1)! : null
  void leftOpen().then(async known => {
    known[keyOf(one.home)] = name
    const into = store()
    const pool = await into?.getPool?.(STANDING_MEANING)
    if (pool) await into?.putPoolDoc?.(pool, new TextEncoder().encode(JSON.stringify(known)).buffer as ArrayBuffer, OPEN_RECORD, { keep: 'current' })
  }).catch(() => undefined)
}

/** Whether a tile's layer names an entry document. */
async function isEntry(at: readonly string[]): Promise<boolean> {
  const hive = liveEntryHive()
  if (!hive || !at.length) return false
  try {
    const layer = await hive.history.currentLayerAt(await hive.history.sign({ explorerSegments: () => [...at] }))
    const slot = layer?.[JOURNAL_SLOT]
    return Array.isArray(slot) ? slot.length > 0 : typeof slot === 'string' && !!slot
  } catch { return false }
}

export const openEntries = {
  /** What is open at a journal, as far as is known without reading. */
  at(home: readonly string[]): OpenEntry { return held(home) },

  /** The journal an open entry is shown at; the entry's own tile for any other. */
  homeOf(entry: readonly string[]): readonly string[] {
    for (const one of open.values()) if (same(one.entry, entry)) return one.home
    return entry
  },

  /** Read which entry was left open here, once. Never rejects. */
  settle(home: readonly string[]): Promise<void> {
    const key = keyOf(home)
    let ready = settling.get(key)
    if (!ready) settling.set(key, ready = (async () => {
      const one = held(home)
      if (await isEntry(home)) { one.fixed = true; return }
      if (journalVisitorsDesk()) {
        const last = await visitorEntries.restore(home)
        if (last && open.get(key) === one && !one.making) one.entry = last
        return
      }
      const known = await leftOpen()
      // Something opened or made while it was being read is newer.
      if (!Object.hasOwn(known, key) || open.get(key) !== one || one.making || !same(one.entry, home)) return
      const name = known[key]!
      if (name === null) one.entry = null
      else one.entry = await isEntry([...home, name]) ? [...home, name] : null
    })().catch(() => undefined))
    return ready
  },

  /** The second an opening not kept yet was begun, asked for once something is
   *  told of it: what it is shown by until it is kept, and its `when` from then
   *  on. Null for an entry begun before it was opened here, and for one
   *  asked about by its `words` alone where those were already there: when
   *  they were written is not known, and it is no second of this opening's. */
  begun(opened: OpenEntry, words = false): number | null {
    const one = opened as Held
    if (words && one.before && one.begun === undefined) return null
    if (!one.fixed && (!one.entry || same(one.entry, one.home))) one.begun ??= Math.floor(Date.now() / 1000)
    return one.begun ?? null
  },

  /** The words on an opening's page were there when it was opened. */
  written(opened: OpenEntry): void {
    const one = opened as Held
    if (one.begun === undefined && same(one.entry, one.home)) one.before = true
  },

  /** The tile an opening is kept on, made now if it has none. Null where it
   *  cannot be made: the caller keeps what it has where it always did. */
  async make(opened: OpenEntry): Promise<readonly string[] | null> {
    const one = opened as Held
    if (one.fixed || (one.entry && !same(one.entry, one.home))) return one.entry
    // The root is never a journal.
    if (!one.home.length || !liveEntryHive()) return null
    one.making ??= (async () => {
      const when = openEntries.begun(one)
      const made = await createEntry({ press: { at: Date.now() }, journal: one.home, ...(when === null ? {} : { when }) }, { announce: announceEntry })
      if (!made.ok) {
        console.warn('[journal] a new entry could not be made:', made.refusal, made.error ?? '')
        return null
      }
      one.entry = [...made.segments]
      if (open.get(keyOf(one.home)) === one) { leave(one); tell(keyOf(one.home), 'made') }
      return one.entry
    })().finally(() => { one.making = null })
    return one.making
  },

  /** Open another entry at a journal; null, a new page. */
  turn(home: readonly string[], entry: readonly string[] | null): void {
    const key = keyOf(home)
    if (held(home).fixed) return
    tell(key, 'leaving')
    const next: Held = { home: [...home], entry: entry ? [...entry] : null, fixed: false, making: null }
    open.set(key, next)
    leave(next)
    if (journalVisitorsDesk()) void visitorEntries.opened(home, next.entry)
    tell(key, 'turned')
  },

  /** An entry was kept: on a visitor's desk it is held on the device too. */
  kept(entry: readonly string[]): void { if (journalVisitorsDesk()) visitorEntries.hold(entry) },

  hears(home: readonly string[], listener: OpenEntryListener): () => void {
    const key = keyOf(home)
    const all = listeners.get(key) ?? new Set()
    listeners.set(key, all.add(listener))
    return () => { all.delete(listener) }
  },

  /** Forget what is held in the page (a spec). */
  forget(): void { open.clear(); settling.clear(); listeners.clear(); left = null },
}
