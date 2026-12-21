// revolucionstyle.com/journal/entry/journal-store.ts
//
// WHERE AN ENTRY IS KEPT (W1-03; CT3, documentation/cigar-journal-master-plan.md).
//
// One smoke is one signed document (journal-document.ts). Its tile's layer
// names it in the `journal` slot: the slot holds the document's signature,
// newest last, and the document holds the words by signature. Every change is
// a new document and one commit through LayerCommitter.update, so the tile's
// history holds every version and undo comes free (H2).
//
// ── READ: THE NEW PLACE FIRST, THE OLD PLACE AS A FALLBACK ─────────────────
//
//   1. The tile's `journal` slot. When it is there it is the entry, whatever
//      else the tile holds: an entry whose words were emptied is an entry
//      with no words, never the old page's words come back.
//   2. Otherwise the old place: a `page` slot holding the signature of the
//      words (decor/scene/seams/draft.ts), on the first of the places the
//      caller lists that has one (the entry's tile by default). The aspect
//      lines writeAspect left in those words (`Flavour: cedar, leather`) are
//      read back as answers by aspect word, and a first line that is not a
//      part is the name a naming aspect wrote there. A page whose slot is
//      there but whose words are empty is an EMPTY page, not a missing one:
//      the committer drops an empty slot array, so the scene keeps an
//      emptied page as an empty-text resource.
//   3. Otherwise the oldest place: the tile's FIRST NOTE, which was its page
//      before pages had a slot of their own (draft.ts reads it last too).
//      Read the same way, never edited.
//
// An aspect line is read as an answer only for a word the caller says is an
// aspect (`known`): without it a page's lines are prose, so `Notes: lovely`
// or `Lit at 10:30` never become answers that a forward keep would sign.
//
// Reading never rewrites. Nothing here edits a page, a note, or deletes one.
// A read that fails answers `unread`, never `none`: a caller must not start
// a fresh entry over one it only failed to read.
//
// ── WRITE: FORWARD ONLY ────────────────────────────────────────────────────
//
// `keep` writes the `journal` slot and nothing else: the words as a resource,
// the document as a resource, then one commit naming only that slot (so the
// children, the page and every other slot on the tile stay as they are). The
// old page is never touched, and stays readable in the tile's history.
//
//   · Words that are blank are no words: the document leaves `words` out (a
//     blank sheet is not content). The document itself is never empty, so the
//     slot never becomes the empty array the committer would drop.
//   · An entry that did not change is not written again under a new salt
//     (`sameJournalContent`). A changed one draws a new salt.
//   · The store must answer, for each resource, the signature the bytes were
//     made under; otherwise nothing is committed.
//   · One keep at a time, in the order asked, so a second keep compares
//     against what the first one left.
//   · Nothing is written over what this hive cannot read: a document, or the
//     words of one, whose bytes are not held (or a head that could not be
//     read at all), unless the change names that document in `over`.
//   · A keep is answered kept only when the head names the new document
//     after the commit. The committer may resolve without writing (the
//     history rewound, a preview showing); that is `unlanded`, never `ok`.
//
// ── A SLOT IS READ BY ITS BYTES ────────────────────────────────────────────
//
// At its write boundary the history wraps every reference a slot holds in a
// meta envelope (core `healLegacyLayer`): the commit names the document, and
// the head's slot then names the ENVELOPE, `{ meta: 1, resource: <document>,
// relation: 'journal' }`, by its own signature. So nothing here compares a
// slot's raw value with a document's signature. A slot is followed through
// the store's resolved read (which follows a declared envelope to its
// resource) and the bytes it reaches are hashed: those bytes ARE the
// document, and their signature is the document's (`slotReach`,
// `slotNames`). entry-create.ts reads its landed tile the same way.
//
// ── THE COVER, BESIDE THE ENTRY ────────────────────────────────────────────
//
// An entry carries its cover (journal-cover.ts, W3-R08): the picture its
// writer took of it, named by signature in the tile's `journal-cover` slot
// through a record that says which document the picture is of.
//
//   · `keepCover` names a picture as the cover of the document the tile holds
//     NOW: one commit naming only the `journal-cover` slot, in turn with the
//     keeps, and only when the head still names that document and this hive
//     holds the picture. A picture of what the entry said before is not kept.
//   · `cover` (and `coverOfLayer`, for a reader that already holds the
//     layer) answers the cover only while it is of the document the tile
//     holds and its picture is held here. Otherwise the entry has no cover.
//   · `keep` never touches the cover: a changed entry simply has none until
//     its picture is taken again, and the old record stays in the history.
//
// Never load-bearing: no read or keep of an entry asks for its cover.
//
// Pure: everything it reads and writes is handed in (`EntryHive`). No DOM, no
// IoC, no registration; entry-slot.drone.ts binds it to the hive and
// registers it. It says nothing to the participant: a refusal is a code
// (journal.refusal.<code>) for the caller to put into words.

