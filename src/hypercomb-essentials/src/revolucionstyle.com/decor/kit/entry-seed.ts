// revolucionstyle.com/decor/kit/entry-seed.ts
//
// EVERY ENTRY ITS OWN. One number for each entry turns the leaf, places the
// veins you see, the teeth of the burn, the split of the cedar. The same
// entry gives the same number on every opening and on every device, so the
// same entry is the same picture wherever it is read.
//
// THE NUMBER IS THE ENTRY'S WHEN WITH WHAT WAS SAID. `when` is the entry's
// own whole second, as its pages say it (the word `when`); `said` is whatever
// else the picture is of (a burn's answers, a wrapper's id, the name of the
// thing drawn). Two pictures of one entry that are of different things get
// different numbers, and one picture keeps its number while nothing it is of
// changes. Nobody saying when and nothing said, it is one number for all.
//
// THESE ARE THE CIGAR'S NUMBERS. The burn's seed was worked out this way
// first (artifacts/cigar/cigar-told.ts, D-56: no two burn alike), and an
// entry written before this file burns exactly as it did: the spec holds the
// two to one answer, number for number.
//
// What is said is taken as given: in the order given, nothing folded and
// nothing left out. A caller that wants each answer once, whatever order they
// were told in, says them so (the cigar hands over each answer once).
//
// Pure. No scene, no renderer, nothing kept.

import type { DecorValue } from './decor.js'

/** The seed of an entry nobody says the when of, and of which nothing is said. */
export const ENTRY_SEED_UNTOLD = 1959

/**
 * The entry's own seed for one picture: a whole number from 0 to 2^32 - 1.
 * `when` is what the entry holds under the word `when` (a number or its
 * text: the two give the same seed), or undefined where it holds none.
 */
export function entrySeed(when: DecorValue | undefined, ...said: readonly string[]): number {
  if (when === undefined && said.length === 0) return ENTRY_SEED_UNTOLD
  let h = 0x811c9dc5
  for (const char of [when ?? ENTRY_SEED_UNTOLD, ...said].join('|')) h = Math.imul(h ^ char.codePointAt(0)!, 0x01000193)
  return (h ^ (h >>> 15)) >>> 0
}
