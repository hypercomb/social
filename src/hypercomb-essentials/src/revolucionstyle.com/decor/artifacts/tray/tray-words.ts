// revolucionstyle.com/decor/artifacts/tray/tray-words.ts
//
// THE TRAY'S WORDS, AND NOTHING ELSE: what it is called, what it is, and how
// each of its linings and kinds of place reads, so whatever shows or
// announces its choices says them in the participant's language. Its own
// fragment is words/words.json (CT8). What its label says is the
// participant's own, never a key.
//
// Pure: no library, no page, no store. What a key says in the participant's
// language is handed in (the scene's `t`, kit/scene.ts).

import { en as ENGLISH } from './words/words.json'

/** The keys the tray is named and explained by. */
export const TRAY_KEYS = Object.freeze({
  label: 'journal.tray.label',
  hint: 'journal.tray.hint',
} as const)

/** The key one value of one prop is said by: `journal.tray.lining.cedar`. */
export const trayChoiceKey = (field: 'lining' | 'place', option: string): string => `journal.tray.${field}.${option}`

/** A word of the journal by its key: the scene's `t`. It answers the key
 *  itself when nobody has the word. */
export type TraySay = (key: string) => string

/** The English of a key, from the tray's own fragment; the key where it has none. */
export const trayEnglish = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

/** A key in the participant's language: the scene's word where it has one,
 *  else the tray's own English. */
export function trayWord(key: string, say?: TraySay): string {
  const said = say?.(key)
  return said && said !== key ? said : trayEnglish(key)
}
