// revolucionstyle.com/decor/artifacts/seal/seal-words.ts
//
// THE SEALS' WORDS, AND NOTHING ELSE: what each seal is called, what a press
// on it does, the word its line on the page opens with, and how each answer a
// seal ships reads. Their fragment is words/words.json beside this file (CT8),
// in all fourteen locales; only the Words steward carries it into the
// catalogs.
//
//   journal.seal.<word>.label    what the seal is called (its name on the shelf)
//   journal.seal.<word>.hint     one line on what it tells the page
//   journal.seal.<word>.part     the word its line on the page opens with
//   journal.choice.<word>.<id>   one answer a seal ships (choice-list.ts
//                                `choiceLabelKey`, the key every starter
//                                list's labels are kept under)
//
// A word is asked of the journal's words first (`journalWord`: the shell's
// catalogs, then the module's own), and of this fragment's English when
// nobody has it yet, so a shell older than the package still reads.

import type { DecorAspect } from '../../kit/decor.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import type { SealDevice, SealSpec } from './seal-decor.js'
import { en as ENGLISH } from './words/words.json'

/** The keys one seal is said by. */
export interface SealKeys {
  readonly label: string
  readonly hint: string
  readonly part: string
}

/** The keys the seal of `word` is said by. */
export const sealKeys = (word: string): SealKeys => Object.freeze({
  label: `journal.seal.${word}.label`,
  hint: `journal.seal.${word}.hint`,
  part: `journal.seal.${word}.part`,
})

/** The English of a key, from the seals' own fragment; the key where it has none. */
export const sealEnglish = (key: string): string => (ENGLISH as Readonly<Record<string, string>>)[key] ?? key

/** A key in the hive's language: the journal's word where someone has it,
 *  else the fragment's English. */
export function sealWord(key: string): string {
  const said = journalWord(key)
  return said && said !== key ? said : sealEnglish(key)
}

/**
 * A seal as its data file declares it: its word, what its aspect offers, and
 * the device its die presses (a picture, the same in every language). What it
 * is called, what a press does and the word its line opens with are its
 * keys, with the fragment's English beside each for a frame that has no
 * words yet.
 */
export function declareSeal(word: string, aspect: Pick<DecorAspect, 'choices' | 'names'>, device: SealDevice): SealSpec {
  const keys = sealKeys(word)
  return Object.freeze({
    name: word,
    label: sealEnglish(keys.label),
    labelKey: keys.label,
    hint: sealEnglish(keys.hint),
    hintKey: keys.hint,
    device: Object.freeze(device.map(part => Object.freeze({ ...part }))),
    aspect: Object.freeze({
      part: sealEnglish(keys.part),
      partKey: keys.part,
      ...(aspect.names ? { names: true } : {}),
      choices: aspect.choices,
    }),
  })
}

/** The keys this fragment carries, in its order. */
export const SEAL_WORD_KEYS: readonly string[] = Object.freeze(Object.keys(ENGLISH))
