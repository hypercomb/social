// revolucionstyle.com/decor/artifacts/brand/brand-words.ts
//
// THE BAND BOOK'S WORDS, AND NOTHING ELSE. Its fragment is words/words.json
// beside this file (CT8), in all fourteen locales; only the Words steward
// carries it into the catalogs.
//
//   journal.brand.label     what it is called in a sentence
//   journal.brand.hint      the question its drawer asks
//   journal.brand.part      the word the page's brand line opens with
//   journal.brand.open      what a press does while it lies closed
//   journal.brand.choose    what a press on the pad does while its bands are
//                           fanned: the drawer of every brand again
//   journal.brand.next      the keys' way to step to the next band
//   journal.brand.take      the keys' way to choose the band stepped to
//   journal.brand.close     what a press on its gilt edge does while its
//                           bands are fanned
//   journal.brand.cigars    how many cigars of a maker people wrote about
//                           (`.one`, `.other`)
//   journal.brand.chosen    why a maker is laid nearest: it made the cigar
//                           this entry already names
//   journal.brand.said      why a maker is laid nearest: how many people who
//                           smoked its cigars also said what this entry says
//                           (`.one`, `.other`)
//
// Where a maker was heard from is the catalog's word
// (`journal.cigar.source.<source>`, cigar/words), and every answer of the
// entry is its starter list's (`journal.choice.<word>.<id>`).
//
// A word is asked of the journal's words first (`journalWord`: the shell's
// catalogs, then the module's own), and of the English of the fragment that
// owns it when nobody has it yet, so a shell older than the package reads.

import { journalWord } from '../../../journal/words/journal-words.js'
import { en as CATALOG_ENGLISH } from '../../../cigar/words/words.json'
import { en as ENGLISH } from './words/words.json'

/** Every key the band book says itself. */
export const BRAND_KEYS = Object.freeze({
  label: 'journal.brand.label',
  hint: 'journal.brand.hint',
  part: 'journal.brand.part',
  open: 'journal.brand.open',
  choose: 'journal.brand.choose',
  next: 'journal.brand.next',
  take: 'journal.brand.take',
  close: 'journal.brand.close',
  cigars: 'journal.brand.cigars',
  chosen: 'journal.brand.chosen',
  said: 'journal.brand.said',
})

/** What a word is filled with. */
export type BrandParams = Readonly<Record<string, string | number>>

/** Say a word: its key, and what fills its `{token}`s. */
export type BrandSay = (key: string, params?: BrandParams) => string

const english: Readonly<Record<string, string>> = { ...CATALOG_ENGLISH, ...ENGLISH }

/** `{token}`s filled from `params`; a token with no value is left as it is. */
const fill = (text: string, params?: BrandParams): string =>
  params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.hasOwn(params, name) ? String(params[name]) : whole)) : text

/** The English of a key, from the fragment that owns it; with a count, its
 *  `.one` or `.other`, as the language service picks them. The key where no
 *  fragment has it. */
export function brandEnglish(key: string, params?: BrandParams): string {
  const count = params?.['count']
  const plural = typeof count === 'number'
    ? (count === 1 && english[`${key}.one`] !== undefined ? english[`${key}.one`] : english[`${key}.other`])
    : undefined
  const text = plural ?? english[key]
  return text === undefined ? key : fill(text, params)
}

/** A key in the hive's language: the journal's word where someone has it,
 *  else the English of the fragment that owns it. */
export const brandWord: BrandSay = (key, params) => {
  const said = journalWord(key, params ? { ...params } : undefined)
  return said && said !== key ? said : brandEnglish(key, params)
}
