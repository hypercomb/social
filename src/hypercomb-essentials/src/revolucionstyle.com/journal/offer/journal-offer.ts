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
// AN ENTRY A NEWER VERSION WROTE KEEPS THE ROW IT HAS (D-55). An entry this
// build refuses because it declares a later format, or holds a field this
// build does not know, is not an entry with nothing to offer either: taken
// for one, a publish from this build would withdraw it from the wall. And it
// must not stop every other entry from being published or taken back. So the
// row the participant's home host already lists for that document (the one
// whose `journal` is the document's signature) is offered again exactly as
// it is: the entry stays where it is and everything else goes on.
//   · CHANGED SINCE IT WAS PUBLISHED. The newer version may have changed the
//     entry and not published it again: the row on the host then names the
//     entry as it was. So where no row names the document as it is now, the
//     tile's own earlier documents are looked for among the rows, the newest
//     first (the history keeps every layer the tile has had), and that row
//     is the one carried over. The site goes on showing what the person
//     published, until they publish again from the version that can read it.
//   · Where the host lists none of them, it was never published and offers
//     nothing. Only where the host's list, or the tile's own history, could
//     not be read does the tile answer `unread`, and the pool is left as it
//     is.
//   · BYTES THAT ARE NO ENTRY ARE NOT A NEWER ONE. Something in an entry's
//     slot that does not declare itself an entry at all is refused with the
//     same word as a later format. It offers nothing, as it always did: it
//     must never hold the whole pool back while a host does not answer.
//
// VIDEOS AND VOICE NOTES (journal/clips/). An entry names each by its
// record. The record, and a video's still, go with the entry as a picture
// does: they are in the row's closure. The media is megabytes: it is sent
// after everything the list needs, one file at a time (`extrasOf`, pools/
// offered-pool.ts), and one that does not go stops nothing. Sharing with a
// room carries the closure only: the record and the still, never the media.
//
// A PICTURE AT A MOMENT GOES WHERE PICTURES GO (D-63). A clip whose record
// says it is a picture has its media in the row's closure, beside its record
// and its small copy, exactly as an entry's photo is: a room share carries
// it, and it is never among the media sent after the row, so nothing ever
// counts it as left behind. That holds only where this device holds it whole
// and it is no larger than a publish carries; otherwise it is a clip like any
// other, and is said to stay.
//
// WHAT CANNOT GO IS SAID (`staysOf`). Media this device does not hold whole
// (an entry opened on another device: media is never backed up before a
// publish) or that is larger than a publish carries (an entry brought from a
// visitor's device) is never read and never sent. It is named all the same:
// the host is asked whether it holds it, and where it does not, the publish
// says so in words of its own. Nothing is left behind in silence.
//
// WORKING OUT A ROW SENDS NOTHING OF A CLIP. A row is worked out whenever the
// stamp's card is turned up, published or not, and the store's own read hands
// what it reads to the participant's backup. So a clip's record, its still
// and its media are looked for where the store keeps them, and that is told
// to nobody (journal/clips/clip-store.ts `heldQuietly`): the media is never
// read at all, only measured. They leave when a publish sends them.
//
// It registers nothing: journal-offer.drone.ts hands the contribution in.

import { SignatureService, isSignature } from '@hypercomb/core'
import type { PoolContribution } from '../../../pools/pool-contributions.js'
import { mapBounded } from '../../../sharing/bounded-fetch.js'
import { CLIP_RECORD_LIMITS, isPictureClip, parseClipRecord } from '../clips/clip-record.js'
import { heldQuietly, heldQuietlySize, type QuietStore } from '../clips/clip-store.js'
import { clipsLeftSaid, clipsStayedSaid } from '../clips/clip-words.js'
import CLIP_LIMITS from '../clips/clips.json'
import { JOURNAL_LIMITS, JOURNAL_SLOT, journalClips, journalSignatures, journalWrittenLater, parseJournalDocument, type Journal } from '../entry/journal-document.js'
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
const HOST_SYNC_KEY = '@diamondcoreprocessor.com/HostSyncService'
/** As many of a tile's earlier documents as are looked for among the host's rows, and as many of its layers as are opened to find them. */
const EARLIER_MAX = 64
const EARLIER_LAYERS_MAX = 256
/** The largest media a publish sends (journal/clips/clips.json), never more than a record can say. */
const MEDIA_MAX_BYTES = Math.min(CLIP_LIMITS.published.bytes, CLIP_RECORD_LIMITS.bytes)
/** No page of a pool's list is larger (pools/offered-pool.ts). */
const PAGE_MAX_BYTES = 64 * 1024

