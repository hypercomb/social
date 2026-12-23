// revolucionstyle.com/cigar/cigar-record.ts
//
// ONE CIGAR, ONE SIGNATURE (CT5, documentation/cigar-journal-master-plan.md).
//
// A cigar is known by five words: brand, line, vitola, wrapper, origin. Its
// record is one JSON document with one signature (I1), complete alone (A1):
//
//   { "cigars:record": 1, brand, line?, vitola?, wrapper?, origin? }
//
// It is the row a participant leaves in the `cigars:record` table (T9), and
// its signature is the join behind "others who smoked this": two people who
// wrote about the same cigar name the same signature, whoever they are and
// wherever their journals are hosted.
//
// The table is `cigars:record`, the spelling hypercomb-core seeds
// (pool-registry.ts), not the plan's `cigar:record`: the scope `cigars` was
// already reserved by `cigars:catalog`, while `cigar` is a user word whose
// colon the store's funnel folds to a hyphen, which is another address.
//
// ── THE WORDS ARE FOLDED, AND THERE IS NO SALT ──────────────────────────────
//
// The join only works when one cigar is one spelling. So a record never holds
// what was typed: each word is FOLDED by the one fold that says when two words
// about a cigar are the same word (`foldValue`, cigar-words.ts; CT6). "Petit
// Corona", "petit corona" and "petit-corona" are one vitola, `petit-corona`,
// in every record. What a word is CALLED is not here: a starter value's label
// comes through the catalogs and a community value's spelling through its
// shared list, both found by this same fold.
//
// It is the VALUE fold, and not the fold a tile name takes into its address
// (`moleculeKey`, hypercomb-core molecule-address.ts). The two give one answer
// for text that carries no combining mark, and the address fold is wrong for
// the rest: it cuts a word at every mark, so two Hindi words that differ only
// in a vowel sign came out one cigar, vowelled Arabic came out in pieces, and
// a Turkish capital İ was no word at all (cigar-words.ts says each case). A
// false join shows a stranger's cigar under "others who smoked this", so the
// record takes the fold that keeps different words apart.
//
// THE FOLD IS IN THE BYTES, AND SO IN THE SIGNATURE. Once records exist it
// cannot move for any word a record already holds: a change there is another
// signature for the same cigar, and every join made before it splits.
//
// A journal entry carries a random salt so a private entry cannot be confirmed
// by hashing a guess. A cigar record carries NONE, on purpose: it is meant to
// be guessed. Anyone holding the five words must arrive at the same signature,
// or nothing joins. A record that carries a salt is refused.
//
// ── TWO FORMS, ONE SIGNATURE ────────────────────────────────────────────────
//
//   THE RESOURCE  the canonical bytes above, held under their signature.
//   INLINE        the five words as someone wrote them, `{ brand: "Padrón",
//                 vitola: "Petit Corona" }`: what a phone posts, since a
//                 poster a host does not admit cannot upload a resource.
//
// The inline form is folded into the record and hashed as the record is, so it
// names the same signature (`makeCigarRecord`). A reader joins a phone's post
// to everyone else's without the phone ever having stored anything.
//
// ── STRICT ──────────────────────────────────────────────────────────────────
//
// A record arrives from a stranger's host. The reader refuses what the format
// does not say, with a code, and never mends: a word that is not already its
// own fold is refused, not folded, because bytes spelled another way are
// another signature and the join would quietly split. The bytes must be
// spelled exactly as `cigarRecordBytes` spells them (the rule of
// pools/open-entries.ts `parseEntryRecord`).
//
// A refusal is a CODE with what fills its holes (field names and numbers,
// never words), the shape of recipe/recipe-template.ts. Its sentence belongs
// to the journal's words (`journal.cigar.refusal.<code>`), not to this file;
// the codes are kept here as a list (`CIGAR_RECORD_REFUSAL_CODES`) so whoever
// keeps the words can walk it and owe no sentence unknowingly.
//
// Pure: no DOM, no network, no storage, no IoC. It exports and never registers.

import { SignatureService } from '@hypercomb/core'
import { foldValue } from './cigar-words.js'

