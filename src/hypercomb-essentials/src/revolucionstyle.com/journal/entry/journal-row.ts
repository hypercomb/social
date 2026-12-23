// revolucionstyle.com/journal/entry/journal-row.ts
//
// AN ENTRY AS A ROW SOMEONE OFFERS (CT4, documentation/cigar-journal-master-plan.md).
//
// The table is `journal:entry` (T9): the same address on every host, one row
// per signature. A row is the entry's tile said in the fewest words a wall
// needs, one JSON document with one signature (I1), at most 2 KB so it fits a
// room member on a host:
//
//   { "journal:entry": 1, name, journal, cover? }
//
//   name     what the tile is called: the entry's title, one line
//   journal  the entry document, by signature (journal-document.ts)
//   cover    the picture a wall shows beside the name, by signature
//
// It is the recipe entry's shape (recipe/recipe-template.ts `recipe:entry`)
// with the journal's own key, so the pool contribution, the open entry pool
// and the room all carry it the way they carry a recipe.
//
// ── NEVER THE OLD `journal:entries` ─────────────────────────────────────────
//
// `journal:entries` (plural; journal.service.ts) is something else entirely:
// one participant's private DOCUMENT, a bare JSON list of the signatures of
// entries saved by the old form, never replicated. This table is a SET of rows
// that travel. They are two meanings and two addresses, and neither reader
// takes the other's bytes: a row is an object that says "journal:entry": 1,
// the old document is a list and says nothing. Nothing here reads, writes or
// names the old pool.
//
// ── THE WORDS-ONLY VARIANT ──────────────────────────────────────────────────
//
// A phone posts no row. It posts a member with a title and, as its content, a
// words-only entry (journal-document.ts). That is the same row said another
// way: `journalRowOfPost` resolves the content to the entry it is and answers
// `{ name: <title>, journal: <the entry's signature> }`, spelled and signed by
// the one rule below. A post brought home and the same smoke written in the
// room are one row, so it is offered once and joined once.
//
// ── STRICT ──────────────────────────────────────────────────────────────────
//
// A row arrives from a stranger's host. The reader refuses what the format
// does not say, with a code, and never mends; the bytes must be spelled
// exactly as `journalRowBytes` spells them. A refusal is the journal's own
// kind (`JournalRefusal`): its sentence belongs to the journal's words.
//
// Pure: no DOM, no network, no storage, no IoC. It exports and never registers.

import { isSignature } from '@hypercomb/core'
import { journalRefusal, openJournalJson, parseJournalPost, type JournalPostRead, type JournalRefusal } from './journal-document.js'

/** The table a row is a member of. Its address is derived by the store, never spelled here. */
export const JOURNAL_ENTRY_MEANING = 'journal:entry'
/** The self-declaring key of a row; its value is the format version. */
export const JOURNAL_ENTRY_KEY = 'journal:entry'
/**
 * The layer slot a KEPT entry tile carries beside its entry: the maker's row
 * signature, newest last, so a post brought home is re-offered as the maker's
 * own row (recipe/recipe-slot.ts `RECIPE_ENTRY_SLOT`). Names only.
 */
export const JOURNAL_ENTRY_SLOT = 'journal-entry'

export const JOURNAL_ROW_LIMITS = Object.freeze({
  /** A row, in bytes: small enough to be one room member on a host. */
  bytes: 2 * 1024,
  /** The name, in UTF-16 units: an open entry's title (pools/open-entries.ts `ENTRY_LIMITS.title`). */
  name: 120,
})

const L = JOURNAL_ROW_LIMITS

// ── types ───────────────────────────────────────────────────────────────────

/** The row as it is offered. `journalRowBytes` writes it; `parseJournalRow` reads it back. */
export interface JournalRowDocument {
  /** What the tile is called: the entry's title. */
  readonly name: string
  /** The entry document, by signature. */
  readonly journal: string
  /** The picture a wall shows beside the name, by signature. */
  readonly cover?: string
}

export interface JournalRow extends JournalRowDocument {
  /** sha256 of the canonical bytes: the row's key in the table. */
  readonly sig: string
}

export type ParsedJournalRow =
  | { readonly ok: true; readonly row: JournalRow; readonly sig: string }
  | { readonly ok: false; readonly refusal: JournalRefusal }

/** A row made: what was read back, its signature, and the bytes that hash to it. */
export type MadeJournalRow =
  | { readonly ok: true; readonly row: JournalRow; readonly sig: string; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly refusal: JournalRefusal }

/** The row a phone's post is, and the entry it names: everything a hive keeps to bring the post home. */
export type JournalRowOfPost =
  | { readonly ok: true; readonly row: JournalRow; readonly sig: string; readonly bytes: Uint8Array; readonly entry: JournalPostRead }
  | { readonly ok: false; readonly refusal: JournalRefusal }

// ── the rules ───────────────────────────────────────────────────────────────

const utf8 = new TextEncoder()
const ROW_KEYS: ReadonlySet<string> = new Set([JOURNAL_ENTRY_KEY, 'name', 'journal', 'cover'])
// The host's own rule for a title (pools/open-entries.ts `isEntryLine`): a tab
// passes; a line break, any other control character or a direction embedding,
// override or isolate does not.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/
const BIDI = /[‪-‮⁦-⁩]/

const clip = (value: string, max = 40): string => (value.length > max ? `${value.slice(0, max)}…` : value)
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.byteLength === b.byteLength && a.every((byte, at) => byte === b[at])

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === null
}

