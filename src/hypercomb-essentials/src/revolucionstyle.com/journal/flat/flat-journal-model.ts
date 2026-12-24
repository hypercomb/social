// revolucionstyle.com/journal/flat/flat-journal-model.ts
//
// THE FLAT JOURNAL'S RULES (W2-18): the entry as a page, with no DOM.
//
// The flat journal is the same entry the room writes, for anyone who cannot
// or will not use the 3D scene, and for a published door's narrow reading.
// SAME ENTRY STORE (journal/entry/journal-store.ts): one smoke is one signed
// document, every change a new document and one commit. SAME WORDS: every
// sentence through the journal's words. SAME CHOICES: an aspect's answers are
// the ones the room offers (the registered artifact's own, and the tiles under
// its tile, through scene/seams/choices.ts), and flavours are chosen only on
// the flavour wheel.
//
// This file turns what the store read into what the page shows, and a press on
// the page into the entry's next fields:
//
//   · THE PAGE STARTS NEARLY EMPTY (art direction, section 10). It shows the
//     header, the cigar, the sheet, and only the parts the entry holds: an
//     aspect line for each word answered, the marks once one is set, the burn
//     time once it is timed. Everything else waits on THE SHELF, one token a
//     part, and comes onto the page when it is pressed.
//   · AN ANSWER KEEPS ITS IDENTITY (CT6). A starter value is kept as its id,
//     anything else as written; two spellings of one value are one answer.
//     The entry stores what it stores and the page only reads it: a label is
//     found by the answer's identity among the aspect's choices (or, for a
//     flavour, on the wheel's own data), and an answer nobody offers is shown
//     as written.
//   · THE WRITERS ORDER AND OMIT. An aspect with no answers, an unset mark and
//     an untimed smoke are left out, never written as empty (the document
//     refuses an empty answer or a mark of 0).
//
// Pure: no DOM, no IoC, no storage. It exports and never registers.

import { foldValue, isValueId } from '../../cigar/cigar-words.js'
import type { CigarRecordDocument } from '../../cigar/cigar-record.js'
import type { DecorChoice } from '../../decor/kit/decor.js'
import { FLAVOUR_STARTER, FLAVOUR_WORD, flavourOf } from '../../wheel/flavor-data.js'
import { choiceLabelKey, valueKey } from '../choices/choice-list.js'
import { tunedAnswer } from '../choices/choice-tuning.js'
import { JOURNAL_LIMITS, type Journal } from '../entry/journal-document.js'
import type { JournalFields } from '../entry/journal-store.js'
import { burnMinutesOf, minutesWithin } from '../marks/burn-clock.js'
import { entryMark, isMark } from '../marks/rating-marks.js'
import { journalWord } from '../words/journal-words.js'

// ── what the page is told about each aspect ────────────────────────────────

/** An aspect the room can be told, as the flat page needs it: read from the registered artifact. */
export interface FlatAspect {
  /** The word it is registered under. */
  readonly word: string
  /** What its line is called, in the reader's language. */
  readonly part: string
  /** Its answers are the flavour wheel's: chosen on the wheel, never dealt in a drawer. */
  readonly wheel: boolean
  /** The answers it offers, as far as they are known: how a stored answer finds its label. */
  readonly choices: readonly DecorChoice[]
}

/** One answer on a line: what the entry stores, and how it reads. (A flavour's
 *  hue is its tag's: wheel/flavour-tag.ts reads it from what is stored.) */
export interface FlatAnswer {
  readonly stored: string
  readonly label: string
}

/** One aspect's line on the page. */
export interface FlatLine {
  readonly word: string
  readonly part: string
  readonly wheel: boolean
  readonly answers: readonly FlatAnswer[]
}

/** One mark: the rating's word, its label, and the mark set (null: not set). */
export interface FlatRating {
  readonly word: string
  readonly label: string
  readonly mark: number | null
}

/** A part waiting on the shelf. `key` is `aspect:<word>`, `ratings` or `minutes`. */
export interface FlatShelfItem {
  readonly key: string
  readonly label: string
  readonly wheel?: boolean
}

/** The cigar as the page writes it on its band. */
export interface FlatCigar {
  /** Brand, line and vitola, as a person says them. */
  readonly line: string
  /** Wrapper and origin, when the record has them. */
  readonly detail: readonly string[]
  /** The maker, as its record folds it: what its band's print is chosen by
   *  (the band part's `bandPrint`), as the band written by hand and the
   *  brand drawer choose it, so one maker lies in one print everywhere. */
  readonly brand?: string
  /** The wrapper's word, folded: the shade the drawing of the cigar takes. */
  readonly wrapper?: string
  /** The vitola's word, folded: the shape of the drawing's head. */
  readonly vitola?: string
}

export const FLAT_RATINGS = 'ratings'
export const FLAT_MINUTES = 'minutes'
/** The shelf key of an aspect word. */
export const flatAspectKey = (word: string): string => `aspect:${word}`
/** The aspect word a shelf key names, or ''. */
export const aspectOfKey = (key: string): string => key.startsWith('aspect:') ? key.slice('aspect:'.length) : ''


