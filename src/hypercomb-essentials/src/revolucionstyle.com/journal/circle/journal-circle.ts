// revolucionstyle.com/journal/circle/journal-circle.ts
//
// A ROOM CIRCLE (W2-21; the second reach of the master plan's section 10, D-30).
//
// An entry shared with those who hold a room's secret, and with no one else.
// It is the room's own convention for entries (pools/room-entries.ts), asked
// under the journal's table `journal:entry`; nothing here is a second protocol:
//
//   THE ADDRESS  sign(meaning \0 room \0 secret \0 host), derived by
//                room-entries and never here. Only a tab that holds the room's
//                secret can name it, so only such a tab can list it. It is
//                never registered, logged or returned.
//   WHAT GOES UP the tile's row (journal/entry/journal-row.ts), exactly the
//                row Publish would offer for it (journal/offer/journal-offer.ts
//                `journalRowOfTile`): its title, its entry by signature, a held
//                picture as the cover. Before the row, its closure: the entry
//                document and what it names that this device holds (the
//                cigar's record, the words, the pictures). Then a member signed
//                by the participant's own key points at the row.
//   THE PAGE     what the member is OF, so sharing the tile again replaces the
//                older member and taking it back hides it. It is the tile's
//                route folded as a lineage is signed, signed together with the
//                participant's own public key, so the host sees a signature
//                that is the same for one tile and one person and tells it
//                nothing about the route (recipe/recipe-entries.ts does the same).
//                On a press the key is ASKED of the signer as signing asks it
//                (it may make this device's key, or ask the extension), never
//                read from whatever happens to be cached: a share before the
//                key existed and a take-back after a reload must name the same
//                page, or the take-back hides nothing while saying it did. The
//                member is then signed only by that key (anything else is
//                refused before it goes up). With no key to ask, the press is
//                refused: the route alone is never the page.
//   READING      the room's members under `journal:entry`, each verified by its
//                signature and its row by the hash it is named by; each row's
//                entry and cigar read from the room's host by signature, so a
//                circle's cards stand beside the wall's (journal/wall/
//                wall-read.ts `WallCard`) and group by cigar the same way.
//
// WHY NOT A GROUP SIGNATURE OR A KEY LIST. A group signature is a public hash:
// anyone can compute it and read what is kept under it. A key list makes every
// listed key an equal publisher, and hides nothing from a reader. Neither keeps
// a row from strangers. The room's secret does: the address is the only way to
// the listing, and the row and its entry are named by signatures nobody can
// guess (the entry carries a salt, journal-document.ts).
//
// WHAT A HOLDER OF A SIGNATURE CAN STILL DO. The atoms go to the room's host at
// `/<sig>`, as every atom does. Whoever already holds a signature can fetch its
// bytes there. The row and the entry cannot be guessed; the words and a cigar's
// record carry no salt, so someone who already knows the exact words could
// learn that this host holds them, never who wrote them or in which room.
// Rows sealed to named keys are designed apart (W2-30).
//
// ONLY ON A PRESS. A new entry is for its writer alone (D-19). Nothing here
// shares by itself: `shareEntryWithCircle` is asked only from the
// participant's own press. A visitor hive only reads and is refused. Taking an
// entry back is a newer member that says gone: the host deletes nothing (H4).
//
// Every refusal is the journal's own words, except a host's own answer, which
// room-entries words with the host's name. Nothing here throws, nothing is
// kept on this device (but the key a press may make, which the signer keeps,
// as signing the member would), nothing registers: it is a dependency the post press
// (W2-17) and the stamp's reach card load when they need it.

