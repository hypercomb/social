// revolucionstyle.com/decor/artifacts/box/box-words.ts
//
// THE BOX'S WORDS, AND NOTHING ELSE: what it is called, what it is, what a
// press on it does, and how each of its kinds of place, linings and lids
// reads, so whatever shows or announces its choices says them in the
// participant's language.
// Its own fragment is words/words.json (CT8). What its label says is the
// participant's own, never a key.
//
// Pure: no library, no page, no store. What a key says in the participant's
// language is handed in (the scene's `t`, kit/scene.ts).

import { en as ENGLISH } from './words/words.json'

/** The keys the box is named and explained by, and what a press does. */
export const BOX_KEYS = Object.freeze({
  label: 'journal.box.label',
  hint: 'journal.box.hint',
  open: 'journal.box.open',
  shut: 'journal.box.shut',
} as const)

/** The key one value of one prop is said by: `journal.box.lid.swing`. */
export const boxChoiceKey = (field: 'place' | 'lining' | 'lid', option: string): string => `journal.box.${field}.${option}`

/** A word of the journal by its key: the scene's `t`. It answers the key
 *  itself when nobody has the word. */
export type BoxSay = (key: string) => string

/** The English of a key, from the box's own fragment; the key where it has none. */
export const boxEnglish = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

/** A key in the participant's language: the scene's word where it has one,
 *  else the box's own English. */
export function boxWord(key: string, say?: BoxSay): string {
  const said = say?.(key)
  return said && said !== key ? said : boxEnglish(key)
}
