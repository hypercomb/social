// revolucionstyle.com/cigar/cigar-words.ts
//
// WHEN TWO WORDS ABOUT A CIGAR ARE THE SAME WORD.
//
// A journal is told things about a cigar in words: its vitola, its wrapper,
// what it tasted of. Two people who write "Petit Corona" and "petit-corona"
// have said the same thing, and everything that joins what people said (the
// wall, the canned answers, "others who smoked this") depends on them being
// counted as one. This file holds only that: the fold that decides it, and the
// type of a value's stable id.
//
// THE FOLD. NFC, case folded without a locale, every run that is not a letter,
// a digit or a combining mark becomes one hyphen, edge hyphens go. Text that
// is not a string is nothing.
//
// WHY IT IS WRITTEN HERE AND NOT BORROWED. A tile name folds into its molecule
// address by `moleculeKey` (hypercomb-core molecule-address.ts), and for text
// that carries no combining mark this fold gives exactly that answer; the spec
// holds the two together. It is not `moleculeKey` itself because the address
// fold counts a combining mark as a separator (lineage-key.ts `SEPARATORS`),
// and for what people type in three languages the shell ships that is wrong:
//
//   · Hindi writes its vowels as marks, so किम and काम both came out क-म: two
//     words counted as one value.
//   · Arabic written with its vowel marks was cut at every one of them
//     (عَسَل came out ع-س-ل).
//   · Turkish İ lowercases to i and a combining dot; the dot was then cut off
//     as a separator, so İnce was neither ince nor its own fold.
//
// An address cannot move once things are kept under it, so the address keeps
// its fold. A value's identity is taken fresh from the text each time values
// are joined, so it can be right. The NAME of a word's shared list is an
// address and stays `moleculeKey` (journal/choices/choice-list.ts).
//
// WHAT THE FOLD LEAVES APART, ON PURPOSE. An accent is part of the word:
// Padrón and Padron are two values, and so are an Arabic word with its vowel
// marks and without. Turkish dotless ı is a letter of its own and is not i.
//
// FOLD WHAT WAS WRITTEN, NEVER A FOLD OF SOMETHING ELSE. The fold is taken of
// the text a person typed or of a stored id. Folding a fold changes nothing,
// and an id is its own fold (`isValueId`), so an id and the text that names it
// meet at one key.
//
// Exports; registers nothing.

declare const valueId: unique symbol

/**
 * The stable id of a value a starter list ships (`petit-corona`, `black-pepper`).
 * A machine name: lowercase a to z and digits, joined by single hyphens. What
 * it is called in any language comes through the catalogs, and a catalog key
 * takes only these characters (journal/words/assemble-words.mjs), so an id is
 * always a sound last part of one. It is also its own fold, so it never needs
 * folding to be compared.
 */
export type ValueId = string & { readonly [valueId]: true }

const VALUE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Every run that is not a letter, a digit or a mark standing on one. */
const SEPARATORS = /[^\p{L}\p{N}\p{M}]+/gu
const EDGE_HYPHENS = /^-+|-+$/g
/** What a capital İ lowercases to: i and a combining dot. The letter is i. */
const DOTTED_I = /i̇/g

/**
 * The identity of a word: what two spellings share when they are one value.
 * Empty for nothing at all, and a value is text: anything else is nothing.
 * Text written only in symbols has no letters to fold and stays its own
 * lowercased self, so it is still a value and not nothing.
 */
export const foldValue = (text: unknown): string => {
  if (typeof text !== 'string') return ''
  const lower = settleCase(text)
  return lower.replace(SEPARATORS, '-').replace(EDGE_HYPHENS, '') || lower.trim()
}

/** Lowercase in composed form until nothing moves. Lowercasing a capital that
 *  carries a mark can leave a letter and mark that compose further (H with a
 *  macron below lowercases to h and the mark, which compose to one letter), and
 *  dropping the dot from a lowercased İ can expose another such pair; one pass
 *  would then fold the fold differently. A few passes always settle. */
const settleCase = (text: string): string => {
  const once = (t: string): string => t.normalize('NFC').toLowerCase().replace(DOTTED_I, 'i').normalize('NFC')
  let before = text
  let after = once(before)
  for (let pass = 0; pass < 8 && after !== before; pass++) {
    before = after
    after = once(before)
  }
  return after
}

/** Is this text a stable id: lowercase a to z and digits, joined by single
 *  hyphens? */
export const isValueId = (text: unknown): text is ValueId =>
  typeof text === 'string' && VALUE_ID.test(text)

/** Are these two the same value? Nothing is never the same as anything. */
export const sameValue = (a: unknown, b: unknown): boolean => {
  const folded = foldValue(a)
  return folded.length > 0 && folded === foldValue(b)
}