import { SignatureService, isSignature, moleculeKey } from '@hypercomb/core'
import type { StarterList } from '../choices/choice-list.js'
import { storedValue } from '../choices/choice-list.js'
import { foldValue } from '../../cigar/cigar-words.js'
import {
  JOURNAL_LIMITS,
  JOURNAL_SLOT,
  isJournalValue,
  isJournalWord,
  journalRefusal,
  journalWords,
  makeJournalDocument,
  newJournalSalt,
  parseJournalDocument,
  sameJournalContent,
  type Journal,
  type JournalDocument,
  type JournalRefusal,
} from './journal-document.js'
import { JOURNAL_COVER_SLOT, makeJournalCover, parseJournalCover, type JournalCover, type JournalCoverDocument } from './journal-cover.js'
import { readLegacyEntries, type LegacyEntriesRead, type LegacyEntriesSource } from './legacy-entries.js'

/** Where the hive keeps the one store every caller shares (entry-slot.drone.ts registers it). */
export const JOURNAL_STORE_KEY = '@revolucionstyle.com/JournalStore'

/** The layer slot today's scene keeps a written artifact's words in: their signature, never the words. Read, never written here. */
export const LEGACY_PAGE_SLOT = 'page'

// ── what the store is handed ────────────────────────────────────────────────

/** The hive, as far as the store asks of it: the shapes of HistoryService, the Store and LayerCommitter. */
export interface EntryHive {
  readonly history: {
    sign(lineage: { explorerSegments: () => readonly string[] }): Promise<string>
    currentLayerAt(locationSig: string): Promise<Record<string, unknown> | null | undefined>
  }
  readonly store: {
    putResource(blob: Blob): Promise<string>
    getResource(sig: string): Promise<Blob | null | undefined>
  } & Partial<Pick<LegacyEntriesSource, 'openPool' | 'getPoolDoc'>>
  readonly committer: {
    update(segments: readonly string[], layer: { name?: string; [slot: string]: unknown }, nameSlots?: ReadonlySet<string>): Promise<string>
  }
  /** The notes, as NotesService answers them: only asked for a tile's first note, the oldest place an entry's words were kept. */
  readonly notes?: {
    getNotesAtSegments(segments: readonly string[]): Promise<readonly { readonly text?: unknown }[]>
  }
}

export interface JournalStoreOptions {
  /** A fresh salt for each document written. Defaults to 16 random bytes (`newJournalSalt`). */
  readonly salt?: () => string
}

// ── what a read answers ─────────────────────────────────────────────────────

/** An entry kept in the new place. */
export interface EntryFromJournal {
  readonly from: 'journal'
  /** The document's signature: what the slot names. */
  readonly sig: string
  readonly journal: Journal
  /** The words on the sheet; empty when the entry has none or they are not held here. */
  readonly text: string
  /** False when the entry names words whose bytes this hive does not hold (yet). */
  readonly wordsHeld: boolean
}

/** What a page written before this build says, read and never rewritten. */
export interface PageReading {
  /** A first line that is not a part: where a naming aspect (the humidor's cigar) wrote its decision. */
  readonly named?: string
  /** Answers by aspect word, from the `Part: a, b` lines, in the order written. */
  readonly aspects: Readonly<Record<string, readonly string[]>>
}

/** An entry still in the old place: a page slot, and the aspect lines in its words. */
export interface EntryFromPage extends PageReading {
  readonly from: 'page'
  /** The tile whose page it is. */
  readonly at: readonly string[]
  /** The words' signature, as the page slot holds it. */
  readonly pageSig: string
  /** The words. Empty for a page that was emptied, or whose words are not held. */
  readonly text: string
  /** False when the words' bytes are not held here (yet). */
  readonly held: boolean
}

/** An entry in the oldest place: the first note of a tile, its page before pages had a slot. Read, never edited. */
export interface EntryFromNote extends PageReading {
  readonly from: 'note'
  /** The tile whose first note it is. */
  readonly at: readonly string[]
  /** The note's words, as a page is kept. */
  readonly text: string
}

