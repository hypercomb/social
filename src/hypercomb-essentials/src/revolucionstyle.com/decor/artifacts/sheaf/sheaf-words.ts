// revolucionstyle.com/decor/artifacts/sheaf/sheaf-words.ts
//
// THE SHEAF'S WORDS, AND NOTHING ELSE. Its fragment is words/words.json
// beside this file (CT8), in all fourteen locales; only the Words steward
// carries it into the catalogs.
//
//   journal.sheaf.label      what it is called in a sentence
//   journal.sheaf.hint       what a press does
//   journal.sheaf.slip       on the slip, under the count: what it counts
//   journal.sheaf.empty      the one sheet of a sheaf with none yet
//   journal.sheaf.unnamed    a sheet whose entry names no cigar
//   journal.sheaf.blank      a sheet whose entry has no words
//   journal.sheaf.unheld     a sheet whose words this hive does not hold yet
//   journal.sheaf.more       the last line of a sheet that goes on: {words}…
//   journal.sheaf.spread     the acts a frame offers a route with no pointer
//   journal.sheaf.next
//   journal.sheaf.previous
//   journal.sheaf.open
//   journal.sheaf.gather
//   journal.sheaf.holds      what it says it holds, at rest: how many sheets
//   journal.sheaf.reading    what it says of the sheet drawn up: {cigar}, and that a press opens it
//   journal.sheaf.opening    what it says of the sheet being opened: {cigar}
//
// A word is asked of the scene that hosts the sheaf where there is one, then
// of the journal's words (`journalWord`: the shell's catalogs, then the
// module's own), and of the fragment's English where nobody has it yet, so a
// shell older than the package still reads.

import { journalWord } from '../../../journal/words/journal-words.js'
import { en as ENGLISH } from './words/words.json'

/** Every key the sheaf says. */
export const SHEAF_KEYS = Object.freeze({
  label: 'journal.sheaf.label',
  short: 'journal.sheaf.short',
  hint: 'journal.sheaf.hint',
  slip: 'journal.sheaf.slip',
  empty: 'journal.sheaf.empty',
  unnamed: 'journal.sheaf.unnamed',
  blank: 'journal.sheaf.blank',
  unheld: 'journal.sheaf.unheld',
  more: 'journal.sheaf.more',
  spread: 'journal.sheaf.spread',
  next: 'journal.sheaf.next',
  previous: 'journal.sheaf.previous',
  open: 'journal.sheaf.open',
  gather: 'journal.sheaf.gather',
  holds: 'journal.sheaf.holds',
  reading: 'journal.sheaf.reading',
  opening: 'journal.sheaf.opening',
} as const)

/** What a word is filled with. */
export type SheafParams = Readonly<Record<string, string | number>>

/** Say a word: its key, and what fills its `{token}`s. The key itself when
 *  nobody has the word. */
export type SheafSay = (key: string, params?: SheafParams) => string

const english: Readonly<Record<string, string>> = ENGLISH

/** `{token}`s filled from `params`; a token with no value is left as it is. */
const fill = (text: string, params?: SheafParams): string =>
  params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.hasOwn(params, name) ? String(params[name]) : whole)) : text

/** The English of a key, from the sheaf's own fragment; the key where it has none. */
export const sheafEnglish = (key: string, params?: SheafParams): string => {
  const text = english[key]
  return text === undefined ? key : fill(text, params)
}

/** A key in the participant's language: the hosting scene's word, else the
 *  journal's, else the fragment's English. */
export function sheafWord(key: string, params?: SheafParams, say?: SheafSay): string {
  const scene = say?.(key, params)
  if (scene && scene !== key) return scene
  const journal = journalWord(key, params ? { ...params } : undefined)
  return journal && journal !== key ? journal : sheafEnglish(key, params)
}