import { SignatureService, lineageKey } from '@hypercomb/core'
import {
  readRoomEntries,
  roomAtom,
  roomEntryNode,
  roomStanding,
  shareRoomEntry,
  type RoomEntriesDeps,
  type RoomEntriesSigner,
  type RoomEntryRead,
  type RoomEntryShared,
} from '../../../pools/room-entries.js'
import { uniquePoolNodes, type PoolNode } from '../../../pools/pool-node.js'
import { HOST_CONCURRENCY, mapBounded } from '../../../sharing/bounded-fetch.js'
import { isPublishedVisitorShell } from '../../../sharing/behavior-enablement.js'
import { CIGAR_RECORD_LIMITS, parseCigarRecord } from '../../cigar/cigar-record.js'
import { JOURNAL_LIMITS, parseJournalDocument } from '../entry/journal-document.js'
import { JOURNAL_ENTRY_MEANING, JOURNAL_ROW_LIMITS, parseJournalRow, type JournalRow } from '../entry/journal-row.js'
import { journalRowOfTile, type JournalOfferDeps, type OfferStore } from '../offer/journal-offer.js'
import { cigarLine, type WallCard } from '../wall/wall-read.js'
import { journalWord } from '../words/journal-words.js'
import { en as ENGLISH } from './words/words.json'

const SIG = /^[0-9a-f]{64}$/
const SIGNER_KEY = '@diamondcoreprocessor.com/NostrSigner'
const STORE_KEY = '@hypercomb.social/Store'

// ── words ───────────────────────────────────────────────────────────────────

/** Every word this directory says, by its key. */
export type CircleWordKey = keyof typeof ENGLISH

const fill = (text: string, params?: Record<string, string | number>): string =>
  text.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name: string) => (params && name in params ? String(params[name]) : token))

/** The circle's word for a key, in the language the hive is speaking; its English from this directory's fragment otherwise. */
export function circleWord(key: CircleWordKey, params?: Record<string, string | number>): string {
  const said = journalWord(key, params)
  return said !== key ? said : fill(ENGLISH[key], params)
}

// ── shapes ──────────────────────────────────────────────────────────────────

/** The participant's key as the circle asks it: room-entries' signer, and the key it signs with. */
export interface JournalCircleSigner extends RoomEntriesSigner {
  /** The key `signEvent` signs with. Asked only on a press: it may make this device's key, or ask the extension. */
  getPublicKeyHex?(): Promise<string | null>
}

/** The room as the circle asks it: room-entries' deps, with a signer that can say the key it signs with. */
export interface JournalCircleRoomDeps extends RoomEntriesDeps {
  signer?(): JournalCircleSigner | null
}

/** Everything the circle reaches for. Every part optional: the hive's own stands in for any left out. */
export interface JournalCircleDeps {
  /** How the tile's entry and row are read on this device: history, store, titles (journal-offer.ts). */
  readonly offer?: JournalOfferDeps
  /** How the room this tab is joined to is read and written (pools/room-entries.ts). Its signer is whose key the page is made with. */
  readonly room?: JournalCircleRoomDeps
  /** Is this a visitor hive, which only reads? */
  readonly readonly?: () => boolean
}

/** Why the circle did not take an entry. */
export const JOURNAL_CIRCLE_REFUSALS = Object.freeze([
  /** This hive only reads. */
  'visitor',
  /** This tab is joined to no room. */
  'room',
  /** The room has no host, or no secret to address it by. */
  'host',
  /** The tile holds no entry this device can read. */
  'entry',
  /** The tile could not be read just now. */
  'unread',
  /** No key answered to sign with (the extension said no, or none can be held here): nothing went up. */
  'key',
  /** The room's host does not keep this key's entries. */
  'kept',
  /** The room's host, or the room's own rules, said no: `reason` is their words. */
  'refused',
  /** Nothing else fits. */
  'failed',
] as const)
export type JournalCircleRefusal = (typeof JOURNAL_CIRCLE_REFUSALS)[number]

/** What a press answered. `said` and `reason` are words a person reads beside the stamp. */
export type JournalCircleShared =
  | {
    readonly ok: true
    /** The room's host the entry is kept on. */
    readonly host: string
    /** The room's name, as this tab knows it. Never its secret. */
    readonly room: string
    /** The row's signature: the entry's key in the table. */
    readonly row: string
    readonly said: string
  }
  | {
    readonly ok: false
    readonly refusal: JournalCircleRefusal
    readonly reason: string
    /** The host does not keep this key's entries: nothing reached the room. */
    readonly live?: true
  }