/**
 * What is at the tile could not be read: the slot names a document that is
 * not held or is refused, or reading failed. Never mended, never replaced by
 * the old page, never `none`.
 */
export interface EntryUnread {
  readonly from: 'unread'
  /** The document the slot names; absent when the tile's layer itself could not be read. */
  readonly sig?: string
  readonly refusal: JournalRefusal
}

export interface EntryNone {
  readonly from: 'none'
}

export type EntryRead = EntryFromJournal | EntryFromPage | EntryFromNote | EntryUnread | EntryNone

export interface EntryReadOptions {
  /**
   * The tiles a page written before this build may be on, in the order to
   * look; the first that has a page slot is the page. Defaults to the entry's
   * own tile. Today's scene keeps the words on the scroll's tile, or on the
   * journal's when there is none (decor/scene/seams/draft.ts).
   */
  readonly pages?: readonly (readonly string[])[]
  /**
   * The tile whose first note was its page before pages had a slot, asked
   * only when no place in `pages` has a page. Defaults to the first place in
   * `pages` (the artifact's own tile, as draft.ts reads it).
   */
  readonly note?: readonly string[]
  /**
   * Is this an aspect word? Only a `Part:` line whose word the caller names
   * here is an answer; every other line is prose. Absent, no line is an
   * answer: the caller passes the words the registered artifacts answer to
   * (their seals' parts, folded).
   */
  readonly known?: (word: string) => boolean
  /** A word's starter list: an answer an old page holds as English display text is read as the list's id (choice-list.ts `storedValue`). */
  readonly listOf?: (word: string) => StarterList | null | undefined
}

// ── what a keep answers ─────────────────────────────────────────────────────

/**
 * The entry as its writer changes it. The salt is the store's to draw: one
 * handed in (a `Journal` that was read, handed back changed) is let go, and so
 * is a read one's `sig`.
 */
export type JournalFields = Omit<JournalDocument, 'salt'> & { readonly salt?: string; readonly sig?: string }

export interface EntryChange {
  /** The document's fields, `words` by signature. */
  readonly fields: JournalFields
  /**
   * The words on the sheet, when they are what changed: kept as a resource
   * and named in place of `fields.words`. Carriage returns become line
   * feeds and trailing whitespace is let go, as the scene keeps a page;
   * blank words are no words.
   */
  readonly text?: string
  /**
   * The signature of an entry the writer knowingly writes over when it cannot
   * be read (`EntryUnread`). Without it, a keep over an entry this hive
   * cannot read is not made: its bytes may only be on their way, and what it
   * said would be lost from the head.
   */
  readonly over?: string
}

/** Why the hive did not keep a change. */
export type EntryUnkept =
  /** The root is never an entry. */
  | 'root'
  /** The history, the store or the committer is not there. */
  | 'hive'
  /** The slot names an entry, or words of one, this hive cannot read, and the change did not say it writes over it. */
  | 'unread'
  /** The entry at the tile could not be read to compare against: nothing was written. */
  | 'head'
  /** The committer answered, but the head does not name the new document: the history is rewound, a preview is showing, or the history was not there. Nothing names what was put. */
  | 'unlanded'
  /** The store answered another signature for the words, or for the document. */
  | 'words' | 'document'
  /** The store or the commit failed. */
  | 'commit'

export type EntryKept =
  | {
    readonly ok: true
    /** False when the entry already said this: nothing was written. */
    readonly changed: boolean
    readonly sig: string
    readonly journal: Journal
  }
  /** The entry is not one the format admits: nothing was written. */
  | { readonly ok: false; readonly refusal: JournalRefusal }
  /** The hive did not keep it: a service missing, a store that answered another signature, a commit that failed. Nothing is named by the slot. */
  | { readonly ok: false; readonly unkept: EntryUnkept; readonly error?: unknown }

// ── what keeping a cover answers ────────────────────────────────────────────

/** Why the hive did not name a picture as an entry's cover. */
export type EntryCoverUnkept =
  /** The root is never an entry. */
  | 'root'
  /** The history, the store or the committer is not there. */
  | 'hive'
  /** The tile could not be read: nothing was written. */
  | 'head'
  /** The tile does not hold the document the picture was taken of (any more): a picture of what the entry said before is not its cover. */
  | 'stale'
  /** This hive does not hold the picture: nothing may name it. */
  | 'picture'
  /** The store answered another signature for the record. */
  | 'document'
  /** The committer answered, but the head does not name the record (the history is rewound, a preview is showing). */
  | 'unlanded'
  /** The store or the commit failed. */
  | 'commit'

