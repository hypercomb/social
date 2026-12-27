// revolucionstyle.com/journal/post/journal-post-entry.ts
//
// WHAT A PHONE POSTS, AND WHAT IT READS BACK (W1-09). The rules under the
// phone post page (journal-post-page.ts), with no DOM, no network and no IoC:
//
//   THE POST   what was typed on the surface, as a words-only entry
//              (journal/entry/journal-document.ts `makeJournalPost`): the
//              cigar as its words, the moment and every other aspect the form
//              offers as answers, a few lines as text, the ratings as marks.
//              An answer that is a starter value is kept as its id, anything
//              else as typed (choice-list.ts `storedValue`). A starter value
//              written as its label in the reader's language (a room token
//              pressed, or the label typed) is that value too, so a Spanish
//              phone's "Anochecer" is kept as `evening` (CT6). The member's
//              title is the cigar as written, or "A smoke"; the poster's name
//              is the member's name. A thing that would not read is refused
//              in words, naming the part it is about, never dropped quietly.
//   THE ROOM   how much of one member (4,096 bytes, the host's cap) the post
//              takes, said only when it is near or over (`journalPostMeasure`).
//   READ BACK  the pool's rows read as posts (`readRoomPosts`): the room's,
//              the ones of the same cigar (one cigar record signature, CT5),
//              and the answers people chose, joined by the fold (CT6). The
//              pool IS the room's evening, so "tonight" is every readable row
//              of it, never a window on a clock: a room read the next morning,
//              open or closed, still shows its whole evening.
//
// Pure. It exports and never registers.

import { ENTRY_LIMITS, isEntryLine, type EntryRow } from '../../../pools/open-entries.js'
import { CIGAR_RECORD_FIELDS, makeCigarRecord, type CigarField, type CigarWords } from '../../cigar/cigar-record.js'
import { foldValue, type ValueId } from '../../cigar/cigar-words.js'
import { MOMENT_STARTER } from '../../experience/moment-words.js'
import { FLAVOUR_STARTER } from '../../wheel/flavor-data.js'
import { choiceLabelKey, readValue, starterValueOf, storedValue, valueKey, type StarterList } from '../choices/choice-list.js'
import {
  JOURNAL_LIMITS,
  isJournalText,
  journalPostBytes,
  makeJournalPost,
  parseJournalPost,
  type JournalPostDocument,
  type JournalRefusal,
} from '../entry/journal-document.js'
import { makeJournalRow } from '../entry/journal-row.js'
import type { JournalFormDocument } from '../offer/journal-form.js'
import { borrowedWord, postWord, spelledWord } from './journal-post-words.js'

/** Every post, change and take-back is one of these: a reader keeps the newest 8 of a key, and so does the host. */
export const JOURNAL_POST_CHANGES = ENTRY_LIMITS.perKey

/** At or under this share of one member's room left, the page says the post is nearly full. */
export const NEAR_SHARE = 0.2

/** The parts a post is made of, beside the form's aspects. `at` in a refusal names one of these, or `aspect:<word>`. */
export const POST_PART = Object.freeze({
  name: 'name',
  cigar: 'cigar',
  lines: 'lines',
  ratings: 'ratings',
  /** A refusal about the post holding no part yet: the rail the parts are pulled from. */
  parts: 'parts',
} as const)

/** The part key of one aspect word. */
export const aspectPart = (word: string): string => `aspect:${word}`

// ── the starter lists a phone knows ─────────────────────────────────────────

/** The starter lists this page stores ids by, by their word. A word without one keeps its answers as typed. */
const STARTERS: ReadonlyMap<string, StarterList> = new Map([[MOMENT_STARTER.word, MOMENT_STARTER], [FLAVOUR_STARTER.word, FLAVOUR_STARTER]])

/** The starter list an aspect word's answers are kept by, or null. */
export const starterFor = (word: string): StarterList | null => STARTERS.get(word) ?? null

/** A starter value's label in the reader's language: its catalog sentence, or its id spelled for reading. */
const starterLabel = (word: string, id: ValueId): string => {
  const key = choiceLabelKey(word, id)
  return key ? borrowedWord(key, {}, spelledWord(id)) : spelledWord(id)
}

/** A stored answer as a reader reads it: one kept by an id by its catalog label, anything else as typed. */
export function answerLabel(word: string, stored: string): string {
  const read = readValue(starterFor(word), stored)
  if (!read) return stored
  // An id of a word whose list this page does not know (a burn, and the stop it stood at): by its word all the same.
  if ('text' in read) { const key = choiceLabelKey(word, stored as ValueId); return key ? borrowedWord(key, {}, read.text) : read.text }
  return starterLabel(word, read.id)
}

