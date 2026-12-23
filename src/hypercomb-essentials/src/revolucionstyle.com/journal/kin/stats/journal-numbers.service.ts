// revolucionstyle.com/journal/kin/stats/journal-numbers.service.ts
//
// THE NUMBERS, READ AND DERIVED (W3-06). journal-numbers.ts is the rule; this
// is how the rule meets a hive: which entries a journal holds, the record the
// pool may already hold for them, and the same numbers derived in memory when
// it does not.
//
// ── ONE RULE, TWO PATHS ─────────────────────────────────────────────────────
//
// `of(heads)` is the one way numbers are asked for:
//
//   warm   the pool holds a record under the source's signature: one read,
//          no entry opened.
//   cold   it does not: every entry is read and tallied in memory, the
//          answer is given, and the bee is told the source is worth keeping
//          (journal-numbers.drone.ts mints it in the next optimize phase).
//
// Both paths end in `tallyJournals`, or in bytes it wrote, so they answer the
// same numbers. That is what "never load-bearing" means here: wipe the pool,
// or run on a store that has no pools at all, and nothing a reader is told
// changes; only the first ask is slower. journal-numbers.spec.ts holds it to
// that, byte for byte.
//
// Nothing is remembered between asks. The pool is asked every time, so "the
// pool answered" is always true of the pool as it is now: wiped mid-session,
// the next ask derives cold and the next pass writes the record again.
//
// ── COMPLETE OR ABSENT ──────────────────────────────────────────────────────
//
// A record says "these are the numbers of this set of entries", so it is only
// written when every entry of the set was reached AND read. Two things keep a
// source unrecorded:
//
//   not held   an entry whose bytes this device does not hold (a journal
//              adopted without its entries, a document still on its way).
//              The answer is `complete: false`: the numbers of what could be
//              read, and how many were left out. Whether bytes are held is a
//              fact about this device, not about a signature.
//   refused    an entry whose bytes are held and this build does not read as
//              a journal document. The answer counts it (`numbers.refused`)
//              and leaves it out of every figure. It is refused by THIS
//              build's reader: a later build may read the same bytes (an
//              entry in a newer format), and the source's signature would not
//              move. A record written now would then disagree with a cold
//              derive, so none is written and the source is never queued.
//
// So a record never carries a refusal, and one that claims to is a miss
// (journal-numbers.ts `parseJournalNumbers`).
//
// ── WHAT IS READ ────────────────────────────────────────────────────────────
//
// `journalHeads` lists a journal's entries the way the sheaf does (the
// children of the journal's tile whose layers name a document in the
// `journal` slot), with one difference that matters for a count: each entry
// is asked for its OWN page's current layer. History is kept per page, so the
// journal's layer carries a child as it was when the journal's list last
// changed; an entry edited since then would be counted as it used to be.
// Listing a journal's entries is the one read the scene has no member for
// (the sheaf raised the same gap); when it gains one, this function is where
// it is used.
//
// "COULD NOT LIST" IS NEVER "NO ENTRIES". The history answers null for a page
// with no marker AND for a page it cannot read yet (its root not ready, a
// head whose bytes have not landed), and tells the two apart only through its
// `stats.cold` out-parameter. Every page read here passes one:
//
//   a cold page, the journal's or an entry's      the listing is null: ask
//                                                 again. The layer the
//                                                 journal carries is never
//                                                 taken in a cold page's
//                                                 place; it is the stale
//                                                 version.
//   the journal's list of children is not held    null
//   a declared tile whose layer is not held       it cannot be named, so it
//                                                 cannot be read: counted as
//                                                 `unlisted`, and `at` says
//                                                 so (`complete: false`, in
//                                                 `unheld`), keeps nothing.
//
// The content reads this file makes (an entry's document, a journal's list of
// children) go through the store's local resolved read wherever the store has
// one, in the optimize phase and out of it: no ask and no mint starts a host
// fetch. Layers are resolved by the history, in the history's own way.
//
// ── THE MINTER IS NOT THE REGISTERED SERVICE ────────────────────────────────
//
// `mint` writes the pool, and only the bee's own instance is ever asked to,
// from `optimize()`. IoC carries the reading half alone
// (`journalNumbersReader`), so no render, keystroke or commit path can reach
// a pool write through `ioc.get`. Nothing here commits a layer, lays a
// marker or puts a resource: the phase mints no truth.
//
// ── WHERE A RECORD LIES, AND WHAT THAT COSTS ────────────────────────────────
//
// The record is a pool document under the source's signature, written through
// the store (`putPoolDoc`, `keep: 'current'`), never a raw file write. It
// names cigars by signature; `journal:derived` is an index pool, which the
// collector skips whole, so those names pin nothing.
//
// A pool document under a sub-key lies at <pool>/<sign(source)>/<sign(bytes)>:
// one DIRECTORY a source. The store's recycler of derived records lists only
// FILES named by their source's signature at a pool's top level, and skips
// every directory. So in this layout `journal:derived` is wipe-safe and NEVER
// RECYCLED: it grows by one small record for every distinct set of entries
// that was ever asked about and kept. It must NOT be added to core's
// DERIVED_OPTIMIZATION_POOLS as it stands; that would reap nothing and only
// fill the heat ledger with counts no member answers to. For the same reason
// nothing here reports use or mint to that ledger. Recycling waits on the
// runtime: a store writer for a flat derived member named by its source's
// signature, or a recycler that understands sub-buckets.
//
// It exports and never registers.