/**
 * A row's name: one line, not blank, at most 120 long, no line break, control
 * character or direction override. Exactly what a host admits as an open
 * entry's title, so every title a phone posted is a name a row can carry.
 */
export const isJournalRowName = (value: unknown): value is string =>
  typeof value === 'string' && !!value.trim() && value.length <= L.name && !CONTROL.test(value) && !/[\r\n]/.test(value) && !BIDI.test(value)

/** The row an object says, or why it says none. */
function readRow(doc: Record<string, unknown>): JournalRowDocument | JournalRefusal {
  // Said first: bytes that do not declare themselves a row are not one, whatever else they hold.
  if (doc[JOURNAL_ENTRY_KEY] !== 1) return journalRefusal('version', { key: JOURNAL_ENTRY_KEY })
  for (const name of Object.keys(doc)) if (!ROW_KEYS.has(name)) return journalRefusal('unknownField', { key: clip(name) })
  const name = doc['name']
  if (!isJournalRowName(name)) return journalRefusal('name', { max: L.name })
  const journal = doc['journal']
  if (!isSignature(journal)) return journalRefusal('notSignature', { field: 'journal' })
  const cover = doc['cover']
  if (cover !== undefined && !isSignature(cover)) return journalRefusal('notSignature', { field: 'cover' })
  return Object.freeze({ name, journal, ...(cover !== undefined ? { cover } : {}) })
}

const refused = (read: JournalRowDocument | JournalRefusal): read is JournalRefusal => 'code' in read

// ── writing ─────────────────────────────────────────────────────────────────

/**
 * The canonical bytes of a row: fields in one order, the cover when there is
 * one, no whitespace. The same tile offering the same entry is one row (I1).
 * It checks nothing; `parseJournalRow` does.
 */
export function journalRowBytes(doc: JournalRowDocument): Uint8Array {
  return utf8.encode(JSON.stringify({
    [JOURNAL_ENTRY_KEY]: 1,
    name: doc.name,
    journal: doc.journal,
    ...(doc.cover !== undefined ? { cover: doc.cover } : {}),
  }))
}

/**
 * Make a row: checked as a reader would check it, then spelled. Answers the
 * row, its signature and the bytes that hash to it. Never offers what would
 * not read: an unknown field, a name out of its rule, a reference that is not
 * a signature, or a row over 2 KB is refused with its code, never mended. A
 * `JournalRow` that was read may be handed back; its `sig` is not content.
 * Never throws.
 */
export async function makeJournalRow(doc: JournalRowDocument): Promise<MadeJournalRow> {
  try {
    if (!isPlainObject(doc)) return { ok: false, refusal: journalRefusal('notObject') }
    const content: Record<string, unknown> = { [JOURNAL_ENTRY_KEY]: 1, ...doc }
    delete content['sig']
    const read = readRow(content)
    if (refused(read)) return { ok: false, refusal: read }
    const bytes = journalRowBytes(read)
    // The reader's own door: the size, and the hash the row is keyed by.
    const opened = await openJournalJson(bytes, L.bytes)
    if (!opened.ok) return opened
    return { ok: true, row: Object.freeze({ ...read, sig: opened.sig }), sig: opened.sig, bytes }
  } catch { return { ok: false, refusal: journalRefusal('unread') } }
}

/**
 * The row a phone's post is. `title` is the member's title and `content` its
 * content, a words-only entry. Answers the row every other source would give
 * for that entry, `{ name: <title>, journal: <the entry's signature> }`, by
 * the same spelling and the same signature, with the entry itself: its held
 * bytes and the atoms they name, which is all a hive keeps to bring the post
 * home. A post has no cover: it carries no picture. Never throws.
 */
export async function journalRowOfPost(post: { readonly title: unknown; readonly content: string | Uint8Array }): Promise<JournalRowOfPost> {
  try {
    const title = post?.title
    if (!isJournalRowName(title)) return { ok: false, refusal: journalRefusal('name', { max: L.name }) }
    const entry = await parseJournalPost(post.content)
    if (!entry.ok) return entry
    const made = await makeJournalRow({ name: title, journal: entry.sig })
    return made.ok ? { ...made, entry } : made
  } catch { return { ok: false, refusal: journalRefusal('unread') } }
}

// ── reading ─────────────────────────────────────────────────────────────────

/**
 * Read a row from its bytes. Strict: at most 2 KB, the self-declaring key and
 * the three fields and nothing else, each as it must be, and spelled exactly
 * as `journalRowBytes` spells it. The old `journal:entries` document, a bare
 * list, is not a row and is refused. Pass the signature the bytes were held
 * under and a mismatch is refused too (S3). Never throws.
 */
export async function parseJournalRow(bytes: Uint8Array, expectedSig?: string): Promise<ParsedJournalRow> {
  try {
    const opened = await openJournalJson(bytes, L.bytes, expectedSig)
    if (!opened.ok) return opened
    const read = readRow(opened.doc)
    if (refused(read)) return { ok: false, refusal: read }
    if (!sameBytes(journalRowBytes(read), bytes)) return { ok: false, refusal: journalRefusal('spelling') }
    return { ok: true, row: Object.freeze({ ...read, sig: opened.sig }), sig: opened.sig }
  } catch { return { ok: false, refusal: journalRefusal('unread') } }
}