/** The table a cigar record is a row of. Its address is derived by the store, never spelled here. */
export const CIGAR_RECORD_MEANING = 'cigars:record'
/** The self-declaring key of a record; its value is the format version. */
export const CIGAR_RECORD_KEY = 'cigars:record'

/** The five words, in the one order a record spells them. */
export const CIGAR_RECORD_FIELDS = Object.freeze(['brand', 'line', 'vitola', 'wrapper', 'origin'] as const)
export type CigarField = (typeof CIGAR_RECORD_FIELDS)[number]

export const CIGAR_RECORD_LIMITS = Object.freeze({
  /** A record, in bytes. */
  bytes: 2 * 1024,
  /** One word as written, and one word folded, in UTF-16 units. */
  word: 80,
})

const L = CIGAR_RECORD_LIMITS

// ── types ───────────────────────────────────────────────────────────────────

/** The cigar as someone wrote it: the inline form. Only the brand is required. */
export interface CigarWords {
  readonly brand: string
  readonly line?: string
  readonly vitola?: string
  readonly wrapper?: string
  readonly origin?: string
}

/** The canonical cigar: every word its own fold. `cigarRecordBytes` writes it; `parseCigarRecord` reads it back. */
export interface CigarRecordDocument {
  readonly brand: string
  readonly line?: string
  readonly vitola?: string
  readonly wrapper?: string
  readonly origin?: string
}

export interface CigarRecord extends CigarRecordDocument {
  /** sha256 of the canonical bytes: the cigar's one signature. */
  readonly sig: string
}

/**
 * Every code a cigar is refused with. Data, not only a type: a reader walks it
 * to know each sentence it owes (`journal.cigar.refusal.<code>`), and the type
 * below is derived from it, so no refusal can be said that is not listed.
 */
export const CIGAR_RECORD_REFUSAL_CODES = Object.freeze([
  'notBytes', 'tooLarge', 'notUtf8', 'notJson', 'notObject', 'sigMismatch',
  'version', 'salted', 'unknownField', 'noBrand', 'notText', 'notLine',
  'notWord', 'notFolded', 'spelling', 'unread',
] as const)

/** Why a cigar was refused, as a code a reader puts into its own language. */
export type CigarRecordRefusalCode = (typeof CIGAR_RECORD_REFUSAL_CODES)[number]

export interface CigarRecordRefusal {
  readonly code: CigarRecordRefusalCode
  /** The i18n key of its sentence: `journal.cigar.refusal.<code>`. */
  readonly key: string
  /** What fills the sentence's {holes}: field names and numbers, never words. */
  readonly params: Readonly<Record<string, string | number>>
}

/** The inline form read: the words as written, and the record they fold to. */
export type ReadCigarWords =
  | { readonly ok: true; readonly words: CigarWords; readonly record: CigarRecordDocument }
  | { readonly ok: false; readonly refusal: CigarRecordRefusal }

/** A record with its signature and the bytes that hash to it. */
export type MadeCigarRecord =
  | { readonly ok: true; readonly record: CigarRecord; readonly sig: string; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly refusal: CigarRecordRefusal }

export type ParsedCigarRecord =
  | { readonly ok: true; readonly record: CigarRecord; readonly sig: string }
  | { readonly ok: false; readonly refusal: CigarRecordRefusal }

// ── refusing ────────────────────────────────────────────────────────────────

/** A refusal by its code: the code, the key of its sentence, and what fills the sentence's holes. */
export const cigarRecordRefusal = (code: CigarRecordRefusalCode, params: Readonly<Record<string, string | number>> = {}): CigarRecordRefusal =>
  Object.freeze({ code, key: `journal.cigar.refusal.${code}`, params: Object.freeze({ ...params }) })

class Refusal extends Error {
  readonly refusal: CigarRecordRefusal
  constructor(refusal: CigarRecordRefusal) {
    super(refusal.code)
    this.refusal = refusal
  }
}
// A declaration, not an arrow, so the compiler knows the code after a refusal is unreachable.
function refuse(code: CigarRecordRefusalCode, params: Readonly<Record<string, string | number>> = {}): never {
  throw new Refusal(cigarRecordRefusal(code, params))
}
const refusedBy = (error: unknown): CigarRecordRefusal => (error instanceof Refusal ? error.refusal : cigarRecordRefusal('unread'))