export type EntryCoverKept =
  | {
    readonly ok: true
    /** False when the tile already named this picture for this document: nothing was written. */
    readonly changed: boolean
    /** The record's signature: what the slot names. */
    readonly sig: string
    readonly cover: JournalCover
  }
  /** The record is not one the format admits: nothing was written. */
  | { readonly ok: false; readonly refusal: JournalRefusal }
  | { readonly ok: false; readonly unkept: EntryCoverUnkept; readonly error?: unknown }

// ── small things ────────────────────────────────────────────────────────────

const utf8 = new TextDecoder('utf-8')

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

/** A Blob's bytes, from a realm whose Blob may know only one of the two readers. */
async function bytesOf(blob: Blob): Promise<Uint8Array> {
  const reader = blob as { arrayBuffer?: () => Promise<ArrayBuffer>; text?: () => Promise<string> }
  if (typeof reader.arrayBuffer === 'function') return new Uint8Array(await reader.arrayBuffer.call(blob))
  if (typeof reader.text === 'function') return new TextEncoder().encode(await reader.text.call(blob))
  throw new Error('a resource that cannot be read')
}

/** What a slot names last: a list's last signature, or a scalar signature. */
const lastSig = (held: unknown): string | undefined => {
  const value = Array.isArray(held) ? held[held.length - 1] : held
  return typeof value === 'string' && value ? value : undefined
}

const samePlace = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((segment, at) => segment === b[at])

const layerAt = async (hive: EntryHive, segments: readonly string[]): Promise<Record<string, unknown> | null> => {
  const location = await hive.history.sign({ explorerSegments: () => [...segments] })
  return (await hive.history.currentLayerAt(location)) ?? null
}

// ── a slot, read by its bytes ───────────────────────────────────────────────

/**
 * How a slot's reference is followed to its bytes: the store's resolved read,
 * which follows a declared meta envelope to the resource it names (the
 * runtime Store's `getResourceResolvedLocal`, local only, else `getResource`).
 */
export interface SlotReader {
  getResourceResolvedLocal?(sig: string): Promise<Blob | null | undefined>
  getResource?(sig: string): Promise<Blob | null | undefined>
}

/** The bytes a slot's LAST reference reaches, and their own signature. */
export interface SlotReached {
  /** What the slot holds last: the document itself, or the history's envelope around it. */
  readonly held: string
  /** The bytes reached; null when the store holds none. */
  readonly bytes: Uint8Array | null
  /** The signature those bytes hash to: the document's own. Absent when no bytes were reached. */
  readonly sig?: string
}

/**
 * Follow a slot's last reference to the bytes it reaches and sign them. `read`
 * is the store's resolved read, so the history's envelope is followed to the
 * resource it names. Null when the slot holds no signature. Throws when the
 * read throws, so a caller never takes a failed read for an absent one.
 */
export async function slotReach(read: (sig: string) => Promise<Blob | null | undefined>, slot: unknown): Promise<SlotReached | null> {
  const held = lastSig(slot)
  if (held === undefined || !isSignature(held)) return null
  const blob = await read(held)
  if (!blob) return { held, bytes: null }
  const bytes = await bytesOf(blob)
  return { held, bytes, sig: await SignatureService.sign(exact(bytes)) }
}

/**
 * Does a slot name `sig` last: directly, or through the envelope the history
 * wraps a reference in, read by the bytes it reaches on this device? A store
 * that cannot read, a read that fails, or bytes not held, is no.
 */
export async function slotNames(store: SlotReader, slot: unknown, sig: string): Promise<boolean> {
  if (lastSig(slot) === sig) return true
  const read = store.getResourceResolvedLocal ?? store.getResource
  if (!read) return false
  try { return (await slotReach(held => read.call(store, held), slot))?.sig === sig } catch { return false }
}

// ── the cover a layer names ─────────────────────────────────────────────────

