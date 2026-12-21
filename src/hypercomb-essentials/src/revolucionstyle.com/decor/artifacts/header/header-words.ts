// revolucionstyle.com/decor/artifacts/header/header-words.ts
//
// THE HEADER'S WORDS, AND NOTHING ELSE.
//
// The header says two things: the entry's title, and the day it was smoked.
// It says them twice: painted into the 3D pass (header-decor.ts), so the
// smoke can cross them, and in the page for assistive tools (header-mirror.ts),
// where nobody sees them but a reader is read them. The two must be the same
// words, so both ask here and nowhere else.
//
// Pure: no library, no page, no store. What the participant's language is,
// and what a key says in it, is handed in.

import { en as ENGLISH } from './words/words.json'
import { en as JOURNAL_ENGLISH } from '../../../journal/words/words.json'

/** The latest `when` an entry may carry: the last second of the year 9999
 *  (journal/entry/journal-document.ts `JOURNAL_LIMITS.when`). */
export const HEADER_WHEN_MAX = 253_402_300_799

/** The longest title the header is handed, in UTF-16 units: the contract's
 *  own ceiling for words on one line (kit/decor.ts, a text field with no
 *  `max` of its own). The header paints all of it: the title wraps onto as
 *  many lines as it needs and the frame draws a longer one smaller. A tile's
 *  title may be longer still (its `title` decoration has no limit), so the
 *  scene reads a tile's props through `readHeaderProps` (header-decor.ts),
 *  which takes the title through `headerTitle` and never refuses one. */
export const HEADER_TITLE_MAX = 240

/** What a title cut to the ceiling ends with, so the cut is seen. */
export const HEADER_TITLE_CUT = '…'

/** Every key the header says of its own (words/words.json). */
export const HEADER_KEYS = {
  label: 'journal.header.label',
  hint: 'journal.header.hint',
} as const

/** The journal's own name, said where an entry has no title yet. It is the
 *  journal's word (journal/words/words.json), never a second spelling of it. */
export const HEADER_NAME_KEY = 'journal.name'

/** A word of the journal by its key: the scene's `t` (kit/scene.ts). It
 *  answers the key itself when nobody has the word. */
export type HeaderSay = (key: string) => string

/** What the header says: the title, the date as a reader reads it, and the
 *  date as a machine reads it (`YYYY-MM-DD`, for `<time datetime>`). The date
 *  is empty when the entry has no time yet. */
export interface HeaderSpoken {
  readonly title: string
  readonly date: string
  readonly datetime: string
}

/** The English of a key: the header's own fragment, else the journal's. */
const english = (key: string): string =>
  (ENGLISH as Record<string, string>)[key] ?? (JOURNAL_ENGLISH as Record<string, string>)[key] ?? key

/** A key in the participant's language: the scene's word where it has one,
 *  else its English. Never the bare key of a word the journal has. */
export function headerWord(key: string, say?: HeaderSay): string {
  const said = say?.(key)
  return said && said !== key ? said : english(key)
}

/** Runs of white space and control characters (a tab, a line break): each
 *  run is one space on a title's one line. */
const LOOSE = /[\s\u0000-\u001f\u007f]+/g

/** Words on one line: every run of white space and every control character
 *  one space, the ends trimmed. Anything that is not words is no words. */
export const headerOneLine = (raw: unknown): string =>
  typeof raw === 'string' ? raw.replace(LOOSE, ' ').trim() : ''

/**
 * A title as the header takes it, from whatever the tile holds: every run of
 * white space and every control character one space, the ends trimmed, and a
 * title past `HEADER_TITLE_MAX` cut at its last word that fits and ended with
 * `HEADER_TITLE_CUT`, so the cut shows. It never refuses a title, so the
 * header never falls back to another title, or keeps an old one, because the
 * tile's was too long or carried a line break. The page's mirror says the
 * whole title (header-mirror.ts).
 */
export function headerTitle(raw: unknown): string {
  const title = headerOneLine(raw)
  if (title.length <= HEADER_TITLE_MAX) return title
  let cut = HEADER_TITLE_MAX - HEADER_TITLE_CUT.length
  // Never half a letter: a pair of UTF-16 units is kept whole or left out.
  const unit = title.charCodeAt(cut - 1)
  if (unit >= 0xd800 && unit <= 0xdbff) cut--
  let kept = title.slice(0, cut)
  const space = kept.lastIndexOf(' ')
  if (space > cut / 2) kept = kept.slice(0, space)
  return kept.trimEnd() + HEADER_TITLE_CUT
}

/** A language tag `Intl` takes, or undefined (the runtime's own). */
function usableLocale(locale: string | undefined): string | undefined {
  const tag = locale?.trim()
  if (!tag) return undefined
  try {
    return Intl.DateTimeFormat.supportedLocalesOf([tag]).length ? tag : undefined
  } catch {
    return undefined
  }
}

const twoDigits = (n: number): string => String(n).padStart(2, '0')

/**
 * The header's words for these props.
 *
 * - The title is the one given, as `headerTitle` takes it. An empty title is
 *   the journal's own name (`journal.name`), so a journal that is not an
 *   entry yet still has a header.
 * - `when` is whole seconds since 1970, as the entry keeps it. Zero (or
 *   anything that is not a time an entry can carry) is no date. The date is
 *   the day it falls on where the reader is, written as their language
 *   writes a long date.
 */
export function headerSpoken(
  props: { readonly title: string; readonly when: number },
  say?: HeaderSay,
  locale?: string,
): HeaderSpoken {
  const title = headerTitle(props.title) || headerWord(HEADER_NAME_KEY, say)
  const when = props.when
  if (!(Number.isSafeInteger(when) && when > 0 && when <= HEADER_WHEN_MAX)) return { title, date: '', datetime: '' }
  const day = new Date(when * 1000)
  const date = new Intl.DateTimeFormat(usableLocale(locale), { dateStyle: 'long' }).format(day)
  const datetime = `${String(day.getFullYear()).padStart(4, '0')}-${twoDigits(day.getMonth() + 1)}-${twoDigits(day.getDate())}`
  return { title, date, datetime }
}