// ── the words ───────────────────────────────────────────────────────────────

const utf8 = new TextEncoder()
const FIELDS: ReadonlySet<string> = new Set(CIGAR_RECORD_FIELDS)
// Control characters, and the direction embeddings, overrides and isolates that
// make text read in one order and render in another (recipe-template.ts).
const CONTROL = /[\u0000-\u001f\u007f]/
const BIDI = /[‪-‮⁦-⁩]/

const clip = (value: string, max = 40): string => (value.length > max ? `${value.slice(0, max)}…` : value)

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === null
}

/** Bytes from any realm: a test runner's TextEncoder and its Uint8Array need not be the same class. */
const isBytes = (value: unknown): value is Uint8Array =>
  value instanceof Uint8Array || Object.prototype.toString.call(value) === '[object Uint8Array]'

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.byteLength === b.byteLength && a.every((byte, at) => byte === b[at])

/** What a folded word is made of: letters and digits of any script and the marks standing on them, in runs joined by single hyphens. */
const WORD = /^[\p{L}\p{N}\p{M}]+(?:-[\p{L}\p{N}\p{M}]+)*$/u

/**
 * One word as a record holds it: the fold of what was written (`foldValue`),
 * or '' when what was written is not a word. A word is letters and digits of
 * any script, with the marks that stand on them, joined by single hyphens, at
 * most 80 long, and already its own fold: so folding a record's word again
 * changes nothing, and a record's word, a starter value's id and a community
 * value's text all meet at one key.
 *
 * Text that folds to anything else is no word: nothing at all; symbols alone,
 * which the fold leaves as they were (a value in a list, never a word a cigar
 * is known by); or writing whose fold is not yet its own fold, which would be
 * two spellings of one cigar. It is refused, never bent into a word nobody
 * wrote.
 */
export const cigarWord = (written: unknown): string => {
  if (typeof written !== 'string') return ''
  const word = foldValue(written)
  return word.length <= L.word && WORD.test(word) && foldValue(word) === word ? word : ''
}

/** No half of a surrogate pair standing alone: text that is the same text after it has been bytes. */
const wellFormed = (text: string): boolean => {
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i)
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = text.charCodeAt(i + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false
      i++
    } else if (unit >= 0xdc00 && unit <= 0xdfff) return false
  }
  return true
}

/**
 * One word as someone wrote it, the way a shared list carries a value
 * (journal/choices/choice-list.ts `storedValue`): one line, not blank, single
 * spaces and none at either end, no control character or direction override,
 * at most 80 long.
 */
const isWrittenWord = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= L.word
  && value === value.trim().replace(/\s+/g, ' ') && !CONTROL.test(value) && !BIDI.test(value) && wellFormed(value)

/** The fields of a cigar in the record's order, the ones that are there. */
const spelled = <T extends CigarWords | CigarRecordDocument>(cigar: T): T => {
  const out: Record<string, string> = {}
  for (const field of CIGAR_RECORD_FIELDS) {
    const value = cigar[field]
    if (value !== undefined) out[field] = value
  }
  return out as unknown as T
}

function readWords(value: unknown): { words: CigarWords; record: CigarRecordDocument } {
  if (!isPlainObject(value)) return refuse('notObject')
  for (const name of Object.keys(value)) if (!FIELDS.has(name)) refuse('unknownField', { key: clip(name) })
  const words: Record<string, string> = {}
  const record: Record<string, string> = {}
  for (const field of CIGAR_RECORD_FIELDS) {
    const written = value[field]
    // Absent means not said. Nothing else does: an empty word is refused, never read as absent.
    if (written === undefined) continue
    if (typeof written !== 'string') refuse('notText', { field })
    if (!isWrittenWord(written)) refuse('notLine', { field, max: L.word })
    const word = cigarWord(written)
    if (!word) refuse('notWord', { field })
    words[field] = written
    record[field] = word
  }
  if (record['brand'] === undefined) refuse('noBrand')
  return { words: Object.freeze(words) as unknown as CigarWords, record: Object.freeze(record) as unknown as CigarRecordDocument }
}

