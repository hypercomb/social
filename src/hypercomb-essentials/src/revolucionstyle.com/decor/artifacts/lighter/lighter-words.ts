// revolucionstyle.com/decor/artifacts/lighter/lighter-words.ts
//
// THE LIGHTER'S WORDS, AND WHAT ITS ASPECT OFFERS.
//
// Its fragment is words/words.json beside this file (CT8), in all fourteen
// locales; only the Words steward carries it into the catalogs.
//
//   journal.lighter.label / hint / part     what it is called, what a press
//                                           does, the word its line opens with
//   journal.lighter.strike / close          its two acts, by name
//   journal.lighter.<field>.<option>        how each of its props reads
//   journal.lighter.change.<field>          what a press on a part changes,
//                                           one press deeper
//   journal.choice.light.<id>               one answer its starter list ships
//   journal.choice-group.light.<group>      the heading those answers are under
//
// THE `light` ASPECT (CT6): ONE question, how the light took (toasted
// slowly, at once, in a few passes, or needing a touch-up), since the page
// holds one decision per aspect; what lit it is the lighter's own flame (its
// prop), never a second question folded into this one. Its
// answers are a STARTER LIST (light-starter.json), values with stable ids,
// read through the same reader every list is (`starterListOf`); each reads
// by its catalog label in the hive's language, and the entry keeps its id.
// A word is asked of the journal's words first (`journalWord`), and of this
// fragment's English when nobody has it yet.
//
// Pure: no library, no page, no store.

import type { DecorChoice } from '../../kit/decor.js'
import { choiceGroupKey, choiceLabelKey, starterListOf, type StarterList } from '../../../journal/choices/choice-list.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import STARTER from './light-starter.json'
import type { LighterFace, LighterFinish, LighterFlame } from './lighter-shape.js'
import { en as ENGLISH } from './words/words.json'

/** The word the lighter answers to: the aspect it carries. */
export const LIGHT_WORD = 'light'

/** The keys the lighter is named and explained by, and its acts. */
export const LIGHTER_KEYS = Object.freeze({
  label: 'journal.lighter.label',
  hint: 'journal.lighter.hint',
  part: 'journal.lighter.part',
  strike: 'journal.lighter.strike',
  close: 'journal.lighter.close',
} as const)

/** The fields of the lighter a press one level deeper changes. */
export type LighterField = 'finish' | 'face' | 'flame'

/** The key one value of one prop is said by: `journal.lighter.finish.satin`. */
export const lighterChoiceKey = (field: LighterField, option: string): string => `journal.lighter.${field}.${option}`

/** The key that says what a press on the part showing a prop does: `journal.lighter.change.face`. */
export const lighterChangeKey = (field: LighterField): string => `journal.lighter.change.${field}`

/** A word of the journal by its key: the scene's `t`. It answers the key
 *  itself when nobody has the word. */
export type LighterSay = (key: string) => string

/** The English of a key, from the lighter's own fragment; the key where it has none. */
export const lighterEnglish = (key: string): string => (ENGLISH as Readonly<Record<string, string>>)[key] ?? key

/** A key in the participant's language: the scene's word where it has one,
 *  then the journal's, then the lighter's own English. Never a bare key. */
export function lighterWord(key: string, say?: LighterSay): string {
  for (const ask of [say, journalWord]) {
    const said = ask?.(key)
    if (said && said !== key) return said
  }
  return lighterEnglish(key)
}

/** How the lighter is set, in words: its finish, its face, its flame. */
export function lighterDescribed(
  props: { readonly finish: LighterFinish; readonly face: LighterFace; readonly flame: LighterFlame },
  say?: LighterSay,
): string {
  return [lighterChoiceKey('finish', props.finish), lighterChoiceKey('face', props.face), lighterChoiceKey('flame', props.flame)]
    .map(key => lighterWord(key, say))
    .join(', ')
}

/** The `light` aspect's starter list, checked; it throws when the resource is not one. */
export function lightStarter(raw: unknown = STARTER): StarterList {
  const list = starterListOf(raw, LIGHT_WORD)
  if (!list) throw new Error('the lighter\'s starter list is not a sound choice list')
  return list
}

/** The answers a starter list offers, as the choices seam takes them: each by
 *  its catalog label in the hive's language, with its id and its heading. */
export function lightAnswers(list: StarterList = lightStarter(), say?: LighterSay): DecorChoice[] {
  return list.values.map(value => ({
    label: lighterWord(choiceLabelKey(list.word, value.id), say),
    id: value.id,
    ...(value.group ? { group: lighterWord(choiceGroupKey(list.word, value.group), say) } : {}),
  }))
}
