// revolucionstyle.com/decor/artifacts/ratings/ratings-words.ts
//
// THE RATINGS BOARD'S WORDS, AND NOTHING ELSE: what it is called, what a
// press does, the name of each row it marks, what is said before its marks
// when they are read out, what a key or an assistive tool is offered to raise
// or lower a mark, and how a mark is said ("Burn: 4 of 5", the board's `spoken`).
// Its own fragment is words/words.json (CT8).
//
// A row whose word the fragment has no name for (a form that offers a word
// this board was not shipped with) is named by the flat journal's word for
// it where the scene has one (`journal.post.rating.<word>`), and by the word
// itself otherwise: never by a bare key, never left blank.
//
// Pure: no library, no page, no store. What a key says in the participant's
// language is handed in (the scene's `t`, kit/scene.ts).

import { en as ENGLISH } from './words/words.json'

/** The keys the board is named and explained by. */
export const RATINGS_KEYS = Object.freeze({
  label: 'journal.ratings.label',
  short: 'journal.ratings.short',
  hint: 'journal.ratings.hint',
  title: 'journal.ratings.title',
  raise: 'journal.ratings.raise',
  lower: 'journal.ratings.lower',
  marked: 'journal.ratings.marked',
  unmarked: 'journal.ratings.unmarked',
} as const)

/** The rows the fragment names, each with its own words to raise and lower it. */
export const RATINGS_NAMED_ROWS = Object.freeze(['draw', 'burn', 'construction', 'overall', 'flavour'] as const)

/** The key a row is named by: `journal.ratings.word.burn`. */
export const rowKey = (word: string): string => `journal.ratings.word.${word}`
/** The key that says one press raises a row's mark: `journal.ratings.raise.burn`. */
export const raiseKey = (word: string): string => `journal.ratings.raise.${word}`
/** The key that says one press lowers a row's mark. */
export const lowerKey = (word: string): string => `journal.ratings.lower.${word}`
/** Where the flat journal names a rating word (journal/post/words). */
const borrowedKey = (word: string): string => `journal.post.rating.${word}`

/** A word of the journal by its key, with its holes filled: the scene's `t`.
 *  It answers the key itself when nobody has the word. */
export type RatingsSay = (key: string, params?: Record<string, string | number>) => string

const english = ENGLISH as Record<string, string>

/** Fill `{token}` holes. */
const filled = (text: string, params?: Record<string, string | number>): string =>
  params ? text.replace(/\{([A-Za-z0-9_]+)\}/g, (hole, name: string) => (Object.hasOwn(params, name) ? String(params[name]) : hole)) : text

/** The English of a key, from the board's own fragment, holes filled; the
 *  key where it has none. */
export const ratingsEnglish = (key: string, params?: Record<string, string | number>): string =>
  Object.hasOwn(english, key) ? filled(english[key]!, params) : key

/** A key in the participant's language: the scene's word where it has one,
 *  else the board's own English. */
export function ratingsWord(key: string, say?: RatingsSay, params?: Record<string, string | number>): string {
  let said: string | undefined
  try { said = say?.(key, params) } catch { said = undefined }
  return said && said !== key ? said : ratingsEnglish(key, params)
}

/** What a row is called: the board's word for it, the flat journal's, or
 *  the word itself. */
export function rowName(word: string, say?: RatingsSay): string {
  if (Object.hasOwn(english, rowKey(word))) return ratingsWord(rowKey(word), say)
  let borrowed: string | undefined
  try { borrowed = say?.(borrowedKey(word)) } catch { borrowed = undefined }
  return borrowed && borrowed !== borrowedKey(word) ? borrowed : word
}

/** What raising a row's mark is called, in English where no catalog has its key. */
export const raiseLabel = (word: string, say?: RatingsSay): string =>
  Object.hasOwn(english, raiseKey(word)) ? ratingsWord(raiseKey(word), say) : ratingsWord(RATINGS_KEYS.raise, say, { word: rowName(word, say) })

/** What lowering a row's mark is called. */
export const lowerLabel = (word: string, say?: RatingsSay): string =>
  Object.hasOwn(english, lowerKey(word)) ? ratingsWord(lowerKey(word), say) : ratingsWord(RATINGS_KEYS.lower, say, { word: rowName(word, say) })

/** How a row's mark is said: "Burn: 4 of 5", or "Burn: not marked". */
export function markSaid(word: string, mark: number, say?: RatingsSay): string {
  const name = rowName(word, say)
  return mark > 0
    ? ratingsWord(RATINGS_KEYS.marked, say, { word: name, mark })
    : ratingsWord(RATINGS_KEYS.unmarked, say, { word: name })
}