/** Where this tab stands: the room it is joined to and its host. Never the secret. */
export interface JournalCircleStanding {
  readonly joined: boolean
  readonly room: string
  readonly host: string
}

/** A circle's card: a wall card, with where in the room it came from. */
export interface JournalCircleCard extends WallCard {
  readonly circle: {
    /** The room's host. */
    readonly host: string
    /** The room's name, as this tab knows it. */
    readonly room: string
    /** What the newest member says the entry is OF: the tile and its maker's key, signed together. */
    readonly page: string
    /** Seconds: when the newest member for it was signed. */
    readonly at: number
    /** True when one of the members is the reader's own. */
    readonly you?: true
  }
}

export interface JournalCircleRead extends JournalCircleStanding {
  /** Newest first. */
  readonly cards: readonly JournalCircleCard[]
  /** Members kept under `journal:entry` whose head is not a journal row: left out. */
  readonly strangers: number
}

// ── the hive's own ──────────────────────────────────────────────────────────

const live = <T>(key: string): T | undefined => {
  try { return (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined } catch { return undefined }
}

const liveReadonly = (): boolean => {
  if ((globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true) return true
  try { return isPublishedVisitorShell() } catch { return false }
}

const isVisitor = (deps: JournalCircleDeps): boolean => {
  try { return (deps.readonly ?? liveReadonly)() === true } catch { return true }
}

// ── small things ────────────────────────────────────────────────────────────

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const signatureOf = (bytes: Uint8Array): Promise<string> => SignatureService.sign(exact(bytes))

/** The route as given, or null when it names no tile. Never mended: dropping a name would name another tile. */
const routeOf = (segments: unknown): string[] | null =>
  Array.isArray(segments) && segments.length > 0 && segments.every(part => typeof part === 'string' && part.trim() !== '')
    ? [...segments as string[]]
    : null

const storeOf = (deps: JournalCircleDeps): OfferStore | undefined => deps.offer?.store ?? live<OfferStore>(STORE_KEY)

/** What this device holds under a signature, through a meta envelope where the store can follow one. Never a host. */
const localBytes = async (deps: JournalCircleDeps, sig: string): Promise<Uint8Array | null> => {
  const store = storeOf(deps)
  try {
    const blob = store?.getResourceResolvedLocal
      ? await store.getResourceResolvedLocal(sig)
      : await (store?.getResourceLocal ? store.getResourceLocal(sig) : store?.getResource?.(sig))
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null
  } catch { return null }
}

// ── the participant's key ───────────────────────────────────────────────────

/** A key ask left unanswered (an extension's prompt left open) is no key: the press is refused, never held. */
const KEY_TIMEOUT_MS = 10_000

const keyIn = (value: unknown): string => {
  const key = String(value ?? '').trim().toLowerCase()
  return SIG.test(key) ? key : ''
}

/** A key the signer answered within the time, '' for none, a refusal or no answer. */
const answeredKey = async (work: Promise<string | null> | undefined): Promise<string> => {
  if (!work) return ''
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), KEY_TIMEOUT_MS) })
  try { return keyIn(await Promise.race([work, late])) } catch { return '' } finally { clearTimeout(timer) }
}

/** The signer room-entries would sign with: the one handed in, the hive's own otherwise. */
const signerOf = (deps: JournalCircleDeps): JournalCircleSigner | null => {
  try { return (deps.room?.signer ? deps.room.signer() : live<JournalCircleSigner>(SIGNER_KEY)) ?? null } catch { return null }
}

/** The key this device already holds, '' otherwise. Never makes one, never asks an extension: for reading only. */
const heldKeyOf = async (deps: JournalCircleDeps): Promise<string> => {
  try { return await answeredKey(signerOf(deps)?.knownPublicKeyHex?.()) } catch { return '' }
}

