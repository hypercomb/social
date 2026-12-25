// revolucionstyle.com/journal/entry/journal-document.ts
//
// ONE SMOKE IS ONE DOCUMENT (CT3, documentation/cigar-journal-master-plan.md).
//
// A journal entry is one JSON document with one signature (I1), complete alone
// (A1). Its tile's layer names it in the `journal` slot, so a change is a new
// document and a commit, and undo comes free (H2):
//
//   { "journal": 1, when, cigar?, setting?, words?, aspects?, ratings?,
//     minutes?, photos?, clips?, band?, salt }
//
//   when     the smoke's time, whole seconds
//   cigar    the cigar's record, by signature (cigar/cigar-record.ts)
//   setting  the room it is shown in: a setting's word, or a kept setting's
//            record by signature
//   words    what was written on the sheet: plain text, by signature
//   aspects  what the page was told, keyed by aspect word. A word holds a list
//            of answers (a flavour is several; a vitola is a list of one), and
//            each answer is a starter value's id when one exists, otherwise
//            the text as typed (journal/choices/choice-list.ts `storedValue`).
//            Plain text either way; an id is its own fold, so no mark tells
//            them apart.
//   ratings  marks set by hand, keyed by word: whole numbers, 1 to 5
//   minutes  how long it burned
//   photos   pictures of it, by signature
//   clips    videos and voice notes of it (D-55), keyed by the place in the
//            smoke they belong to: `whole`, or a third (`first`, `second`,
//            `final`). Each is a clip record by signature
//            (journal/clips/clip-record.ts), which names the media. A place
//            this build does not know is kept as it is, and shown with the
//            whole smoke (`journalClipPlace`).
//   band     the band of the cigar that was smoked: one picture of it, slipped
//            off and pressed flat, by signature. The cigar wears it in place
//            of the house's bands (decor/kit/parts/band/band-own.ts).
//   salt     16 random bytes as hex
//
// Whatever can be shared, cached or versioned is a signature, never inline
// (I2): the cigar, the words, every picture, every clip, the band.
//
// AN ENTRY WITH NO CLIP IS THE ENTRY IT ALWAYS WAS. `clips` is spelled only
// when it holds one, between `photos` and `salt`, so every entry written
// before it keeps its bytes and its signature. A build from before clips
// refuses an entry that has one (`unknownField`) and leaves it as it is.
// `band` is the same: spelled only when the entry has one, between `clips`
// and `salt`.
//
// ── THE SALT ────────────────────────────────────────────────────────────────
//
// A new entry is for its writer alone. But a signature is a hash, and a hash
// of something guessable confirms the guess: an entry is a time, a cigar out
// of a short list and a few answers out of short lists, so without a salt
// anyone who saw its signature could rebuild it by trying (the confirmation
// oracle of hypercomb-core content-cipher.ts). Every entry therefore carries
// 16 random bytes, and one without them is refused. The salt is 32 hex, never
// 64: a 64-hex string is a signature to every reader that follows them.
//
// A cigar record is the opposite case and carries none (cigar-record.ts).
//
// ── TWO FORMS, ONE SIGNATURE ────────────────────────────────────────────────
//
//   HELD        the document above: what a hive keeps and a tile names.
//   WORDS ONLY  what a phone posts. A poster the host does not admit cannot
//               upload a resource, and must not be able to make a reader's
//               browser ask for one, so its entry names NO signature: the
//               cigar is its five words as written, the words are their text,
//               and there are no pictures.
//
//                 { "journal": 1, when, cigar?: { brand, ... }, setting?,
//                   words?: { "text": "..." }, aspects?, ratings?, minutes?,
//                   salt }
//
// The words-only form is not a second entry. It resolves to the held form:
// the cigar's words fold to its record and that record's signature, the text
// is the words resource and its signature. THE ENTRY'S SIGNATURE IS ALWAYS THE
// HASH OF ITS HELD FORM, whichever form it travelled in (`parseJournalPost`).
// So a post brought home is the entry the room would have written, under the
// same name, and its row is the same row (journal-row.ts).
//
// ── STRICT ──────────────────────────────────────────────────────────────────
//
// An entry may arrive from a stranger's host. Both readers refuse what the
// format does not say, with a code, and never mend. The bytes must be spelled
// exactly as the writers here spell them (the rule of pools/open-entries.ts
// `parseEntryRecord`): one entry is one spelling, one signature.
//
// The writers ORDER AND OMIT and do nothing else: keys go in one order, and an
// answer that was not given (an absent field, an aspect with no answers, an
// empty list) is left out. No value is ever rewritten, trimmed or dropped for
// being wrong. Absent means not said; nothing in the format stands for "not
// said", so a rating of 0 or an empty answer is refused.
//
// A refusal is a CODE with what fills its holes (field names and numbers), the
// shape of recipe/recipe-template.ts. Its sentence belongs to the journal's
// words (`journal.refusal.<code>`), not to this file; the codes are kept here
// as a list (`JOURNAL_REFUSAL_CODES`) so whoever keeps the words can walk it
// and owe no sentence unknowingly.
//
// Pure: no DOM, no network, no storage, no IoC. It exports and never registers.

