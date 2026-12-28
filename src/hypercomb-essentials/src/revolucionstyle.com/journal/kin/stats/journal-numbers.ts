// revolucionstyle.com/journal/kin/stats/journal-numbers.ts
//
// YOUR OWN NUMBERS, AND YOUR FAVOURITES (W3-06 of
// documentation/cigar-journal-master-plan.md; documentation/optimize-phase.md).
//
// What a journal adds up to: how many smokes, how long they burned, how they
// were marked, which cigars its writer returns to, which answers they give
// most. All of it is read off the entries and nothing else, so it is never
// kept as truth: it is A DERIVED RECORD, recomputable from the entries alone.
//
// ── THE SOURCE, AND ITS SIGNATURE ───────────────────────────────────────────
//
// An entry is one signed document, and its tile's layer names it in the
// `journal` slot (journal/entry/journal-document.ts). What that slot holds
// last is a signature: the document's own, or the history's envelope around
// it. Either way the signature fixes the document's bytes for good. Call it
// the entry's HEAD.
//
//   source(journal) = the set of its entries' heads
//
// The numbers are a pure function of that set, so the record is keyed by the
// set's signature (`numbersSource`): the hash of the record's own name and
// the heads, each once, lowercase, in code-unit order, one per line. That is
// the key boot sprites take (the signature of the sorted source set), and it
// is never a name, a path or a position. A changed, added or removed entry is
// another set, another signature, and no record yet: there is no update, only
// derive on a miss. The record's name leads the material so another record
// derived from the same entries (in the same pool) never lands on this key.
//
// The journal tile's own layer signature is NOT the source. History is kept
// per page: an edit inside an entry writes that entry's page and leaves the
// journal's layer as it was, so that signature does not move when the numbers
// do.
//
// ── THE RULE ────────────────────────────────────────────────────────────────
//
// `tallyJournals` is the whole rule: entries in, numbers out, no clock, no
// locale, no store. It does not depend on the order it is handed the entries
// in: the same document twice is one smoke, and they are counted in the order
// of their time, then their signature. So a cold rebuild spells the same
// bytes the first pass wrote (`journalNumbersBytes`).
//
// What is counted is what a document says and nothing it would have to be
// expanded for: a cigar is its record's signature, a kept room is its
// record's signature, an answer is what the entry stores. Nothing here reads a
// cigar's brand or a sheet's words; whoever shows the numbers resolves a
// signature the way every other reader does.
//
// An answer's identity is its fold (cigar/cigar-words.ts `foldValue`): the
// rule values join across people by (CT6), so "Dark Rum" and "dark rum" are
// one answer. It is shown by a starter id when any entry stored one, else by
// its most recent spelling.
//
// Days, weeks and hours of the day are left out on purpose: `when` is whole
// seconds, and a calendar day depends on where the reader stands, which is
// not a signature. A reader computes those from `first` and `last`.
//
// ── FAVOURITES ──────────────────────────────────────────────────────────────
//
// A favourite is not marked by hand; it is what the entries show. Every list
// in the record is kept in favourite order, so its head IS the favourite:
//
//   cigars    smoked most; then marked highest on average; then most recent
//   answers   said most under their word; then most recent
//   settings  written in most; then most recent
//
// with the signature or the word, in code-unit order, as the last tie-break,
// so no order is ever left to chance. `favouritesOf` takes the heads; a reader
// who wants another order (the cigar marked highest for one word) has every
// figure it needs in the record (`cigarsByMark`).
//
// Pure: no DOM, no network, no storage, no IoC. It exports and never
// registers. journal-numbers.service.ts reads and derives through the store;
// journal-numbers.drone.ts is the only writer, in the optimize phase.

import { SignatureService } from '@hypercomb/core'
import { foldValue, isValueId } from '../../../cigar/cigar-words.js'
import { tunedAnswer } from '../../choices/choice-tuning.js'
import { JOURNAL_LIMITS, isJournalValue, isJournalWord, type Journal } from '../../entry/journal-document.js'

/** The pool the journal's recomputable caches live in (decision D-20): an `index`, wipe-safe, never sent. */
export const JOURNAL_DERIVED_MEANING = 'journal:derived'