/**
 * The key a press signs with, asked as signing asks it: it may make this
 * device's key, or ask the extension. So the page a press makes never depends
 * on whether a key happened to be cached when it came. '' when none answers.
 */
const pressKeyOf = async (signer: JournalCircleSigner | null): Promise<string> => {
  if (!signer) return ''
  try { return await answeredKey(signer.getPublicKeyHex?.()) || await answeredKey(signer.knownPublicKeyHex?.()) } catch { return '' }
}

/** The signer as a press hands it to the room: it signs only as `key`, the key the page was made with. */
const pinnedSigner = (signer: JournalCircleSigner, key: string): RoomEntriesSigner => ({
  signEvent: async evt => {
    const signed = await signer.signEvent(evt)
    if (keyIn(signed?.['pubkey']) !== key) throw new Error('signed by another key than the page was made with')
    return signed
  },
  knownPublicKeyHex: async () => key,
})

/** What the tile is OF for the key: the route folded as a lineage is signed, then NUL, then the key. */
const pageOf = (route: readonly string[], key: string): Promise<string> =>
  signatureOf(new TextEncoder().encode(`${lineageKey([...route])}\u0000${key}`))

/**
 * The room as the circle asks it: an entry's pieces come from this device, the
 * row from `row` when it is handed in, and on a press the signer pinned to the
 * key the page was made with.
 */
const roomDepsOf = (
  deps: JournalCircleDeps,
  press: { readonly row?: { readonly sig: string; readonly bytes: Uint8Array }; readonly signer?: RoomEntriesSigner } = {},
): RoomEntriesDeps => {
  const held = deps.room?.bytesOf ?? ((sig: string) => localBytes(deps, sig))
  const row = press.row
  const signer = press.signer
  return {
    ...deps.room,
    bytesOf: row ? (sig => sig === row.sig ? Promise.resolve(row.bytes) : held(sig)) : held,
    ...(signer ? { signer: () => signer } : {}),
  }
}

const refuse = (refusal: JournalCircleRefusal, reason: string): JournalCircleShared => ({ ok: false, refusal, reason })

/** A room-entries answer in the circle's words. A host that does not keep the key's entries is `kept`, said with its name. */
const answered = (shared: RoomEntryShared, standing: JournalCircleStanding, row: string, said: string): JournalCircleShared => {
  if (shared.ok) return { ok: true, host: shared.host, room: standing.room, row, said }
  if (shared.live) return { ok: false, refusal: 'kept', reason: circleWord('journal.circle.refusal.kept', { host: standing.host }), live: true }
  return refuse('refused', shared.reason)
}

/** Why this tab cannot share into a room now, or null when it can try. */
const standingRefusal = (standing: JournalCircleStanding): JournalCircleShared | null => {
  if (!standing.joined) return refuse('room', circleWord('journal.circle.refusal.room'))
  if (!standing.host || !standing.room) return refuse('host', circleWord('journal.circle.refusal.host'))
  return null
}

// ── where this tab stands ───────────────────────────────────────────────────

/** The room this tab is joined to and its host, for a card that must say who will read an entry. Never the secret. */
export function journalCircleStanding(deps: JournalCircleDeps = {}): JournalCircleStanding {
  const standing = roomStanding(deps.room)
  return { joined: standing.joined, room: standing.room, host: standing.host }
}

/** Who a circle reaches, in words: the room's secret-holders, or how to have a circle at all. */
export function journalCircleReach(standing: JournalCircleStanding): string {
  return standing.joined && standing.host && standing.room
    ? circleWord('journal.circle.reach.room', { room: standing.room })
    : circleWord('journal.circle.reach.apart')
}

