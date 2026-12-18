// revolucionstyle.com/decor/artifacts/ratings/ratings-marks.ts
//
// WHAT THE BOARD MARKS, AND WHERE A MARK IS KEPT.
//
// THE ROWS ARE DATA. The board has one row for each rating word the journal's
// default form offers (journal/offer/post-form.json, the same list the flat
// journal and the phone's page mark): today draw, burn, construction and
// overall. Changing what is marked is an edit to that file, never to this
// one. A form that offers more is drawn with more rows, up to `MOST_ROWS`.
//
// A MARK IS A NUMBER IN THE ENTRY. An entry keeps its marks as whole numbers
// from 1 to 5 by word (journal/entry/journal-document.ts `ratings`); a mark
// not set is absent. The board reads and writes them only through the scene
// (kit/scene.ts `DecorDraft`), never the store, and holds each under its own
// draft word, `rating:<word>`.
//
// IT DOES NOT TAKE THE `burn` OR `draw` WORDS (plan 9.3, W2-03). Those are
// the seals' words: under `burn` the entry holds the burn seal's answers
// ("even", "tunnelled"), and the seal keeps them. A rating of the burn is a
// different thing, a number, so it is held under `rating:burn`, and the two
// never meet. Whoever keeps the draft writes `rating:<word>` into the entry's
// `ratings` under `<word>`, and reads it back the same way.
//
// THE `rating:<word>` CONVENTION IS THE CONTRACT'S, NOT THIS BOARD'S. The
// scene's draft, the stills and whatever reads an entry's marks must all
// agree on it, and a board swapped in by its signature (D-38) must speak it
// too, so it belongs beside `DecorDraft` in kit/scene.ts, asked of the
// contract's steward (W2-03's report). Until it lands there, the board keeps
// this copy for itself. Nothing outside this directory imports it: a seam
// that imported an artifact would tie itself to one swappable module.
//
// Pure: no library, no page, no store.

import DEFAULT_FORM from '../../../journal/offer/post-form.json'
import type { DecorValue } from '../../kit/decor.js'
import { MARKS, MOST_ROWS } from './ratings-shape.js'

/** The board's own word: what it is registered and asked for by. Never an
 *  aspect's word, so it supersedes no seal. */
export const RATINGS_WORD = 'ratings'

/** What a draft word for a mark starts with: `rating:burn`. The board's own
 *  copy of the contract's convention (see above). */
export const RATINGS_DRAFT_PREFIX = 'rating:'

/** The draft word a mark of `word` is held under. */
export const ratingDraftWord = (word: string): string => `${RATINGS_DRAFT_PREFIX}${word}`

/** The rating word a draft word holds a mark of, or null for any other word. */
export function ratingOfDraftWord(word: string): string | null {
  return typeof word === 'string' && word.startsWith(RATINGS_DRAFT_PREFIX) && word.length > RATINGS_DRAFT_PREFIX.length
    ? word.slice(RATINGS_DRAFT_PREFIX.length)
    : null
}

/** A word a row may be named by: lower case, letters, digits and hyphens. */
const ROW_WORD = /^[a-z][a-z0-9-]{0,39}$/

/** The rating words a form offers, each once, in its order: the rows. */
export function ratingRows(offered: readonly unknown[] = DEFAULT_FORM.ratings): readonly string[] {
  const rows: string[] = []
  for (const word of Array.isArray(offered) ? offered : []) {
    if (typeof word === 'string' && ROW_WORD.test(word) && !rows.includes(word)) rows.push(word)
    if (rows.length >= MOST_ROWS) break
  }
  return Object.freeze(rows)
}

/** A mark as an entry keeps it: a whole number from 1 to 5. */
export const isMark = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MARKS

/** The mark held under a word: the last value that is a mark, or 0 for none. */
export function markOf(values: readonly DecorValue[] | null | undefined): number {
  const held = Array.isArray(values) ? values : []
  for (let i = held.length - 1; i >= 0; i--) if (isMark(held[i])) return held[i] as number
  return 0
}

/** What a press on mark `pressed` of a row holding `held` leaves it at: that
 *  mark, or none when it was already the mark (a press takes it back). */
export const pressedMark = (held: number, pressed: number): number =>
  isMark(pressed) ? (held === pressed ? 0 : pressed) : held

/** One mark higher, up to five. */
export const raisedMark = (held: number): number => Math.min(MARKS, Math.max(0, held) + 1)
/** One mark lower; below one is none. */
export const loweredMark = (held: number): number => Math.max(0, held - 1)

/** What the draft is told to hold for a mark: the number, or nothing. */
export const draftValues = (mark: number): readonly DecorValue[] => (isMark(mark) ? [mark] : [])
