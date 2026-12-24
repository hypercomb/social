// revolucionstyle.com/journal/flat/flat-journal-model.spec.ts
//
// The flat journal's rules: an answer keeps its identity (CT6) and is shown by
// it; a press is the entry's next fields, ordered and omitted, never empty;
// the page starts nearly empty and the rest waits on the shelf.

import { describe, expect, it, vi } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import type { Journal } from '../entry/journal-document.js'
import type { JournalFields } from '../entry/journal-store.js'
import { markRows } from '../marks/rating-marks.js'
import { flavourOf } from '../../wheel/flavor-data.js'
import {
  FLAT_MINUTES, FLAT_RATINGS, answerKey, answerOf, aspectOfKey, cigarOf, fieldsOf, flatAspectKey, isWheelWord,
  linesOf, minutesShown, ratingsOf, ratingsShown, shelfOf, storedOf,
  withAnswer, withAnswers, withMinutes, withRating, withoutAnswer, type FlatAspect,
} from './flat-journal-model.js'

const strength: FlatAspect = {
  word: 'strength', part: 'Strength', wheel: false,
  choices: [{ label: 'Mild', id: 'mild' }, { label: 'Mild to medium', id: 'mild-medium' }, { label: 'Full', id: 'full' }],
}
const flavour: FlatAspect = { word: 'flavour', part: 'Flavour', wheel: true, choices: [] }
const pairing: FlatAspect = { word: 'pairing', part: 'Pairing', wheel: false, choices: [{ label: 'Espresso' }] }

const base: JournalFields = { when: 1_765_000_000 }

describe('an answer keeps its identity', () => {
  it('is kept as its starter id when it has one, else as written', () => {
    expect(storedOf({ label: 'Mild to medium', id: 'mild-medium' })).toBe('mild-medium')
    expect(storedOf({ label: '  Old   rum ' })).toBe('Old rum')
  })

  it('is one answer however it is spelled', () => {
    expect(answerKey('strength', 'Mild-Medium')).toBe(answerKey('strength', 'mild-medium'))
    expect(answerKey('pairing', 'Petit Corona')).toBe(answerKey('pairing', 'petit-corona'))
  })

  it('reads by the label of the choice it is, or as written', () => {
    expect(answerOf(strength, 'strength', 'mild-medium')).toEqual({ stored: 'mild-medium', label: 'Mild to medium' })
    expect(answerOf(strength, 'strength', 'Mild to medium')).toEqual({ stored: 'Mild to medium', label: 'Mild to medium' })
    expect(answerOf(pairing, 'pairing', 'Port wine')).toEqual({ stored: 'Port wine', label: 'Port wine' })
  })

  it('reads an answer no drawer offers by its word: a stop of one that is', () => {
    const burn: FlatAspect = { word: 'burn', part: 'Burn', wheel: false, choices: [{ label: 'Canoed', id: 'canoed' }] }
    vi.stubGlobal('ioc', { get: (key: string) => key === I18N_IOC_KEY ? { t: (asked: string) => asked === 'journal.choice.burn.a-long-run' ? 'A long run' : asked } : undefined })
    try {
      expect(answerOf(burn, 'burn', 'a-long-run')).toEqual({ stored: 'a-long-run', label: 'A long run' })
      expect(answerOf(burn, 'burn', 'deep-waves')).toEqual({ stored: 'deep-waves', label: 'deep-waves' })
    } finally { vi.unstubAllGlobals() }
  })

  it('reads a flavour the one way every page reads it: the wheel\'s own reading (W3-R16)', () => {
    expect(isWheelWord('Flavour')).toBe(true)
    expect(isWheelWord('pairing')).toBe(false)
    const cedar = answerOf(flavour, 'flavour', 'cedar')
    expect(cedar).toEqual({ stored: 'cedar', label: flavourOf('cedar').label })
    // An id and the words it reads as are one flavour, read the same.
    expect(answerOf(flavour, 'flavour', flavourOf('cedar').label).label).toBe(flavourOf('cedar').label)
    expect(answerOf(flavour, 'flavour', 'Tonka bean')).toEqual({ stored: 'Tonka bean', label: 'Tonka bean' })
    // Written words read as written, trimmed as the wheel trims them.
    expect(answerOf(flavour, 'flavour', '  Tonka bean ')).toEqual({ stored: '  Tonka bean ', label: flavourOf('  Tonka bean ').label })
  })
})