/**
 * The starter id an answer is, in the reader's language: the id, a spelling
 * that folds to it, a `was` spelling (choice-list.ts), or the value's label
 * as the reader's catalog writes it. '' when it is none of them. The label
 * is the last asked, so a label that happens to fold to another value's id
 * never takes that id from it.
 */
export function starterIdOf(word: string, text: unknown): string {
  const list = starterFor(word)
  if (!list) return ''
  const known = starterValueOf(list, text)
  if (known) return known.id
  const fold = foldValue(text)
  if (!fold) return ''
  for (const value of list.values) if (foldValue(starterLabel(word, value.id)) === fold) return value.id
  return ''
}

// ── what was typed ──────────────────────────────────────────────────────────

/** What is on the surface now. A part not on the surface is absent, whatever was typed in it before. */
export interface JournalPostFields {
  /** The name the poster goes by ('' when the name part is not on the surface). */
  readonly name: string
  /** The cigar's five words as typed, when the cigar part is on the surface. */
  readonly cigar?: Readonly<Partial<Record<CigarField, string>>>
  /** Each aspect on the surface: its word, and its answers as typed (commas between answers). */
  readonly aspects: Readonly<Record<string, string>>
  /** A few lines, when that part is on the surface. */
  readonly lines?: string
  /** The marks set, when the ratings part is on the surface: word to 1 to 5. */
  readonly ratings?: Readonly<Record<string, number>>
}

/** One line of a written word: single spaces, none at either end. */
const oneLine = (text: unknown): string => String(text ?? '').replace(/\s+/g, ' ').trim()

/** The answers typed for one word, as an entry keeps them: split at commas and line breaks, each once by its identity. */
export function storedAnswers(word: string, typed: string): string[] {
  const list = starterFor(word)
  const out: string[] = []
  const seen = new Set<string>()
  for (const piece of String(typed ?? '').split(/[,\n،、，]/)) {
    const text = oneLine(piece)
    const stored = starterIdOf(word, text) || storedValue(list, text)
    const key = valueKey(list, stored)
    if (!stored || !key || seen.has(key)) continue
    seen.add(key)
    out.push(stored)
  }
  return out
}

/** The cigar's words as typed, the ones written, each one clean line. Empty when nothing was written. */
const cigarTyped = (cigar: JournalPostFields['cigar']): Partial<Record<CigarField, string>> => {
  const out: Partial<Record<CigarField, string>> = {}
  for (const field of CIGAR_RECORD_FIELDS) {
    const word = oneLine(cigar?.[field])
    if (word) out[field] = word
  }
  return out
}

/** The lines as kept: line feeds only, no trailing space on the whole. Empty when nothing was written. */
const linesTyped = (text: unknown): string => String(text ?? '').replace(/\r\n?/g, '\n').replace(/\s+$/, '').replace(/^\s*\n/, '')

/** The marks that are set, whole numbers from 1 to 5. */
const marksOf = (ratings: JournalPostFields['ratings']): Record<string, number> => {
  const out: Record<string, number> = {}
  for (const [word, mark] of Object.entries(ratings ?? {})) {
    if (Number.isSafeInteger(mark) && mark >= 1 && mark <= JOURNAL_LIMITS.rating) out[word] = mark
  }
  return out
}

/**
 * The words-only document the surface says, at `when` with `salt`. It orders
 * and omits and checks nothing: `journalPostEntry` checks. Used as is to
 * measure the room while the person types.
 */
export function journalPostDraft(form: JournalFormDocument, fields: JournalPostFields, when: number, salt: string): JournalPostDocument {
  const cigar = cigarTyped(fields.cigar)
  const aspects: Record<string, string[]> = {}
  for (const word of form.aspects) {
    if (!Object.hasOwn(fields.aspects ?? {}, word)) continue
    const answers = storedAnswers(word, fields.aspects[word] ?? '')
    if (answers.length) aspects[word] = answers
  }
  const ratings: Record<string, number> = {}
  const marks = marksOf(fields.ratings)
  for (const word of form.ratings) if (marks[word] !== undefined) ratings[word] = marks[word]
  const lines = fields.lines === undefined ? '' : linesTyped(fields.lines)
  return {
    when,
    ...(Object.keys(cigar).length ? { cigar: cigar as CigarWords } : {}),
    ...(lines ? { words: { text: lines } } : {}),
    ...(Object.keys(aspects).length ? { aspects } : {}),
    ...(Object.keys(ratings).length ? { ratings } : {}),
    salt,
  }
}

