// revolucionstyle.com/experience/moment-words.ts
//
// THE WORDS A MOMENT IS TOLD IN (W1-13). A smoke happens somewhere, at some
// hour, in some weather, with someone, in a mood, over a drink. The aspect
// word for that is `moment` (CT6, journal/choices/choice-list.ts
// `ASPECT_WORDS`), and its starter list is the experience vocabulary the
// Revolucion site already speaks: forty-one words in six groups, first planted
// as tiles by scripts/intel-build-revolucion.ts (its `experience` branch).
//
// THE VOCABULARY IS DATA. The words, their groups and their order live in
// moment-starter.json beside this file, a choice-list resource in the CT6
// format: stable ids, a group id on each, no display text. Every label comes
// through the catalogs under `journal.choice.moment.<id>` and
// `journal.choice-group.moment.<group>` (words/words.json is this package's
// fragment). Adding, dropping or reordering a word is an edit to the JSON and
// its fragment, never to code; no word of a moment is named here.
//
// THE GROUPS are read from the list, in the order their first value appears,
// so the picker (W2-12) offers them as the resource is written.
//
// WHAT AN ENTRY KEEPS for a moment is what CT6 says for any aspect: the id for
// a starter word, the typed text otherwise (`storedMoment`), and the reader
// maps an old page's English label to its id without rewriting the page
// (`readMoment`). Both are choice-list.ts applied to this list.
//
// Pure. No store, no network, no registration.

import type { ValueId } from '../cigar/cigar-words.js'
import {
  choiceGroupKey, choiceLabelKey, readValue, starterListOf, storedValue,
  type ReadValue, type StarterList,
} from '../journal/choices/choice-list.js'
import { journalWord } from '../journal/words/journal-words.js'
import STARTER from './moment-starter.json'

/** The aspect word whose starter list this is. */
export const MOMENT_WORD = 'moment'

/**
 * The moment starter list, checked whole by `starterListOf`. A resource that
 * does not read as a sound list for `moment` is a build fault: it fails here,
 * at load, rather than offering a picker that silently lost its words.
 */
export const MOMENT_STARTER: StarterList = (() => {
  const list = starterListOf(STARTER, MOMENT_WORD)
  if (!list) throw new Error('experience/moment-starter.json is not a sound starter list for "moment"')
  return list
})()

/** One word of a moment as a picker offers it. */
export interface MomentChoice {
  readonly id: ValueId
  /** Its catalog key (`journal.choice.moment.<id>`). */
  readonly labelKey: string
}

/** One group of moment words, in the list's order. */
export interface MomentGroup {
  readonly id: ValueId
  /** Its catalog key (`journal.choice-group.moment.<group>`). */
  readonly labelKey: string
  readonly choices: readonly MomentChoice[]
}

/**
 * The list's words by group: groups in the order each first appears, words
 * in the list's order within their group. A word without a group (a list may
 * ship one) is left out here, because a grouped picker has nowhere to put it;
 * it still reads and stores as a starter value.
 */
export const momentGroups = (list: StarterList = MOMENT_STARTER): MomentGroup[] => {
  const groups = new Map<ValueId, MomentChoice[]>()
  for (const value of list.values) {
    if (value.group === undefined) continue
    let choices = groups.get(value.group)
    if (!choices) groups.set(value.group, choices = [])
    choices.push({ id: value.id, labelKey: choiceLabelKey(list.word, value.id) })
  }
  return [...groups].map(([id, choices]) => ({ id, labelKey: choiceGroupKey(list.word, id), choices }))
}

/** The label of a moment word, in the language the hive is speaking. */
export const momentLabel = (id: ValueId): string => journalWord(choiceLabelKey(MOMENT_WORD, id))

/** The label of a moment group, in the language the hive is speaking. */
export const momentGroupLabel = (group: ValueId): string => journalWord(choiceGroupKey(MOMENT_WORD, group))

/** What an entry keeps for a moment answer: the id when it is a starter word,
 *  otherwise the text as typed. Empty for no answer. */
export const storedMoment = (typed: unknown): string => storedValue(MOMENT_STARTER, typed)

/** Read one stored moment answer: a starter word (by id and group) or the
 *  text as typed. Null for nothing. Never rewrites what was stored. */
export const readMoment = (stored: unknown): ReadValue | null => readValue(MOMENT_STARTER, stored)
