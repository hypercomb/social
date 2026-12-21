import { describe, expect, it } from 'vitest'
import { isReservedPoolWord, moleculeKey } from '@hypercomb/core'
import { isValueId, type ValueId } from '../../cigar/cigar-words.js'
import { fragmentProblems } from '../words/assemble-words.mjs'
import {
  ASPECT_WORDS, CHOICE_LIST_KIND,
  choiceGroupKey, choiceLabelKey, choiceListName,
  joinValues, readValue, starterListOf, starterValueOf, storedValue, valueKey,
  type StarterList,
} from './choice-list.js'

const id = (text: string): ValueId => {
  if (!isValueId(text)) throw new Error(`not an id: ${text}`)
  return text
}

const list = (raw: unknown, word?: string): StarterList => {
  const made = starterListOf(raw, word)
  if (!made) throw new Error('not a starter list')
  return made
}

const vitola = list({
  kind: 'choice-list', word: 'vitola',
  values: [{ id: 'petit-corona' }, { id: 'corona' }, { id: 'robusto' }, { id: 'toro' }],
})

const strength = list({
  kind: 'choice-list', word: 'strength',
  values: [
    { id: 'mild' },
    { id: 'mild-medium', was: ['Mild to medium'] },
    { id: 'medium' },
  ],
})

const flavour = list({
  kind: 'choice-list', word: 'flavour',
  values: [
    { id: 'black-pepper', group: 'spice' },
    { id: 'cinnamon', group: 'spice' },
    { id: 'cedar', group: 'wood' },
  ],
})

describe('the aspect words', () => {
  it("are today's ten, then cut, light and moment", () => {
    expect([...ASPECT_WORDS]).toEqual([
      'cigar', 'scroll',
      'humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing',
      'cut', 'light', 'moment',
    ])
    expect(new Set(ASPECT_WORDS).size).toBe(13)
  })

  it('each names its own shared list, and is a name a tile may take', () => {
    for (const word of ASPECT_WORDS) {
      expect(choiceListName(word)).toBe(word)
      expect(isReservedPoolWord(word)).toBe(false)
    }
    expect(new Set(ASPECT_WORDS.map(choiceListName)).size).toBe(ASPECT_WORDS.length)
  })
})

describe('choiceListName', () => {
  it('is the word as a tile name folds, so the list is the trait tile\'s own', () => {
    expect(choiceListName('Vitola')).toBe('vitola')
    expect(choiceListName('  VITOLA ')).toBe('vitola')
    expect(choiceListName('Ring Gauge')).toBe('ring-gauge')
    // A list's name is an ADDRESS: it folds as the tile's molecule does, in
    // any script, whatever the value fold makes of the same text. Where the
    // address fold is wrong (two Hindi words at one address), the list is
    // wherever the tile is; the address is core's to mend, not this file's.
    for (const word of [...ASPECT_WORDS, 'Ring Gauge', 'Año', '葉巻', 'किम', 'काम']) {
      expect(choiceListName(word)).toBe(moleculeKey(word))
    }
    expect(choiceListName('Año')).toBe('año')
  })

  it('names a list for a word this build has never heard of', () => {
    expect(choiceListName('aroma')).toBe('aroma')
  })

  it('names no list for nothing, for symbols, or for a reserved pool word', () => {
    expect(choiceListName('')).toBe('')
    expect(choiceListName('   ')).toBe('')
    expect(choiceListName(undefined)).toBe('')
    expect(choiceListName('★')).toBe('')
    expect(choiceListName('Bees')).toBe('')
    expect(choiceListName('dependencies')).toBe('')
  })

  it('names no list for a word a tile name does not fold to itself (a capital İ)', () => {
    // The molecule of `İnce` is not its own fold, so no tile is reliably
    // that name. As a VALUE the same text is simply `ince` (cigar-words.spec.ts).
    expect(choiceListName('İnce')).toBe('')
  })

  it('names no list for what is not text', () => {
    for (const not of [7, true, {}, ['vitola'], null]) expect(choiceListName(not)).toBe('')
  })
})

