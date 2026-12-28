// revolucionstyle.com/decor/kit/entry-seed.spec.ts
//
// The entry's seed, held to:
//
//   - it gives exactly the numbers the cigar's burn has been seeded with
//     since D-56, so an entry written before this file burns as it did. The
//     cigar now calls `entrySeed` itself, so the two are held to a THIRD
//     statement: D-56's own hash, written out here (`seedOfD56`), and a few
//     of its numbers written out as well;
//   - the same entry and the same things said are the same number, another
//     entry or another thing said is another;
//   - a when said as a number or as its text is one when.

import { describe, expect, it } from 'vitest'
import type { DecorValue } from './decor.js'
import { ENTRY_SEED_UNTOLD, entrySeed } from './entry-seed.js'
import { CIGAR_UNTOLD, cigarTold } from '../artifacts/cigar/cigar-told.js'

/** The cigar's seed for an entry that holds these. */
const burnSeed = (held: Record<string, readonly DecorValue[]>): number => cigarTold(word => held[word] ?? []).seed

/**
 * The burn's seed AS D-56 WORKED IT OUT, written out here and never
 * imported: the cigar's own `seedOf` of commit ce1bd8514, before it called
 * `entrySeed`. The cigar now asks `entrySeed` itself, so holding the two to
 * each other proves nothing; holding both to this does.
 */
function seedOfD56(...said: readonly unknown[]): number {
  let h = 0x811c9dc5
  for (const char of said.join('|')) h = Math.imul(h ^ char.codePointAt(0)!, 0x01000193)
  return (h ^ (h >>> 15)) >>> 0
}
const SEED_D56 = 1959

describe('entrySeed', () => {
  it('gives the numbers the burn was seeded with, written out', () => {
    expect(entrySeed(1766534400, 'canoed')).toBe(125468988)
    expect(entrySeed(1766534401, 'canoed')).toBe(1930880832)
    expect(entrySeed(1766534400)).toBe(669264501)
    expect(entrySeed(1766534400, 'even', 'needed-relighting')).toBe(3414013614)
    expect(entrySeed(undefined, 'canoed')).toBe(4268230114)
    expect(entrySeed('2026-12-24T18:30:00Z', 'wrapper', 'maduro')).toBe(388599424)
    expect(entrySeed(undefined)).toBe(1959)
  })

  it('is the burn\'s seed of D-56, number for number: for itself, and for what the cigar hands it', () => {
    // An answer alone, a when alone, both, two answers, and nothing at all.
    const cases: readonly [Record<string, readonly DecorValue[]>, number][] = [
      [{ when: [1766534400], burn: ['canoed'] }, seedOfD56(1766534400, 'canoed')],
      [{ when: [1766534400] }, seedOfD56(1766534400)],
      [{ burn: ['canoed'] }, seedOfD56(SEED_D56, 'canoed')],
      [{ when: [1766534400], burn: ['even', 'needed-relighting'] }, seedOfD56(1766534400, 'even', 'needed-relighting')],
      [{ when: ['2026-12-24T18:30:00Z'], burn: ['razor-even'] }, seedOfD56('2026-12-24T18:30:00Z', 'razor-even')],
      // An answer at one of its stops is seeded as its answer: a stop moves
      // nothing but how much. The cigar says the answer; the seed takes what
      // it is given.
      [{ when: [1766534400], burn: ['canoed', 'a-long-run'] }, seedOfD56(1766534400, 'canoed')],
      // Whatever else the entry holds, the burn's seed is of its when and its burn.
      [{ when: [1766534400], burn: ['canoed'], draw: ['tight'], minutes: [60] }, seedOfD56(1766534400, 'canoed')],
    ]
    for (const [held, was] of cases) expect(burnSeed(held), JSON.stringify(held)).toBe(was)
    // And by itself, given what the cigar gives it.
    expect(entrySeed(1766534400, 'canoed')).toBe(seedOfD56(1766534400, 'canoed'))
    expect(entrySeed(1766534400)).toBe(seedOfD56(1766534400))
    expect(entrySeed(undefined, 'canoed')).toBe(seedOfD56(SEED_D56, 'canoed'))
    expect(entrySeed('a when', 'ñ', '葉', '🍂')).toBe(seedOfD56('a when', 'ñ', '葉', '🍂'))
    // Nothing said at all was never hashed: the one number.
    expect(burnSeed({})).toBe(SEED_D56)
    expect(CIGAR_UNTOLD.seed).toBe(SEED_D56)
    expect(entrySeed(undefined)).toBe(SEED_D56)
  })

  it('is one number for all where nobody says when and nothing is said', () => {
    expect(ENTRY_SEED_UNTOLD).toBe(1959)
    expect(entrySeed(undefined)).toBe(ENTRY_SEED_UNTOLD)
    // Something said with no when is hashed from that one number, never left at it.
    expect(entrySeed(undefined, 'canoed')).not.toBe(ENTRY_SEED_UNTOLD)
    expect(entrySeed(undefined, 'canoed')).toBe(entrySeed(ENTRY_SEED_UNTOLD, 'canoed'))
  })

  it('is the same for the same entry, and another for another entry or another thing said', () => {
    expect(entrySeed(1766534400, 'canoed')).toBe(entrySeed(1766534400, 'canoed'))
    const seeds = [
      entrySeed(1766534400, 'canoed'), entrySeed(1766534401, 'canoed'), entrySeed(1766534400, 'even'),
      entrySeed(1766534400, 'canoed', 'even'), entrySeed(1766534400, 'even', 'canoed'), entrySeed(1766534400),
    ]
    expect(new Set(seeds).size).toBe(seeds.length)
  })

  it('reads a when said as a number or as its text as one when', () => {
    expect(entrySeed('1766534400', 'canoed')).toBe(entrySeed(1766534400, 'canoed'))
  })

  it('is a whole number an unsigned 32 bits hold, whatever is said', () => {
    for (const seed of [entrySeed(0), entrySeed(-1, ''), entrySeed(true, 'ñ', '葉', '🍂'), entrySeed('', 'a'.repeat(4000))]) {
      expect(Number.isInteger(seed)).toBe(true)
      expect(seed).toBeGreaterThanOrEqual(0)
      expect(seed).toBeLessThanOrEqual(0xffffffff)
    }
  })
})
