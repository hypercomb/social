// revolucionstyle.com/decor/artifacts/humidor/humidor-words.ts
//
// THE HUMIDOR'S WORDS, AND NOTHING ELSE. Its fragment is words/words.json
// beside this file (CT8), in all fourteen locales; only the Words steward
// carries it into the catalogs.
//
//   journal.humidor.label     what it is called in a sentence
//   journal.humidor.hint      the question its drawer asks
//   journal.humidor.part      the word the page's cigar line opens with
//   journal.humidor.open      what a press does while it is shut
//   journal.humidor.choose    the drawer, asked for while it is open
//   journal.humidor.next      step to the next cigar in it (its tag shows)
//   journal.humidor.take      take the cigar stepped to: it is the one
//   journal.humidor.close     shut it (a press on its clasp)
//   journal.humidor.measure   a vitola's measure: "{length} in × {ring} ring"
//   journal.humidor.said      why a cigar is laid nearest: how many people
//                             who smoked it also said what this entry says
//
// The words it borrows are said by their own keys: where a cigar came from
// is the catalog's (`journal.cigar.source.<source>`, cigar/words), a vitola's
// and a wrapper's name and every answer of the entry are the starter lists'
// (`journal.choice.<word>.<id>`).
//
// A word is asked of the journal's words first (`journalWord`: the shell's
// catalogs, then the module's own), and of the English of the fragment that
// owns it when nobody has it yet, so a shell older than the package reads.

import { journalWord } from '../../../journal/words/journal-words.js'
import { en as CATALOG_ENGLISH } from '../../../cigar/words/words.json'
import { en as ENGLISH } from './words/words.json'

/** Every key the humidor says itself. */
export const HUMIDOR_KEYS = Object.freeze({
  label: 'journal.humidor.label',
  hint: 'journal.humidor.hint',
  part: 'journal.humidor.part',
  open: 'journal.humidor.open',
  choose: 'journal.humidor.choose',
  next: 'journal.humidor.next',
  take: 'journal.humidor.take',
  close: 'journal.humidor.close',
  measure: 'journal.humidor.measure',
  said: 'journal.humidor.said',
})

/** What a word is filled with. */
export type HumidorParams = Readonly<Record<string, string | number>>

/** Say a word: its key, and what fills its `{token}`s. */
export type HumidorSay = (key: string, params?: HumidorParams) => string

const english: Readonly<Record<string, string>> = { ...CATALOG_ENGLISH, ...ENGLISH }

/** `{token}`s filled from `params`; a token with no value is left as it is. */
const fill = (text: string, params?: HumidorParams): string =>
  params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.hasOwn(params, name) ? String(params[name]) : whole)) : text

/** The English of a key, from the fragment that owns it; with a count, its
 *  `.one` or `.other`, as the language service picks them. The key where
 *  no fragment has it. */
export function humidorEnglish(key: string, params?: HumidorParams): string {
  const count = params?.['count']
  const plural = typeof count === 'number'
    ? (count === 1 && english[`${key}.one`] !== undefined ? english[`${key}.one`] : english[`${key}.other`])
    : undefined
  const text = plural ?? english[key]
  return text === undefined ? key : fill(text, params)
}

/** A key in the hive's language: the journal's word where someone has it,
 *  else the English of the fragment that owns it. */
export const humidorWord: HumidorSay = (key, params) => {
  const said = journalWord(key, params ? { ...params } : undefined)
  return said && said !== key ? said : humidorEnglish(key, params)
}