describe('a press is the entry\'s next fields', () => {
  it('adds an answer once, by its identity, keeping the order given', () => {
    const one = withAnswer(base, 'strength', 'mild')
    const two = withAnswer(one, 'strength', 'Mild')
    expect(two).toBe(one)
    expect(withAnswer(one, 'strength', 'full').aspects).toEqual({ strength: ['mild', 'full'] })
  })

  it('never adds nothing', () => {
    expect(withAnswer(base, 'strength', '   ')).toBe(base)
  })

  it('takes an answer off by its identity, and the word goes with its last answer', () => {
    const held: JournalFields = { ...base, aspects: { strength: ['mild', 'full'], pairing: ['Espresso'] } }
    expect(withoutAnswer(held, 'strength', 'Mild').aspects).toEqual({ strength: ['full'], pairing: ['Espresso'] })
    const gone = withoutAnswer(withoutAnswer(held, 'pairing', 'espresso'), 'strength', 'mild')
    expect(gone.aspects).toEqual({ strength: ['full'] })
    const empty = withoutAnswer(withoutAnswer(held, 'pairing', 'espresso'), 'strength', 'mild')
    expect(withoutAnswer(empty, 'strength', 'full')).toEqual(base)
    expect('aspects' in withoutAnswer(empty, 'strength', 'full')).toBe(false)
  })

  it('takes the stop an answer stood at off with it, and a stop alone leaves its answer', () => {
    const held: JournalFields = { ...base, aspects: { burn: ['even', 'canoed', 'a-long-run'] } }
    expect(withoutAnswer(held, 'burn', 'canoed').aspects).toEqual({ burn: ['even'] })
    expect(withoutAnswer(held, 'burn', 'a-long-run').aspects).toEqual({ burn: ['even', 'canoed'] })
  })

  it('sets a word\'s answers to exactly the wheel\'s selection', () => {
    const held: JournalFields = { ...base, aspects: { flavour: ['cedar'] } }
    expect(withAnswers(held, 'flavour', ['leather', 'cedar', 'Leather']).aspects).toEqual({ flavour: ['leather', 'cedar'] })
    expect(withAnswers(held, 'flavour', [])).toEqual(base)
  })

  it('sets a mark from 1 to 5, takes it off, and refuses anything else', () => {
    const one = withRating(base, 'draw', 4)
    expect(one.ratings).toEqual({ draw: 4 })
    expect(withRating(one, 'draw', null)).toEqual(base)
    expect(withRating(one, 'draw', 0)).toBe(one)
    expect(withRating(one, 'draw', 6)).toBe(one)
    expect(withRating(one, 'draw', 2.5)).toBe(one)
  })

  it('holds the burn time between a minute and a day, in whole minutes', () => {
    expect(withMinutes(base, 75).minutes).toBe(75)
    expect(withMinutes(base, 99_999).minutes).toBe(1440)
    expect(withMinutes({ ...base, minutes: 30 }, null)).toEqual(base)
    expect(withMinutes(base, 0)).toEqual(base)
    expect(withMinutes(base, 44.6).minutes).toBe(45)
  })

  it('takes what an entry said and lets go of its salt and signature', () => {
    const journal = { when: 1, cigar: 'c'.repeat(64), salt: 'a'.repeat(32), sig: 'b'.repeat(64), minutes: 3 } as Journal
    expect(fieldsOf(journal)).toEqual({ when: 1, cigar: 'c'.repeat(64), minutes: 3 })
  })
})

