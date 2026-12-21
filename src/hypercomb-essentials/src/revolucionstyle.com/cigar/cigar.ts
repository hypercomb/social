// revolucionstyle.com/cigar/cigar.ts
//
// THE OLD FORM'S CIGAR, AND THE WAY IT BECOMES A RECORD.
//
// The old dark form (journal/journal-entry.drone.ts) keeps a cigar as seven
// fields: brand, line, name, vitola, wrapper, origin, strength. The journal's
// cigar is a record of five words (cigar-record.ts, CT5). `cigarWordsOf` says
// the one way the first becomes the second, so every cigar the old form ever
// kept joins the cigar its writer would name in the new scene.
//
// Pure: no DOM, no network, no storage, no IoC. It exports and never registers.
import type { Cigar } from '../journal/journal-entry.js'
import type { CigarWords } from './cigar-record.js'

export type { Cigar }

export const cigarKey = (c: Cigar): string =>
  `${c.brand}|${c.line}|${c.name}|${c.vitola}`.toLowerCase().trim()

/** One line, single spaces, none at either end: how a written word is spelled (cigar-record.ts `readCigarWords`). */
const line = (value: unknown): string => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '')

/** The old form's "not one of these": a choice that says nothing about the cigar. */
const NOT_SAID = 'other'

/**
 * The old form's cigar as the five words a record is made of, or null when
 * it names no brand. The line and the name are one line here ("1964" and
 * "Anniversary" are the line "1964 Anniversary"); a vitola or wrapper of
 * "other" and an empty field are not said; strength is not part of a cigar's
 * identity and is left out. Nothing else is changed: whether the words make a
 * record is `makeCigarRecord`'s to say.
 */
export const cigarWordsOf = (cigar: Partial<Cigar> | null | undefined): CigarWords | null => {
  if (!cigar || typeof cigar !== 'object') return null
  const brand = line(cigar.brand)
  if (!brand) return null
  const said = (value: unknown): string | undefined => {
    const word = line(value)
    return word && word.toLowerCase() !== NOT_SAID ? word : undefined
  }
  const words: { brand: string; line?: string; vitola?: string; wrapper?: string; origin?: string } = { brand }
  const named = [line(cigar.line), line(cigar.name)].filter(Boolean).join(' ')
  if (named) words.line = named
  const vitola = said(cigar.vitola)
  if (vitola) words.vitola = vitola
  const wrapper = said(cigar.wrapper)
  if (wrapper) words.wrapper = wrapper
  const origin = line(cigar.origin)
  if (origin) words.origin = origin
  return words
}