describe('the starter resource', () => {
  it('reads a list of stable ids, in the order written', () => {
    expect(vitola.kind).toBe(CHOICE_LIST_KIND)
    expect(vitola.word).toBe('vitola')
    expect(vitola.values.map(value => value.id)).toEqual(['petit-corona', 'corona', 'robusto', 'toro'])
    expect(flavour.values[0]).toEqual({ id: 'black-pepper', group: 'spice' })
    expect(strength.values[1]).toEqual({ id: 'mild-medium', was: ['Mild to medium'] })
  })

  it('carries no display text: a label is a catalog key made from the word and the id', () => {
    expect(choiceLabelKey('vitola', id('petit-corona'))).toBe('journal.choice.vitola.petit-corona')
    expect(choiceLabelKey('Flavour', id('black-pepper'))).toBe('journal.choice.flavour.black-pepper')
    expect(choiceGroupKey('flavour', id('spice'))).toBe('journal.choice-group.flavour.spice')
    expect(choiceLabelKey('★', id('x'))).toBe('')
    // Unknown fields are not part of the format and do not come through.
    const made = list({ kind: 'choice-list', word: 'draw', values: [{ id: 'tight', label: 'Tight' }], note: 'x' })
    expect(made).toEqual({ kind: 'choice-list', word: 'draw', values: [{ id: 'tight' }] })
  })

  it('every label key is one the words assembler takes', () => {
    // The shape the assembler holds a key to (words/assemble-words.mjs KEY).
    const shape = /^journal(?:\.[A-Za-z0-9-]+)+$/
    const keys = [vitola, strength, flavour].flatMap(made => made.values.flatMap(value => [
      choiceLabelKey(made.word, value.id),
      ...(value.group !== undefined ? [choiceGroupKey(made.word, value.group)] : []),
    ]))
    expect(keys.length).toBe(13)
    for (const key of keys) expect(key).toMatch(shape)
    // And the assembler itself, given them as a fragment.
    const english = Object.fromEntries(keys.map(key => [key, 'a label']))
    expect(fragmentProblems({ en: english }, ['en'])).toEqual([])
    // What it would have made of an id outside a to z, had one been let in.
    expect(fragmentProblems({ en: { 'journal.choice.vitola.café': 'Café' } }, ['en'])).not.toEqual([])
  })

  it('a word, an id or a group a catalog key cannot spell makes no starter list', () => {
    const bad: unknown[] = [
      { kind: 'choice-list', word: 'vitola', values: [{ id: 'café' }] },
      { kind: 'choice-list', word: 'vitola', values: [{ id: '葉巻' }] },
      { kind: 'choice-list', word: 'vitola', values: [{ id: 'robusto' }, { id: 'padrón-1964' }] },
      { kind: 'choice-list', word: 'flavour', values: [{ id: 'black-pepper', group: 'épice' }] },
      { kind: 'choice-list', word: 'año', values: [{ id: 'petit-corona' }] },
      { kind: 'choice-list', word: 'año', values: [] },
    ]
    for (const raw of bad) expect(starterListOf(raw)).toBeNull()
    // The same text is a fine thing to SAY: it is a community value.
    expect(storedValue(vitola, 'Café')).toBe('Café')
    expect(valueKey(vitola, 'Café')).toBe('café')
  })

  it('a word a catalog key cannot spell has a list and no label keys', () => {
    expect(choiceListName('Año')).toBe('año')
    expect(choiceLabelKey('Año', id('petit-corona'))).toBe('')
    expect(choiceGroupKey('Año', id('spice'))).toBe('')
    expect(choiceLabelKey('葉巻', id('x'))).toBe('')
    // An id that is not one, forced past the type, makes no key either.
    expect(choiceLabelKey('vitola', 'café' as ValueId)).toBe('')
    expect(choiceGroupKey('flavour', 'Spice' as ValueId)).toBe('')
    expect(choiceLabelKey(7, id('x'))).toBe('')
  })

  it('answers in the key order the resource is written in', () => {
    const scrambled = { values: [{ was: [' Mild  to medium '], group: 'body', id: 'mild-medium' }], word: 'strength', kind: 'choice-list' }
    expect(JSON.stringify(starterListOf(scrambled))).toBe(
      '{"kind":"choice-list","word":"strength","values":[{"id":"mild-medium","group":"body","was":["Mild to medium"]}]}',
    )
    // Reading what was written gives the same bytes again.
    const once = JSON.stringify(strength)
    expect(JSON.stringify(starterListOf(JSON.parse(once)))).toBe(once)
  })

  it('may be empty: a word answered only in your own words', () => {
    expect(starterListOf({ kind: 'choice-list', word: 'pairing', values: [] })).toEqual({ kind: 'choice-list', word: 'pairing', values: [] })
  })

  it('is believed only for the word it was asked for', () => {
    const raw = { kind: 'choice-list', word: 'vitola', values: [{ id: 'robusto' }] }
    expect(starterListOf(raw, 'vitola')).not.toBeNull()
    expect(starterListOf(raw, 'Vitola')).not.toBeNull()
    expect(starterListOf(raw, 'wrapper')).toBeNull()
  })

  it('is whole or not a list at all', () => {
    const bad: unknown[] = [
      null, 'vitola', [],
      { kind: 'need-list', word: 'vitola', values: [] },
      { kind: 'choice-list', values: [] },
      { kind: 'choice-list', word: 'Vitola', values: [] },
      { kind: 'choice-list', word: 'bees', values: [] },
      { kind: 'choice-list', word: 'vitola' },
      { kind: 'choice-list', word: 'vitola', values: ['robusto'] },
      { kind: 'choice-list', word: 'vitola', values: [{ id: 'robusto' }, { id: 'Petit Corona' }] },
      { kind: 'choice-list', word: 'vitola', values: [{ id: 'robusto' }, {}] },
      { kind: 'choice-list', word: 'vitola', values: [{ id: 'robusto', group: 'Short ones' }] },
      { kind: 'choice-list', word: 'vitola', values: [{ id: 'robusto', was: 'Robusto' }] },
      { kind: 'choice-list', word: 'vitola', values: [{ id: 'robusto', was: ['  '] }] },
      { kind: 'choice-list', word: 'vitola', values: [{ id: 'robusto', was: [7] }] },
    ]
    for (const raw of bad) expect(starterListOf(raw)).toBeNull()
  })

  it('refuses a list in which one text could be read as two values', () => {
    expect(starterListOf({ kind: 'choice-list', word: 'vitola', values: [{ id: 'robusto' }, { id: 'robusto' }] })).toBeNull()
    expect(starterListOf({ kind: 'choice-list', word: 'vitola', values: [{ id: 'corona' }, { id: 'petit-corona', was: ['Corona'] }] })).toBeNull()
    expect(starterListOf({ kind: 'choice-list', word: 'vitola', values: [{ id: 'petit-corona', was: ['Small'] }, { id: 'corona', was: ['small'] }] })).toBeNull()
    // A value may list its own name; that is one reading, not two.
    expect(starterListOf({ kind: 'choice-list', word: 'vitola', values: [{ id: 'petit-corona', was: ['Petit Corona', 'Petit corona'] }] })).not.toBeNull()
  })
})