/**
 * Read the inline form: a cigar as someone wrote it. Answers the words as they
 * were written, in the record's order, and the record they fold to. Refused,
 * with a code, for anything that is not the five words: an unknown field, a
 * word that is not text, a word not written as one clean line, a word that
 * folds to no word, or no brand. Never throws.
 */
export function readCigarWords(value: unknown): ReadCigarWords {
  try {
    const { words, record } = readWords(value)
    return { ok: true, words, record }
  } catch (error) { return { ok: false, refusal: refusedBy(error) } }
}

/** The inline form in its one spelling: the words in the record's order, the ones that are there. It checks nothing. */
export const cigarWordsSpelled = (words: CigarWords): CigarWords => spelled(words)

// ── writing ─────────────────────────────────────────────────────────────────

/**
 * The canonical bytes of a record: the self-declaring key, then the words in
 * one order, the ones that are there, no whitespace. One cigar is one
 * signature (I1). It carries no salt. It checks nothing; `parseCigarRecord`
 * does.
 */
export function cigarRecordBytes(record: CigarRecordDocument): Uint8Array {
  return utf8.encode(JSON.stringify({ [CIGAR_RECORD_KEY]: 1, ...spelled(record) }))
}

/**
 * The record of a cigar as someone wrote it, with the signature it has and the
 * bytes that hash to it. This is how the inline form hashes: by the record it
 * folds to, so it names the signature the held resource has. Never throws.
 */
export async function makeCigarRecord(written: unknown): Promise<MadeCigarRecord> {
  try {
    const { record } = readWords(written)
    const bytes = cigarRecordBytes(record)
    if (bytes.byteLength > L.bytes) refuse('tooLarge', { max: L.bytes })
    const sig = await SignatureService.sign(exact(bytes))
    return { ok: true, record: Object.freeze({ ...record, sig }), sig, bytes }
  } catch (error) { return { ok: false, refusal: refusedBy(error) } }
}

// ── reading ─────────────────────────────────────────────────────────────────

/**
 * Read a record from its bytes. Strict: at most 2 KB, the self-declaring key
 * and the five words and nothing else, a brand, every word already its own
 * fold, no salt, and spelled exactly as `cigarRecordBytes` spells it. Pass the
 * signature the bytes were held under and a mismatch is refused too (S3).
 * Never throws.
 */
export async function parseCigarRecord(bytes: Uint8Array, expectedSig?: string): Promise<ParsedCigarRecord> {
  try {
    if (!isBytes(bytes)) refuse('notBytes')
    if (bytes.byteLength > L.bytes) refuse('tooLarge', { max: L.bytes })
    const sig = await SignatureService.sign(exact(bytes))
    if (expectedSig !== undefined && sig !== expectedSig) refuse('sigMismatch')
    let text: string
    try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) } catch { return refuse('notUtf8') }
    let doc: unknown
    try { doc = JSON.parse(text) } catch { return refuse('notJson') }
    if (!isPlainObject(doc)) return refuse('notObject')
    if (doc[CIGAR_RECORD_KEY] !== 1) refuse('version', { key: CIGAR_RECORD_KEY })
    // Said before "unknown field", so the reason is the rule: a cigar is meant to be guessed.
    if (Object.hasOwn(doc, 'salt')) refuse('salted')
    const record: Record<string, string> = {}
    for (const name of Object.keys(doc)) {
      if (name === CIGAR_RECORD_KEY) continue
      if (!FIELDS.has(name)) refuse('unknownField', { key: clip(name) })
      const word = doc[name]
      if (typeof word !== 'string') refuse('notText', { field: name })
      // Never folded here: bytes that hold another spelling are another signature.
      // An empty word is no word, and it is not read as "not said" either.
      if (!word || cigarWord(word) !== word) refuse('notFolded', { field: name })
      record[name] = word as string
    }
    if (record['brand'] === undefined) refuse('noBrand')
    const read = spelled(record as unknown as CigarRecordDocument)
    if (!sameBytes(cigarRecordBytes(read), bytes)) refuse('spelling')
    return { ok: true, record: Object.freeze({ ...read, sig }), sig }
  } catch (error) { return { ok: false, refusal: refusedBy(error) } }
}
