// revolucionstyle.com/journal/marks/marks-words.ts
//
// HOW THE MARKS AND THE WATCH SAY A WORD (CT8), wherever they are drawn on a
// page. Every sentence is a key under `journal.marks.` in this directory's
// fragment (words/words.json), whose texts are the ratings board's own in
// every language (its `journal.ratings.marked`, `unmarked` and `hint`), so a
// mark reads the same on the page as on the board in the room. The page hands
// in how it says a word (its `say`); this fragment's English answers where
// nothing else does.
//
// A ROW'S NAME IS BORROWED, never copied: the board's name for it
// (`journal.ratings.word.<word>`), else the post page's
// (`journal.post.rating.<word>`), else the word itself, spelled for reading.
// The board names a row the same way (ratings-words.ts `rowName`).
//
// Pure. It registers nothing.

import { readMarks } from './rating-marks.js'
import { en as ENGLISH } from './words/words.json'

/** Every word the marks say, by its key. */
export type MarksWordKey = keyof typeof ENGLISH

/** How a page says a word: its own, or one handed in by a spec. It answers
 *  the key itself where nobody has the word. */
export type MarksSay = (key: string, params?: Record<string, string | number>) => string

const own = ENGLISH as Readonly<Record<string, string>>

const fill = (text: string, params?: Record<string, string | number>): string =>
  text.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name: string) => (params && Object.hasOwn(params, name) ? String(params[name]) : token))

/** This fragment's English for a key, its holes filled; the key where it has none. */
export const marksEnglish = (key: string, params?: Record<string, string | number>): string =>
  Object.hasOwn(own, key) ? fill(own[key]!, params) : key

/** A key in the reader's language: the page's word where it has one, else this fragment's English. */
export function marksWord(key: MarksWordKey, say?: MarksSay, params?: Record<string, string | number>): string {
  let said: string | undefined
  try { said = say?.(key, params) } catch { said = undefined }
  return said && said !== key ? said : marksEnglish(key, params)
}

/** A machine word read aloud: `cut-style` is "Cut style". */
export const spelledMark = (word: string): string => {
  const words = String(word ?? '').replace(/[-_]+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** What a row is called: the board's word for it, the post page's, or the word itself. */
export function markName(word: string, say?: MarksSay): string {
  for (const key of [`journal.ratings.word.${word}`, `journal.post.rating.${word}`]) {
    let said: string | undefined
    try { said = say?.(key) } catch { said = undefined }
    if (said && said !== key) return said
  }
  return spelledMark(word)
}

/** How a row's mark is said: "Burn: 4 of 5", or "Burn: not marked". */
export const markSaying = (name: string, mark: number, say?: MarksSay): string =>
  mark > 0 ? marksWord('journal.marks.marked', say, { word: name, mark }) : marksWord('journal.marks.unmarked', say, { word: name })

/** One row as a page names it: its word, its name in the reader's language, and its mark (0 for none). */
export interface NamedMark {
  readonly word: string
  readonly label: string
  readonly mark: number
}

/** An entry's marks, read by the one model (`readMarks`: the room's rows, in
 *  its order) and named as the board names them. */
export const namedMarks = (
  ratings: Readonly<Record<string, unknown>> | null | undefined,
  offered?: readonly unknown[],
  say?: MarksSay,
): readonly NamedMark[] => readMarks(ratings, offered).map(row => ({ ...row, label: markName(row.word, say) }))