/** The draft's text as a member would carry it: what the room is measured on. */
export const journalPostContent = (draft: JournalPostDocument): string => new TextDecoder().decode(journalPostBytes(draft))

/** A title clipped to the host's one line, at a whole character, saying where it was cut. */
const clipTitle = (text: string): string => {
  const chars = [...text]
  return chars.length <= ENTRY_LIMITS.title ? text : `${chars.slice(0, ENTRY_LIMITS.title - 1).join('').trimEnd()}…`
}

/** The member's title: the cigar as written (brand, line, vitola), or "A smoke". */
export function journalPostTitle(fields: Pick<JournalPostFields, 'cigar'>): string {
  const cigar = cigarTyped(fields.cigar)
  const named = [cigar.brand, cigar.line, cigar.vitola].filter(Boolean).join(' ')
  const title = named ? clipTitle(named) : ''
  return title && isEntryLine(title, ENTRY_LIMITS.title) ? title : postWord('journal.post.untitled')
}

export type JournalPostBuilt =
  | {
    readonly ok: true
    readonly name: string
    readonly title: string
    /** The member's content: the words-only entry's one spelling. */
    readonly content: string
    /** The entry's signature (the hash of its held form). */
    readonly sig: string
    /** The cigar's record signature, when a cigar was named. */
    readonly cigar?: string
  }
  | { readonly ok: false; readonly reason: string; readonly at?: string }

/** The part a reader's refusal is about, when it names one. */
const refusalAt = (refusal: JournalRefusal): string | undefined => {
  switch (refusal.code) {
    case 'cigar': return POST_PART.cigar
    case 'notProse': return POST_PART.lines
    case 'rating': return POST_PART.ratings
    default: return undefined
  }
}

/** A reader's refusal in the page's language: the entry's or the cigar's own sentence. */
export function journalEntryRefusalWords(refusal: JournalRefusal): string {
  const fallback = postWord('journal.post.form.failed')
  if (refusal.code === 'cigar' && typeof refusal.params['reason'] === 'string') {
    // The cigar's own reason is the precise one: its sentence lives in the cigar's fragment.
    const { reason, ...params } = refusal.params
    return borrowedWord(`journal.cigar.refusal.${reason}`, params, borrowedWord(refusal.key, refusal.params, fallback))
  }
  return borrowedWord(refusal.key, refusal.params, fallback)
}

/**
 * The post a press makes: the name kept to the host's one-line rule, the
 * entry as the one spelling the reader accepts, its title, and its signature.
 * Refused in words for a name out of its rule, a post holding no part, a
 * cigar with no brand, nothing filled in, or anything the entry's reader
 * would refuse (too large included). Never throws.
 */
export async function journalPostEntry(
  form: JournalFormDocument,
  fields: JournalPostFields,
  stamp: { readonly when: number; readonly salt: string },
): Promise<JournalPostBuilt> {
  try {
    const name = oneLine(fields?.name)
    if (!isEntryLine(name, ENTRY_LIMITS.name)) {
      return { ok: false, reason: postWord('journal.post.form.name', { max: ENTRY_LIMITS.name }), at: POST_PART.name }
    }
    const parts = fields.cigar !== undefined || fields.lines !== undefined || fields.ratings !== undefined || Object.keys(fields.aspects ?? {}).length > 0
    if (!parts) return { ok: false, reason: postWord('journal.post.form.no-parts'), at: POST_PART.parts }
    const cigar = cigarTyped(fields.cigar)
    if (fields.cigar !== undefined && Object.keys(cigar).length && cigar.brand === undefined) {
      return { ok: false, reason: postWord('journal.post.form.brand'), at: POST_PART.cigar }
    }
    const draft = journalPostDraft(form, fields, stamp.when, stamp.salt)
    if (draft.words && !isJournalText(draft.words.text)) {
      return { ok: false, reason: borrowedWord('journal.refusal.notProse', { max: JOURNAL_LIMITS.text }, postWord('journal.post.form.failed')), at: POST_PART.lines }
    }
    if (!draft.cigar && !draft.words && !draft.aspects && !draft.ratings) {
      return { ok: false, reason: postWord('journal.post.form.empty'), at: POST_PART.parts }
    }
    const made = await makeJournalPost(draft)
    if (!made.ok) {
      const at = refusalAt(made.refusal)
      return { ok: false, reason: journalEntryRefusalWords(made.refusal), ...(at ? { at } : {}) }
    }
    const cigarSig = made.journal.cigar
    return { ok: true, name, title: journalPostTitle(fields), content: made.content, sig: made.sig, ...(cigarSig ? { cigar: cigarSig } : {}) }
  } catch {
    return { ok: false, reason: postWord('journal.post.form.failed') }
  }
}