import { CANON_ALPHABET, SignatureService, isSignature, moleculeKey } from '@hypercomb/core'
import { cigarRecordBytes, cigarWordsSpelled, readCigarWords, type CigarWords } from '../../cigar/cigar-record.js'
import { foldValue } from '../../cigar/cigar-words.js'

/** The self-declaring key of an entry document; its value is the format version. */
export const JOURNAL_KEY = 'journal'
/** The layer slot holding the entry document's signature, newest last. Names only: the entry store declares it. */
export const JOURNAL_SLOT = 'journal'

/** The entry's own fields a page or the scene sets by name, beside its words:
 *  the cigar smoked (a record's signature), the minutes it lasted, the photos.
 *  Named here, where the document is, so nothing else spells them. */
export const JOURNAL_ENTRY_FIELDS = Object.freeze({ cigar: 'cigar', minutes: 'minutes', photos: 'photos', clips: 'clips', band: 'band' } as const)

/** The places in a smoke a clip belongs to that this build knows: the whole smoke, then its thirds in the order smoked. */
export const JOURNAL_CLIP_PLACES = Object.freeze(['whole', 'first', 'second', 'final'] as const)
export type JournalClipPlace = (typeof JOURNAL_CLIP_PLACES)[number]
/** The place a clip belongs to when it belongs to no third. */
export const JOURNAL_CLIP_WHOLE: JournalClipPlace = 'whole'

export const JOURNAL_LIMITS = Object.freeze({
  /** A held document, in bytes. */
  documentBytes: 32 * 1024,
  /** A words-only document, in bytes: never more than one open-entry member (pools/open-entries.ts `ENTRY_LIMITS.memberBytes`). */
  postBytes: 4096,
  /** The latest `when`: the last second of the year 9999. A time in milliseconds is past it, and refused. */
  when: 253_402_300_799,
  /** An aspect word, a rating word or a setting word, in UTF-16 units. */
  word: 40,
  /** Aspect words one entry answers. */
  aspects: 32,
  /** Answers under one aspect word. */
  values: 32,
  /** One answer, in UTF-16 units. */
  value: 120,
  /** Rating words one entry carries. */
  ratings: 12,
  /** The highest mark. The lowest is 1; a mark not set is absent. */
  rating: 5,
  /** Burn time: up to a day. */
  minutes: 24 * 60,
  photos: 24,
  /** Videos and voice notes in one entry, over all its places. */
  clips: 8,
  /** The words on the sheet, in UTF-16 units. */
  text: 20_000,
})

const L = JOURNAL_LIMITS

// ── types ───────────────────────────────────────────────────────────────────

/** The held form, as its writer gives it. `journalDocumentBytes` writes it; `parseJournalDocument` reads it back. */
export interface JournalDocument {
  /** The smoke's time: whole seconds since 1970. */
  readonly when: number
  /** The cigar's record, by signature. */
  readonly cigar?: string
  /** The room it is shown in: a setting's word, or a kept setting's record by signature. */
  readonly setting?: string
  /** The words on the sheet: plain text, by signature (`journalWords`). */
  readonly words?: string
  /** Answers by aspect word, each a starter id or the text as typed, in the order given. */
  readonly aspects?: Readonly<Record<string, readonly string[]>>
  /** Marks by word: whole numbers from 1 to `JOURNAL_LIMITS.rating`. */
  readonly ratings?: Readonly<Record<string, number>>
  /** Burn time, whole minutes. */
  readonly minutes?: number
  /** Pictures, by signature, in the order given. */
  readonly photos?: readonly string[]
  /** Videos and voice notes, by the place in the smoke they belong to: each a clip record's signature, in the order given. */
  readonly clips?: Readonly<Record<string, readonly string[]>>
  /** The band of the cigar that was smoked: one picture, by signature. */
  readonly band?: string
  /** 32 lowercase hex (`newJournalSalt`). */
  readonly salt: string
}

export interface Journal extends JournalDocument {
  /** sha256 of the held form's canonical bytes: the entry's one signature. */
  readonly sig: string
}

/** The words-only form: the same smoke, naming no signature. `journalPostBytes` writes it; `parseJournalPost` reads it back. */
export interface JournalPostDocument {
  readonly when: number
  /** The cigar as written: its five words (cigar/cigar-record.ts). */
  readonly cigar?: CigarWords
  /** A setting's word, never a record. */
  readonly setting?: string
  /** The words on the sheet, themselves. */
  readonly words?: { readonly text: string }
  readonly aspects?: Readonly<Record<string, readonly string[]>>
  readonly ratings?: Readonly<Record<string, number>>
  readonly minutes?: number
  readonly salt: string
}

/** An atom the held form names that a words-only document carried in words: its bytes, and the signature they hash to. */
export interface JournalAtom {
  readonly of: 'cigar' | 'words'
  readonly sig: string
  readonly bytes: Uint8Array
}

/**
 * Every code an entry or a row is refused with (journal-row.ts says the same
 * kind). Data, not only a type: a reader walks it to know each sentence it
 * owes (`journal.refusal.<code>`), and the type below is derived from it, so
 * no refusal can be said that is not listed.
 */