import { childLayersOf, childSigsOfLayer, resolveLevelLayer, type RosterHistory, type RosterLayer, type RosterStore } from '@hypercomb/core'
import { JOURNAL_SLOT, parseJournalDocument, type Journal } from '../../entry/journal-document.js'
import { slotReach, type SlotReader } from '../../entry/journal-store.js'
import {
  JOURNAL_DERIVED_MEANING,
  JOURNAL_NUMBERS_LIMITS,
  journalNumbersBytes,
  noNumbers,
  numbersHeads,
  numbersSource,
  parseJournalNumbers,
  tallyJournals,
  type JournalNumbers,
} from './journal-numbers.js'

/** Where the hive keeps the reading half every caller shares (journal-numbers.drone.ts registers it). */
export const JOURNAL_NUMBERS_SERVICE_KEY = '@revolucionstyle.com/JournalNumbers'

// ── what the service is handed ──────────────────────────────────────────────

/** The store, as far as the numbers ask of it: content by signature, and the pool document pair. Every part may be missing. */
export type NumbersStore = SlotReader & {
  /** A pool that is already there; never makes one. */
  openPool?(meaning: string): Promise<FileSystemDirectoryHandle | null>
  /** A pool, made when it is not there. Asked only by `mint`. */
  getPool?(meaning: string): Promise<FileSystemDirectoryHandle | null>
  getPoolDoc?(pool: FileSystemDirectoryHandle | undefined, subKey?: string): Promise<ArrayBuffer | null>
  putPoolDoc?(
    pool: FileSystemDirectoryHandle,
    bytes: ArrayBuffer,
    subKey?: string,
    options?: { keep?: 'versions' | 'current' },
  ): Promise<string | null>
}

/**
 * The history, as far as the numbers ask of it: the roster's shape, and the
 * one out-parameter that tells a page that cannot be read yet (`cold`) from a
 * page with no marker.
 */
export type NumbersHistory = Omit<RosterHistory, 'currentLayerAt'> & {
  currentLayerAt(locationSig: string, stats?: { cold?: boolean }): Promise<RosterLayer | null>
}

/** The hive, as far as the numbers ask of it: the shapes of HistoryService and the Store. */
export interface NumbersHive {
  readonly history?: NumbersHistory
  readonly store?: NumbersStore
}

// ── what an ask answers ─────────────────────────────────────────────────────

/** What an ask is answered with. (One answer under an aspect word is journal-numbers.ts `NumbersAnswer`.) */
export interface NumbersAsked {
  /** The signature the entries are keyed by; null when no entry could be listed. */
  readonly source: string | null
  readonly numbers: JournalNumbers
  /** True when the pool answered, as it is now; false when the numbers were derived in memory just now. */
  readonly minted: boolean
  /** False when some entries could not be reached on this device: `numbers` then leaves them out, and nothing is kept. */
  readonly complete: boolean
  /** How many entries could not be reached: documents not held, and (from `at`) tiles the journal declares whose layers are not held. */
  readonly unheld: number
}

/**
 * What a mint did: wrote the record (`minted`), found it already in the pool
 * (`held`), or left it absent: an entry not reached or refused
 * (`incomplete`), no heads (`empty`), or a record that could not or may not
 * be written (`unwritten`).
 */
export type NumbersMint = 'minted' | 'held' | 'incomplete' | 'unwritten' | 'empty'

/** The reading half, as IoC carries it. */
export interface JournalNumbersReader {
  /** The numbers of the journal at a tile: its entries listed, then `of`. Null when the hive cannot list them now; ask again. */
  at(journal: readonly string[]): Promise<NumbersAsked | null>
  /** The numbers of a set of entry heads. */
  of(heads: readonly unknown[]): Promise<NumbersAsked>
  /** The record the pool holds for a source, or null. Never derives, never makes a pool. */
  read(source: string): Promise<JournalNumbers | null>
}