describe('what an entry keeps', () => {
  it('keeps the id when the answer is a starter value, however it was typed', () => {
    expect(storedValue(vitola, 'petit-corona')).toBe('petit-corona')
    expect(storedValue(vitola, 'Petit Corona')).toBe('petit-corona')
    expect(storedValue(vitola, '  PETIT corona ')).toBe('petit-corona')
    expect(storedValue(strength, 'Mild to medium')).toBe('mild-medium')
  })

  it('keeps the typed text when no id exists', () => {
    expect(storedValue(vitola, 'Double Corona')).toBe('Double Corona')
    expect(storedValue(vitola, '  Double   Corona ')).toBe('Double Corona')
    expect(storedValue(null, 'Petit Corona')).toBe('Petit Corona')
    expect(storedValue(undefined, 'Rum, neat')).toBe('Rum, neat')
  })

  it('keeps nothing for no answer', () => {
    expect(storedValue(vitola, '')).toBe('')
    expect(storedValue(vitola, '   ')).toBe('')
    expect(storedValue(vitola, undefined)).toBe('')
  })

  it('a value is text: a number, a flag or an object is no answer, to every function alike', () => {
    const year = list({ kind: 'choice-list', word: 'vitola', values: [{ id: '1964' }] })
    for (const not of [7, 1964, 1965, 0, true, {}, ['1964']]) {
      for (const held of [year, vitola, null]) {
        expect(storedValue(held, not)).toBe('')
        expect(valueKey(held, not)).toBe('')
        expect(readValue(held, not)).toBeNull()
        expect(starterValueOf(held, not)).toBeUndefined()
      }
    }
    // The TEXT of a number is an answer, and is the id when there is one.
    expect(storedValue(year, '1964')).toBe('1964')
    expect(readValue(year, '1964')).toEqual({ id: '1964' })
    expect(storedValue(year, '1965')).toBe('1965')
    expect(valueKey(year, '1965')).toBe('1965')
    expect(readValue(year, '1965')).toEqual({ text: '1965' })
    // Nothing kept, no key and a null reading always go together.
    for (const stored of ['', '  ', undefined, null, 7, 'Robusto', '1964', '★']) {
      const nothing = valueKey(year, stored) === ''
      expect(storedValue(year, stored) === '').toBe(nothing)
      expect(readValue(year, stored) === null).toBe(nothing)
    }
  })

  it('what is kept is found again as the same value', () => {
    for (const typed of ['Petit Corona', 'Double Corona', 'toro', 'Salomón']) {
      const kept = storedValue(vitola, typed)
      expect(storedValue(vitola, kept)).toBe(kept)
      expect(valueKey(vitola, kept)).toBe(valueKey(vitola, typed))
    }
  })
})

