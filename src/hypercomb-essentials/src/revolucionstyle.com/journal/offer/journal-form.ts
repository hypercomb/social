// revolucionstyle.com/journal/offer/journal-form.ts
//
// WHAT A PHONE IS ASKED TO FILL (W1-08; documentation/open-entry-pools.md,
// "The opening record").
//
// An open entry pool names a TEMPLATE by signature: the thing a poster fills,
// put on the host when the pool opens and read back by the phone that scans
// the code. Recipe's template is a recipe layout. The journal's is this form:
// one small JSON document, one signature (I1), saying which aspect words a
// poster may answer and which marks they may set:
//
//   { "journal:form": 1, "aspects": [<word>, ...], "ratings": [<word>, ...] }
//
// The words are the journal's own (journal-document.ts `isJournalWord`), in
// the order the page offers them. What a phone posts is a words-only entry
// (journal-document.ts `makeJournalPost`) whatever the form says: the form
// chooses the parts on the rail, it never changes what an entry is.
//
// The words the form offers by default are data (post-form.json), never a
// list in code: changing what a phone is offered is an edit to that file.
//
// THE MEANING CHECK. A phone handed a code reads the pool's opening record
// and must refuse a code that is not for the journal, as recipe's post bee
// refuses one that is not for a recipe (recipe/recipe-post.drone.ts, the
// `record.meaning !== RECIPE_ENTRY_MEANING` check). `takesJournalPosts` is
// that check's twin, and `journalPostForm` adds the form: the template the
// record names, read strictly by its own bytes.
//
// STRICT. A form arrives from a host. It is refused for anything the format
// does not say, and its bytes must be spelled exactly as `journalFormBytes`
// spells them, so one form is one signature.
//
// Pure: no DOM, no network, no storage. It exports and never registers.

import { SignatureService, isSignature } from '@hypercomb/core'
import { JOURNAL_LIMITS, isJournalWord } from '../entry/journal-document.js'
import { JOURNAL_ENTRY_MEANING } from '../entry/journal-row.js'
import DEFAULT_FORM from './post-form.json'
import { en as ENGLISH } from './words/words.json'
import { journalWord } from '../words/journal-words.js'

/** The self-declaring key of a form; its value is the format version. */
export const JOURNAL_FORM_KEY = 'journal:form'

export const JOURNAL_FORM_LIMITS = Object.freeze({
  /** A form, in bytes: small enough to read back as a stranger would before a pool opens. */
  bytes: 4 * 1024,
  /** Aspect words one form offers: as many as one entry may answer. */
  aspects: JOURNAL_LIMITS.aspects,
  /** Rating words one form offers: as many as one entry may carry. */
  ratings: JOURNAL_LIMITS.ratings,
})

/** What a phone is asked to fill: the aspect words and the rating words, in the order offered. */
export interface JournalFormDocument {
  readonly aspects: readonly string[]
  readonly ratings: readonly string[]
}

export interface JournalForm extends JournalFormDocument {
  /** sha256 of the canonical bytes: the template's signature. */
  readonly sig: string
}

/** Why a form was refused: one code, never prose. */
export type JournalFormRefusal = 'bytes' | 'json' | 'version' | 'field' | 'word' | 'repeated' | 'count' | 'spelling' | 'signature'

export type ParsedJournalForm =
  | { readonly ok: true; readonly form: JournalForm; readonly sig: string; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly refusal: JournalFormRefusal }

/** Why a code is not one this page takes: not the journal's meaning, or a form that does not read. */
export type JournalPostCheck =
  | { readonly ok: true; readonly form: JournalForm }
  | { readonly ok: false; readonly refusal: 'meaning' | 'form' }

// ── words ───────────────────────────────────────────────────────────────────

/** Every word this directory says, by its key. */
export type OfferWordKey = keyof typeof ENGLISH

const fill = (text: string, params?: Record<string, string | number>): string =>
  text.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name: string) => (params && name in params ? String(params[name]) : token))

/**
 * The offer's word for a key, in the language the hive is speaking; its
 * English from this directory's own fragment where no language service
 * answers (chrome-words.ts, the same rule).
 */
export function offerWord(key: OfferWordKey, params?: Record<string, string | number>): string {
  const said = journalWord(key, params)
  return said !== key ? said : fill(ENGLISH[key], params)
}

// ── the rules ───────────────────────────────────────────────────────────────

const utf8 = new TextEncoder()
const FORM_KEYS: ReadonlySet<string> = new Set([JOURNAL_FORM_KEY, 'aspects', 'ratings'])

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

const isBytes = (value: unknown): value is Uint8Array =>
  value instanceof Uint8Array || Object.prototype.toString.call(value) === '[object Uint8Array]'

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.byteLength === b.byteLength && a.every((byte, at) => byte === b[at])

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === null
}

/** A list of words, each once, at most `max`: the words, or why not. */
const wordsOf = (value: unknown, max: number): readonly string[] | JournalFormRefusal => {
  if (!Array.isArray(value)) return 'field'
  if (value.length > max) return 'count'
  if (!value.every(isJournalWord)) return 'word'
  if (new Set(value).size !== value.length) return 'repeated'
  return Object.freeze([...value])
}