/** The self-declaring key of a numbers record; its value is the derivation's version. Also the first line of the source's material. */
export const JOURNAL_NUMBERS_KEY = 'journal:numbers'

/**
 * THE DERIVATION'S VERSION. A record is a pure function of its source ONLY
 * FOR ONE RULE, and the source's signature does not move when the rule does.
 * So raise this whenever anything the numbers are made by changes what it
 * answers for the same bytes:
 *
 *   - `tallyJournals`, or the record's spelling (`journalNumbersBytes`);
 *   - `foldValue` and `isValueId` (cigar/cigar-words.ts): an answer's
 *     identity and how it is named;
 *   - `parseJournalDocument` (journal/entry/journal-document.ts), where a
 *     document it already read is read differently, or is no longer read.
 *
 * Every record written before is then a miss on read and is derived again.
 * Refusing the old version IS the invalidation; nothing is migrated or swept.
 *
 * One change needs no raise: a build that reads an entry an older build
 * refused (a newer format, a later version). A source with a refused entry
 * is never recorded (journal-numbers.service.ts, COMPLETE OR ABSENT), and a
 * record that claims a refusal is a miss (`parseJournalNumbers`), so no
 * record can hold a count the next build would change.
 */
export const JOURNAL_NUMBERS_DERIVATION = 1

export const JOURNAL_NUMBERS_LIMITS = Object.freeze({
  /** A record, in bytes. One that would be larger is never written (complete or absent), and never cut short. */
  bytes: 512 * 1024,
})

const SIG = /^[0-9a-f]{64}$/
const utf8 = new TextEncoder()

// ── the record ──────────────────────────────────────────────────────────────

/** Marks given under one rating word: how many, and their sum. The mean is `total / marked`. */
export interface NumbersMarks {
  readonly word: string
  readonly marked: number
  readonly total: number
}

/** A rating word across every entry, with how often each mark was given: `spread[0]` counts the 1s. */
export interface NumbersRating extends NumbersMarks {
  readonly spread: readonly number[]
}

/** One cigar, by its record's signature, across the entries that name it. */
export interface NumbersCigar {
  readonly cigar: string
  /** Entries that name it. */
  readonly smoked: number
  /** The earliest and the latest of those smokes, whole seconds. */
  readonly first: number
  readonly last: number
  /** How many of them were timed, and their minutes in all. */
  readonly timed: number
  readonly minutes: number
  /** Its marks, by rating word, in word order. */
  readonly ratings: readonly NumbersMarks[]
}

/** One answer under an aspect word. */
export interface NumbersAnswer {
  /** Its identity: the fold of what was stored. */
  readonly key: string
  /** How an entry stores it: a starter id when any entry stored one, else its most recent spelling. */
  readonly stored: string
  /** Entries that gave it. */
  readonly said: number
  /** The latest of them, whole seconds. */
  readonly last: number
}

/** One aspect word, with its answers in favourite order. */
export interface NumbersAspect {
  readonly word: string
  /** Entries that answered the word at all. */
  readonly entries: number
  readonly answers: readonly NumbersAnswer[]
}

/** One room: a setting's word, or a kept setting's record by signature. */
export interface NumbersSetting {
  readonly setting: string
  readonly entries: number
  readonly last: number
}

/** A journal's numbers. Every list is in the order the header says; `cigars`, each aspect's `answers` and `settings` are favourites first. */
export interface JournalNumbers {
  /** Smokes: documents read, each once. */
  readonly entries: number
  /** Entries whose bytes are held and this build does not read as a journal document. Counted, never mended, never part of a figure. Always 0 in a record: a source with a refusal is never kept. */
  readonly refused: number
  /** The earliest and the latest smoke, whole seconds. Absent with no entries. */
  readonly first?: number
  readonly last?: number
  /** Entries with words on the sheet. */
  readonly written: number
  /** Entries with at least one picture, and the pictures in all. */
  readonly pictured: number
  readonly photos: number
  /** Burn time: entries timed, their minutes in all, and the longest. */
  readonly minutes: { readonly timed: number; readonly total: number; readonly longest: number }
  /** Every rating word, in word order. */
  readonly ratings: readonly NumbersRating[]
  readonly cigars: readonly NumbersCigar[]
  /** Every aspect word, in word order. */
  readonly aspects: readonly NumbersAspect[]
  readonly settings: readonly NumbersSetting[]
}