// ── identity ───────────────────────────────────────────────────────────────

/** Whether a word is the flavour wheel's: by its identity, never by its answers. */
export const isWheelWord = (word: string): boolean => !!foldValue(word) && foldValue(word) === foldValue(FLAVOUR_WORD)

/** The identity of a stored answer under a word: a flavour by the wheel's own key, anything else by id or fold. */
export const answerKey = (word: string, stored: unknown): string =>
  isWheelWord(word) ? valueKey(FLAVOUR_STARTER, stored) : (isValueId(stored) ? stored : foldValue(stored))

const spaced = (text: unknown): string => (typeof text === 'string' ? text : '').trim().replace(/\s+/g, ' ')

/** What a chosen answer is kept as: its starter id when it has one, else its words as written. Empty for nothing. */
export const storedOf = (choice: Pick<DecorChoice, 'label' | 'id'>): string =>
  isValueId(choice.id) ? choice.id : spaced(choice.label).slice(0, JOURNAL_LIMITS.value)

/** A stored answer as the page reads it. */
export function answerOf(aspect: FlatAspect | undefined, word: string, stored: string): FlatAnswer {
  // A flavour reads the one way every page reads it (the wheel's `flavourOf`).
  if (isWheelWord(word)) return { stored, label: flavourOf(stored).label || stored }
  const key = answerKey(word, stored)
  const choice = aspect?.choices.find(one => (isValueId(one.id) && one.id === key) || foldValue(one.label) === key)
    ?? aspect?.choices.find(one => foldValue(one.label) === foldValue(stored))
  if (choice) return { stored, label: choice.label }
  // Offered by no one here (a stop of an answer): by its word, else as it is kept.
  const named = isValueId(key) ? choiceLabelKey(word, key) : ''
  const said = named ? journalWord(named) : ''
  return { stored, label: said && said !== named ? said : stored }
}

// ── reading the entry onto the page ────────────────────────────────────────

/** The entry's fields as a keep takes them: everything it said, its salt and signature let go (the store draws a new salt). */
export function fieldsOf(journal: Journal): JournalFields {
  const { sig: _sig, salt: _salt, ...fields } = journal
  return fields
}

/** The aspect lines the entry holds, in the order it holds them. */
export function linesOf(fields: Pick<JournalFields, 'aspects'>, aspects: readonly FlatAspect[], partOf: (word: string) => string): FlatLine[] {
  const known = new Map(aspects.map(aspect => [aspect.word, aspect]))
  return Object.entries(fields.aspects ?? {})
    .filter(([, answers]) => answers.length > 0)
    .map(([word, answers]) => {
      const aspect = known.get(word)
      return {
        word,
        part: aspect?.part ?? partOf(word),
        wheel: aspect?.wheel ?? isWheelWord(word),
        answers: answers.map(stored => answerOf(aspect, word, stored)),
      }
    })
}

/** The marks as the page draws them, when they are on the page: one per row
 *  (journal/marks/rating-marks.ts `markRows`, the room's order), each read
 *  by the one model of marks. */
export function ratingsOf(fields: Pick<JournalFields, 'ratings'>, words: readonly string[], labelOf: (word: string) => string): FlatRating[] {
  return words.map(word => {
    const mark = entryMark(fields.ratings, word)
    return { word, label: labelOf(word), mark: mark || null }
  })
}

/** An aspect whose answers are burn times (`burn-75`, the timepiece's) is
 *  the burn time itself: a burn time chosen on the sheet IS the entry's
 *  minutes (marks/burn-clock.ts `burnMinutesOf`), which the page draws as
 *  its own watch. Read from the answers it offers, never from its word. */
export const isBurnTimeAspect = (aspect: Pick<FlatAspect, 'choices'>): boolean =>
  aspect.choices.length > 0 && aspect.choices.every(choice => burnMinutesOf(choice.id) > 0)

/**
 * The shelf: every part the page does not show yet. An aspect the entry has
 * answered is on the page; the marks are on the page once one is set (or the
 * participant put them there), the burn time once it is timed (likewise).
 * The burn time is offered once, as the page's own watch: an aspect whose
 * answers are burn times is not offered beside it (W3-12 F20).
 */
export function shelfOf(
  fields: Pick<JournalFields, 'aspects' | 'ratings' | 'minutes'>,
  aspects: readonly FlatAspect[],
  shown: ReadonlySet<string>,
  labels: { readonly ratings: string; readonly minutes: string },
  rates: boolean,
): FlatShelfItem[] {
  const held = new Set(Object.entries(fields.aspects ?? {}).filter(([, answers]) => answers.length).map(([word]) => word))
  const shelf: FlatShelfItem[] = aspects
    .filter(aspect => !held.has(aspect.word) && !isBurnTimeAspect(aspect))
    .map(aspect => ({ key: flatAspectKey(aspect.word), label: aspect.part, ...(aspect.wheel ? { wheel: true } : {}) }))
  if (rates && !ratingsShown(fields, shown)) shelf.push({ key: FLAT_RATINGS, label: labels.ratings })
  if (!minutesShown(fields, shown)) shelf.push({ key: FLAT_MINUTES, label: labels.minutes })
  return shelf
}