/**
 * THE COVER AN ENTRY'S LAYER NAMES, or null: the record its `journal-cover`
 * slot reaches (read by its bytes, as every slot is), when that record is of
 * the document the tile holds and this device holds the picture. `journal`
 * is that document's signature where the caller has already read it; left
 * out, it is read from the layer's `journal` slot. `read` is the store's
 * resolved read (the one `slotReach` takes).
 *
 * Null for a tile with no cover, a cover of an older version of the entry, a
 * record that is not held or is refused, a picture that is not held, and a
 * read that fails: an entry without a cover is still an entry. Never throws.
 */
export async function coverOfLayer(
  layer: Record<string, unknown> | null | undefined,
  read: (sig: string) => Promise<Blob | null | undefined>,
  journal?: string,
): Promise<JournalCover | null> {
  try {
    const reached = await slotReach(read, layer?.[JOURNAL_COVER_SLOT])
    if (!reached?.bytes || !reached.sig) return null
    const parsed = await parseJournalCover(reached.bytes, reached.sig)
    if (!parsed.ok) return null
    const held = journal ?? (await slotReach(read, layer?.[JOURNAL_SLOT]))?.sig
    if (!held || parsed.cover.journal !== held) return null
    if (!(await read(parsed.cover.picture))) return null
    return parsed.cover
  } catch { return null }
}

// ── reading an old page's words ─────────────────────────────────────────────

/** The part a line opens, as writeAspect (decor/kit/decor.ts) writes one: `Part:` or `Part：`. */
const PART = /^\s*([^:：]{1,28})[:：]/

/**
 * What a page written before this build says, by aspect word.
 *
 * A line that opens with a part (`Flavour: cedar, leather`) answers the word
 * that part folds to, as a tile of that name would fold, when `known` says
 * that word is an aspect; without `known` no line is an answer, so prose
 * (`Notes: lovely`, `Lit at 10:30 after dinner`) is never read as one. Its
 * answers are the
 * comma-separated rest, spacing collapsed, each read through the word's
 * starter list when one is handed in. A value said twice, however spelled, is
 * one answer. What the format could not keep (a word that is not a journal
 * word, a value too long or with control characters, answers past the
 * format's counts) is left out of the reading, never mended into something
 * else. A first line that is not a part is `named`.
 *
 * Pure. The words are never rewritten.
 */
export function readPage(words: string, options: Pick<EntryReadOptions, 'known' | 'listOf'> = {}): PageReading {
  const lines = String(words ?? '').split(/\r?\n/)
  const aspects = new Map<string, string[]>()
  const seen = new Map<string, Set<string>>()
  let named: string | undefined
  lines.forEach((line, at) => {
    const part = PART.exec(line)?.[1]
    if (part === undefined) {
      const said = line.trim().replace(/\s+/g, ' ')
      if (at === 0 && said) named = said
      return
    }
    const word = moleculeKey(part.trim())
    if (!options.known || !isJournalWord(word) || !options.known(word)) return
    if (!aspects.has(word)) {
      if (aspects.size >= JOURNAL_LIMITS.aspects) return
      aspects.set(word, [])
      seen.set(word, new Set())
    }
    const answers = aspects.get(word)!
    const folds = seen.get(word)!
    const list = options.listOf?.(word) ?? null
    // A comma, as writeAspect joins a second answer to the first.
    for (const piece of line.replace(PART, '').split(',')) {
      const value = storedValue(list, piece)
      if (!isJournalValue(value)) continue
      const fold = foldValue(value)
      if (!fold || folds.has(fold) || answers.length >= JOURNAL_LIMITS.values) continue
      folds.add(fold)
      answers.push(value)
    }
  })
  const out: Record<string, readonly string[]> = {}
  for (const [word, answers] of aspects) if (answers.length) out[word] = Object.freeze([...answers])
  return Object.freeze({ ...(named !== undefined ? { named } : {}), aspects: Object.freeze(out) })
}

/** Text as a sheet's words are kept: line feeds only, no trailing whitespace. Blank is no words. */
export const keptText = (text: string): string => String(text ?? '').replace(/\r\n?/g, '\n').replace(/\s+$/, '')

// ── the store ───────────────────────────────────────────────────────────────

export class JournalStore {
  readonly #hive: () => EntryHive | undefined
  readonly #salt: () => string
  #keeping: Promise<unknown> = Promise.resolve()

  /** `hive` is asked at each read and keep, so services that arrive late are found. */
  constructor(hive: EntryHive | (() => EntryHive | undefined), options: JournalStoreOptions = {}) {
    this.#hive = typeof hive === 'function' ? hive : () => hive
    this.#salt = options.salt ?? newJournalSalt
  }