// ── the source ──────────────────────────────────────────────────────────────

/** Heads as a source: the signatures among them, lowercase, each once, in code-unit order. Anything else is not a head. */
export function numbersHeads(heads: readonly unknown[]): string[] {
  const out = new Set<string>()
  for (const head of heads) {
    const sig = typeof head === 'string' ? head.trim().toLowerCase() : ''
    if (SIG.test(sig)) out.add(sig)
  }
  return [...out].sort()
}

/** What a source's signature is the hash of: the record's name, then the heads, one per line. */
export const numbersMaterial = (heads: readonly unknown[]): string =>
  [JOURNAL_NUMBERS_KEY, ...numbersHeads(heads)].join('\n')

/** The signature a set of heads is keyed by, or null for no heads: a journal with no entry has no record. */
export async function numbersSource(heads: readonly unknown[]): Promise<string | null> {
  if (!numbersHeads(heads).length) return null
  const bytes = utf8.encode(numbersMaterial(heads))
  return SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
}

// ── the rule ────────────────────────────────────────────────────────────────

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** The mean of `a` against the mean of `b`, higher first, in whole numbers; nothing marked comes after anything marked. */
const byMean = (a: { marked: number; total: number }, b: { marked: number; total: number }): number => {
  if (!a.marked || !b.marked) return (b.marked ? 1 : 0) - (a.marked ? 1 : 0)
  return b.total * a.marked - a.total * b.marked
}

const marksOf = (ratings: readonly NumbersMarks[]): { marked: number; total: number } =>
  ratings.reduce((sum, rating) => ({ marked: sum.marked + rating.marked, total: sum.total + rating.total }), { marked: 0, total: 0 })

/** Favourite order for cigars: smoked most, then marked highest, then most recent, then by signature. */
const byCigar = (a: NumbersCigar, b: NumbersCigar): number =>
  b.smoked - a.smoked || byMean(marksOf(a.ratings), marksOf(b.ratings)) || b.last - a.last || byText(a.cigar, b.cigar)

const byAnswer = (a: NumbersAnswer, b: NumbersAnswer): number => b.said - a.said || b.last - a.last || byText(a.key, b.key)

const bySetting = (a: NumbersSetting, b: NumbersSetting): number =>
  b.entries - a.entries || b.last - a.last || byText(a.setting, b.setting)

const EMPTY: JournalNumbers = Object.freeze({
  entries: 0,
  refused: 0,
  written: 0,
  pictured: 0,
  photos: 0,
  minutes: Object.freeze({ timed: 0, total: 0, longest: 0 }),
  ratings: Object.freeze([]),
  cigars: Object.freeze([]),
  aspects: Object.freeze([]),
  settings: Object.freeze([]),
})

/** The numbers of no entries at all. */
export const noNumbers = (): JournalNumbers => EMPTY

/**
 * THE RULE. The numbers of a set of entries: read documents in, figures out.
 * The same document twice is one smoke, and the order handed in changes
 * nothing. `refused` is how many heads reached bytes that are not a journal
 * document; they are counted and otherwise left out. Never throws.
 */