/**
 * What a member says the tile at `route` is OF: the route folded as a lineage
 * is signed, signed together with the participant's own key, so the host
 * learns nothing about the route and two people's tiles never share a page.
 * Read with the key this device already holds, never one made or asked for
 * here; '' for no route, or when no key is held yet (an extension's key is
 * held once something on the page has asked it). Never the route alone.
 */
export async function journalCirclePage(route: readonly string[], deps: JournalCircleDeps = {}): Promise<string> {
  const at = routeOf(route)
  if (!at) return ''
  const key = await heldKeyOf(deps)
  return key ? pageOf(at, key) : ''
}

/** The page and pinned signer for a press, or null when no key answers. */
const pressOf = async (route: readonly string[], deps: JournalCircleDeps): Promise<{ page: string; signer: RoomEntriesSigner } | null> => {
  const signer = signerOf(deps)
  const key = await pressKeyOf(signer)
  if (!signer || !key) return null
  return { page: await pageOf(route, key), signer: pinnedSigner(signer, key) }
}

// ── sharing ─────────────────────────────────────────────────────────────────

/**
 * Share the entry on the tile at `route` with the room this tab is joined to:
 * its row, everything the row names that this device holds sent first, then a
 * member signed by the participant's own key. Sharing the same tile again
 * replaces its earlier member. Asked only from the participant's own press,
 * which asks the signer for its key as signing would (it may make this
 * device's key, or ask the extension); refused when none answers. Writes
 * nothing on this device beyond what the signer keeps. Never throws.
 */
export async function shareEntryWithCircle(route: readonly string[], deps: JournalCircleDeps = {}): Promise<JournalCircleShared> {
  try {
    if (isVisitor(deps)) return refuse('visitor', circleWord('journal.circle.refusal.visitor'))
    const standing = journalCircleStanding(deps)
    const unable = standingRefusal(standing)
    if (unable) return unable
    const at = routeOf(route)
    if (!at) return refuse('entry', circleWord('journal.circle.refusal.entry'))
    const made = await journalRowOfTile(at, deps.offer)
    if (!made.ok) {
      return made.unread
        ? refuse('unread', circleWord('journal.circle.refusal.unread'))
        : refuse('entry', circleWord('journal.circle.refusal.entry'))
    }
    const signing = await pressOf(at, deps)
    if (!signing) return refuse('key', circleWord('journal.circle.refusal.key'))
    const shared = await shareRoomEntry(
      JOURNAL_ENTRY_MEANING,
      { head: made.sig, page: signing.page, closure: [...made.closure] },
      roomDepsOf(deps, { row: { sig: made.sig, bytes: made.bytes }, signer: signing.signer }),
    )
    return answered(shared, standing, made.sig, circleWord('journal.circle.shared', { room: standing.room }))
  } catch {
    return refuse('failed', circleWord('journal.circle.refusal.failed'))
  }
}

/**
 * Take the tile's entry back from the room: a newer member for its page that
 * says gone, so the room no longer shows it. Nothing is deleted on the host.
 * Its page is asked of the signer as the share's was, so it names the same
 * page whether or not a key was cached at either press. It works for a tile
 * whose entry is no longer readable here: the page alone says which entry is
 * gone. Never throws.
 */
export async function takeEntryFromCircle(route: readonly string[], deps: JournalCircleDeps = {}): Promise<JournalCircleShared> {
  try {
    if (isVisitor(deps)) return refuse('visitor', circleWord('journal.circle.refusal.visitor'))
    const standing = journalCircleStanding(deps)
    const unable = standingRefusal(standing)
    if (unable) return unable
    const at = routeOf(route)
    if (!at) return refuse('entry', circleWord('journal.circle.refusal.entry'))
    const signing = await pressOf(at, deps)
    if (!signing) return refuse('key', circleWord('journal.circle.refusal.key'))
    const made = await journalRowOfTile(at, deps.offer).catch(() => null)
    const head = made?.ok ? made.sig : signing.page
    const shared = await shareRoomEntry(
      JOURNAL_ENTRY_MEANING,
      { head, page: signing.page, gone: true },
      roomDepsOf(deps, { signer: signing.signer }),
    )
    return answered(shared, standing, made?.ok ? made.sig : '', circleWord('journal.circle.taken', { room: standing.room }))
  } catch {
    return refuse('failed', circleWord('journal.circle.refusal.take'))
  }
}