describe('joining values across people', () => {
  it('"Petit Corona" and "petit-corona" are one value', () => {
    expect(valueKey(null, 'Petit Corona')).toBe(valueKey(null, 'petit-corona'))
    expect(valueKey(vitola, 'Petit Corona')).toBe(valueKey(vitola, 'petit-corona'))
  })

  it('an id one person kept and the text another typed are one value, with or without the list', () => {
    const kept = storedValue(vitola, 'Petit Corona')
    expect(valueKey(vitola, kept)).toBe('petit-corona')
    // A reader holding no starter list still joins them.
    expect(valueKey(null, kept)).toBe(valueKey(null, 'Petit corona'))
  })

  it('a community value is its fold, and a different word is a different value', () => {
    expect(valueKey(vitola, 'Double Corona')).toBe('double-corona')
    expect(valueKey(vitola, 'double  corona!')).toBe('double-corona')
    expect(valueKey(vitola, 'Double Corona')).not.toBe(valueKey(vitola, 'Corona'))
    expect(valueKey(vitola, '')).toBe('')
  })

  it('offers every starter value first, in order, with whoever said it', () => {
    const joined = joinValues(vitola, [
      { text: 'Petit Corona', by: 'ana' },
      { text: 'petit-corona', by: 'ben' },
      { text: 'PETIT CORONA', by: 'ana' },
      { text: 'toro', by: 'cy' },
    ])
    expect(joined).toEqual([
      { key: 'petit-corona', id: 'petit-corona', by: ['ana', 'ben'] },
      { key: 'corona', id: 'corona', by: [] },
      { key: 'robusto', id: 'robusto', by: [] },
      { key: 'toro', id: 'toro', by: ['cy'] },
    ])
  })

  it('carries a starter value\'s family', () => {
    expect(joinValues(flavour, [])[0]).toEqual({ key: 'black-pepper', id: 'black-pepper', group: 'spice', by: [] })
  })

  it('joins a community value said in several spellings, and shows the one most people typed', () => {
    const joined = joinValues(vitola, [
      { text: 'double corona', by: 'ana' },
      { text: 'Double Corona', by: 'ben' },
      { text: 'Double Corona', by: 'cy' },
      { text: 'Double-Corona', by: 'cy' },
      { text: 'Salomon', by: 'ana' },
    ]).filter(value => !value.id)
    expect(joined).toEqual([
      { key: 'double-corona', text: 'Double Corona', by: ['ana', 'ben', 'cy'] },
      { key: 'salomon', text: 'Salomon', by: ['ana'] },
    ])
  })

  it('answers the same whatever order the values arrived in', () => {
    const said = [
      { text: 'double corona', by: 'ana' },
      { text: 'Double Corona', by: 'ben' },
      { text: 'Salomon', by: 'cy' },
      { text: 'A', by: 'ana' },
      { text: 'Petit Corona', by: 'ben' },
      { text: 'Mild to medium', by: 'cy' },
    ]
    const forward = joinValues(vitola, said)
    const backward = joinValues(vitola, [...said].reverse())
    expect(backward).toEqual(forward)
    // More people first; ties fall in plain order of the keys, and a tie
    // between spellings to the plain-order first ('Double Corona' < 'double corona').
    expect(forward.filter(value => !value.id)).toEqual([
      { key: 'double-corona', text: 'Double Corona', by: ['ana', 'ben'] },
      { key: 'a', text: 'A', by: ['ana'] },
      { key: 'mild-to-medium', text: 'Mild to medium', by: ['cy'] },
      { key: 'salomon', text: 'Salomon', by: ['cy'] },
    ])
  })

  it('joins with no starter list at all, and drops what is nothing', () => {
    expect(joinValues(null, [
      { text: 'Rum', by: 'ana' }, { text: 'rum', by: 'ben' }, { text: '   ', by: 'cy' },
      { text: 7, by: 'cy' } as never,
    ])).toEqual([{ key: 'rum', text: 'Rum', by: ['ana', 'ben'] }])
    expect(joinValues(undefined, [])).toEqual([])
  })

  it('joins by the value fold in every script the shell ships', () => {
    // Two Hindi words are two values; the spellings of one Turkish word are one.
    expect(joinValues(null, [
      { text: 'किम', by: 'ana' }, { text: 'काम', by: 'ben' },
      { text: 'İnce', by: 'ana' }, { text: 'ince', by: 'ben' }, { text: 'INCE', by: 'cy' },
    ])).toEqual([
      { key: 'ince', text: 'INCE', by: ['ana', 'ben', 'cy'] },
      { key: 'काम', text: 'काम', by: ['ben'] },
      { key: 'किम', text: 'किम', by: ['ana'] },
    ])
  })
})