/** The store as far as an offer reads and keeps. Every read is this device's own: a host is never asked. */
export interface OfferStore {
  /** Bytes held here, read through a meta envelope when the signature names one. */
  getResourceResolvedLocal?(sig: string): Promise<Blob | null>
  /** Bytes held here, exactly as named. */
  getResourceLocal?(sig: string): Promise<Blob | null>
  getResource?(sig: string): Promise<Blob | null>
  putResource?(blob: Blob): Promise<string>
  /** Where the store keeps what it holds: a clip's parts are looked for there, which tells nobody. */
  readonly hypercombRoot?: QuietStore['hypercombRoot']
}

export interface OfferHistory {
  sign(lineage: { explorerSegments: () => readonly string[] }): Promise<string>
  /** `stats.cold` beside a null: the head is known but could not be read just now. */
  currentLayerAt(locationSig: string, stats?: { cold?: boolean }): Promise<Record<string, unknown> | null | undefined>
  /** Every layer the tile has had, by signature, the oldest first. Asked only for an entry a newer version of the journal wrote and then changed. */
  listLayers?(locationSig: string): Promise<readonly { readonly layerSig: string }[]>
  /** A layer by its signature; null where this device does not hold it. */
  getLayerBySig?(layerSig: string): Promise<Record<string, unknown> | null>
}

/** A row the participant's home host lists in `journal:entry` now, under their own key. */
export interface ListedJournalRow {
  readonly sig: string
  readonly bytes: Uint8Array
  readonly row: JournalRow
}

/** A clip an entry names whose media goes after the row (a video, a voice note, a picture that cannot go with it): its record, the media the record names, and how long that is in bytes. */
export interface JournalRowClip {
  readonly clip: string
  readonly media: string
  readonly bytes: number
}