export function tallyJournals(journals: readonly Journal[], refused = 0): JournalNumbers {
  const once = new Map<string, Journal>()
  for (const journal of journals) if (!once.has(journal.sig)) once.set(journal.sig, journal)
  const smokes = [...once.values()].sort((a, b) => a.when - b.when || byText(a.sig, b.sig))
  const refusedCount = Number.isSafeInteger(refused) && refused > 0 ? refused : 0
  if (!smokes.length) return refusedCount ? Object.freeze({ ...EMPTY, refused: refusedCount }) : EMPTY

  let written = 0, pictured = 0, photos = 0, timed = 0, total = 0, longest = 0
  const ratings = new Map<string, { marked: number; total: number; spread: number[] }>()
  const cigars = new Map<string, { smoked: number; first: number; last: number; timed: number; minutes: number; ratings: Map<string, { marked: number; total: number }> }>()
  const aspects = new Map<string, { entries: number; answers: Map<string, { stored: string; said: number; last: number }> }>()
  const settings = new Map<string, { entries: number; last: number }>()

  for (const smoke of smokes) {
    if (smoke.words !== undefined) written++
    if (smoke.photos?.length) { pictured++; photos += smoke.photos.length }
    if (smoke.minutes !== undefined) {
      timed++
      total += smoke.minutes
      if (smoke.minutes > longest) longest = smoke.minutes
    }

    const marks = Object.entries(smoke.ratings ?? {})
    for (const [word, mark] of marks) {
      const rating = ratings.get(word) ?? { marked: 0, total: 0, spread: new Array<number>(JOURNAL_LIMITS.rating).fill(0) }
      rating.marked++
      rating.total += mark
      rating.spread[mark - 1] = (rating.spread[mark - 1] ?? 0) + 1
      ratings.set(word, rating)
    }

    if (smoke.cigar !== undefined) {
      const cigar = cigars.get(smoke.cigar) ?? { smoked: 0, first: smoke.when, last: smoke.when, timed: 0, minutes: 0, ratings: new Map() }
      cigar.smoked++
      cigar.last = smoke.when
      if (smoke.minutes !== undefined) { cigar.timed++; cigar.minutes += smoke.minutes }
      for (const [word, mark] of marks) {
        const rating = cigar.ratings.get(word) ?? { marked: 0, total: 0 }
        rating.marked++
        rating.total += mark
        cigar.ratings.set(word, rating)
      }
      cigars.set(smoke.cigar, cigar)
    }

    for (const [word, answers] of Object.entries(smoke.aspects ?? {})) {
      const aspect = aspects.get(word) ?? { entries: 0, answers: new Map() }
      aspect.entries++
      const counted = new Set<string>()
      for (const said of answers) {
        const fold = foldValue(said)
        // A stop only says how much of its answer (choices/choice-tuning.ts): the answer is what is counted, once an entry.
        const key = tunedAnswer(word, fold) || fold
        if (!key || counted.has(key)) continue
        counted.add(key)
        const stored = key === fold ? said : key
        const answer = aspect.answers.get(key) ?? { stored, said: 0, last: smoke.when }
        answer.said++
        answer.last = smoke.when
        // A starter id is how the value is named in every language, so it stays once seen; otherwise the latest spelling.
        if (!(isValueId(answer.stored) && answer.stored === key)) answer.stored = stored
        aspect.answers.set(key, answer)
      }
      aspects.set(word, aspect)
    }

    if (smoke.setting !== undefined) {
      const setting = settings.get(smoke.setting) ?? { entries: 0, last: smoke.when }
      setting.entries++
      setting.last = smoke.when
      settings.set(smoke.setting, setting)
    }
  }

  return Object.freeze({
    entries: smokes.length,
    refused: refusedCount,
    first: smokes[0]!.when,
    last: smokes[smokes.length - 1]!.when,
    written,
    pictured,
    photos,
    minutes: Object.freeze({ timed, total, longest }),
    ratings: Object.freeze([...ratings].sort((a, b) => byText(a[0], b[0])).map(([word, rating]) =>
      Object.freeze({ word, marked: rating.marked, total: rating.total, spread: Object.freeze([...rating.spread]) }))),
    cigars: Object.freeze([...cigars].map(([cigar, held]): NumbersCigar => Object.freeze({
      cigar,
      smoked: held.smoked,
      first: held.first,
      last: held.last,
      timed: held.timed,
      minutes: held.minutes,
      ratings: Object.freeze([...held.ratings].sort((a, b) => byText(a[0], b[0])).map(([word, rating]) =>
        Object.freeze({ word, marked: rating.marked, total: rating.total }))),
    })).sort(byCigar)),
    aspects: Object.freeze([...aspects].sort((a, b) => byText(a[0], b[0])).map(([word, aspect]) => Object.freeze({
      word,
      entries: aspect.entries,
      answers: Object.freeze([...aspect.answers].map(([key, answer]): NumbersAnswer =>
        Object.freeze({ key, stored: answer.stored, said: answer.said, last: answer.last })).sort(byAnswer)),
    }))),
    settings: Object.freeze([...settings].map(([setting, held]): NumbersSetting =>
      Object.freeze({ setting, entries: held.entries, last: held.last })).sort(bySetting)),
  })
}