  /** The slot an entry document is named in. */
  get slot(): string { return JOURNAL_SLOT }

  /**
   * The entry at a tile: the new place, else the old page, else the old
   * first note, else none. A slot that names a document this hive cannot
   * read answers `unread` with its refusal: the old page does not stand in
   * for an entry that exists. A read that fails answers `unread` too, never
   * `none`. A keep still on its way lands first. Never throws.
   */
  async read(at: readonly string[], options: EntryReadOptions = {}): Promise<EntryRead> {
    await this.#keeping
    return this.#readAt(at, options)
  }

  /**
   * Keep a change to the entry at a tile, forward only: the words and the
   * document as resources, then one commit naming only the `journal` slot.
   * Runs after every keep asked before it. Never throws.
   */
  keep(at: readonly string[], change: EntryChange): Promise<EntryKept> {
    const segments = [...at]
    const next = this.#keeping.then(() => this.#keepNow(segments, change))
    this.#keeping = next.catch(() => undefined)
    return next
  }

  /**
   * The cover the entry at a tile carries: the picture its writer took of
   * the document the tile holds now, by signature, when this hive holds it.
   * Null otherwise (`coverOfLayer`). A keep still on its way lands first.
   * Never throws.
   */
  async cover(at: readonly string[]): Promise<JournalCover | null> {
    await this.#keeping
    const hive = this.#hive()
    if (!hive) return null
    try {
      return await coverOfLayer(await layerAt(hive, at), sig => hive.store.getResource(sig))
    } catch {
      return null
    }
  }

  /**
   * Name a picture as the cover of the entry at a tile: the record as a
   * resource, then one commit naming only the `journal-cover` slot. The
   * picture is of ONE document (`cover.journal`), and is named only while the
   * tile holds that document and this hive holds the picture. Runs in turn
   * with the keeps asked before it. Never throws.
   */
  keepCover(at: readonly string[], cover: JournalCoverDocument): Promise<EntryCoverKept> {
    const segments = [...at]
    const next = this.#keeping.then(() => this.#keepCoverNow(segments, cover))
    this.#keeping = next.catch(() => undefined)
    return next
  }

  /**
   * The participant's old `journal:entries` records, read only when they ask
   * to see them (D-35). Never brought into the journal, never written.
   * `fallbackIndex` is what the retired `hc:journal-index` key held, if the
   * caller read it. Empty when the store cannot open a pool.
   */
  async legacy(fallbackIndex?: unknown): Promise<LegacyEntriesRead> {
    const store = this.#hive()?.store
    if (!store?.openPool || !store.getPoolDoc) return Object.freeze({ entries: Object.freeze([]), unread: Object.freeze([]) })
    const { openPool, getPoolDoc } = store
    return readLegacyEntries({
      openPool: meaning => openPool.call(store, meaning),
      getPoolDoc: (pool, subKey) => getPoolDoc.call(store, pool, subKey),
      getResource: sig => store.getResource(sig),
    }, { fallbackIndex })
  }

  /** What has been asked to be kept has landed. */
  settled(): Promise<void> {
    return this.#keeping.then(() => undefined)
  }

  // ── inside ──────────────────────────────────────────────────────────────

