// revolucionstyle.com/journal/entry/journal-cover.ts
//
// AN ENTRY CARRIES ITS COVER (W3-R08, documentation/journal-traits-and-units.md
// 3.8; CT4 in documentation/cigar-journal-master-plan.md).
//
// A cover is the picture its writer took of the entry: one still of it, as a
// wall card shows it (decor/kit/still.ts, taken by decor/scene/seams/still.ts).
// The picture is a resource of its own, held by its signature. What NAMES it
// on the entry is this record, one JSON document with one signature (I1):
//
//   { "journal:cover": 1, journal, picture }
//
//   journal  the entry document the picture was taken of, by signature
//            (journal-document.ts)
//   picture  the picture, by signature
//
// The entry's tile names the record in the `journal-cover` slot, newest last,
// beside the `journal` slot that names the entry (journal-store.ts keeps
// both). Nothing carries the picture's bytes, and the entry document is not
// changed by having its picture taken: a cover is a picture OF a document,
// so it cannot be a field IN it (the picture differs by machine and renderer,
// and an entry is the same entry on every one).
//
// ── A COVER IS OF ONE VERSION OF THE ENTRY ──────────────────────────────────
//
// Every change to an entry is a new document under a new signature. A cover
// says which document it was taken of, so a reader shows it only while the
// tile still holds that document (journal-store.ts `coverOfLayer`): a picture
// of what the entry said before is never shown beside what it says now. The
// next still replaces it.
//
// ── NEVER LOAD-BEARING ──────────────────────────────────────────────────────
//
// An entry with no cover, a cover of an older version, a record this hive
// cannot read or a picture it does not hold is an entry without a cover, and
// reads, keeps, posts and shows exactly as it did before covers. The row
// format has room for a cover (journal-row.ts `cover`), a row-maker that
// carries one reads it here (journal-store.ts `coverOfLayer`), and a row
// without one still shows.
//
// ── STRICT ──────────────────────────────────────────────────────────────────
//
// As journal-row.ts: the reader refuses what the format does not say, with a
// code of the journal's own kind (`JournalRefusal`), and the bytes must be
// spelled exactly as `journalCoverBytes` spells them.
//
// Pure: no DOM, no network, no storage, no IoC. It exports and never registers.

import { isSignature } from '@hypercomb/core'
import { journalRefusal, openJournalJson, type JournalRefusal } from './journal-document.js'

/** The self-declaring key of a cover record; its value is the format version. */
export const JOURNAL_COVER_KEY = 'journal:cover'
/**
 * The layer slot an entry's tile names its cover record in: the record's
 * signature, newest last. Names only: the entry store keeps it, and the
 * entry's bee declares it.
 */
export const JOURNAL_COVER_SLOT = 'journal-cover'

export const JOURNAL_COVER_LIMITS = Object.freeze({
  /** A cover record, in bytes: two signatures and their keys. */
  bytes: 512,
})

// ── types ───────────────────────────────────────────────────────────────────

/** The record as it is kept. `journalCoverBytes` writes it; `parseJournalCover` reads it back. */
export interface JournalCoverDocument {
  /** The entry document the picture was taken of, by signature. */
  readonly journal: string
  /** The picture, by signature. */
  readonly picture: string
}

export interface JournalCover extends JournalCoverDocument {
  /** sha256 of the canonical bytes: what the tile's slot names. */
  readonly sig: string
}

export type ParsedJournalCover =
  | { readonly ok: true; readonly cover: JournalCover; readonly sig: string }
  | { readonly ok: false; readonly refusal: JournalRefusal }

/** A cover record made: what was read back, its signature, and the bytes that hash to it. */
export type MadeJournalCover =
  | { readonly ok: true; readonly cover: JournalCover; readonly sig: string; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly refusal: JournalRefusal }

// ── the rules ───────────────────────────────────────────────────────────────

