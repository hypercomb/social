// revolucionstyle.com/decor/artifacts/pen/pen-words.ts
//
// THE PEN'S WORDS, AND NOTHING ELSE: what it is called, what a press does,
// and how each of its props reads ("blue-black ink", "fine nib", "cap
// posted on the end"), so whatever shows or announces the pen's choices says
// them in the participant's language. Its own fragment is words/words.json
// (CT8).
//
// Pure: no library, no page, no store. What a key says in the participant's
// language is handed in (the scene's `t`, kit/scene.ts).

import { en as ENGLISH } from './words/words.json'
import type { PenCap, PenInk, PenNib } from './pen-shape.js'

/** The keys the pen is named and explained by. */
export const PEN_KEYS = Object.freeze({
  label: 'journal.pen.label',
  short: 'journal.pen.short',
  hint: 'journal.pen.hint',
} as const)

/** The key one value of one prop is said by: `journal.pen.ink.sepia`. */
export const penChoiceKey = (field: 'ink' | 'nib' | 'cap', option: string): string => `journal.pen.${field}.${option}`

/** The key that says what a press on the part showing a prop does, one
 *  press deeper: `journal.pen.change.ink` ("Change the pen's ink"). */
export const penChangeKey = (field: 'ink' | 'nib' | 'cap'): string => `journal.pen.change.${field}`

/** A word of the journal by its key: the scene's `t`. It answers the key
 *  itself when nobody has the word. */
export type PenSay = (key: string) => string

/** The English of a key, from the pen's own fragment; the key where it has none. */
export const penEnglish = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

/** A key in the participant's language: the scene's word where it has one,
 *  else the pen's own English. */
export function penWord(key: string, say?: PenSay): string {
  const said = say?.(key)
  return said && said !== key ? said : penEnglish(key)
}

/** How the pen is set, in words: its ink, its nib, where its cap rests. */
export function penDescribed(props: { readonly ink: PenInk; readonly nib: PenNib; readonly cap: PenCap }, say?: PenSay): string {
  return [penChoiceKey('ink', props.ink), penChoiceKey('nib', props.nib), penChoiceKey('cap', props.cap)]
    .map(key => penWord(key, say))
    .join(', ')
}
