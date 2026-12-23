// revolucionstyle.com/decor/artifacts/flavour-wheel/flavour-wheel-words.ts
//
// THE WHEEL'S WORDS, AND NOTHING ELSE. Their fragment is words/words.json
// beside this file, in all fourteen locales; only the Words steward carries
// it into the catalogs. The flavours' and the families' own names are the
// wheel's (wheel/words/words.json, read through wheel/flavor-data.ts): none
// is kept here.
//
//   journal.flavour-wheel.label            what the disc is called on the shelf
//   journal.flavour-wheel.hint             one line on what a press does
//   journal.flavour-wheel.part             the word its line on the page opens
//                                          with: the flavour seal's own word in
//                                          every locale (the spec holds the two
//                                          to it), so a page reads the same
//                                          whichever of them wrote it
//   journal.flavour-wheel.disc             the lifted disc, to a screen reader
//   journal.flavour-wheel.at-notch[-chosen]  what stands at the notch
//   journal.flavour-wheel.notch            the station, to a screen reader
//   journal.flavour-wheel.chosen.one/other how many are chosen
//   journal.flavour-wheel.set-down         the rivet, pressed
//   journal.flavour-wheel.done             the word engraved under its count
//   journal.flavour-wheel.how / .keys      how it is used, by hand and by keys
//   journal.flavour-wheel.list             the tags of the family at the notch
//
// A word is asked of the journal's words first (`journalWord`: the shell's
// catalogs, then the module's own), and of this fragment's English when
// nobody has it yet, so a shell older than the package still reads, and a
// participant never reads a key.

import { journalWord } from '../../../journal/words/journal-words.js'
import { en as ENGLISH } from './words/words.json'

export const WHEEL_KEYS = Object.freeze({
  label: 'journal.flavour-wheel.label',
  hint: 'journal.flavour-wheel.hint',
  part: 'journal.flavour-wheel.part',
  disc: 'journal.flavour-wheel.disc',
  atNotch: 'journal.flavour-wheel.at-notch',
  atNotchChosen: 'journal.flavour-wheel.at-notch-chosen',
  notch: 'journal.flavour-wheel.notch',
  chosen: 'journal.flavour-wheel.chosen',
  setDown: 'journal.flavour-wheel.set-down',
  done: 'journal.flavour-wheel.done',
  how: 'journal.flavour-wheel.how',
  keys: 'journal.flavour-wheel.keys',
  list: 'journal.flavour-wheel.list',
})

export type WheelWordParams = Readonly<Record<string, string | number>>

/** Who is asked for a word: the scene's `t` where there is a scene, the
 *  journal's words otherwise. Answers the key itself when nobody has it. */
export type WheelAsk = (key: string, params?: WheelWordParams) => string

const english = ENGLISH as Readonly<Record<string, string>>

const filled = (text: string, params?: WheelWordParams): string =>
  params ? text.replace(/\{([A-Za-z0-9_]+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole)) : text

/** The English of a key, from this fragment, filled; where `params` carries
 *  a count, its `.one` or `.other`. The key itself where it has none. */
export function wheelEnglish(key: string, params?: WheelWordParams): string {
  const count = params?.['count']
  const plural = typeof count === 'number' ? english[`${key}.${count === 1 ? 'one' : 'other'}`] : undefined
  const text = plural ?? english[key]
  return text === undefined ? key : filled(text, params)
}

/** A key in the hive's language: whoever is asked first, then this
 *  fragment's English. A plural asks the language service by its key and
 *  the count (which picks `.one` or `.other`). */
export function wheelWord(key: string, params?: WheelWordParams, ask: WheelAsk = journalWord): string {
  let said: string | undefined
  try { said = ask(key, params) } catch { said = undefined }
  const unsaid = !said || said === key || said.startsWith(`${key}.`)
  return unsaid ? wheelEnglish(key, params) : said!
}

/** The keys this fragment carries, in its order. */
export const WHEEL_WORD_KEYS: readonly string[] = Object.freeze(Object.keys(english))
