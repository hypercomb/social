// revolucionstyle.com/decor/artifacts/cutter/cutter-words.ts
//
// THE CUTTER'S WORDS, AND WHAT IT OFFERS THE PAGE, AS DATA (CT6, CT8).
//
// Its words are its own fragment, words/words.json beside this file, in all
// fourteen locales; only the Words steward carries them into the catalogs.
//
//   journal.cutter.label           what it is called
//   journal.cutter.hint            one line on what a press does
//   journal.cutter.part            the word its line on the page opens with
//   journal.cutter.<field>.<value> how each of its props reads ("walnut
//                                  cheeks", "V-notched blades"), for
//                                  whatever shows or announces its settings
//   journal.choice.cut.<id>        one answer it ships (choice-list.ts
//                                  `choiceLabelKey`, the key every starter
//                                  list's labels are kept under)
//
// THE ANSWERS ARE A STARTER LIST (journal/choices/choice-list.ts), a data
// resource beside it (cut-starter.json): values with stable ids, in the order
// they are offered, carrying no display text. Each answer reads by its
// catalog label in the hive's language, and the entry keeps its id. The list
// is read by the same reader every list is (`starterListOf`); one that is not
// sound is refused when the cutter is brought, never shown half. The answers
// open through the choices seam (scene/seams/choices.ts), which also deals
// the tiles under the cutter's own tile and what people offered: nothing
// here draws, lists or chooses.
//
// A word is asked of the scene's `t` where it is handed one, then of the
// journal's words (the shell's catalogs, then the module's own), and of this
// fragment's English when nobody has it yet.

import type { DecorAspect, DecorChoice } from '../../kit/decor.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { choiceLabelKey, starterListOf, starterValueOf, type StarterList } from '../../../journal/choices/choice-list.js'
import { foldValue } from '../../../cigar/cigar-words.js'
import { CUTTER_CAPS, type CutterBlade, type CutterCap, type CutterCheeks } from './cutter-shape.js'
import CAPS from './cut-caps.json'
import STARTER from './cut-starter.json'
import { en as ENGLISH } from './words/words.json'

/** The word the cutter is asked for by: the aspect it tells the page. */
export const CUTTER_NAME = 'cut'

/** The keys the cutter is named and explained by. */
export const CUTTER_KEYS = Object.freeze({
  label: 'journal.cutter.label',
  hint: 'journal.cutter.hint',
  part: 'journal.cutter.part',
} as const)

/** The key one value of one prop is said by: `journal.cutter.cheeks.walnut`. */
export const cutterChoiceKey = (field: 'blade' | 'cheeks', option: string): string => `journal.cutter.${field}.${option}`

/** A word of the journal by its key: the scene's `t`. It answers the key
 *  itself when nobody has the word. */
export type CutterSay = (key: string) => string

/** The English of a key, from the cutter's own fragment; the key where it has none. */
export const cutterEnglish = (key: string): string => (ENGLISH as Readonly<Record<string, string>>)[key] ?? key

/** A key in the participant's language: the scene's word where it has one,
 *  then the journal's, else the cutter's own English. */
export function cutterWord(key: string, say?: CutterSay): string {
  const told = say?.(key)
  if (told && told !== key) return told
  const said = journalWord(key)
  return said && said !== key ? said : cutterEnglish(key)
}

/** How the cutter is set, in words: its blades, its cheeks. */
export function cutterDescribed(props: { readonly blade: CutterBlade; readonly cheeks: CutterCheeks }, say?: CutterSay): string {
  return [cutterChoiceKey('blade', props.blade), cutterChoiceKey('cheeks', props.cheeks)].map(key => cutterWord(key, say)).join(', ')
}

/** The keys this fragment carries, in its order. */
export const CUTTER_WORD_KEYS: readonly string[] = Object.freeze(Object.keys(ENGLISH))

// ── the answers ───────────────────────────────────────────────────────

/** The cut's starter list, checked; it throws when the resource is not one. */
export function cutStarter(raw: unknown = STARTER): StarterList {
  const list = starterListOf(raw, CUTTER_NAME)
  if (!list) throw new Error('the cutter\'s starter list is not a sound choice list')
  return list
}

/** The answers a starter list offers, as the choices seam takes them: each
 *  by its catalog label in the hive's language, with its id. */
export function cutAnswers(list: StarterList): DecorChoice[] {
  return list.values.map(value => ({ label: cutterWord(choiceLabelKey(list.word, value.id)), id: value.id }))
}

/** What the cutter tells a page: the line that opens `Cut:`, and the answers
 *  it ships, read each time it is pressed or set down, so the labels are in
 *  whatever language the hive speaks then. */
export function cutAspect(list: StarterList = cutStarter()): DecorAspect {
  return Object.freeze({
    part: cutterEnglish(CUTTER_KEYS.part),
    partKey: CUTTER_KEYS.part,
    choices: (): readonly DecorChoice[] => cutAnswers(list),
  })
}

// ── what was cut off ──────────────────────────────────────────────────

/** What one cut leaves in the hole, as its data says: a cap's shape, or
 *  `none` where nothing is taken off. */
export type CapLeft = CutterCap | 'none'

/** What each starter answer leaves lying in the hole, and what any other
 *  words leave (cut-caps.json): data beside the starter list, so a new
 *  answer is given its cap there and no code is edited. */
export interface CutCaps {
  readonly caps: Readonly<Record<string, CapLeft>>
  readonly otherwise: CapLeft
}

const isCapLeft = (value: unknown): value is CapLeft =>
  value === 'none' || (CUTTER_CAPS as readonly unknown[]).includes(value)

/** The caps data, checked; it throws when it is not sound: every answer it
 *  names is one the starter list ships, and every cap is one the cutter
 *  can draw. */
export function cutCaps(raw: unknown = CAPS, list: StarterList = cutStarter()): CutCaps {
  const value = raw as { kind?: unknown; word?: unknown; caps?: unknown; otherwise?: unknown } | null
  const fail = (why: string): never => { throw new Error(`the cutter's caps are not sound: ${why}`) }
  if (!value || typeof value !== 'object' || value.kind !== 'cut-caps' || value.word !== list.word) return fail('not the caps of this word')
  if (!value.caps || typeof value.caps !== 'object' || Array.isArray(value.caps)) return fail('no caps')
  const ids = new Set<string>(list.values.map(one => one.id))
  const caps: Record<string, CapLeft> = {}
  for (const [id, cap] of Object.entries(value.caps as Record<string, unknown>)) {
    if (!ids.has(id)) fail(`${id} is not an answer it ships`)
    if (!isCapLeft(cap)) fail(`${id} leaves something it cannot draw`)
    caps[id] = cap as CapLeft
  }
  if (!isCapLeft(value.otherwise)) fail('what other words leave is not something it can draw')
  return Object.freeze({ caps: Object.freeze(caps), otherwise: value.otherwise as CapLeft })
}

/**
 * What a cut the entry holds leaves in the hole: the cap its starter answer
 * is given (by its id, a spelling of it, or older words it lists), else what
 * any other words leave, since something was cut. Nothing for nothing held,
 * and for a cut that takes nothing off.
 */
export function capLeftBy(list: StarterList, caps: CutCaps, held: unknown): CutterCap | null {
  if (!foldValue(held)) return null
  const value = starterValueOf(list, held)
  const left = value && Object.hasOwn(caps.caps, value.id) ? caps.caps[value.id]! : caps.otherwise
  return left === 'none' ? null : left
}