export const JOURNAL_REFUSAL_CODES = Object.freeze([
  'notBytes', 'tooLarge', 'notUtf8', 'notJson', 'notObject', 'sigMismatch',
  'version', 'unknownField', 'when', 'notSignature', 'setting', 'notWordsOnly',
  'cigar', 'notProse', 'notMap', 'notList', 'notWord', 'notLine', 'repeated',
  'tooMany', 'rating', 'minutes', 'salt', 'name', 'spelling', 'unread',
] as const)

/** Why an entry or a row was refused, as a code a reader puts into its own language. */
export type JournalRefusalCode = (typeof JOURNAL_REFUSAL_CODES)[number]

export interface JournalRefusal {
  readonly code: JournalRefusalCode
  /** The i18n key of its sentence: `journal.refusal.<code>`. */
  readonly key: string
  /** What fills the sentence's {holes}: field names and numbers, never prose. */
  readonly params: Readonly<Record<string, string | number>>
}

export type ParsedJournal =
  | { readonly ok: true; readonly journal: Journal; readonly sig: string }
  | { readonly ok: false; readonly refusal: JournalRefusal }

/** A held document made: what was read back, its signature, and the bytes that hash to it. */
export type MadeJournal =
  | { readonly ok: true; readonly journal: Journal; readonly sig: string; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly refusal: JournalRefusal }

/** A words-only document read: the entry it IS, in its held form. */
export interface JournalPostRead {
  readonly ok: true
  /** The held form, under the entry's signature. */
  readonly journal: Journal
  /** The entry's signature: the hash of `bytes`, never of the words-only text. */
  readonly sig: string
  /** The held form's canonical bytes: what a hive keeps under `sig`. */
  readonly bytes: Uint8Array
  /** What the held form names that arrived in words: the cigar's record, the words. Kept before the entry that names them (T1). */
  readonly closure: readonly JournalAtom[]
  /** The document as it was written: the cigar's own spelling, the text. */
  readonly said: JournalPostDocument
}

export type ParsedJournalPost = JournalPostRead | { readonly ok: false; readonly refusal: JournalRefusal }

/** A words-only document made: what `parseJournalPost` answers, and the text a member carries as its `content`. */
export type MadeJournalPost =
  | (JournalPostRead & { readonly content: string })
  | { readonly ok: false; readonly refusal: JournalRefusal }

export type JournalWordsMade =
  | { readonly ok: true; readonly sig: string; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly refusal: JournalRefusal }

// ── refusing ────────────────────────────────────────────────────────────────

/** A refusal by its code. Shared with journal-row.ts, whose refusals are the same kind. */
export const journalRefusal = (code: JournalRefusalCode, params: Readonly<Record<string, string | number>> = {}): JournalRefusal =>
  Object.freeze({ code, key: `journal.refusal.${code}`, params: Object.freeze({ ...params }) })

class Refusal extends Error {
  readonly refusal: JournalRefusal
  constructor(refusal: JournalRefusal) {
    super(refusal.code)
    this.refusal = refusal
  }
}
// A declaration, not an arrow, so the compiler knows the code after a refusal is unreachable.
function refuse(code: JournalRefusalCode, params: Readonly<Record<string, string | number>> = {}): never {
  throw new Refusal(journalRefusal(code, params))
}
const refusedBy = (error: unknown): JournalRefusal => (error instanceof Refusal ? error.refusal : journalRefusal('unread'))

// ── the rules ───────────────────────────────────────────────────────────────

const utf8 = new TextEncoder()
const SALT = /^[0-9a-f]{32}$/
// Control characters, and the direction embeddings, overrides and isolates that
// make text read in one order and render in another (recipe-template.ts).
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/
const BIDI = /[‪-‮⁦-⁩]/
// Every name an object already answers to, and `prototype`: refused as a word,
// so no lookup by word finds an inherited member where an answer was meant.
const FORBIDDEN_WORDS: ReadonlySet<string> = new Set([...Object.getOwnPropertyNames(Object.prototype), 'prototype'])
const DOCUMENT_KEYS: ReadonlySet<string> = new Set([JOURNAL_KEY, 'when', 'cigar', 'setting', 'words', 'aspects', 'ratings', 'minutes', 'photos', 'clips', 'band', 'salt'])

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
const sign = (bytes: Uint8Array): Promise<string> => SignatureService.sign(exact(bytes))
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.byteLength === b.byteLength && a.every((byte, at) => byte === b[at])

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
 * A word an entry is keyed by (an aspect, a rating) or names a setting with:
 * what a tile of that name folds to (`moleculeKey`), so it is the trait's own
 * word. Letters and digits of any script joined by single hyphens, starting
 * with a letter, at most 40 long, and never a name every object answers to.
 */
export const isJournalWord = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= L.word
  && CANON_ALPHABET.test(value) && /^\p{L}/u.test(value) && moleculeKey(value) === value && !FORBIDDEN_WORDS.has(value)

/**
 * One answer as an entry keeps it, the way a shared list carries a value
 * (choice-list.ts `storedValue`): one line, not blank, single spaces and none
 * at either end, no control character or direction override, at most 120 long.
 */