/** What the offer does its work with. Every part optional: the hive's own stands in for any left out. */
export interface JournalOfferDeps {
  readonly history?: OfferHistory
  readonly store?: OfferStore
  /** The tile's title in the writer's language, '' for none (DecorationService.titleOf). */
  readonly title?: (route: readonly string[]) => Promise<string>
  /**
   * The rows the participant's home host lists in `journal:entry` now. Null
   * where that list could not be read (no home host, no key, a host that does
   * not answer), which is never "it lists none". Asked only when a lit entry
   * was written by a newer version of the journal.
   */
  readonly listed?: () => Promise<readonly ListedJournalRow[] | null>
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
    /**
     * The videos and voice notes the entry names whose records this device
     * holds. Their records are in `closure`; their media is not, and goes
     * after the row (`extrasOf`). A picture is not among them where its media
     * is in `closure`; it is where its media cannot go from here. Absent
     * when it names none.
     */
    readonly clips?: readonly JournalRowClip[]
    /** The row the home host already lists, offered again as it is: a newer version of the journal wrote the entry, and this build cannot read it. */
    readonly carried?: true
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

/** How many bytes of one of a clip's parts this device holds, told to nobody; null where it holds none. */
const clipPartSize = (deps: JournalOfferDeps, sig: string): Promise<number | null> => heldQuietlySize(storeOf(deps), sig)

/** One of a clip's parts as this device holds it, told to nobody, never read whole when larger than `limit`. */
const clipPartBytes = async (deps: JournalOfferDeps, sig: string, limit: number): Promise<Uint8Array | null> => {
  const size = await clipPartSize(deps, sig)
  if (size === null || size > limit) return null
  const blob = await heldQuietly(storeOf(deps), sig)
  try { return blob ? new Uint8Array(await blob.arrayBuffer()) : null } catch { return null }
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

// ── what the home host lists ────────────────────────────────────────────────

/**
 * The rows the participant's home host lists in `journal:entry` under their
 * own key now: the index read from the host, the list page by page, each row
 * from this device where it is held and from the host where it is not, kept
 * only when its bytes hash to its name. Null where any of it could not be
 * read. Never throws.
 */
async function liveListed(deps: JournalOfferDeps): Promise<readonly ListedJournalRow[] | null> {
  try {
    const sync = live<{ publicHostDomain?(): string; ownHostDomain?(): string }>(HOST_SYNC_KEY)
    const named = sync?.publicHostDomain?.() || sync?.ownHostDomain?.() || ''
    if (!named) return null
    const [{ isPublishNode, zoneDoor }, { publisherKeyHex }, { fetchHiveIndex }, { OFFERED_PAGES_MAX, offeredPageOf, offeredRootKey }, { readEntryAtomAnswer }] = await Promise.all([
      import('../../../sharing/zone-door.js'),
      import('../../../sharing/key-list.client.js'),
      import('../../../sharing/hive-pointer.js'),
      import('../../../pools/offered-pool.js'),
      import('../../../pools/open-entries.js'),
    ])
    const host = zoneDoor(named)
    if (!host || !isPublishNode(host)) return null
    const key = await publisherKeyHex({ known: true })
    if (!key) return null
    const index = await fetchHiveIndex(host, key, undefined, { fresh: true })
    // No index there: the host lists nothing of this participant's.
    if (!index.ok) return index.reason === 'http' && index.status === 404 ? [] : null
    const members: string[] = []
    let page = String(index.manifest.roots?.[offeredRootKey(JOURNAL_ENTRY_MEANING)] ?? '').trim().toLowerCase()
    for (let depth = 0; page; depth++) {
      if (depth >= OFFERED_PAGES_MAX) return null
      const { bytes } = await readEntryAtomAnswer(host, page, PAGE_MAX_BYTES)
      const read = bytes ? offeredPageOf(bytes, JOURNAL_ENTRY_MEANING) : null
      if (!read) return null
      members.push(...read.members)
      page = read.older ?? ''
    }
    let unread = false
    const rows = await mapBounded([...new Set(members)], PIECES_AT_ONCE, async (sig): Promise<ListedJournalRow | null> => {
      let bytes = await localBytes(deps, sig, JOURNAL_ROW_LIMITS.bytes)
      let row = bytes ? await parseJournalRow(bytes, sig) : null
      if (!row?.ok) {
        const answer = await readEntryAtomAnswer(host, sig, JOURNAL_ROW_LIMITS.bytes)
        // A row neither here nor answered for may be the very one asked after.
        if (!answer.bytes) { if (!answer.reached) unread = true; return null }
        bytes = answer.bytes
        row = await parseJournalRow(bytes, sig)
      }
      return row.ok && bytes ? { sig: row.sig, bytes, row: row.row } : null
    })
    return unread ? null : rows.filter((row): row is ListedJournalRow => !!row)
  } catch { return null }
}

/**
 * The documents the tile at `route` named before the one it names now, the
 * newest first, each by the hash of its own bytes (a slot names through an
 * envelope). At most EARLIER_MAX, from its newest EARLIER_LAYERS_MAX layers.
 * Throws where the tile's history could not be listed; a history that cannot
 * list answers none, and a layer this device no longer holds is passed over
 * (one lost layer must not hold the whole pool back for good).
 */
async function earlierDocuments(route: readonly string[], now: string, deps: JournalOfferDeps): Promise<string[]> {
  const history = historyOf(deps)
  if (!history?.listLayers || !history.getLayerBySig) return []
  const layers = await history.listLayers(await history.sign({ explorerSegments: () => route }))
  const named: string[] = []
  const opened = new Set<string>()
  for (let at = layers.length - 1; at >= 0 && opened.size < EARLIER_LAYERS_MAX && named.length < EARLIER_MAX; at--) {
    const layerSig = layers[at]?.layerSig
    if (!isSignature(layerSig) || opened.has(layerSig)) continue
    opened.add(layerSig)
    let layer: Record<string, unknown> | null = null
    try { layer = await history.getLayerBySig(layerSig) } catch { layer = null }
    const slot = lastSig(layer?.[JOURNAL_SLOT])
    if (slot && !named.includes(slot)) named.push(slot)
  }
  const earlier: string[] = []
  for (const slot of named) {
    const bytes = await localBytes(deps, slot, JOURNAL_LIMITS.documentBytes)
    const sig = bytes ? await SignatureService.sign(exact(bytes)) : ''
    if (sig && sig !== now && !earlier.includes(sig)) earlier.push(sig)
  }
  return earlier
}

/**
 * The row for an entry this build cannot read because a newer version of the
 * journal wrote it: the one the home host already lists for that document as
 * it is now, else for the newest earlier document of the same tile (it was
 * changed after it was published), as the host lists it. None where the host
 * lists none of them; `unread` where its list, or the tile's history, could
 * not be read.
 */
async function carriedOver(route: readonly string[], document: Uint8Array, deps: JournalOfferDeps): Promise<JournalRowOfTile> {
  const journal = await SignatureService.sign(exact(document))
  let listed: readonly ListedJournalRow[] | null
  try { listed = await (deps.listed ? deps.listed() : liveListed(deps)) } catch { listed = null }
  if (!listed) return { ok: false, unread: true }
  let mine = listed.find(one => one.row.journal === journal)
  if (!mine && listed.length) {
    let earlier: string[]
    try { earlier = await earlierDocuments(route, journal, deps) } catch { return { ok: false, unread: true } }
    for (const before of earlier) if ((mine = listed.find(one => one.row.journal === before))) break
  }
  return mine
    ? { ok: true, sig: mine.sig, bytes: mine.bytes, row: mine.row, closure: Object.freeze([mine.row.journal]), maker: false, carried: true }
    : { ok: false }
}

/**
 * The clips among `held` records, each record read. `clips`: those whose
 * media goes after the row. `goesWith`: what goes WITH the row beside the
 * records, each once: a video's still, a picture's small copy, and a
 * picture's media where this device holds it whole and a publish carries it.
 * No media is read, only measured. Told to nobody.
 */
async function clipsOf(journal: Journal, held: readonly string[], deps: JournalOfferDeps): Promise<{ clips: JournalRowClip[]; goesWith: string[] }> {
  const clips: JournalRowClip[] = []
  const goesWith: string[] = []
  const carry = (sig: string): void => { if (!goesWith.includes(sig) && !held.includes(sig)) goesWith.push(sig) }
  for (const clip of journalClips(journal)) {
    if (!held.includes(clip)) continue
    const bytes = await clipPartBytes(deps, clip, CLIP_RECORD_LIMITS.recordBytes)
    const read = bytes ? await parseClipRecord(bytes, clip) : null
    if (!read?.ok) continue
    const { media, bytes: size, still } = read.record
    // A picture goes where pictures go: in the closure. One not held here whole, or too large, stays a clip and is said to stay.
    if (isPictureClip(read.record) && size <= MEDIA_MAX_BYTES && await clipPartSize(deps, media) === size) carry(media)
    else clips.push({ clip, media, bytes: size })
    if (still && await clipPartSize(deps, still) !== null) carry(still)
  }
  return { clips, goesWith }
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
    // Written by a newer version of the journal: the row the host already lists for it, as it is.
    // Bytes that declare no entry at all are refused with the same word and offer nothing, as they always did.
    if (bytes && read && !read.ok && journalWrittenLater(bytes, read.refusal.code)) return await carriedOver(at, bytes, deps)
    if (!read?.ok) return { ok: false }
    const journal: Journal = read.journal
    const pieces = journalSignatures(journal)
    // A clip's record is looked for where the store keeps it: the store's own read would hand it to the backup.
    const recorded = new Set(journalClips(journal))
    const here = async (sig: string): Promise<boolean> => recorded.has(sig) ? await clipPartSize(deps, sig) !== null : !!(await localBlob(deps, sig))
    const held = (await mapBounded(pieces, PIECES_AT_ONCE, async sig => (await here(sig)) ? sig : ''))
      .filter((sig): sig is string => !!sig)
    // A clip's record is among the pieces; a video's still goes with it, and a picture's small copy and media. Other media goes after the row.
    const { clips, goesWith } = journal.clips ? await clipsOf(journal, held, deps) : { clips: [], goesWith: [] }
    const closure = Object.freeze([read.sig, ...held, ...goesWith])
    const withClips = clips.length ? { clips: Object.freeze(clips) } : {}

    // A brought entry still as it came offers its maker's row.
    const makerAt = lastSig(layer[JOURNAL_ENTRY_SLOT])
    if (makerAt) {
      const makerBytes = await localBytes(deps, makerAt, JOURNAL_ROW_LIMITS.bytes)
      const maker = makerBytes ? await parseJournalRow(makerBytes) : null
      if (maker?.ok && maker.row.journal === read.sig) {
        return { ok: true, sig: maker.sig, bytes: makerBytes!, row: maker.row, closure, maker: true, ...withClips }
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
    return made.ok ? { ok: true, sig: made.sig, bytes: made.bytes, row: made.row, closure: carried, maker: false, ...withClips } : { ok: false }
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
  type Worked = { bytes: Uint8Array; closure: readonly string[]; clips: readonly JournalRowClip[] }
  let worked = new Map<string, Worked>()
  /** The members' media, each once: what a publish sends, and what it cannot. Measured where the store keeps it, never read. */
  async function mediaOf(members: readonly string[]): Promise<{ goes: string[]; stays: string[] }> {
    const goes = new Set<string>(), stays = new Set<string>()
    for (const sig of members) {
      for (const clip of worked.get(sig)?.clips ?? []) {
        if (goes.has(clip.media) || stays.has(clip.media)) continue
        const sendable = clip.bytes <= MEDIA_MAX_BYTES && await clipPartSize(deps, clip.media) === clip.bytes
        if (sendable) goes.add(clip.media)
        else stays.add(clip.media)
      }
    }
    return { goes: [...goes], stays: [...stays] }
  }
  return {
    meaning: JOURNAL_ENTRY_MEANING,
    label: COUNT_LABEL,
    membersOf: async routes => {
      // What the home host lists is asked once for all the tiles, and only when one of them needs it.
      let listing: Promise<readonly ListedJournalRow[] | null> | undefined
      const asking: JournalOfferDeps = { ...deps, listed: () => listing ??= (deps.listed ? deps.listed() : liveListed(deps)).catch(() => null) }
      const made = await mapBounded(routes, ROUTES_AT_ONCE, route => journalRowOfTile(route, asking))
      // A tile that holds no entry is left out. One that could not be read is not: its row may be in the pool now.
      if (made.some(row => !row || (!row.ok && row.unread))) throw new Error('a lit tile could not be read')
      const next = new Map<string, Worked>()
      for (const row of made) if (row?.ok && !next.has(row.sig)) next.set(row.sig, { bytes: row.bytes, closure: row.closure, clips: row.clips ?? [] })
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
    // The media of the members' videos and voice notes (and of a picture that is not in the closure), where this device holds it whole and a publish may send it.
    extrasOf: async members => (await mediaOf(members)).goes,
    // The media that cannot go from here: larger than a publish carries, or not held here whole. Said, never passed over.
    staysOf: async members => (await mediaOf(members)).stays,
    leftSaid: clipsLeftSaid,
    stayedSaid: clipsStayedSaid,
  }
}