// ── reading the circle back ─────────────────────────────────────────────────

/** What a row's entry says beside it, read from the room's host by signature: its time and its cigar. */
async function entryOf(
  row: JournalRow,
  room: RoomEntriesDeps,
): Promise<Pick<WallCard, 'when' | 'cigar' | 'cigarSaid' | 'cigarFolded'>> {
  const bytes = await roomAtom(row.journal, JOURNAL_LIMITS.documentBytes, room)
  const read = bytes ? await parseJournalDocument(bytes, row.journal) : null
  if (!read?.ok) return { cigar: '' }
  const cigar = read.journal.cigar ?? ''
  if (!cigar) return { when: read.journal.when, cigar: '' }
  const recordBytes = await roomAtom(cigar, CIGAR_RECORD_LIMITS.bytes, room)
  const record = recordBytes ? await parseCigarRecord(recordBytes, cigar) : null
  const said = record?.ok ? cigarLine(record.record) : ''
  return { when: read.journal.when, cigar, ...(said ? { cigarSaid: said, cigarFolded: true as const } : {}) }
}

/**
 * The room's circle: every entry shared under `journal:entry` in the room this
 * tab is joined to, verified, the newest per maker and tile, without those
 * taken back, one card per row with every member that shared it. Each card's
 * entry and cigar are read from the room's host. Empty when this tab holds no
 * room, or its host does not answer. Kept nowhere. Never throws.
 */
export async function readJournalCircle(deps: JournalCircleDeps = {}): Promise<JournalCircleRead> {
  const standing = journalCircleStanding(deps)
  const none: JournalCircleRead = { ...standing, cards: [], strangers: 0 }
  try {
    if (!standing.joined || !standing.host) return none
    const room = roomDepsOf(deps)
    const reads = await readRoomEntries(JOURNAL_ENTRY_MEANING, room, { maxHeadBytes: JOURNAL_ROW_LIMITS.bytes }).catch(() => [] as RoomEntryRead[])

    let strangers = 0
    const found = new Map<string, { row: JournalRow; reads: RoomEntryRead[] }>()
    for (const read of reads) {
      const parsed = await parseJournalRow(read.bytes, read.head)
      if (!parsed.ok) { strangers++; continue }
      const held = found.get(parsed.sig)
      if (held) held.reads.push(read)
      else found.set(parsed.sig, { row: parsed.row, reads: [read] })
    }

    const rows = [...found.values()]
    const entries = await mapBounded(rows, HOST_CONCURRENCY, one => entryOf(one.row, room))
    const cards = rows.map((one, index): JournalCircleCard => {
      const newest = one.reads.reduce((a, b) => (b.at > a.at ? b : a))
      const nodes: PoolNode[] = uniquePoolNodes(one.reads.map(roomEntryNode))
      const you = one.reads.some(read => read.you)
      return {
        sig: one.row.sig,
        name: one.row.name,
        journal: one.row.journal,
        ...(one.row.cover ? { cover: one.row.cover } : {}),
        ...(entries[index] ?? { cigar: '' }),
        writer: { key: newest.signer, host: standing.host, ...(newest.name ? { typed: newest.name } : {}) },
        nodes,
        hosts: [standing.host],
        circle: { host: standing.host, room: standing.room, page: newest.page, at: newest.at, ...(you ? { you: true as const } : {}) },
      }
    })
    cards.sort((a, b) => b.circle.at - a.circle.at || a.name.localeCompare(b.name) || (a.sig < b.sig ? -1 : a.sig > b.sig ? 1 : 0))
    return { ...standing, cards, strangers }
  } catch {
    return none
  }
}