describe('reading a page written before this build', () => {
  it('reads known English display text as its id', () => {
    // What the seals wrote: `Vitola: Petit corona`, `Strength: Mild to medium`.
    expect(readValue(vitola, 'Petit corona')).toEqual({ id: 'petit-corona' })
    expect(readValue(strength, 'Mild to medium')).toEqual({ id: 'mild-medium' })
    expect(readValue(flavour, 'Black Pepper')).toEqual({ id: 'black-pepper', group: 'spice' })
    expect(starterValueOf(strength, 'Mild to medium')?.id).toBe('mild-medium')
  })

  it('reads an id as itself', () => {
    expect(readValue(vitola, 'petit-corona')).toEqual({ id: 'petit-corona' })
  })

  it('reads anything else as the text it is, exactly as written', () => {
    expect(readValue(vitola, 'Double  Corona ')).toEqual({ text: 'Double  Corona ' })
    expect(readValue(null, 'Petit corona')).toEqual({ text: 'Petit corona' })
    expect(readValue(vitola, '')).toBeNull()
    expect(readValue(vitola, '  ')).toBeNull()
    expect(readValue(vitola, undefined)).toBeNull()
  })

  it('never rewrites the page: reading answers and changes nothing it was given', () => {
    const page = Object.freeze({ vitola: Object.freeze(['Petit corona', 'Double Corona']) })
    const before = JSON.stringify(page)
    const read = page.vitola.map(stored => readValue(vitola, stored))
    expect(read).toEqual([{ id: 'petit-corona' }, { text: 'Double Corona' }])
    expect(JSON.stringify(page)).toBe(before)
    // The old text and the id it reads as are already one value, so nothing
    // is gained by writing the id back.
    expect(valueKey(vitola, page.vitola[0])).toBe(valueKey(vitola, 'petit-corona'))
    // And the list itself is not changed by being read from.
    const listBefore = JSON.stringify(vitola)
    readValue(vitola, 'Petit corona')
    joinValues(vitola, [{ text: 'Petit corona', by: 'ana' }])
    expect(JSON.stringify(vitola)).toBe(listBefore)
  })
})