export const isJournalValue = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= L.value
  && value === value.trim().replace(/\s+/g, ' ') && !CONTROL.test(value) && !BIDI.test(value) && wellFormed(value)

/**
 * The words on a sheet as they are kept: not blank, nothing but line feeds and
 * tabs for control, no carriage return, no direction override, no trailing
 * whitespace (the rule the scene already keeps a page by), at most 20,000 long.
 */
export const isJournalText = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= L.text && value.trim().length > 0
  && value === value.replace(/\s+$/, '') && !CONTROL.test(value) && !value.includes('\r') && !BIDI.test(value) && wellFormed(value)

const isWhen = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= L.when

const whole = (value: unknown, least: number, most: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= least && value <= most

/** 16 random bytes as 32 lowercase hex: a fresh entry's salt. Draw a new one for every document written. */
export const newJournalSalt = (): string =>
  [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('')

/**
 * Whether bytes this build refused with `code` are an entry a NEWER version
 * of the journal wrote: one that declares a later format number, or this
 * format with a field this build does not know. Bytes that do not declare
 * themselves an entry at all are refused with the same word as a later
 * format (`version`) and are NOT one: only a whole number above this
 * format's says "later".
 */
export function journalWrittenLater(bytes: Uint8Array, code: string): boolean {
  if (code === 'unknownField') return true
  if (code !== 'version') return false
  try {
    const doc: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    const declared = doc && typeof doc === 'object' && !Array.isArray(doc) ? (doc as Record<string, unknown>)[JOURNAL_KEY] : undefined
    return typeof declared === 'number' && Number.isSafeInteger(declared) && declared > 1
  } catch { return false }
}

// ── reading the fields ──────────────────────────────────────────────────────

const onlyDocumentKeys = (doc: Record<string, unknown>): void => {
  for (const name of Object.keys(doc)) if (!DOCUMENT_KEYS.has(name)) refuse('unknownField', { key: clip(name) })
}

/** Answers by word, in word order. An aspect with no answers is not content, and neither is a map with none. */
function readAspects(value: unknown): Readonly<Record<string, readonly string[]>> | undefined {
  if (value === undefined) return undefined
  if (!isPlainObject(value)) return refuse('notMap', { field: 'aspects' })
  const words = Object.keys(value).sort()
  if (words.length > L.aspects) refuse('tooMany', { field: 'aspects', max: L.aspects })
  const out: Record<string, readonly string[]> = {}
  for (const word of words) {
    if (!isJournalWord(word)) refuse('notWord', { field: 'aspects', key: clip(word) })
    const answers = value[word]
    if (answers === undefined) continue
    if (!Array.isArray(answers)) return refuse('notList', { field: `aspects.${word}` })
    if (answers.length > L.values) refuse('tooMany', { field: `aspects.${word}`, max: L.values })
    if (!answers.length) continue
    // One value once, however it is spelled: values meet by the value fold
    // (cigar-words.ts `foldValue`, which choice-list.ts `valueKey` joins by),
    // so "Dark Rum" beside "dark rum" is a repeat. Never the address fold a
    // WORD takes above: that one cuts at combining marks, and would call two
    // Hindi answers that differ in a vowel sign one answer.
    const seen = new Set<string>()
    answers.forEach((answer: unknown, at: number) => {
      if (!isJournalValue(answer)) refuse('notLine', { field: `aspects.${word}[${at}]`, max: L.value })
      const key = foldValue(answer)
      if (seen.has(key)) refuse('repeated', { field: `aspects.${word}` })
      seen.add(key)
    })
    out[word] = Object.freeze([...(answers as string[])])
  }
  return Object.keys(out).length ? Object.freeze(out) : undefined
}

/** Marks by word, in word order. */
function readRatings(value: unknown): Readonly<Record<string, number>> | undefined {
  if (value === undefined) return undefined
  if (!isPlainObject(value)) return refuse('notMap', { field: 'ratings' })
  const words = Object.keys(value).sort()
  if (words.length > L.ratings) refuse('tooMany', { field: 'ratings', max: L.ratings })
  const out: Record<string, number> = {}
  for (const word of words) {
    if (!isJournalWord(word)) refuse('notWord', { field: 'ratings', key: clip(word) })
    const mark = value[word]
    if (mark === undefined) continue
    if (!whole(mark, 1, L.rating)) return refuse('rating', { field: `ratings.${word}`, most: L.rating })
    out[word] = mark
  }
  return Object.keys(out).length ? Object.freeze(out) : undefined
}

function readPhotos(value: unknown): readonly string[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value)) return refuse('notList', { field: 'photos' })
  if (value.length > L.photos) refuse('tooMany', { field: 'photos', max: L.photos })
  if (!value.length) return undefined
  const seen = new Set<string>()
  value.forEach((photo: unknown, at: number) => {
    if (!isSignature(photo)) refuse('notSignature', { field: `photos[${at}]` })
    if (seen.has(photo)) refuse('repeated', { field: 'photos' })
    seen.add(photo)
  })
  return Object.freeze([...(value as string[])])
}

