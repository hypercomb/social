// revolucionstyle.com/decor/artifacts/ashtray/ashtray-words.ts
//
// THE ASHTRAY'S WORDS, AND NOTHING ELSE: what it is called, what a press
// does, what emptying it is called, and how each of its props reads ("house
// red glaze", "four cigar rests"), so whatever shows or announces it says it
// in the participant's language. Its own fragment is words/words.json (CT8).
//
// Pure: no library, no page, no store. What a key says in the participant's
// language is handed in (the scene's `t`, kit/scene.ts).

import { en as ENGLISH } from './words/words.json'
import type { AshtrayMade, AshtrayRests } from './ashtray-shape.js'

/** The keys the ashtray is named and explained by, and its one act. */
export const ASHTRAY_KEYS = Object.freeze({
  label: 'journal.ashtray.label',
  short: 'journal.ashtray.short',
  hint: 'journal.ashtray.hint',
  empty: 'journal.ashtray.empty',
  clean: 'journal.ashtray.ash.clean',
  ashed: 'journal.ashtray.ash.held',
} as const)

/** The fields a press one level deeper changes. */
export type AshtrayField = 'made' | 'rests'

/** The key one value of one prop is said by: `journal.ashtray.made.red`. */
export const ashtrayChoiceKey = (field: AshtrayField, option: string): string => `journal.ashtray.${field}.${option}`

/** The key that says what a press on the part showing a prop does, one
 *  press deeper: `journal.ashtray.change.made` ("Change the glaze"). */
export const ashtrayChangeKey = (field: AshtrayField): string => `journal.ashtray.change.${field}`

/** A word of the journal by its key: the scene's `t`. It answers the key
 *  itself when nobody has the word. */
export type AshtraySay = (key: string) => string

/** The English of a key, from the ashtray's own fragment; the key where it has none. */
export const ashtrayEnglish = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

/** A key in the participant's language: the scene's word where it has one,
 *  else the ashtray's own English. */
export function ashtrayWord(key: string, say?: AshtraySay): string {
  const said = say?.(key)
  return said && said !== key ? said : ashtrayEnglish(key)
}

/** How the ashtray is set, in words: what it is made of, its rests, and
 *  whether there is ash in it. */
export function ashtrayDescribed(props: { readonly made: AshtrayMade; readonly rests: AshtrayRests; readonly ash: number }, say?: AshtraySay): string {
  return [ashtrayChoiceKey('made', props.made), ashtrayChoiceKey('rests', props.rests), props.ash > 0 ? ASHTRAY_KEYS.ashed : ASHTRAY_KEYS.clean]
    .map(key => ashtrayWord(key, say))
    .join(', ')
}