// ── the record's bytes ──────────────────────────────────────────────────────

/** The one spelling of a record: fields in one order, lists as the rule orders them, no whitespace. */
const spell = (numbers: JournalNumbers): string => JSON.stringify({
  [JOURNAL_NUMBERS_KEY]: JOURNAL_NUMBERS_DERIVATION,
  entries: numbers.entries,
  refused: numbers.refused,
  ...(numbers.first !== undefined && numbers.last !== undefined ? { first: numbers.first, last: numbers.last } : {}),
  written: numbers.written,
  pictured: numbers.pictured,
  photos: numbers.photos,
  minutes: { timed: numbers.minutes.timed, total: numbers.minutes.total, longest: numbers.minutes.longest },
  ratings: numbers.ratings.map(rating => ({ word: rating.word, marked: rating.marked, total: rating.total, spread: [...rating.spread] })),
  cigars: numbers.cigars.map(cigar => ({
    cigar: cigar.cigar,
    smoked: cigar.smoked,
    first: cigar.first,
    last: cigar.last,
    timed: cigar.timed,
    minutes: cigar.minutes,
    ratings: cigar.ratings.map(rating => ({ word: rating.word, marked: rating.marked, total: rating.total })),
  })),
  aspects: numbers.aspects.map(aspect => ({
    word: aspect.word,
    entries: aspect.entries,
    answers: aspect.answers.map(answer => ({ key: answer.key, stored: answer.stored, said: answer.said, last: answer.last })),
  })),
  settings: numbers.settings.map(setting => ({ setting: setting.setting, entries: setting.entries, last: setting.last })),
})

/** The canonical bytes of a record: the same numbers are the same bytes, whoever derived them and when. */
export const journalNumbersBytes = (numbers: JournalNumbers): Uint8Array => utf8.encode(spell(numbers))

const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const listOf = <T>(value: unknown, read: (item: unknown) => T | null): T[] | null => {
  if (!Array.isArray(value)) return null
  const out: T[] = []
  for (const item of value) {
    const one = read(item)
    if (one === null) return null
    out.push(one)
  }
  return out
}

const readMarks = (value: unknown): NumbersMarks | null =>
  record(value) && isJournalWord(value['word']) && count(value['marked']) && count(value['total'])
    ? { word: value['word'], marked: value['marked'], total: value['total'] }
    : null

const readRating = (value: unknown): NumbersRating | null => {
  const marks = readMarks(value)
  const spread = record(value) ? listOf(value['spread'], item => (count(item) ? item : null)) : null
  return marks && spread && spread.length === JOURNAL_LIMITS.rating ? { ...marks, spread } : null
}

const readCigar = (value: unknown): NumbersCigar | null => {
  if (!record(value)) return null
  const { cigar, smoked, first, last, timed, minutes } = value
  const ratings = listOf(value['ratings'], readMarks)
  return typeof cigar === 'string' && SIG.test(cigar) && count(smoked) && count(first) && count(last) && count(timed) && count(minutes) && ratings
    ? { cigar, smoked, first, last, timed, minutes, ratings }
    : null
}

const readAnswer = (value: unknown): NumbersAnswer | null =>
  record(value) && typeof value['key'] === 'string' && isJournalValue(value['stored']) && foldValue(value['stored']) === value['key']
  && count(value['said']) && count(value['last'])
    ? { key: value['key'], stored: value['stored'], said: value['said'], last: value['last'] }
    : null

const readAspect = (value: unknown): NumbersAspect | null => {
  if (!record(value)) return null
  const answers = listOf(value['answers'], readAnswer)
  return isJournalWord(value['word']) && count(value['entries']) && answers ? { word: value['word'], entries: value['entries'], answers } : null
}

