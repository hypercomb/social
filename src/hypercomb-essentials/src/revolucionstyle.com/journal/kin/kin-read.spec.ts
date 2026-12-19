// revolucionstyle.com/journal/kin/kin-read.spec.ts
//
// Kindred and pairings, worked out: a person is kin by the cigars and the kin
// words through the match engine, never by a word they share with nobody;
// you are never your own kin; values join by the fold and by the starter
// lists; the answer does not depend on the order smokes came in; pairings
// count people, not smokes; and "with this drink" names only cigars someone
// recorded with it.

import { describe, expect, it } from 'vitest'
import { matchEntry } from '../../discovery/match.js'
import { MOMENT_STARTER } from '../../experience/moment-words.js'
import { FLAVOUR_STARTER } from '../../wheel/flavor-data.js'
import {
  KIN_MOST, KIN_WEIGHTS, KIN_WORDS, NO_SELF, cigarsWithPairing, joinSelves, kinAspects, kinSelfOfEntry, kinSelfOfNumbers,
  kinSelfOfSmokes, kindredOf, pairingsOf, selfSays, wallPairings, type KinSmoke,
} from './kin-read.js'
import type { StarterList } from '../choices/choice-list.js'
import KIN from './kin.json'

const sig = (c: string): string => c.repeat(64)
const PADRON = sig('c'), OPUS = sig('d'), MONTE = sig('e')
const lists = { flavour: FLAVOUR_STARTER, moment: MOMENT_STARTER }

const smoke = (over: Partial<KinSmoke> & { sig: string }): KinSmoke => ({
  cigar: '', by: '', aspects: {}, hosts: ['a.example'], ...over,
})

const WALL: KinSmoke[] = [
  smoke({ sig: sig('1'), cigar: PADRON, by: 'me', you: true, aspects: { flavour: ['cedar', 'cocoa'], moment: ['evening'] } }),
  smoke({ sig: sig('2'), cigar: PADRON, by: 'ana', writer: { key: 'ana', host: 'a.example', name: 'Ana' }, when: 10, aspects: { flavour: ['cedar', 'leather'], pairing: ['rum'] } }),
  smoke({ sig: sig('3'), cigar: OPUS, by: 'ana', when: 20, aspects: { pairing: ['Rum', 'espresso'] } }),
  smoke({ sig: sig('4'), cigar: MONTE, by: 'ben', writer: { key: 'ben', host: 'b.example', typed: 'Ben' }, aspects: { flavour: ['Cocoa'], moment: ['Evening'], pairing: ['whiskey'] } }),
  smoke({ sig: sig('5'), cigar: OPUS, by: 'cleo', writer: { key: 'cleo', host: 'c.example', name: 'Cleo' }, aspects: { flavour: ['hay'], pairing: ['rum'] } }),
  smoke({ sig: sig('6'), cigar: PADRON, by: '', aspects: { flavour: ['cedar'], pairing: ['tea'] } }),
]

describe('the vocabulary', () => {
  it('comes from kin.json, folded, and the code spells none of it', () => {
    expect(KIN_WORDS.cigar).toBe(KIN.cigar)
    expect(KIN_WORDS.kindred).toEqual(KIN.kindred)
    expect(KIN_WORDS.pairing).toBe(KIN.pairing)
    expect(KIN_WEIGHTS[KIN.cigar]).toBe(KIN.weights.cigar)
    expect(KIN_MOST.people).toBe(KIN.most.people)
  })
})

describe('kinAspects', () => {
  it('folds the words, joins two spellings of one word, and drops what is not text', () => {
    expect(kinAspects({ Flavour: ['cedar'], flavour: ['cocoa', 3, ''], moment: 'evening', pairing: [] })).toEqual({ flavour: ['cedar', 'cocoa'] })
    expect(kinAspects(null)).toEqual({})
  })
})

describe('your side', () => {
  it('is made of an entry, of your own rows, of your numbers, and joined once each', () => {
    expect(kinSelfOfEntry({ cigar: PADRON, aspects: { Flavour: ['cedar'] } })).toEqual({ cigars: [PADRON], aspects: { flavour: ['cedar'] }, keys: [] })
    expect(kinSelfOfEntry({ cigar: 'not a signature' }).cigars).toEqual([])
    const mine = kinSelfOfSmokes(WALL)
    expect(mine.cigars).toEqual([PADRON])
    expect(mine.keys).toEqual(['me'])
    const numbers = kinSelfOfNumbers({ cigars: [{ cigar: OPUS }, { cigar: 'x' }], aspects: [{ word: 'Moment', answers: [{ stored: 'rain' }] }] })
    expect(numbers).toEqual({ cigars: [OPUS], aspects: { moment: ['rain'] }, keys: [] })
    const joined = joinSelves(mine, numbers, mine)
    expect(joined.cigars).toEqual([PADRON, OPUS])
    expect(joined.aspects['flavour']).toEqual(['cedar', 'cocoa'])
    expect(joined.aspects['moment']).toEqual(['evening', 'rain'])
    expect(joined.keys).toEqual(['me'])
  })

  it('says something only when it holds a cigar or an answer under a kin word', () => {
    expect(selfSays(NO_SELF)).toBe(false)
    expect(selfSays({ cigars: [], aspects: { pairing: ['rum'] } })).toBe(false)
    expect(selfSays({ cigars: [], aspects: { moment: ['rain'] } })).toBe(true)
    expect(selfSays({ cigars: [PADRON], aspects: {} })).toBe(true)
  })
})