const utf8 = new TextEncoder()
const COVER_KEYS: ReadonlySet<string> = new Set([JOURNAL_COVER_KEY, 'journal', 'picture'])

const clip = (value: string, max = 40): string => (value.length > max ? `${value.slice(0, max)}…` : value)
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.byteLength === b.byteLength && a.every((byte, at) => byte === b[at])

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === null
}

/** The cover an object says, or why it says none. */
function readCover(doc: Record<string, unknown>): JournalCoverDocument | JournalRefusal {
  // Said first: bytes that do not declare themselves a cover are not one, whatever else they hold.
  if (doc[JOURNAL_COVER_KEY] !== 1) return journalRefusal('version', { key: JOURNAL_COVER_KEY })
  for (const name of Object.keys(doc)) if (!COVER_KEYS.has(name)) return journalRefusal('unknownField', { key: clip(name) })
  const journal = doc['journal']
  if (!isSignature(journal)) return journalRefusal('notSignature', { field: 'journal' })
  const picture = doc['picture']
  if (!isSignature(picture)) return journalRefusal('notSignature', { field: 'picture' })
  return Object.freeze({ journal, picture })
}

const refused = (read: JournalCoverDocument | JournalRefusal): read is JournalRefusal => 'code' in read

// ── writing ─────────────────────────────────────────────────────────────────

/**
 * The canonical bytes of a cover record: fields in one order, no whitespace.
 * The same picture of the same entry is one record (I1). It checks nothing;
 * `parseJournalCover` does.
 */
export function journalCoverBytes(doc: JournalCoverDocument): Uint8Array {
  return utf8.encode(JSON.stringify({ [JOURNAL_COVER_KEY]: 1, journal: doc.journal, picture: doc.picture }))
}

/**
 * Make a cover record: checked as a reader would check it, then spelled.
 * Answers the record, its signature and the bytes that hash to it. A
 * reference that is not a signature or a field the format does not say is
 * refused with its code, never mended. A `JournalCover` that was read may be
 * handed back; its `sig` is not content. Never throws.
 */
export async function makeJournalCover(doc: JournalCoverDocument): Promise<MadeJournalCover> {
  try {
    if (!isPlainObject(doc)) return { ok: false, refusal: journalRefusal('notObject') }
    const content: Record<string, unknown> = { [JOURNAL_COVER_KEY]: 1, ...doc }
    delete content['sig']
    const read = readCover(content)
    if (refused(read)) return { ok: false, refusal: read }
    const bytes = journalCoverBytes(read)
    // The reader's own door: the size, and the hash the record is named by.
    const opened = await openJournalJson(bytes, JOURNAL_COVER_LIMITS.bytes)
    if (!opened.ok) return opened
    return { ok: true, cover: Object.freeze({ ...read, sig: opened.sig }), sig: opened.sig, bytes }
  } catch { return { ok: false, refusal: journalRefusal('unread') } }
}

// ── reading ─────────────────────────────────────────────────────────────────

/**
 * Read a cover record from its bytes. Strict: at most 512 bytes, the
 * self-declaring key and the two signatures and nothing else, spelled exactly
 * as `journalCoverBytes` spells it. Pass the signature the bytes were held
 * under and a mismatch is refused too (S3). Never throws.
 */
export async function parseJournalCover(bytes: Uint8Array, expectedSig?: string): Promise<ParsedJournalCover> {
  try {
    const opened = await openJournalJson(bytes, JOURNAL_COVER_LIMITS.bytes, expectedSig)
    if (!opened.ok) return opened
    const read = readCover(opened.doc)
    if (refused(read)) return { ok: false, refusal: read }
    if (!sameBytes(journalCoverBytes(read), bytes)) return { ok: false, refusal: journalRefusal('spelling') }
    return { ok: true, cover: Object.freeze({ ...read, sig: opened.sig }), sig: opened.sig }
  } catch { return { ok: false, refusal: journalRefusal('unread') } }
}