const readSetting = (value: unknown): NumbersSetting | null =>
  record(value) && typeof value['setting'] === 'string' && (isJournalWord(value['setting']) || SIG.test(value['setting']))
  && count(value['entries']) && count(value['last'])
    ? { setting: value['setting'], entries: value['entries'], last: value['last'] }
    : null

/**
 * Read a record from its bytes, or null. It is a record this build can read
 * only when it declares this derivation's version, claims no refused entry
 * (none is ever written with one), every field is the kind
 * the rule writes, and the bytes are spelled exactly as `journalNumbersBytes`
 * spells them. Anything else is a miss (derive it again), never a throw and
 * never a mended record.
 */
export function parseJournalNumbers(bytes: Uint8Array | ArrayBuffer): JournalNumbers | null {
  try {
    const view = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes
    if (!view.byteLength || view.byteLength > JOURNAL_NUMBERS_LIMITS.bytes) return null
    const text = new TextDecoder('utf-8', { fatal: true }).decode(view)
    const doc: unknown = JSON.parse(text)
    if (!record(doc) || doc[JOURNAL_NUMBERS_KEY] !== JOURNAL_NUMBERS_DERIVATION) return null
    const { entries, refused, first, last, written, pictured, photos, minutes } = doc
    if (!count(entries) || !count(refused) || refused !== 0 || !count(written) || !count(pictured) || !count(photos)) return null
    if ((first === undefined) !== (last === undefined) || (first !== undefined && (!count(first) || !count(last)))) return null
    if (!record(minutes) || !count(minutes['timed']) || !count(minutes['total']) || !count(minutes['longest'])) return null
    const ratings = listOf(doc['ratings'], readRating)
    const cigars = listOf(doc['cigars'], readCigar)
    const aspects = listOf(doc['aspects'], readAspect)
    const settings = listOf(doc['settings'], readSetting)
    if (!ratings || !cigars || !aspects || !settings) return null
    const numbers: JournalNumbers = {
      entries,
      refused,
      ...(first !== undefined ? { first: first as number, last: last as number } : {}),
      written,
      pictured,
      photos,
      minutes: { timed: minutes['timed'], total: minutes['total'], longest: minutes['longest'] },
      ratings,
      cigars,
      aspects,
      settings,
    }
    return spell(numbers) === text ? numbers : null
  } catch {
    return null
  }
}

// ── favourites ──────────────────────────────────────────────────────────────

/** The heads of a journal's lists: what its writer returns to. */
export interface JournalFavourites {
  readonly cigars: readonly NumbersCigar[]
  /** Each aspect word that was answered, in word order, with its answers given most. */
  readonly aspects: readonly NumbersAspect[]
  readonly settings: readonly NumbersSetting[]
}

/** The favourites in a journal's numbers: the first `top` of every list, which the rule already keeps in favourite order. */
export function favouritesOf(numbers: JournalNumbers, top = 3): JournalFavourites {
  const most = Number.isSafeInteger(top) && top > 0 ? top : 1
  return {
    cigars: numbers.cigars.slice(0, most),
    aspects: numbers.aspects
      .filter(aspect => aspect.answers.length > 0)
      .map(aspect => ({ word: aspect.word, entries: aspect.entries, answers: aspect.answers.slice(0, most) })),
    settings: numbers.settings.slice(0, most),
  }
}

/** The mean of some marks, or null when none were given. */
export const meanMark = (marks: Pick<NumbersMarks, 'marked' | 'total'>): number | null =>
  marks.marked > 0 ? marks.total / marks.marked : null

/**
 * The cigars marked under one rating word, highest mean first; then the one
 * marked more often, then the more recent, then by signature. A cigar never
 * marked under the word is left out.
 */
export function cigarsByMark(numbers: JournalNumbers, word: string): NumbersCigar[] {
  const of = (cigar: NumbersCigar): NumbersMarks | undefined => cigar.ratings.find(rating => rating.word === word && rating.marked > 0)
  return numbers.cigars
    .filter(cigar => of(cigar) !== undefined)
    .sort((a, b) => byMean(of(a)!, of(b)!) || of(b)!.marked - of(a)!.marked || b.last - a.last || byText(a.cigar, b.cigar))
}
