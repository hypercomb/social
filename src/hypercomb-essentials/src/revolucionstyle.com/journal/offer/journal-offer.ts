// revolucionstyle.com/journal/offer/journal-offer.ts
//
// A LIT JOURNAL ENTRY IS A ROW SOMEONE OFFERS (W1-08; CT4; T9 in
// documentation/pools-as-relational-database.md).
//
// The convention recipe already uses (recipe/recipe-entries.ts
// `recipeEntryContribution`): Publish asks every pool contribution for the
// members the lit tiles carry, and leaves each pool on the participant's own
// root domain (pools/pool-contributions.ts `publishLitPools`). This file is
// the journal's contribution: the table `journal:entry`, one row per lit
// entry tile, each row `{ "journal:entry": 1, name, journal, cover? }`
// (journal/entry/journal-row.ts).
//
// WHICH TILES. A lit route whose layer names a document in the `journal`
// slot is an entry. Every other lit tile (the journal itself, a trait child,
// anything else) holds no journal row and is left out. Lighting is the
// participant's own act, and nothing is sent until they publish (D-19).
//
// THE ROW A TILE OFFERS.
//   · A tile brought home from a phone (journal/keep/) carries the maker's
//     row signature in the `journal-entry` slot (JOURNAL_ENTRY_SLOT). While
//     the tile's entry is still the one that row names, the tile offers the
//     maker's own row, under the maker's signature: a re-offer is the same
//     row, so a wall joins it once (B4, as recipe's kept tiles do).
//   · Otherwise the row is made here: the tile's title in the writer's
//     language (its name when it has none), the entry by signature, and the
//     entry's first picture as the cover when this device holds it.
//
// SLOTS NAME THROUGH ENVELOPES. A layer never holds an artifact directly: at
// the write boundary the history promotes each slot's signature to a meta
// envelope (core life-primitive.ts `healLegacyLayer`), and the store's
// resolved read follows that one hop. So what a slot names is read BY ITS
// BYTES: the document's signature is the hash of the bytes read, never the
// slot's reference (recipe/recipe-store.ts says the same).
//
// WHAT IS OFFERED IS WHAT IS HERE. A row's closure (the entry, its cigar
// record, its words, its pictures, a kept setting) is offered only for what
// this device holds; a host is never asked for bytes this hive is about to
// send.
//
// A TILE THAT COULD NOT BE READ IS NOT A TILE WITH NOTHING TO OFFER. When a
// lit tile's layer is known but not readable yet, `membersOf` throws, and
// Publish leaves the pool as it is published rather than withdraw a row on
// the word of a failed read.
//
// It registers nothing: journal-offer.drone.ts hands the contribution in.

import { isSignature } from '@hypercomb/core'
import type { PoolContribution } from '../../../pools/pool-contributions.js'
import { mapBounded } from '../../../sharing/bounded-fetch.js'
import { JOURNAL_LIMITS, JOURNAL_SLOT, journalSignatures, parseJournalDocument, type Journal } from '../entry/journal-document.js'
import {
  JOURNAL_ENTRY_MEANING,
  JOURNAL_ENTRY_SLOT,
  JOURNAL_ROW_LIMITS,
  isJournalRowName,
  makeJournalRow,
  parseJournalRow,
  type JournalRow,
} from '../entry/journal-row.js'
import { coverOfLayer } from '../entry/journal-store.js'
import { offerWord } from './journal-form.js'

/** Lit tiles read at once when the contribution is asked for its members. */
const ROUTES_AT_ONCE = 8
/** Pieces of one entry looked for at once. */
const PIECES_AT_ONCE = 4

const HISTORY_KEY = '@diamondcoreprocessor.com/HistoryService'
const STORE_KEY = '@hypercomb.social/Store'
const DECORATIONS_KEY = '@diamondcoreprocessor.com/DecorationService'

/** The store as far as an offer reads and keeps. Every read is this device's own: a host is never asked. */
export interface OfferStore {
  /** Bytes held here, read through a meta envelope when the signature names one. */
  getResourceResolvedLocal?(sig: string): Promise<Blob | null>
  /** Bytes held here, exactly as named. */
  getResourceLocal?(sig: string): Promise<Blob | null>
  getResource?(sig: string): Promise<Blob | null>
  putResource?(blob: Blob): Promise<string>
}

export interface OfferHistory {
  sign(lineage: { explorerSegments: () => readonly string[] }): Promise<string>
  /** `stats.cold` beside a null: the head is known but could not be read just now. */
  currentLayerAt(locationSig: string, stats?: { cold?: boolean }): Promise<Record<string, unknown> | null | undefined>
}