// ── a journal's entries ─────────────────────────────────────────────────────

/** What a slot names last: a list's last signature, or a scalar signature. */
const lastSig = (held: unknown): string | undefined => {
  const value = Array.isArray(held) ? held[held.length - 1] : held
  return typeof value === 'string' && value ? value : undefined
}

/** The store's local resolved read where it has one, else its only read: the one choice, made in one place. */
const localRead = (store: NumbersStore | undefined): ((sig: string) => Promise<Blob | null | undefined>) | undefined => {
  const read = store?.getResourceResolvedLocal ?? store?.getResource
  return store && read ? sig => read.call(store, sig) : undefined
}

/** A journal's entries, as far as this device can list them. */
export interface JournalListed {
  /** The head of every entry that could be listed, as a source (`numbersHeads`). */
  readonly heads: readonly string[]
  /** Tiles the journal declares whose layers this device does not hold. Any of them may be an entry; none can be read. */
  readonly unlisted: number
}

/**
 * The head of every entry of a journal: for each tile under the journal's
 * tile, what its own current layer names last in the `journal` slot (its
 * carried layer only where its own page has no marker at all). Null when the
 * hive cannot answer NOW (no history, no store, a cold page, a list of
 * children that is not held, a failed read), so a caller never takes "could
 * not list" for "no entries". Throws nothing.
 */
export async function journalHeads(journal: readonly string[], hive: NumbersHive): Promise<JournalListed | null> {
  const { history, store } = hive
  const read = localRead(store)
  if (!history || !read) return null
  try {
    // Every page and layer the listing asks for goes through here, so a cold
    // page or a layer that is not held is seen wherever it is asked for.
    let cold = false
    const away = new Set<string>()
    const pages: RosterHistory = {
      sign: lineage => history.sign(lineage),
      currentLayerAt: async location => {
        const stats: { cold?: boolean } = {}
        const layer = await history.currentLayerAt(location, stats)
        if (stats.cold) cold = true
        return layer
      },
      getLayerBySig: async sig => {
        const layer = await history.getLayerBySig(sig)
        if (!layer) away.add(sig)
        return layer
      },
    }
    if (history.childrenManifestFor) pages.childrenManifestFor = layer => history.childrenManifestFor!(layer)
    // A list of children kept as a resource: not held, or unreadable, is "could not list".
    let missed = false
    const bytes: RosterStore = {
      getResource: async sig => {
        let blob: Blob | null = null
        try { blob = (await read(sig)) ?? null } finally { if (!blob) missed = true }
        return blob
      },
    }

    const home = [...journal]
    const { layer } = await resolveLevelLayer(home, pages)
    if (cold) return null
    // No tile here; unless the walk down to it met a layer that is not held, which says nothing either way.
    if (!layer) return away.size ? null : { heads: [], unlisted: 0 }

    const declared = await childSigsOfLayer(layer, bytes)
    if (missed) return null
    away.clear()
    const children = await childLayersOf(layer, pages, bytes, declared)
    // Whatever the roster asked the history for and was not given is a declared tile it had to skip.
    const unlisted = away.size

    const heads: string[] = []
    for (const child of children) {
      const own = await pages.currentLayerAt(await history.sign({ explorerSegments: () => [...home, child.name] }))
      if (cold) return null
      const head = lastSig((own ?? child.layer)[JOURNAL_SLOT])
      if (head) heads.push(head)
    }
    return { heads: numbersHeads(heads), unlisted }
  } catch {
    return null
  }
}

// ── the service ─────────────────────────────────────────────────────────────

export class JournalNumbersService {
  readonly #hive: () => NumbersHive
  readonly #cold: ((heads: readonly string[]) => void) | undefined
  readonly #deriving = new Map<string, Promise<{ numbers: JournalNumbers; unheld: number }>>()

  /**
   * `hive` is asked at each use, so services that arrive late are found.
   * `cold` is told the heads of a source that had to be derived and may be
   * kept: the bee's queue for the next optimize phase.
   */
  constructor(hive: NumbersHive | (() => NumbersHive), cold?: (heads: readonly string[]) => void) {
    this.#hive = typeof hive === 'function' ? hive : () => hive
    this.#cold = cold
  }

  /** The record the pool holds for a source NOW, or null. Always the pool, never a memory of it. Never derives, and never makes a pool. */
  read = async (source: string): Promise<JournalNumbers | null> => {
    const store = this.#hive().store
    if (!store?.openPool || !store.getPoolDoc) return null
    try {
      const pool = await store.openPool(JOURNAL_DERIVED_MEANING)
      if (!pool) return null
      const bytes = await store.getPoolDoc(pool, source)
      return bytes ? parseJournalNumbers(bytes) : null
    } catch {
      return null
    }
  }