describe('the page starts nearly empty', () => {
  const partOf = (word: string): string => `[${word}]`

  it('draws a line for each aspect the entry holds, in its order', () => {
    const fields: JournalFields = { ...base, aspects: { pairing: ['Espresso'], strength: ['full'], mood: ['quiet'] } }
    const lines = linesOf(fields, [strength, pairing], partOf)
    expect(lines.map(line => line.word)).toEqual(['pairing', 'strength', 'mood'])
    expect(lines[1]!.answers).toEqual([{ stored: 'full', label: 'Full' }])
    expect(lines[2]!.part).toBe('[mood]')
  })

  it('keeps everything else on the shelf', () => {
    const fields: JournalFields = { ...base, aspects: { strength: ['full'] } }
    const shelf = shelfOf(fields, [strength, flavour, pairing], new Set(), { ratings: 'Marks', minutes: 'Burn time' }, true)
    expect(shelf.map(item => item.key)).toEqual([flatAspectKey('flavour'), flatAspectKey('pairing'), FLAT_RATINGS, FLAT_MINUTES])
    expect(shelf[0]!.wheel).toBe(true)
    expect(aspectOfKey(shelf[1]!.key)).toBe('pairing')
  })

  it('brings the marks and the burn time onto the page once held, or once put there', () => {
    expect(ratingsShown(base, new Set())).toBe(false)
    expect(ratingsShown({ ...base, ratings: { draw: 3 } }, new Set())).toBe(true)
    expect(ratingsShown(base, new Set([FLAT_RATINGS]))).toBe(true)
    expect(minutesShown(base, new Set())).toBe(false)
    expect(minutesShown({ ...base, minutes: 40 }, new Set())).toBe(true)
    const shelf = shelfOf({ ...base, minutes: 40 }, [], new Set([FLAT_RATINGS]), { ratings: 'Marks', minutes: 'Burn time' }, true)
    expect(shelf).toEqual([])
  })

  it('offers the burn time once: an aspect whose answers are burn times is the page\'s own watch (W3-12 F20)', () => {
    const timepiece: FlatAspect = { word: 'timepiece', part: 'Brenndauer', wheel: false, choices: [{ id: 'burn-45', label: '0:45' }, { id: 'burn-90', label: '1:30' }] }
    const shelf = shelfOf(base, [strength, timepiece], new Set(), { ratings: 'Wertungen', minutes: 'Brenndauer' }, true)
    expect(shelf.map(item => item.key)).toEqual([flatAspectKey('strength'), FLAT_RATINGS, FLAT_MINUTES])
    expect(shelf.filter(item => item.label === 'Brenndauer')).toHaveLength(1)
    // Read from what it offers, never from its word: one that offers nothing yet stays.
    expect(shelfOf(base, [{ ...timepiece, choices: [] }], new Set(), { ratings: 'Wertungen', minutes: 'Brenndauer' }, false).map(item => item.key))
      .toEqual([flatAspectKey('timepiece'), FLAT_MINUTES])
  })

  it('offers the marks only when there are rating words', () => {
    expect(shelfOf(base, [], new Set(), { ratings: 'Marks', minutes: 'Burn time' }, false).map(item => item.key)).toEqual([FLAT_MINUTES])
  })

  it('reads the marks in the room\'s rows: the form\'s, then the entry\'s own words, once each (journal/marks)', () => {
    expect(markRows({ aroma: 4, draw: 2 }, ['draw', 'burn', 'construction', 'overall'])).toEqual(['draw', 'burn', 'construction', 'overall', 'aroma'])
    const marks = ratingsOf({ ...base, ratings: { draw: 2 } }, ['draw', 'burn'], word => word.toUpperCase())
    expect(marks).toEqual([{ word: 'draw', label: 'DRAW', mark: 2 }, { word: 'burn', label: 'BURN', mark: null }])
  })

  it('writes the cigar\'s band as it was written, else from its record, hyphens read as spaces; its maker as the record folds it', () => {
    expect(cigarOf({ brand: 'padron', line: '1964-anniversary', vitola: 'torpedo', wrapper: 'maduro', origin: 'nicaragua' })).toEqual({
      line: 'padron 1964 anniversary torpedo', detail: ['maduro', 'nicaragua'], brand: 'padron', wrapper: 'maduro', vitola: 'torpedo',
    })
    expect(cigarOf(null)).toBeNull()
    const record = { brand: 'padron', line: '1964-anniversary', vitola: 'torpedo', wrapper: 'maduro' }
    // The maker (what its band's print is chosen by) is the record's own fold, however the words were written.
    expect(cigarOf(record, { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo', wrapper: 'Maduro' })).toEqual({
      line: 'Padrón 1964 Anniversary Torpedo', detail: ['Maduro'], brand: 'padron', wrapper: 'maduro', vitola: 'torpedo',
    })
  })
})