/** What the offer does its work with. Every part optional: the hive's own stands in for any left out. */
export interface JournalOfferDeps {
  readonly history?: OfferHistory
  readonly store?: OfferStore
  /** The tile's title in the writer's language, '' for none (DecorationService.titleOf). */
  readonly title?: (route: readonly string[]) => Promise<string>
}

/** The row a lit tile offers, or why none. `unread`: the tile itself could not be read, which is never "nothing to offer". */
export type JournalRowOfTile =
  | {
    readonly ok: true
    readonly sig: string
    readonly bytes: Uint8Array
    readonly row: JournalRow
    /** The entry document, then what it names that this device holds. */
    readonly closure: readonly string[]
    /** The maker's own row, kept beside a brought entry. */
    readonly maker: boolean
  }
  | { readonly ok: false; readonly unread?: true }

// ── the hive's own ──────────────────────────────────────────────────────────

const live = <T>(key: string): T | undefined => {
  try { return (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined } catch { return undefined }
}

const liveTitle = async (route: readonly string[]): Promise<string> => {
  const decorations = live<{ titleOf?(segments: readonly string[], locale?: string): Promise<string> }>(DECORATIONS_KEY)
  return String(await decorations?.titleOf?.(route) ?? '')
}

const historyOf = (deps: JournalOfferDeps): OfferHistory | undefined => deps.history ?? live<OfferHistory>(HISTORY_KEY)
const storeOf = (deps: JournalOfferDeps): OfferStore | undefined => deps.store ?? live<OfferStore>(STORE_KEY)

// ── small things ────────────────────────────────────────────────────────────

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

/** The route as given, or null when it names no tile. Never mended. */
const routeOf = (segments: unknown): string[] | null =>
  Array.isArray(segments) && segments.length > 0 && segments.every(part => typeof part === 'string' && part.trim() !== '')
    ? [...segments as string[]]
    : null

/** What a slot names last: a list's last signature, or a scalar signature. */
const lastSig = (held: unknown): string | undefined => {
  const value = Array.isArray(held) ? held[held.length - 1] : held
  return isSignature(value) ? value : undefined
}

/** What this device holds under a signature, through a meta envelope where the store can follow one. Never a host. */
const localBlob = async (deps: JournalOfferDeps, sig: string): Promise<Blob | null> => {
  const store = storeOf(deps)
  try {
    if (store?.getResourceResolvedLocal) return await store.getResourceResolvedLocal(sig) ?? null
    return await (store?.getResourceLocal ? store.getResourceLocal(sig) : store?.getResource?.(sig)) ?? null
  } catch { return null }
}

/** The bytes held under a signature, never read whole when larger than `limit`. */
const localBytes = async (deps: JournalOfferDeps, sig: string, limit: number): Promise<Uint8Array | null> => {
  const blob = await localBlob(deps, sig)
  if (!blob || blob.size > limit) return null
  try { return new Uint8Array(await blob.arrayBuffer()) } catch { return null }
}

/** The current layer at a route. Null where there is none; throws where it could not be read. */
async function layerAt(route: readonly string[], deps: JournalOfferDeps): Promise<Record<string, unknown> | null> {
  const history = historyOf(deps)
  if (!history) throw new Error('no history')
  const stats: { cold?: boolean } = {}
  const layer = await history.currentLayerAt(await history.sign({ explorerSegments: () => route }), stats)
  if (!layer && stats.cold) throw new Error('cold')
  return layer ?? null
}

/** What a tile is called in a row: its title, else its layer's name, else the last name of its route. */
const rowNameOf = async (route: readonly string[], layer: Record<string, unknown>, deps: JournalOfferDeps): Promise<string> => {
  let title = ''
  try { title = String(await (deps.title ?? liveTitle)(route) ?? '').trim() } catch { title = '' }
  if (isJournalRowName(title)) return title
  const named = layer['name']
  if (isJournalRowName(named)) return named
  return route[route.length - 1] ?? ''
}

// ── the row a tile offers ───────────────────────────────────────────────────

/**
 * The row the tile at `route` offers in `journal:entry`, worked out and
 * written nowhere. A tile that holds no entry, or one whose entry this device
 * cannot read by its bytes, offers none. One whose layer could not be read
 * answers `unread`. Never throws.
 */
export async function journalRowOfTile(route: readonly string[], deps: JournalOfferDeps = {}): Promise<JournalRowOfTile> {
  const at = routeOf(route)
  if (!at) return { ok: false }
  let layer: Record<string, unknown> | null
  try { layer = await layerAt(at, deps) } catch { return { ok: false, unread: true } }
  try {
    const named = lastSig(layer?.[JOURNAL_SLOT])
    if (!layer || !named) return { ok: false }
    // Read by what the bytes are: the slot may name the document through an envelope.
    const bytes = await localBytes(deps, named, JOURNAL_LIMITS.documentBytes)
    const read = bytes ? await parseJournalDocument(bytes) : null
    if (!read?.ok) return { ok: false }
    const journal: Journal = read.journal
    const pieces = journalSignatures(journal)
    const held = (await mapBounded(pieces, PIECES_AT_ONCE, async sig => (await localBlob(deps, sig)) ? sig : ''))
      .filter((sig): sig is string => !!sig)
    const closure = Object.freeze([read.sig, ...held])

    // A brought entry still as it came offers its maker's row.
    const makerAt = lastSig(layer[JOURNAL_ENTRY_SLOT])
    if (makerAt) {
      const makerBytes = await localBytes(deps, makerAt, JOURNAL_ROW_LIMITS.bytes)
      const maker = makerBytes ? await parseJournalRow(makerBytes) : null
      if (maker?.ok && maker.row.journal === read.sig) {
        return { ok: true, sig: maker.sig, bytes: makerBytes!, row: maker.row, closure, maker: true }
      }
    }

    // An entry with no photo held here carries the cover its tile names
    // (W3-R08): the picture of what the entry says now, through its record.
    // A host carries the picture and the record that names it.
    const photo = journal.photos?.find(one => held.includes(one))
    const still = photo ? null : await coverOfLayer(layer, sig => localBlob(deps, sig), read.sig)
    const cover = photo ?? still?.picture
    const carried = still ? Object.freeze([...closure, still.sig, still.picture]) : closure
    const made = await makeJournalRow({ name: await rowNameOf(at, layer, deps), journal: read.sig, ...(cover ? { cover } : {}) })
    return made.ok ? { ok: true, sig: made.sig, bytes: made.bytes, row: made.row, closure: carried, maker: false } : { ok: false }
  } catch { return { ok: false } }
}

/** A row's bytes as a resource: true only when the store answers the row's own signature (S3). */
const holdRow = async (deps: JournalOfferDeps, sig: string, bytes: Uint8Array): Promise<boolean> => {
  const store = storeOf(deps)
  if (!store?.putResource) return false
  return await store.putResource(new Blob([exact(bytes)], { type: 'application/json' })).catch(() => '') === sig
}

// ── the contribution ────────────────────────────────────────────────────────

/** The count's words, read when the bar draws them, so they are in the language spoken then. */
const COUNT_LABEL: PoolContribution['label'] = Object.freeze({
  key: 'journal.offer.count',
  get one(): string { return offerWord('journal.offer.count.one') },
  get other(): string { return offerWord('journal.offer.count.other') },
})

/**
 * What lit journal entries leave in `journal:entry` when the participant
 * publishes: one row per lit entry tile. Asking for the members only works
 * them out, so a preview writes nothing; the rows become resources when their
 * closure is asked for, which is when a publish is about to send them. When a
 * lit tile could not be read the members are not answered (it throws).
 */
export function journalEntryContribution(deps: JournalOfferDeps = {}): PoolContribution {
  let worked = new Map<string, { bytes: Uint8Array; closure: readonly string[] }>()
  return {
    meaning: JOURNAL_ENTRY_MEANING,
    label: COUNT_LABEL,
    membersOf: async routes => {
      const made = await mapBounded(routes, ROUTES_AT_ONCE, route => journalRowOfTile(route, deps))
      // A tile that holds no entry is left out. One that could not be read is not: its row may be in the pool now.
      if (made.some(row => !row || (!row.ok && row.unread))) throw new Error('a lit tile could not be read')
      const next = new Map<string, { bytes: Uint8Array; closure: readonly string[] }>()
      for (const row of made) if (row?.ok && !next.has(row.sig)) next.set(row.sig, { bytes: row.bytes, closure: row.closure })
      worked = next
      return [...next.keys()]
    },
    closureOf: async members => {
      const closure = new Set<string>()
      for (const sig of members) {
        const row = worked.get(sig)
        if (!row || !(await holdRow(deps, sig, row.bytes))) continue
        for (const piece of row.closure) closure.add(piece)
      }
      return [...closure]
    },
  }
}