  /** The read itself, without waiting on the keeps. A failure answers `unread`, never `none`. */
  async #readAt(at: readonly string[], options: EntryReadOptions = {}): Promise<EntryRead> {
    const hive = this.#hive()
    if (!hive) return { from: 'none' }
    const failed: EntryUnread = { from: 'unread', refusal: journalRefusal('unread') }
    let layer: Record<string, unknown> | null
    try {
      layer = await layerAt(hive, at)
    } catch {
      return failed
    }
    const sig = lastSig(layer?.[JOURNAL_SLOT])
    if (sig !== undefined) {
      try {
        return await this.#readJournal(hive, layer?.[JOURNAL_SLOT], false)
      } catch {
        return { ...failed, sig }
      }
    }
    try {
      const pages = options.pages ?? [at]
      for (const place of pages) {
        const page = samePlace(place, at) ? layer : await layerAt(hive, place)
        if (!page || !Object.hasOwn(page, LEGACY_PAGE_SLOT)) continue
        const pageSig = lastSig(page[LEGACY_PAGE_SLOT])
        if (pageSig === undefined) continue
        return await this.#readPage(hive, place, pageSig, options)
      }
      const noteAt = options.note ?? pages[0]
      if (noteAt) {
        const note = await this.#readNote(hive, noteAt, options)
        if (note) return note
      }
    } catch {
      return failed
    }
    return { from: 'none' }
  }

  /**
   * The entry the head names, for a keep to compare against: null when the
   * tile has no journal slot. Strict: a failure to read is thrown, never
   * taken for "no entry here".
   */
  async #head(hive: EntryHive, at: readonly string[]): Promise<EntryFromJournal | EntryUnread | null> {
    const slot = (await layerAt(hive, at))?.[JOURNAL_SLOT]
    return lastSig(slot) === undefined ? null : this.#readJournal(hive, slot, true)
  }

  /**
   * The entry a `journal` slot names, read by the bytes its last reference
   * reaches (through the history's envelope): the document is those bytes,
   * under the signature they hash to. An entry that cannot be read answers
   * `unread` with what the slot holds. `strict`: a store that fails to answer
   * throws; otherwise it is taken as bytes not held.
   */
  async #readJournal(hive: EntryHive, slot: unknown, strict: boolean): Promise<EntryFromJournal | EntryUnread> {
    const get = (resource: string): Promise<Blob | null | undefined> =>
      strict ? hive.store.getResource(resource) : hive.store.getResource(resource).catch(() => null)
    const named = lastSig(slot)!
    if (!isSignature(named)) return { from: 'unread', sig: named, refusal: journalRefusal('notSignature', { field: JOURNAL_SLOT }) }
    const reached = await slotReach(get, slot)
    if (!reached?.bytes || !reached.sig) return { from: 'unread', sig: named, refusal: journalRefusal('unread') }
    const parsed = await parseJournalDocument(reached.bytes, reached.sig)
    if (!parsed.ok) return { from: 'unread', sig: named, refusal: parsed.refusal }
    const sig = parsed.sig
    const words = parsed.journal.words
    if (words === undefined) return { from: 'journal', sig, journal: parsed.journal, text: '', wordsHeld: true }
    const held = await get(words)
    if (!held) return { from: 'journal', sig, journal: parsed.journal, text: '', wordsHeld: false }
    const bytes = await bytesOf(held)
    // Words that do not hash to the signature named are not the entry's words.
    if (await SignatureService.sign(exact(bytes)) !== words) return { from: 'journal', sig, journal: parsed.journal, text: '', wordsHeld: false }
    return { from: 'journal', sig, journal: parsed.journal, text: utf8.decode(bytes), wordsHeld: true }
  }

  async #readPage(hive: EntryHive, at: readonly string[], pageSig: string, options: EntryReadOptions): Promise<EntryFromPage> {
    const blob = await hive.store.getResource(pageSig).catch(() => null)
    const text = blob ? keptText(utf8.decode(await bytesOf(blob))) : ''
    return Object.freeze({ from: 'page', at: Object.freeze([...at]), pageSig, text, held: !!blob, ...readPage(text, options) })
  }

  /** A tile's first note, when the hive can read notes and the tile has one. */
  async #readNote(hive: EntryHive, at: readonly string[], options: EntryReadOptions): Promise<EntryFromNote | null> {
    if (!hive.notes) return null
    const first = (await hive.notes.getNotesAtSegments([...at]))?.[0]
    if (typeof first?.text !== 'string') return null
    const text = keptText(first.text)
    return Object.freeze({ from: 'note', at: Object.freeze([...at]), text, ...readPage(text, options) })
  }

  async #keepCoverNow(at: string[], given: JournalCoverDocument): Promise<EntryCoverKept> {
    const hive = this.#hive()
    const label = at.at(-1)
    if (!label) return { ok: false, unkept: 'root' }
    if (!hive) return { ok: false, unkept: 'hive' }
    try {
      // Checked before anything is read or written: a refused record leaves nothing behind.
      const made = await makeJournalCover({ journal: given?.journal, picture: given?.picture })
      if (!made.ok) return { ok: false, refusal: made.refusal }
      const read = (sig: string): Promise<Blob | null | undefined> => hive.store.getResource(sig)

      let layer: Record<string, unknown> | null
      try {
        layer = await layerAt(hive, at)
      } catch (error) {
        return { ok: false, unkept: 'head', error }
      }
      // The picture is of one document: the tile must hold it still, read by
      // the bytes its slot reaches (the history names its envelope there).
      if (!(await slotNames(hive.store, layer?.[JOURNAL_SLOT], made.cover.journal))) return { ok: false, unkept: 'stale' }
      if (!(await read(made.cover.picture).catch(() => null))) return { ok: false, unkept: 'picture' }
      // Already its cover: the same picture of the same document is one record.
      if ((await coverOfLayer(layer, read, made.cover.journal))?.sig === made.sig) {
        return { ok: true, changed: false, sig: made.sig, cover: made.cover }
      }

      const put = await hive.store.putResource(new Blob([exact(made.bytes)], { type: 'application/json' }))
      if (put !== made.sig) return { ok: false, unkept: 'document' }
      // Only the cover's slot is named, so the entry and everything else on
      // the tile stay as they are.
      await hive.committer.update(at, { name: label, [JOURNAL_COVER_SLOT]: [made.sig] }, new Set())
      let landed: boolean
      try {
        landed = await slotNames(hive.store, (await layerAt(hive, at))?.[JOURNAL_COVER_SLOT], made.sig)
      } catch (error) {
        return { ok: false, unkept: 'unlanded', error }
      }
      if (!landed) return { ok: false, unkept: 'unlanded' }
      return { ok: true, changed: true, sig: made.sig, cover: made.cover }
    } catch (error) {
      return { ok: false, unkept: 'commit', error }
    }
  }

  async #keepNow(at: string[], change: EntryChange): Promise<EntryKept> {
    const hive = this.#hive()
    const label = at.at(-1)
    if (!label) return { ok: false, unkept: 'root' }
    if (!hive) return { ok: false, unkept: 'hive' }
    try {
      const fields: Record<string, unknown> = { ...change.fields }
      delete fields['salt']
      delete fields['sig']
      let words: { sig: string; bytes: Uint8Array } | undefined
      if (change.text !== undefined) {
        delete fields['words']
        const text = keptText(change.text)
        if (text.trim()) {
          const made = await journalWords(text)
          if (!made.ok) return { ok: false, refusal: made.refusal }
          words = made
          fields['words'] = made.sig
        }
      }

      // Checked before anything is written: a refused entry leaves no resource behind.
      const draft = await makeJournalDocument({ ...(fields as unknown as JournalDocument), salt: this.#salt() })
      if (!draft.ok) return { ok: false, refusal: draft.refusal }

      // What is there now, read strictly: a head that could not be read is
      // never taken for no entry, so nothing is written over it.
      let now: EntryFromJournal | EntryUnread | null
      try {
        now = await this.#head(hive, at)
      } catch (error) {
        return { ok: false, unkept: 'head', error }
      }
      if (now?.from === 'journal' && sameJournalContent(now.journal, draft.journal)) {
        return { ok: true, changed: false, sig: now.sig, journal: now.journal }
      }
      if (now?.from === 'unread' && change.over !== now.sig) return { ok: false, unkept: 'unread' }
      // Words the sheet never showed (their bytes not held here yet) are not
      // replaced by what the sheet hands back, unless the writer says so.
      if (now?.from === 'journal' && !now.wordsHeld && change.text !== undefined && change.over !== now.sig) {
        return { ok: false, unkept: 'unread' }
      }

      if (words) {
        const put = await hive.store.putResource(new Blob([exact(words.bytes)], { type: 'text/plain' }))
        if (put !== words.sig) return { ok: false, unkept: 'words' }
      }
      const put = await hive.store.putResource(new Blob([exact(draft.bytes)], { type: 'application/json' }))
      if (put !== draft.sig) return { ok: false, unkept: 'document' }
      // Only the journal slot is named, so nothing else on the tile is
      // touched; its value is a signature, never a name to resolve.
      await hive.committer.update(at, { name: label, [JOURNAL_SLOT]: [draft.sig] }, new Set())
      // The committer resolves even when it wrote nothing (the history
      // rewound, a preview showing, no history): only a head that names
      // the new document is a keep, read by the bytes its slot reaches (the
      // history names its envelope there, never the document itself).
      let landed: boolean
      try {
        landed = await slotNames(hive.store, (await layerAt(hive, at))?.[JOURNAL_SLOT], draft.sig)
      } catch (error) {
        return { ok: false, unkept: 'unlanded', error }
      }
      if (!landed) return { ok: false, unkept: 'unlanded' }
      return { ok: true, changed: true, sig: draft.sig, journal: draft.journal }
    } catch (error) {
      return { ok: false, unkept: 'commit', error }
    }
  }
}