/** The signature of the cigar typed now, or '' when no brand is written or the words do not read. */
export async function typedCigarSig(fields: Pick<JournalPostFields, 'cigar'>): Promise<string> {
  const cigar = cigarTyped(fields.cigar)
  if (cigar.brand === undefined) return ''
  const made = await makeCigarRecord(cigar)
  return made.ok ? made.sig : ''
}

// ── the room ────────────────────────────────────────────────────────────────

/** How full one post is: said only when near (at most `NEAR_SHARE` left) or over. `share` is of one member's room. */
export function journalPostMeasure(room: number, whole: number): { readonly tone: 'quiet' | 'near' | 'over'; readonly share: number } {
  const all = Math.max(1, whole)
  if (room < 0) return { tone: 'over', share: Math.max(0.01, -room / all) }
  // Some room, however little, is never said as none.
  const share = room > 0 ? Math.max(0.01, room / all) : 0
  return { tone: share <= NEAR_SHARE ? 'near' : 'quiet', share }
}

/** A share as the page's language writes a percentage. */
export function percentOf(share: number, locale?: string): string {
  const whole = Math.max(0, Math.round(share * 100))
  try { return new Intl.NumberFormat(locale || undefined, { style: 'percent', maximumFractionDigits: 0 }).format(whole / 100) } catch { return `${whole}%` }
}

/** Where the person stands with their own post: nothing posted yet, posted, or taken back. */
export type JournalPostStanding = 'none' | 'posted' | 'gone'

/**
 * What the person may still do. Every post, change and take-back spends one
 * of 8, and the last is kept for a take-back: posting needs two left, taking
 * back one, and only a posted smoke can be taken back.
 */
export function journalPostChanges(used: number, standing: JournalPostStanding): { readonly left: number; readonly post: boolean; readonly takeBack: boolean } {
  const spent = Number.isSafeInteger(used) && used > 0 ? used : 0
  return {
    left: Math.max(0, JOURNAL_POST_CHANGES - spent),
    post: spent < JOURNAL_POST_CHANGES - 1,
    takeBack: standing === 'posted' && spent < JOURNAL_POST_CHANGES,
  }
}

/**
 * The host's refusal of a post, as a sentence in the page's language. The
 * Cloudflare host (hypercomb-relay/blossom-worker/worker.js `putEntryMember`)
 * says why in English on X-Reason; each reason it sends is matched here, and
 * one it does not know is kept in the host's own words inside a sentence.
 */
export function journalPostHostRefusal(said: string): string {
  const words = String(said ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 200)
  const reason = words.toLowerCase()
  if (!reason) return ''
  if (reason === 'this one is closed') return postWord('journal.post.refused.closed')
  if (reason === 'this one has expired') return postWord('journal.post.refused.expired')
  if (reason === 'this one is full') return postWord('journal.post.refused.full')
  if (/^this key has posted its \d+ here/.test(reason)) return postWord('journal.post.refused.changes', { max: ENTRY_LIMITS.perKey })
  if (/^an entry is at most \d+ bytes/.test(reason)) return postWord('journal.post.refused.size')
  if (reason.startsWith('entry stamp is more than')) return postWord('journal.post.refused.clock')
  if (/^an entry carries a (name|title)/.test(reason)) return postWord('journal.post.refused.lines')
  if (['no pool is open at this address', 'this host holds no pools', 'this address belongs to another pool', 'this address is not an entry pool'].includes(reason)) {
    return postWord('journal.post.state.unknown')
  }
  if (reason === 'this address holds too much' || reason === 'this host could not take the entry') return postWord('journal.post.refused.busy')
  if (/^(member bytes do not hash|body is not a json|wrong event kind|an entry is the seven fields|an entry carries one pool|an entry is spelled|the id is not|entry is not tagged|an entry names its page|invalid entry signature)/.test(reason)) {
    return postWord('journal.post.refused.unread')
  }
  return postWord('journal.post.refused.other', { said: words })
}

// ── reading the room back ───────────────────────────────────────────────────