/** The form an object says, or why it says none. */
function readForm(doc: Record<string, unknown>): JournalFormDocument | JournalFormRefusal {
  if (doc[JOURNAL_FORM_KEY] !== 1) return 'version'
  for (const name of Object.keys(doc)) if (!FORM_KEYS.has(name)) return 'field'
  const aspects = wordsOf(doc['aspects'], JOURNAL_FORM_LIMITS.aspects)
  if (typeof aspects === 'string') return aspects
  const ratings = wordsOf(doc['ratings'], JOURNAL_FORM_LIMITS.ratings)
  if (typeof ratings === 'string') return ratings
  return Object.freeze({ aspects, ratings })
}

// ── writing and reading ─────────────────────────────────────────────────────

/** The canonical bytes of a form: its key, the aspects, the ratings, in that order, no whitespace. It checks nothing. */
export function journalFormBytes(doc: JournalFormDocument): Uint8Array {
  return utf8.encode(JSON.stringify({ [JOURNAL_FORM_KEY]: 1, aspects: [...doc.aspects], ratings: [...doc.ratings] }))
}

/**
 * Read a form from its bytes. Strict: at most 4 KB, the key and the two lists
 * and nothing else, every word a journal word once, and spelled exactly as
 * `journalFormBytes` spells it. Pass the signature the record names and a
 * mismatch is refused (S3). Never throws.
 */
export async function parseJournalForm(bytes: Uint8Array, expectedSig?: string): Promise<ParsedJournalForm> {
  try {
    if (!isBytes(bytes) || bytes.byteLength > JOURNAL_FORM_LIMITS.bytes) return { ok: false, refusal: 'bytes' }
    const sig = await SignatureService.sign(exact(bytes))
    if (expectedSig !== undefined && sig !== expectedSig) return { ok: false, refusal: 'signature' }
    let doc: unknown
    try { doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) } catch { return { ok: false, refusal: 'json' } }
    if (!isPlainObject(doc)) return { ok: false, refusal: 'json' }
    const read = readForm(doc)
    if (typeof read === 'string') return { ok: false, refusal: read }
    if (!sameBytes(journalFormBytes(read), bytes)) return { ok: false, refusal: 'spelling' }
    return { ok: true, form: Object.freeze({ ...read, sig }), sig, bytes }
  } catch { return { ok: false, refusal: 'bytes' } }
}

/** Make a form: checked as a reader would check it, then spelled. Never throws. */
export async function makeJournalForm(doc: JournalFormDocument): Promise<ParsedJournalForm> {
  try {
    if (!isPlainObject(doc)) return { ok: false, refusal: 'json' }
    const read = readForm({ [JOURNAL_FORM_KEY]: 1, aspects: doc.aspects, ratings: doc.ratings })
    if (typeof read === 'string') return { ok: false, refusal: read }
    return await parseJournalForm(journalFormBytes(read))
  } catch { return { ok: false, refusal: 'bytes' } }
}

/** The form a phone is offered by default: post-form.json, spelled. */
export const defaultJournalForm = (): Promise<ParsedJournalForm> =>
  makeJournalForm({ aspects: DEFAULT_FORM.aspects, ratings: DEFAULT_FORM.ratings })

// ── the leader's templates, and the phone's check ───────────────────────────

/**
 * The templates a leader may open a journal pool for (pools/open-entries-forms.ts
 * `EntryForm.templates`): the default form, by its own bytes, named in the
 * leader's language. Opening the pool sends those bytes to the host.
 */
export async function journalFormTemplates(): Promise<readonly { sig: string; name: string; bytes: Uint8Array }[]> {
  const made = await defaultJournalForm()
  return made.ok ? [{ sig: made.sig, name: offerWord('journal.offer.form.name'), bytes: made.bytes }] : []
}

/**
 * Is this pool for journal entries? The twin of recipe's post-page check:
 * an opening record whose meaning is not `journal:entry` is a code this page
 * cannot take, whatever else it names.
 */
export const takesJournalPosts = (record: { readonly meaning?: unknown } | null | undefined): boolean =>
  record?.meaning === JOURNAL_ENTRY_MEANING

/**
 * What a phone checks before it draws the form: the record is for the
 * journal, and the template it names reads as a journal form by its own
 * bytes. `template` is the bytes read from the pool's host (null when they
 * did not arrive). Never throws.
 */
export async function journalPostForm(
  record: { readonly meaning?: unknown; readonly template?: unknown } | null | undefined,
  template: Uint8Array | null | undefined,
): Promise<JournalPostCheck> {
  if (!takesJournalPosts(record)) return { ok: false, refusal: 'meaning' }
  const named = record?.template
  if (!isSignature(named) || !template) return { ok: false, refusal: 'form' }
  const read = await parseJournalForm(template, named)
  return read.ok ? { ok: true, form: read.form } : { ok: false, refusal: 'form' }
}

/** The sentence a phone says for a code it refused (`journalPostForm`). */
export const journalPostRefusalWords = (refusal: 'meaning' | 'form'): string =>
  offerWord(refusal === 'meaning' ? 'journal.offer.post.meaning' : 'journal.offer.post.form')
