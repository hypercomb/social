// revolucionstyle.com/decor/artifacts/seal/seal-answers.ts
//
// WHAT A SEAL'S ASPECT OFFERS, AS DATA (CT6).
//
// A seal only declares its aspect. The answers it ships are a STARTER LIST
// (journal/choices/choice-list.ts): a data resource beside the seal's own
// data file (`seals/<word>-starter.json`), values with stable ids in the
// order they are offered, carrying no display text. Each answer reads by its
// catalog label (`choiceLabelKey`), in the hive's language, and the entry
// keeps its id. The list is checked by the same reader every list is
// (`starterListOf`); one that is not sound is refused when its seal is
// brought, never shown half.
//
// The answers open through the choices seam (scene/seams/choices.ts, the
// picker panel), which also deals the tiles under the aspect's own tile and
// what people offered; nothing here draws, lists or chooses.
//
// A seal with no starter list (the pairing, in the participant's own words)
// offers nothing, so pressing it opens its line and hands over the pen. The
// flavour seal ships no starter list either: its answers are the flavour
// wheel's alone (wheel/flavor-wheel.drone.ts and its service), and the
// choices seam hands its word to the wheel. (Until the scene hands that word
// on with no answers, seals/flavour.ts reads the wheel's index as its
// answers: a declared debt, said there.)

import type { DecorChoice } from '../../kit/decor.js'
import { choiceLabelKey, starterListOf, type StarterList } from '../../../journal/choices/choice-list.js'
import { sealWord } from './seal-words.js'

/** A starter list for `word`, checked; it throws when the resource is not one. */
export function sealStarter(raw: unknown, word: string): StarterList {
  const list = starterListOf(raw, word)
  if (!list) throw new Error(`the ${word} seal's starter list is not a sound choice list`)
  return list
}

/** The answers a starter list offers, as the choices seam takes them: each
 *  by its catalog label in the hive's language, with its id. */
export function starterAnswers(list: StarterList): DecorChoice[] {
  return list.values.map(value => ({ label: sealWord(choiceLabelKey(list.word, value.id)), id: value.id }))
}

/** The aspect's `choices`: read when the seal is pressed or set down, so the
 *  labels are in whatever language the hive speaks then. */
export const answersOf = (list: StarterList) => (): readonly DecorChoice[] => starterAnswers(list)

/** A seal that ships no answers: its line is the participant's own words. */
export const noAnswers = (): readonly DecorChoice[] => []