/**
 * Clips by place, in place order. A place is a journal word; a place with no
 * clip is not content, and neither is a map with none. At most
 * `JOURNAL_LIMITS.clips` in the entry, and no clip twice anywhere in it: one
 * recording belongs to one place.
 */
function readClips(value: unknown): Readonly<Record<string, readonly string[]>> | undefined {
  if (value === undefined) return undefined
  if (!isPlainObject(value)) return refuse('notMap', { field: 'clips' })
  const out: Record<string, readonly string[]> = {}
  const seen = new Set<string>()
  for (const place of Object.keys(value).sort()) {
    if (!isJournalWord(place)) refuse('notWord', { field: 'clips', key: clip(place) })
    const named = value[place]
    if (named === undefined) continue
    if (!Array.isArray(named)) return refuse('notList', { field: `clips.${place}` })
    named.forEach((one: unknown, at: number) => {
      if (!isSignature(one)) refuse('notSignature', { field: `clips.${place}[${at}]` })
      if (seen.has(one)) refuse('repeated', { field: 'clips' })
      seen.add(one)
      if (seen.size > L.clips) refuse('tooMany', { field: 'clips', max: L.clips })
    })
    if (named.length) out[place] = Object.freeze([...(named as string[])])
  }
  return Object.keys(out).length ? Object.freeze(out) : undefined
}

/** What both forms say the same way: the time, the answers, the marks, the minutes, the salt. */
function readShared(doc: Record<string, unknown>): Pick<JournalDocument, 'when' | 'aspects' | 'ratings' | 'minutes' | 'salt'> {
  // Said first: bytes that do not declare themselves an entry are not one, whatever else they hold.
  if (doc[JOURNAL_KEY] !== 1) refuse('version', { key: JOURNAL_KEY })
  onlyDocumentKeys(doc)
  const when = doc['when']
  if (!isWhen(when)) return refuse('when', { max: L.when })
  const aspects = readAspects(doc['aspects'])
  const ratings = readRatings(doc['ratings'])
  const minutes = doc['minutes']
  if (minutes !== undefined && !whole(minutes, 1, L.minutes)) return refuse('minutes', { max: L.minutes })
  const salt = doc['salt']
  if (typeof salt !== 'string' || !SALT.test(salt)) return refuse('salt')
  return { when, ...(aspects ? { aspects } : {}), ...(ratings ? { ratings } : {}), ...(minutes !== undefined ? { minutes } : {}), salt }
}

/** The fields in the one order a document spells them. */
const inOrder = (
  shared: ReturnType<typeof readShared>,
  parts: { cigar?: string; setting?: string; words?: string; photos?: readonly string[]; clips?: Readonly<Record<string, readonly string[]>>; band?: string },
): JournalDocument => Object.freeze({
  when: shared.when,
  ...(parts.cigar !== undefined ? { cigar: parts.cigar } : {}),
  ...(parts.setting !== undefined ? { setting: parts.setting } : {}),
  ...(parts.words !== undefined ? { words: parts.words } : {}),
  ...(shared.aspects ? { aspects: shared.aspects } : {}),
  ...(shared.ratings ? { ratings: shared.ratings } : {}),
  ...(shared.minutes !== undefined ? { minutes: shared.minutes } : {}),
  ...(parts.photos ? { photos: parts.photos } : {}),
  ...(parts.clips ? { clips: parts.clips } : {}),
  ...(parts.band !== undefined ? { band: parts.band } : {}),
  salt: shared.salt,
})

/** The held form: the cigar, the words, every picture and every clip by signature. */
function readHeld(doc: Record<string, unknown>): JournalDocument {
  const shared = readShared(doc)
  const cigar = doc['cigar']
  if (cigar !== undefined && !isSignature(cigar)) return refuse('notSignature', { field: 'cigar' })
  const setting = doc['setting']
  if (setting !== undefined && !isSignature(setting) && !isJournalWord(setting)) return refuse('setting')
  const words = doc['words']
  if (words !== undefined && !isSignature(words)) return refuse('notSignature', { field: 'words' })
  const photos = readPhotos(doc['photos'])
  const clips = readClips(doc['clips'])
  const band = doc['band']
  if (band !== undefined && !isSignature(band)) return refuse('notSignature', { field: 'band' })
  return inOrder(shared, {
    ...(cigar !== undefined ? { cigar } : {}), ...(setting !== undefined ? { setting } : {}), ...(words !== undefined ? { words } : {}),
    ...(photos ? { photos } : {}), ...(clips ? { clips } : {}), ...(band !== undefined ? { band } : {}),
  })
}

interface PostRead {
  readonly said: JournalPostDocument
  readonly held: JournalDocument
  readonly closure: readonly JournalAtom[]
}