describe('kindredOf', () => {
  const self = kinSelfOfSmokes(WALL)

  it('finds the people who share your cigars and answers, most alike first, never you and never nobody', () => {
    const kin = kindredOf(self, WALL, { lists })
    // Ana shares the cigar (it weighs double) and a flavour; Ben a flavour and the moment.
    expect(kin.map(one => one.key)).toEqual(['ana', 'ben'])
    expect(kin[0]!.score).toBeGreaterThan(kin[1]!.score)
    const ana = kin.find(one => one.key === 'ana')!
    expect(ana.cigars).toEqual([PADRON])
    expect(ana.because).toEqual({ flavour: ['cedar'] })
    expect(ana.entries).toBe(2)
    expect(ana.last).toBe(20)
    expect(ana.writer?.name).toBe('Ana')
    const ben = kin.find(one => one.key === 'ben')!
    // "Cocoa" and "Evening" are the starter values you keep as cocoa and evening.
    expect(ben.because).toEqual({ flavour: ['cocoa'], moment: ['evening'] })
    expect(ben.cigars).toEqual([])
  })

  it('scores a person through the match engine, over the cigar and the kin words, weighted by kin.json', () => {
    const kin = kindredOf(self, WALL, { lists })
    const ana = kin.find(one => one.key === 'ana')!
    const expected = matchEntry(
      { aspects: { [KIN_WORDS.cigar]: [PADRON], flavour: ['cedar', 'cocoa'], moment: ['evening'] } },
      { aspects: { [KIN_WORDS.cigar]: [PADRON, OPUS], flavour: ['cedar', 'leather'] } },
      { lists, weights: KIN_WEIGHTS },
    )
    expect(ana.score).toBeCloseTo(expected!, 10)
  })

  it('leaves out a person below the threshold, and a person who shares only what is not a kin word', () => {
    expect(kindredOf(self, WALL, { lists }).some(one => one.key === 'cleo')).toBe(false)
    const onlyPairing = kindredOf({ cigars: [], aspects: { pairing: ['rum'] } }, WALL, { lists })
    expect(onlyPairing).toEqual([])
    expect(kindredOf(self, WALL, { lists, threshold: 0.99 })).toEqual([])
  })

  it('never counts your own keys, even on a smoke the wall did not mark as yours', () => {
    const kin = kindredOf({ ...self, keys: ['ana'] }, WALL, { lists })
    expect(kin.map(one => one.key)).toEqual(['ben'])
  })

  it('gives the same people for the same smokes in any order, and one smoke heard twice counts once', () => {
    const forward = kindredOf(self, WALL, { lists })
    const backward = kindredOf(self, [...WALL].reverse(), { lists })
    expect(backward).toEqual(forward)
    const twice = kindredOf(self, [...WALL, WALL[1]!], { lists })
    expect(twice.find(one => one.key === 'ana')!.entries).toBe(2)
  })

  it('is nothing for a side that says nothing, and keeps to its limit', () => {
    expect(kindredOf(NO_SELF, WALL)).toEqual([])
    expect(kindredOf(self, WALL, { lists, limit: 1 })).toHaveLength(1)
  })
})

describe('pairings', () => {
  it('counts what people had with one cigar by people, joined by the fold', () => {
    const padron = pairingsOf(PADRON, WALL)
    expect(padron.map(one => [one.stored, one.people])).toEqual([['rum', 1], ['tea', 1]])
    const opus = pairingsOf(OPUS, WALL)
    // Ana's "Rum" and Cleo's "rum" are one pairing, two people.
    expect(opus[0]).toMatchObject({ key: 'rum', people: 2, entries: 2 })
    expect(opus.map(one => one.key)).toEqual(['rum', 'espresso'])
    expect(pairingsOf('nope', WALL)).toEqual([])
  })

  it('reads a starter value by its id where a list is handed in', () => {
    const list = { kind: 'choice-list', word: 'pairing', values: [{ id: 'whiskey', was: ['Whisky'] }] } as unknown as StarterList
    const smokes = [smoke({ sig: sig('7'), cigar: MONTE, by: 'dan', aspects: { pairing: ['Whisky'] } }), ...WALL]
    const monte = pairingsOf(MONTE, smokes, { lists: { pairing: list } })
    expect(monte).toEqual([{ key: 'whiskey', stored: 'whiskey', starter: true, people: 2, entries: 2 }])
  })

  it('lays the wall out by cigar: the ones asked for first, then by people, then plain order', () => {
    expect(wallPairings(WALL).map(one => one.cigar)).toEqual([OPUS, PADRON, MONTE].sort((a, b) => {
      const people: Record<string, number> = { [OPUS]: 2, [PADRON]: 2, [MONTE]: 1 }
      return people[b]! - people[a]! || (a < b ? -1 : 1)
    }))
    expect(wallPairings(WALL, { first: [MONTE] })[0]!.cigar).toBe(MONTE)
    expect(wallPairings(WALL, { limit: 1 })).toHaveLength(1)
  })

  it('names, with one drink, only the cigars someone recorded with it', () => {
    const withRum = cigarsWithPairing('rum', WALL)
    expect(withRum.map(one => one.cigar).sort()).toEqual([OPUS, PADRON].sort())
    expect(cigarsWithPairing('rum', WALL, { exclude: [OPUS] }).map(one => one.cigar)).toEqual([PADRON])
    expect(cigarsWithPairing('milk', WALL)).toEqual([])
    expect(cigarsWithPairing('', WALL)).toEqual([])
  })
})
