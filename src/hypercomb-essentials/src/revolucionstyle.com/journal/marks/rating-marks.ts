// revolucionstyle.com/journal/marks/rating-marks.ts
//
// THE MARKS, ONCE (W3-R15). What a smoke is marked on, what a mark is, and
// what a press, a key or a second press does to one. The ratings board in the
// room (decor/artifacts/ratings), the flat journal's page and the phone's post
// page all read and set marks through this one model, so one entry reads the
// same wherever it is opened. It was the board's own (ratings-marks.ts); it
// moved here so a page may read it without importing an artifact, and the
// board keeps a re-export of it, unchanged.
//
// THE ROWS ARE DATA. One row for each rating word the journal's default form
// offers (journal/offer/post-form.json): today draw, burn, construction and
// overall. A form that offers more is drawn with more rows, up to
// `MOST_MARK_ROWS`. An entry that holds a mark under a word its form does not
// offer keeps it: its row comes after the form's (`markRows`), and a held
// mark is never cut to make room. A row is named by any word an entry may be
// keyed by (journal-document.ts `isJournalWord`): `café` and `葉巻` as well
// as `draw`.
//
// A MARK IS A NUMBER IN THE ENTRY: a whole number from 1 to 5 by word
// (journal/entry/journal-document.ts `ratings`); a mark not set is absent.
// In the room the scene's draft holds each under its own draft word,
// `rating:<word>`, so a rating of the burn (a number) never meets the burn
// seal's answers (`burn`: "even", "tunnelled"). Whoever keeps the draft writes
// `rating:<word>` into the entry's `ratings` under `<word>`.
//
// ONE PRESS RULE. A press on a hole sets that mark; a press on the mark a row
// already holds takes the mark back (`pressedMark`). The keys: an arrow up or
// right one mark more, down or left one less (below one is none), Home the
// first, End the last, Backspace or Delete none (`keyedMark`).
//
// Pure: no library, no page, no store.

import DEFAULT_FORM from '../offer/post-form.json'
import type { DecorValue } from '../../decor/kit/decor.js'
import { isJournalWord } from '../entry/journal-document.js'

/** The highest mark; the lowest is one (journal-document.ts `JOURNAL_LIMITS.rating`). */
export const RATING_MARKS = 5

/** The most rows marks are drawn with (journal-document.ts `JOURNAL_LIMITS.ratings`). */
export const MOST_MARK_ROWS = 12

/** What a draft word for a mark starts with: `rating:burn`. */
export const RATINGS_DRAFT_PREFIX = 'rating:'

/** The draft word a mark of `word` is held under. */
export const ratingDraftWord = (word: string): string => `${RATINGS_DRAFT_PREFIX}${word}`

/** The rating word a draft word holds a mark of, or null for any other word. */
export function ratingOfDraftWord(word: string): string | null {
  return typeof word === 'string' && word.startsWith(RATINGS_DRAFT_PREFIX) && word.length > RATINGS_DRAFT_PREFIX.length
    ? word.slice(RATINGS_DRAFT_PREFIX.length)
    : null
}

/** The rating words a form offers, each once, in its order: the rows. */
export function ratingRows(offered: readonly unknown[] = DEFAULT_FORM.ratings): readonly string[] {
  const rows: string[] = []
  for (const word of Array.isArray(offered) ? offered : []) {
    if (isJournalWord(word) && !rows.includes(word)) rows.push(word)
    if (rows.length >= MOST_MARK_ROWS) break
  }
  return Object.freeze(rows)
}

/**
 * The rows an entry is read with: the form's, in the form's order, then any
 * word the entry holds a mark under that the form does not offer, in the
 * order of the alphabet. The room, the flat page and the post page read the
 * same entry in this same order.
 *
 * Only the form's part is capped (`ratingRows`). A word the entry holds a
 * mark under is never cut to make room for the form's: a form of twelve
 * words and an entry holding a mark under a thirteenth read thirteen rows.
 * An entry holds at most twelve marks (journal-document.ts), so at most
 * twelve are added and an entry is read with at most twenty-four rows.
 */
export function markRows(held: Readonly<Record<string, unknown>> | null | undefined, offered: readonly unknown[] = DEFAULT_FORM.ratings): readonly string[] {
  const rows = [...ratingRows(offered)]
  const extra = Object.keys(held ?? {})
    .filter(word => isJournalWord(word) && !rows.includes(word) && isMark(held![word]))
    .sort()
    .slice(0, MOST_MARK_ROWS)
  rows.push(...extra)
  return Object.freeze(rows)
}

/** A mark as an entry keeps it: a whole number from 1 to 5. */
export const isMark = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= RATING_MARKS

/** The mark held under a word: the last value that is a mark, or 0 for none. */
export function markOf(values: readonly DecorValue[] | null | undefined): number {
  const held = Array.isArray(values) ? values : []
  for (let i = held.length - 1; i >= 0; i--) if (isMark(held[i])) return held[i] as number
  return 0
}

/** The mark an entry holds under a word, or 0 for none. */
export const entryMark = (ratings: Readonly<Record<string, unknown>> | null | undefined, word: string): number => {
  const mark = ratings && Object.hasOwn(ratings, word) ? ratings[word] : undefined
  return isMark(mark) ? mark : 0
}

/** One row as it is read: its word and its mark (0 for none). */
export interface MarkReading {
  readonly word: string
  readonly mark: number
}

/** An entry's marks as every surface reads them: one per row, in `markRows` order. */
export const readMarks = (ratings: Readonly<Record<string, unknown>> | null | undefined, offered?: readonly unknown[]): readonly MarkReading[] =>
  markRows(ratings, offered).map(word => ({ word, mark: entryMark(ratings, word) }))

/** What a press on mark `pressed` of a row holding `held` leaves it at: that
 *  mark, or none when it was already the mark (a press takes it back). */
export const pressedMark = (held: number, pressed: number): number =>
  isMark(pressed) ? (held === pressed ? 0 : pressed) : held

/** One mark higher, up to five. */
export const raisedMark = (held: number): number => Math.min(RATING_MARKS, Math.max(0, held) + 1)
/** One mark lower; below one is none. */
export const loweredMark = (held: number): number => Math.max(0, held - 1)

/** What a key does to a row holding `held`: the next mark (0 for none), or
 *  undefined for a key that does nothing to it. */
export function keyedMark(key: string, held: number): number | undefined {
  switch (key) {
    case 'ArrowRight': case 'ArrowUp': return raisedMark(held)
    case 'ArrowLeft': case 'ArrowDown': return loweredMark(held)
    case 'Home': return 1
    case 'End': return RATING_MARKS
    case 'Backspace': case 'Delete': return 0
    default: return undefined
  }
}

/** What the draft is told to hold for a mark: the number, or nothing. */
export const draftValues = (mark: number): readonly DecorValue[] => (isMark(mark) ? [mark] : [])