  /** The numbers of a set of heads, derived in memory from the entries themselves, read locally. No write. Never throws. */
  derive = async (heads: readonly unknown[]): Promise<{ numbers: JournalNumbers; unheld: number }> => {
    const list = numbersHeads(heads)
    const read = localRead(this.#hive().store)
    if (!read) return { numbers: noNumbers(), unheld: list.length }
    const journals: Journal[] = []
    const reached = new Set<string>()
    let refused = 0
    let unheld = 0
    for (const head of list) {
      try {
        const found = await slotReach(read, head)
        if (!found?.bytes || !found.sig) { unheld++; continue }
        if (reached.has(found.sig)) continue
        reached.add(found.sig)
        const parsed = await parseJournalDocument(found.bytes, found.sig)
        if (parsed.ok) journals.push(parsed.journal)
        else refused++
      } catch {
        unheld++
      }
    }
    return { numbers: tallyJournals(journals, refused), unheld }
  }

  /** ONE RULE, TWO PATHS: the pool's record when it holds one, else the same numbers derived now. */
  of = (heads: readonly unknown[]): Promise<NumbersAsked> => this.#ask(heads, true)

  /**
   * The numbers of the journal at a tile. Null when its entries cannot be
   * listed now. A declared tile whose layer is not held is an entry that may
   * be missing: the answer says so, and the rest is not queued to be kept.
   */
  at = async (journal: readonly string[]): Promise<NumbersAsked | null> => {
    const listed = await journalHeads(journal, this.#hive())
    if (!listed) return null
    if (!listed.unlisted) return this.#ask(listed.heads, true)
    const asked = await this.#ask(listed.heads, false)
    return { ...asked, complete: false, unheld: asked.unheld + listed.unlisted }
  }

  /** `keep` is false when the heads are known to be less than the whole journal: answered, never queued. */
  #ask = async (heads: readonly unknown[], keep: boolean): Promise<NumbersAsked> => {
    const list = numbersHeads(heads)
    const source = await numbersSource(list)
    if (!source) return { source: null, numbers: noNumbers(), minted: false, complete: true, unheld: 0 }
    const held = await this.read(source)
    if (held) return { source, numbers: held, minted: true, complete: true, unheld: 0 }
    // Two askers of one source share one derivation.
    let deriving = this.#deriving.get(source)
    if (!deriving) {
      deriving = this.derive(list).finally(() => { this.#deriving.delete(source) })
      this.#deriving.set(source, deriving)
    }
    const derived = await deriving
    const complete = derived.unheld === 0
    // Queued only when a pass could keep it (COMPLETE OR ABSENT): otherwise every pass would derive it again for nothing.
    if (keep && complete && derived.numbers.refused === 0) {
      try { this.#cold?.(list) } catch { /* the queue is a courtesy; the answer stands */ }
    }
    return { source, numbers: derived.numbers, minted: false, complete, unheld: derived.unheld }
  }

  /**
   * Keep the record of a set of heads, derived here from the entries
   * themselves: complete or absent, and never over a record the pool already
   * holds. THE OPTIMIZE PHASE'S ALONE: only journal-numbers.drone.ts calls it.
   */
  mint = async (heads: readonly unknown[]): Promise<NumbersMint> => {
    const list = numbersHeads(heads)
    const source = await numbersSource(list)
    if (!source) return 'empty'
    // A source's record can never go stale, so this is a skip, never a refresh. The pool itself is asked: a wiped pool is written again.
    if (await this.read(source)) return 'held'
    const derived = await this.derive(list)
    if (derived.unheld > 0 || derived.numbers.refused > 0) return 'incomplete'
    const bytes = journalNumbersBytes(derived.numbers)
    if (bytes.byteLength > JOURNAL_NUMBERS_LIMITS.bytes) return 'unwritten'
    const store = this.#hive().store
    if (!store?.getPool || !store.putPoolDoc) return 'unwritten'
    try {
      const pool = await store.getPool(JOURNAL_DERIVED_MEANING)
      if (!pool) return 'unwritten'
      const exact = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
      return await store.putPoolDoc(pool, exact, source, { keep: 'current' }) ? 'minted' : 'unwritten'
    } catch {
      return 'unwritten'
    }
  }
}

/** The reading half of a service: what IoC carries. `mint` is not on it. */
export const journalNumbersReader = (service: JournalNumbersService): JournalNumbersReader =>
  Object.freeze({ at: service.at, of: service.of, read: service.read })