/** The words-only form, and the held form it resolves to. It names no signature anywhere. */
async function readPost(doc: Record<string, unknown>): Promise<PostRead> {
  const shared = readShared(doc)
  const closure: JournalAtom[] = []

  let cigarWords: CigarWords | undefined
  let cigar: string | undefined
  if (doc['cigar'] !== undefined) {
    if (!isPlainObject(doc['cigar'])) return refuse('notWordsOnly', { field: 'cigar' })
    const read = readCigarWords(doc['cigar'])
    if (!read.ok) return refuse('cigar', { ...read.refusal.params, reason: read.refusal.code })
    // The inline form hashes as the record it folds to: the signature the held resource has.
    const bytes = cigarRecordBytes(read.record)
    cigarWords = read.words
    cigar = await sign(bytes)
    closure.push(Object.freeze({ of: 'cigar', sig: cigar, bytes }))
  }

  const setting = doc['setting']
  if (setting !== undefined) {
    if (isSignature(setting)) return refuse('notWordsOnly', { field: 'setting' })
    if (!isJournalWord(setting)) return refuse('setting')
  }

  let text: string | undefined
  let words: string | undefined
  if (doc['words'] !== undefined) {
    const inline = doc['words']
    if (!isPlainObject(inline)) return refuse('notWordsOnly', { field: 'words' })
    for (const name of Object.keys(inline)) if (name !== 'text') refuse('unknownField', { key: `words.${clip(name)}` })
    const written = inline['text']
    if (!isJournalText(written)) return refuse('notProse', { field: 'words.text', max: L.text })
    text = written
    const bytes = utf8.encode(written)
    words = await sign(bytes)
    closure.push(Object.freeze({ of: 'words', sig: words, bytes }))
  }

  if (doc['photos'] !== undefined) return refuse('notWordsOnly', { field: 'photos' })
  // A clip is named by signature, and a words-only post names none.
  if (doc['clips'] !== undefined) return refuse('notWordsOnly', { field: 'clips' })
  if (doc['band'] !== undefined) return refuse('notWordsOnly', { field: 'band' })

  const said: JournalPostDocument = Object.freeze({
    when: shared.when,
    ...(cigarWords ? { cigar: cigarWords } : {}),
    ...(setting !== undefined ? { setting } : {}),
    ...(text !== undefined ? { words: Object.freeze({ text }) } : {}),
    ...(shared.aspects ? { aspects: shared.aspects } : {}),
    ...(shared.ratings ? { ratings: shared.ratings } : {}),
    ...(shared.minutes !== undefined ? { minutes: shared.minutes } : {}),
    salt: shared.salt,
  })
  const held = inOrder(shared, { ...(cigar !== undefined ? { cigar } : {}), ...(setting !== undefined ? { setting } : {}), ...(words !== undefined ? { words } : {}) })
  return { said, held, closure: Object.freeze(closure) }
}

// ── writing ─────────────────────────────────────────────────────────────────

/** A map with its keys in order and its empty answers left out; undefined when nothing is left. */
const ordered = <T>(map: Readonly<Record<string, T>> | undefined, empty: (value: T) => boolean): Record<string, T> | undefined => {
  if (!map) return undefined
  const out: Record<string, T> = {}
  for (const word of Object.keys(map).sort()) {
    const value = map[word]
    if (value !== undefined && !empty(value)) out[word] = value
  }
  return Object.keys(out).length ? out : undefined
}

const spell = (doc: JournalDocument | JournalPostDocument): string => {
  const { cigar, words } = doc
  const aspects = ordered(doc.aspects, answers => answers.length === 0)
  const ratings = ordered(doc.ratings, () => false)
  const photos = (doc as JournalDocument).photos
  const clips = ordered((doc as JournalDocument).clips, named => named.length === 0)
  return JSON.stringify({
    [JOURNAL_KEY]: 1,
    when: doc.when,
    ...(cigar !== undefined ? { cigar: typeof cigar === 'string' ? cigar : cigarWordsSpelled(cigar) } : {}),
    ...(doc.setting !== undefined ? { setting: doc.setting } : {}),
    ...(words !== undefined ? { words: typeof words === 'string' ? words : { text: words.text } } : {}),
    ...(aspects ? { aspects } : {}),
    ...(ratings ? { ratings } : {}),
    ...(doc.minutes !== undefined ? { minutes: doc.minutes } : {}),
    ...(photos?.length ? { photos: [...photos] } : {}),
    ...(clips ? { clips } : {}),
    ...((doc as JournalDocument).band !== undefined ? { band: (doc as JournalDocument).band } : {}),
    salt: doc.salt,
  })
}

/**
 * The canonical bytes of a held document: fields in one order, answers and
 * marks in word order, what was not said left out, no whitespace. The same
 * entry is the same signature however it was put together (I1). It orders and
 * omits; it checks nothing. `parseJournalDocument` checks.
 */
export function journalDocumentBytes(doc: JournalDocument): Uint8Array {
  return utf8.encode(spell(doc))
}

/** The canonical bytes of a words-only document, spelled by the same rule. It checks nothing; `parseJournalPost` does. */
export function journalPostBytes(doc: JournalPostDocument): Uint8Array {
  return utf8.encode(spell(doc))
}

/**
 * A document as its writer handed it over, said the way its bytes would say
 * it: with the format's key, and without the signature a read one carries
 * (that is derived, never content).
 */
const contentOf = (doc: unknown): Record<string, unknown> => {
  if (!isPlainObject(doc)) return refuse('notObject')
  const content: Record<string, unknown> = { [JOURNAL_KEY]: 1, ...doc }
  delete content['sig']
  return content
}