/** Whether the marks are on the page. */
export const ratingsShown = (fields: Pick<JournalFields, 'ratings'>, shown: ReadonlySet<string>): boolean =>
  shown.has(FLAT_RATINGS) || Object.keys(fields.ratings ?? {}).length > 0

/** Whether the burn time is on the page. */
export const minutesShown = (fields: Pick<JournalFields, 'minutes'>, shown: ReadonlySet<string>): boolean =>
  shown.has(FLAT_MINUTES) || typeof fields.minutes === 'number'

/** The cigar's band, from its record (every word its fold: hyphens read as spaces). */
export function cigarOf(
  record: CigarRecordDocument | null | undefined,
  written?: Partial<Record<'brand' | 'line' | 'vitola' | 'wrapper' | 'origin', string>> | null,
): FlatCigar | null {
  if (!record?.brand) return null
  // The words as they were written, where the hive still holds them; else the record's own, hyphens read as spaces.
  const said = written?.brand ? written : record
  const read = (word: string | undefined): string => String(word ?? '').replace(/-/g, ' ').trim()
  const line = [said.brand, said.line, said.vitola].map(read).filter(Boolean).join(' ')
  const detail = [said.wrapper, said.origin].map(read).filter(Boolean)
  return {
    line, detail, brand: record.brand,
    ...(record.wrapper ? { wrapper: record.wrapper } : {}), ...(record.vitola ? { vitola: record.vitola } : {}),
  }
}

// ── a press, as the entry's next fields ────────────────────────────────────

const withAspects = (fields: JournalFields, aspects: Record<string, readonly string[]>): JournalFields => {
  const kept = Object.fromEntries(Object.entries(aspects).filter(([, answers]) => answers.length > 0))
  const { aspects: _old, ...rest } = fields
  return Object.keys(kept).length ? { ...rest, aspects: kept } : rest
}

/** The fields with one more answer under a word, unless it is already there (by its identity) or the word is full. */
export function withAnswer(fields: JournalFields, word: string, stored: string): JournalFields {
  const answer = spaced(stored)
  if (!answer || !answerKey(word, answer)) return fields
  const had = fields.aspects?.[word] ?? []
  if (had.some(one => answerKey(word, one) === answerKey(word, answer))) return fields
  if (had.length >= JOURNAL_LIMITS.values) return fields
  if (!had.length && Object.keys(fields.aspects ?? {}).length >= JOURNAL_LIMITS.aspects) return fields
  return withAspects(fields, { ...(fields.aspects ?? {}), [word]: [...had, answer] })
}

/** The fields with an answer taken off a word (by its identity), and the stop it stood at with it; the word goes when nothing is left on it. */
export function withoutAnswer(fields: JournalFields, word: string, stored: string): JournalFields {
  const had = fields.aspects?.[word]
  if (!had) return fields
  const key = answerKey(word, stored)
  const kept = had.filter(one => answerKey(word, one) !== key && tunedAnswer(word, answerKey(word, one)) !== key)
  if (kept.length === had.length) return fields
  return withAspects(fields, { ...(fields.aspects ?? {}), [word]: kept })
}

/** The fields with a word's answers set to exactly these, in this order (the wheel's whole selection). */
export function withAnswers(fields: JournalFields, word: string, stored: readonly string[]): JournalFields {
  const answers: string[] = []
  const seen = new Set<string>()
  for (const one of stored) {
    const answer = spaced(one)
    const key = answerKey(word, answer)
    if (!answer || !key || seen.has(key) || answers.length >= JOURNAL_LIMITS.values) continue
    seen.add(key)
    answers.push(answer)
  }
  return withAspects(fields, { ...(fields.aspects ?? {}), [word]: answers })
}

/** The fields with a mark set, or taken off (null). A mark is a whole number from 1 to the highest (`isMark`). */
export function withRating(fields: JournalFields, word: string, mark: number | null): JournalFields {
  const { ratings: had, ...rest } = fields
  const ratings: Record<string, number> = { ...(had ?? {}) }
  if (mark === null) delete ratings[word]
  else if (isMark(mark)) {
    if (!(word in ratings) && Object.keys(ratings).length >= JOURNAL_LIMITS.ratings) return fields
    ratings[word] = mark
  } else return fields
  return Object.keys(ratings).length ? { ...rest, ratings } : rest
}

/** The fields with the burn time set (whole minutes, held between one and a day: the clock's `minutesWithin`), or taken off (null). */
export function withMinutes(fields: JournalFields, minutes: number | null): JournalFields {
  const { minutes: _had, ...rest } = fields
  const within = minutesWithin(minutes)
  return within === null ? rest : { ...rest, minutes: within }
}