/** One posted smoke, as the page reads it back. */
export interface RoomPost {
  /** The member's name: what the post is known by. */
  readonly member: string
  readonly signer: string
  /** The name the poster typed. */
  readonly label: string
  readonly title: string
  /** Seconds, as the reader dated it. */
  readonly at: number
  /** The entry's signature. */
  readonly sig: string
  /** Its row's signature, as the wall knows the same post (journal/entry/
   *  journal-row.ts `journalRowOfPost`); the entry's where its title names no row. */
  readonly row?: string
  /** Its day, in seconds, as its writer dated it: what its card is named by. */
  readonly when?: number
  /** The cigar as written, and its record's signature. */
  readonly cigar?: CigarWords
  readonly cigarSig?: string
  readonly lines?: string
  readonly aspects: Readonly<Record<string, readonly string[]>>
  readonly ratings: Readonly<Record<string, number>>
}

/** member name → the post it read as, or null for one that does not read. Members never change, so each is read once. */
const readPosts = new Map<string, RoomPost | null>()
const READ_POSTS_MAX = 1024

/** Forget every post read: a spec's reset between cases. */
export const forgetRoomPosts = (): void => { readPosts.clear() }

/**
 * The rows a pool's reader drew, read as posts, in the rows' order. A row
 * whose content is not a words-only journal entry is left out and counted.
 * Never throws.
 */
export async function readRoomPosts(rows: readonly EntryRow[]): Promise<{ readonly posts: readonly RoomPost[]; readonly unread: number }> {
  const posts: RoomPost[] = []
  let unread = 0
  for (const row of rows ?? []) {
    let post = readPosts.get(row.member)
    if (post === undefined) {
      post = null
      try {
        const read = await parseJournalPost(row.content)
        if (read.ok) {
          const said = read.said
          const made = await makeJournalRow({ name: row.title, journal: read.sig }).catch(() => null)
          post = Object.freeze({
            member: row.member, signer: row.signer, label: row.label, title: row.title, at: row.at, sig: read.sig,
            row: made?.ok ? made.sig : read.sig, when: read.journal.when,
            ...(said.cigar ? { cigar: said.cigar } : {}),
            ...(read.journal.cigar ? { cigarSig: read.journal.cigar } : {}),
            ...(said.words ? { lines: said.words.text } : {}),
            aspects: said.aspects ?? {},
            ratings: said.ratings ?? {},
          })
        }
      } catch { post = null }
      if (readPosts.size >= READ_POSTS_MAX) readPosts.delete(readPosts.keys().next().value as string)
      readPosts.set(row.member, post)
    }
    if (post) posts.push(post)
    else unread += 1
  }
  return { posts, unread }
}

/**
 * Tonight's posts: every post the pool holds, newest first. The pool is the
 * room's evening (opened for it, closed or expired after it), so its rows
 * are bounded by the pool and never by a clock: a room opened at six and
 * read at seven the next morning still shows the evening.
 */
export const roomTonight = (posts: readonly RoomPost[]): RoomPost[] =>
  [...posts].sort((a, b) => b.at - a.at || (a.member < b.member ? -1 : 1))

/** The posts of one cigar, by its record's signature (CT5), newest first. */
export const roomSameCigar = (posts: readonly RoomPost[], cigarSig: string): RoomPost[] =>
  cigarSig ? posts.filter(post => post.cigarSig === cigarSig).sort((a, b) => b.at - a.at || (a.member < b.member ? -1 : 1)) : []

/** One answer people chose, joined by its identity: how it reads, one stored spelling of it, and how many posts chose it. */
export interface RoomChoice {
  readonly key: string
  readonly stored: string
  readonly label: string
  readonly count: number
}

/**
 * The answers chosen in these posts, for each word in `words` (the form's
 * aspects, in its order): joined by the fold (CT6), the ones chosen most
 * first, ties in the order of their keys. A word nobody answered is left out.
 */
export function roomChoices(posts: readonly RoomPost[], words: readonly string[]): { readonly word: string; readonly values: readonly RoomChoice[] }[] {
  const out: { word: string; values: RoomChoice[] }[] = []
  for (const word of words) {
    const list = starterFor(word)
    const joined = new Map<string, { stored: string; count: number }>()
    for (const post of posts) {
      const answers = Object.hasOwn(post.aspects, word) ? post.aspects[word] ?? [] : []
      const counted = new Set<string>()
      for (const stored of answers) {
        // A starter value written as a label (an older page, another language) joins its id.
        const id = starterIdOf(word, stored)
        const key = id || valueKey(list, stored) || foldValue(stored)
        if (!key || counted.has(key)) continue
        counted.add(key)
        const held = joined.get(key)
        if (held) held.count += 1
        else joined.set(key, { stored: id || stored, count: 1 })
      }
    }
    if (!joined.size) continue
    const values = [...joined].map(([key, { stored, count }]) => ({ key, stored, label: answerLabel(word, stored), count }))
      .sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    out.push({ word, values })
  }
  return out
}