/**
 * Make a held document: checked as a reader would check it, then spelled.
 * Answers the entry, its signature, and the bytes that hash to it. Nothing
 * malformed is ever spelled: an unknown field, a wrong value or a missing salt
 * is refused with its code, never dropped or mended. A `Journal` that was read
 * may be handed back with a field changed; its `sig` is not content. Never
 * throws.
 */
export async function makeJournalDocument(doc: JournalDocument): Promise<MadeJournal> {
  try {
    const held = readHeld(contentOf(doc))
    const bytes = journalDocumentBytes(held)
    if (bytes.byteLength > L.documentBytes) refuse('tooLarge', { max: L.documentBytes })
    const sig = await sign(bytes)
    return { ok: true, journal: Object.freeze({ ...held, sig }), sig, bytes }
  } catch (error) { return { ok: false, refusal: refusedBy(error) } }
}

const postRead = async (read: PostRead): Promise<JournalPostRead> => {
  const bytes = journalDocumentBytes(read.held)
  const sig = await sign(bytes)
  return { ok: true, journal: Object.freeze({ ...read.held, sig }), sig, bytes, closure: read.closure, said: read.said }
}

/**
 * Make a words-only document: what a phone posts. Answers the text a member
 * carries as its `content`, and everything `parseJournalPost` would answer
 * for it, the entry's signature included. Refused when it names a signature,
 * when anything in it is malformed, or when it is over one member's size.
 * Never throws.
 */
export async function makeJournalPost(doc: JournalPostDocument): Promise<MadeJournalPost> {
  try {
    const read = await readPost(contentOf(doc))
    const content = spell(read.said)
    if (utf8.encode(content).byteLength > L.postBytes) refuse('tooLarge', { max: L.postBytes })
    return { ...await postRead(read), content }
  } catch (error) { return { ok: false, refusal: refusedBy(error) } }
}

/**
 * The words on a sheet as the resource an entry names: their UTF-8 bytes, and
 * the signature those bytes hash to. The same text a words-only document
 * carries in `words.text` answers the same signature here. Refused when the
 * text is not kept as a sheet's words are (`isJournalText`). Never throws.
 */
export async function journalWords(text: unknown): Promise<JournalWordsMade> {
  try {
    if (!isJournalText(text)) refuse('notProse', { field: 'words', max: L.text })
    const bytes = utf8.encode(text)
    return { ok: true, sig: await sign(bytes), bytes }
  } catch (error) { return { ok: false, refusal: refusedBy(error) } }
}

// ── reading ─────────────────────────────────────────────────────────────────

export type OpenedJournalJson =
  | { readonly ok: true; readonly doc: Record<string, unknown>; readonly sig: string }
  | { readonly ok: false; readonly refusal: JournalRefusal }

function decode(bytes: Uint8Array): Record<string, unknown> {
  let text: string
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) } catch { return refuse('notUtf8') }
  let doc: unknown
  try { doc = JSON.parse(text) } catch { return refuse('notJson') }
  return isPlainObject(doc) ? doc : refuse('notObject')
}

async function open(bytes: Uint8Array, limit: number, expectedSig?: string): Promise<{ doc: Record<string, unknown>; sig: string }> {
  if (!isBytes(bytes)) refuse('notBytes')
  if (bytes.byteLength > limit) refuse('tooLarge', { max: limit })
  const sig = await sign(bytes)
  if (expectedSig !== undefined && sig !== expectedSig) refuse('sigMismatch')
  return { doc: decode(bytes), sig }
}

/**
 * How any journal artifact's bytes are opened, before its own fields are read:
 * bytes, no larger than `limit`, hashing to `expectedSig` when one is given
 * (S3), UTF-8, JSON, one object. Shared with journal-row.ts. Never throws.
 */
export async function openJournalJson(bytes: Uint8Array, limit: number, expectedSig?: string): Promise<OpenedJournalJson> {
  try { return { ok: true, ...await open(bytes, limit, expectedSig) } } catch (error) { return { ok: false, refusal: refusedBy(error) } }
}

/**
 * Read a held document from its bytes. Strict: anything the format does not
 * say is refused with a code, a cigar or words said inline are refused (that
 * is the words-only form), and the bytes must be spelled exactly as
 * `journalDocumentBytes` spells them. Pass the signature the bytes were held
 * under and a mismatch is refused too (S3). Never throws.
 */
export async function parseJournalDocument(bytes: Uint8Array, expectedSig?: string): Promise<ParsedJournal> {
  try {
    const { doc, sig } = await open(bytes, L.documentBytes, expectedSig)
    const held = readHeld(doc)
    if (!sameBytes(journalDocumentBytes(held), bytes)) refuse('spelling')
    return { ok: true, journal: Object.freeze({ ...held, sig }), sig }
  } catch (error) { return { ok: false, refusal: refusedBy(error) } }
}

/**
 * Read a words-only document: a member's `content`, as text or as its bytes.
 * Strict the same way, and refused when it names any signature: a cigar or
 * words by signature, a picture, a kept setting. Answers the entry it IS: its
 * held form, the signature of that held form, the bytes to keep under it, and
 * the atoms those bytes name that arrived in words. Never throws.
 */
export async function parseJournalPost(content: string | Uint8Array): Promise<ParsedJournalPost> {
  try {
    // Text that would not survive being bytes is refused before it becomes them.
    if (typeof content === 'string' && !wellFormed(content)) refuse('notUtf8')
    const bytes = typeof content === 'string' ? utf8.encode(content) : content
    const { doc } = await open(bytes, L.postBytes)
    const read = await readPost(doc)
    if (!sameBytes(journalPostBytes(read.said), bytes)) refuse('spelling')
    return await postRead(read)
  } catch (error) { return { ok: false, refusal: refusedBy(error) } }
}

// ── asking a document ───────────────────────────────────────────────────────

/**
 * Every signature a held document names: its cigar, its words, its pictures,
 * its clips' records, a kept setting. What a reader must hold to show all of
 * it. A clip's record names its own media and still (journal/clips/
 * clip-record.ts); those are the record's to name, and are not listed here.
 */
export function journalSignatures(doc: JournalDocument): string[] {
  const out = new Set<string>()
  if (isSignature(doc.cigar)) out.add(doc.cigar)
  if (isSignature(doc.words)) out.add(doc.words)
  for (const photo of doc.photos ?? []) if (isSignature(photo)) out.add(photo)
  for (const one of journalClips(doc)) out.add(one)
  if (isSignature(doc.band)) out.add(doc.band)
  if (isSignature(doc.setting)) out.add(doc.setting)
  return [...out]
}

// ── asking about its clips ──────────────────────────────────────────────────

/** The place a clip is SHOWN at: its own where this build knows it, otherwise the whole smoke. Its place in the entry is never rewritten. */
export const journalClipPlace = (place: string): JournalClipPlace =>
  (JOURNAL_CLIP_PLACES as readonly string[]).includes(place) ? place as JournalClipPlace : JOURNAL_CLIP_WHOLE

/** The places an entry holds a clip under, as it keeps them: the known ones in the order smoked, then any other in word order. */
export function journalClipPlaces(doc: Pick<JournalDocument, 'clips'>): string[] {
  const held = Object.keys(doc.clips ?? {}).filter(place => (doc.clips?.[place]?.length ?? 0) > 0)
  const known = JOURNAL_CLIP_PLACES.filter(place => held.includes(place))
  return [...known, ...held.filter(place => !(JOURNAL_CLIP_PLACES as readonly string[]).includes(place)).sort()]
}

/** Every clip an entry names, once each, by place in the order `journalClipPlaces` gives. Only signatures. */
export function journalClips(doc: Pick<JournalDocument, 'clips'>): string[] {
  const out = new Set<string>()
  for (const place of journalClipPlaces(doc)) for (const one of doc.clips?.[place] ?? []) if (isSignature(one)) out.add(one)
  return [...out]
}

/**
 * The clips SHOWN at a place, in the order given: a third's own, and for the
 * whole smoke its own followed by those of every place this build does not
 * know. Empty for a place with none.
 */
export function journalClipsAt(doc: Pick<JournalDocument, 'clips'>, place: JournalClipPlace): string[] {
  return journalClipPlaces(doc)
    .filter(held => journalClipPlace(held) === place)
    .flatMap(held => (doc.clips?.[held] ?? []).filter((one): one is string => isSignature(one)))
}

/** The word a draft holds the entry's band under, beside its other fields: `band:picture`, one signature. Never a tile's word: it has a colon, so the band trait's own word (`band`) and what a page says under it are never taken for it. */
export const JOURNAL_BAND_WORD = `${JOURNAL_ENTRY_FIELDS.band}:picture`

/** The word a draft holds a place's clips under, beside an entry's other fields: `clips:<place>`. Never a tile's word: it has a colon. */
export const clipsWord = (place: string): string => `${JOURNAL_ENTRY_FIELDS.clips}:${place}`

/** The place a draft word holds clips for, or null when it is not such a word (`clipsWord`). */
export const placeOfClipsWord = (word: unknown): string | null => {
  if (typeof word !== 'string' || !word.startsWith(`${JOURNAL_ENTRY_FIELDS.clips}:`)) return null
  const place = word.slice(JOURNAL_ENTRY_FIELDS.clips.length + 1)
  return isJournalWord(place) ? place : null
}

/** The answers an entry holds under one aspect word, in the order given. Empty for a word it does not answer, whatever the word. */
export function journalAspect(doc: Pick<JournalDocument, 'aspects'>, word: string): readonly string[] {
  const aspects = doc.aspects
  return aspects && Object.hasOwn(aspects, word) ? aspects[word] ?? [] : []
}

/**
 * Are these the same entry but for the salt? What a save asks before it
 * commits: an entry that did not change is not written again under a new salt.
 * False for anything that cannot be spelled. Never throws.
 */
export function sameJournalContent(a: JournalDocument, b: JournalDocument): boolean {
  try { return spell({ ...a, salt: '' }) === spell({ ...b, salt: '' }) } catch { return false }
}
