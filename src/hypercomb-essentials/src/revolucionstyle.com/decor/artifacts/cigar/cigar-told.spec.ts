// revolucionstyle.com/decor/artifacts/cigar/cigar-told.spec.ts
//
// What the entry tells the cigar, as numbers (D-54): every answer the journal
// offers has its row in the table, no two look alike, and an answer is read
// however it was written.

import { afterEach, describe, expect, it } from 'vitest'
import { JOURNAL_WORDS_KEY } from '../../../journal/words/journal-words.js'
import { MOMENT_STARTER } from '../../../experience/moment-words.js'
import { FLAVOUR_STARTER } from '../../../wheel/flavor-data.js'
import GATHERED from '../../../journal/words/journal-words.gathered.json'
import { CIGAR_VITOLAS, bodyProfile, cigarExtent, cigarMeasure, cutArrays, cutProfile, pressCut, radiusAt } from './cigar-shapes.js'
import { CIGAR_UNTOLD, cigarTold, rowOf, type CigarCut, type CigarTold } from './cigar-told.js'
import { lathe } from '../../kit/lathe.js'
import TUNING from '../../../journal/choices/choice-tuning.json'
import TABLE from './cigar-told.json'

const WORDS = GATHERED as Record<string, Record<string, string>>
/** Every id the journal offers under a word, from its gathered words. */
const idsOf = (word: string): string[] => {
  const under = `journal.choice.${word}.`
  return Object.keys(WORDS['en']!).filter(key => key.startsWith(under)).map(key => key.slice(under.length))
}
const told = (held: Record<string, readonly unknown[]>, rows: string[] = [], maker = ''): CigarTold =>
  cigarTold(word => (held[word] ?? []) as never, rows, maker)

afterEach(() => { Reflect.deleteProperty(window, 'ioc') })

describe('the table', () => {
  it('has a row for every answer the journal offers, and none for a word it does not', () => {
    for (const [word, count] of [['burn', 18], ['light', 4], ['draw', 5], ['strength', 5], ['cut', 4], ['moment', 41]] as const) {
      const ids = idsOf(word)
      expect(ids.length, word).toBe(count)
      expect(Object.keys((TABLE as unknown as Record<string, object>)[word]!).sort(), word).toEqual([...ids].sort())
      for (const id of ids) expect(rowOf(word, id), `${word} ${id}`).toBeDefined()
    }
    expect(idsOf('flavour').length).toBe(63)
    for (const { id, group } of FLAVOUR_STARTER.values) expect(told({ flavour: [id] }).hues, id).toEqual([group])
    expect(Object.keys(TABLE.flavour).sort()).toEqual([...new Set(FLAVOUR_STARTER.values.map(value => value.group!))].sort())
  })

  it('has no two answers of one word looking the same (a flavour by its family, a moment by its kind)', () => {
    for (const word of ['burn', 'light', 'draw', 'strength', 'cut']) {
      const looks = idsOf(word).map(id => JSON.stringify(told({ [word]: [id] })))
      expect(new Set(looks).size, word).toBe(looks.length)
    }
    const kinds = Object.values(TABLE.kinds).map(row => JSON.stringify(row))
    expect(new Set(kinds).size).toBe(kinds.length)
    for (const { id } of MOMENT_STARTER.values) expect(JSON.stringify(told({ moment: [id] })), id).not.toBe(JSON.stringify(CIGAR_UNTOLD))
    const marks = [1, 2, 3, 4, 5].map(mark => told({ 'rating:draw': [mark] }, ['rating:draw']).gilt)
    for (let i = 1; i < marks.length; i++) expect(marks[i]!).toBeGreaterThan(marks[i - 1]!)
  })
})

describe('what it reads', () => {
  it('is the plain cigar with nothing told, and with nothing it knows', () => {
    expect(told({})).toEqual(CIGAR_UNTOLD)
    expect(told({ burn: ['sideways', 4, true], flavour: ['petrol'], moment: [''], minutes: ['soon'], 'rating:draw': [9], pairing: ['rum'] }, ['rating:draw'])).toEqual(CIGAR_UNTOLD)
  })

  it('reads an answer by its id, its English, or its label in any language', () => {
    ;(window as unknown as { ioc: unknown }).ioc = {
      get: (key: string) => (key === JOURNAL_WORDS_KEY ? { everyWay: (asked: string) => Object.values(WORDS).map(words => words[asked]).filter(Boolean) } : undefined),
    }
    for (const word of ['burn', 'light', 'draw', 'strength', 'cut', 'flavour', 'moment']) {
      const id = idsOf(word).at(-1)!
      const plain = JSON.stringify(told({ [word]: [id] }))
      for (const locale of Object.keys(WORDS)) expect(JSON.stringify(told({ [word]: [WORDS[locale]![`journal.choice.${word}.${id}`]!] })), `${locale} ${word}`).toBe(plain)
    }
    // A family's own name is a flavour of it.
    expect(told({ flavour: [WORDS['de']!['journal.choice-group.flavour.earth']!] }).hues).toEqual(['earth'])
  })

  it('puts several answers together: each pull counts once, opposite pulls meet, families keep their order', () => {
    const both = told({ burn: ['canoed', 'a-little-wavy'] })
    expect([both.run, both.step]).toEqual([TABLE.burn.canoed.run, TABLE.burn['a-little-wavy'].step])
    const drew = (...draw: string[]): number => told({ draw }).wide
    expect(drew('loose', 'loose')).toBe(drew('loose'))
    expect(drew('tight', 'loose')).toBeLessThan(drew('loose'))
    expect(drew('tight', 'loose')).toBeGreaterThan(drew('tight'))
    expect(told({ flavour: ['mint', 'honey', 'hay'] }).hues).toEqual(['herbal-floral', 'sweet'])
    // The marks: their middle, between two marks' gilt.
    const middle = told({ 'rating:draw': [5], 'rating:burn': [4] }, ['rating:draw', 'rating:burn']).gilt
    expect(middle).toBeCloseTo((TABLE.rating['4'].gilt + TABLE.rating['5'].gilt) / 2, 9)
  })

  it('is an answer at its stop, told both or the stop alone, in any language: never the sum of the two', () => {
    ;(window as unknown as { ioc: unknown }).ioc = {
      get: (key: string) => (key === JOURNAL_WORDS_KEY ? { everyWay: (asked: string) => Object.values(WORDS).map(words => words[asked]).filter(Boolean) } : undefined),
    }
    const label = (locale: string, id: string): string => WORDS[locale]![`journal.choice.burn.${id}`]!
    for (const [answer, stops] of Object.entries(TUNING.burn)) {
      for (const stop of stops) {
        const alone = JSON.stringify(told({ when: [1766500000], burn: [stop] }))
        for (const locale of Object.keys(WORDS)) {
          const both = [...new Set([answer, stop])].map(id => label(locale, id))
          expect(both.every(Boolean), `${locale} ${stop}`).toBe(true)
          expect(JSON.stringify(told({ when: [1766500000], burn: both })), `${locale} ${stop}`).toBe(alone)
          expect(JSON.stringify(told({ when: [1766500000], burn: [label(locale, stop)] })), `${locale} ${stop} alone`).toBe(alone)
        }
      }
    }
  })

  it('has a name for every stop, none of them another\'s, none broken by the comma that parts two answers', () => {
    for (const [locale, words] of Object.entries(WORDS)) {
      const names = Object.values(TUNING.burn).flat().map(id => words[`journal.choice.burn.${id}`]!)
      expect(new Set(names.map(name => name.toLowerCase())).size, locale).toBe(18)
      for (const name of names) expect(name, locale).not.toMatch(/[,،、，;]/)
    }
  })

  it('is this entry\'s own burn by its when, and one burn for all without', () => {
    const one = (when: number[], burn = 'canoed'): number => told({ when, burn: [burn] }).seed
    expect(one([1766500000])).toBe(one([1766500000]))
    expect(one([1766500000])).not.toBe(one([1766500001]))
    expect(one([1766500000])).not.toBe(one([1766500000], 'even'))
    expect(one([])).toBe(one([]))
    // The when alone changes nothing but where its teeth are.
    expect({ ...told({ when: [1766500000] }), seed: CIGAR_UNTOLD.seed }).toEqual(CIGAR_UNTOLD)
  })

  it('lit at once is a clean, wide fire; more passes leave more soot', () => {
    const [once, passes] = [told({ light: ['lit-at-once'] }), told({ light: ['took-a-few-passes'] })]
    expect(once.flare).toBeGreaterThan(CIGAR_UNTOLD.flare)
    expect(once.soot).toBeLessThan(CIGAR_UNTOLD.soot)
    expect(passes.soot).toBeGreaterThan(CIGAR_UNTOLD.soot)
    expect(passes.flare).toBe(CIGAR_UNTOLD.flare)
  })

  it('answers one frozen record', () => {
    const one = told({ flavour: ['honey'] }, [], 'Padrón')
    expect(Object.isFrozen(one)).toBe(true)
    expect(Object.isFrozen(one.hues)).toBe(true)
    expect(one.maker).toBe('Padrón')
  })
})

describe('its shapes', () => {
  it('is shorter the longer it burned, gently, its bands and a good length of leaf always there, in the same room', () => {
    for (const vitola of CIGAR_VITOLAS) {
      const plain = cigarMeasure(vitola)
      let last = plain.end - plain.head
      for (const minutes of [5, 20, 45, 60, 90, 120, 150, 600]) {
        const measure = cigarMeasure(vitola, true, told({ minutes: [minutes] }).burnt ?? 0)
        const long = measure.end - measure.head
        expect(long, `${vitola} ${minutes}`).toBeLessThanOrEqual(last + 1e-9)
        expect(measure.burn - measure.second.to, `${vitola} ${minutes}`).toBeGreaterThan(Math.min(1.8, plain.burn - plain.second.to) - 1e-9)
        expect(measure.ash).toBe(plain.ash)
        last = long
      }
      expect(last).toBeLessThan(plain.end - plain.head)
    }
    expect(cigarMeasure('robusto', true, 0)).toEqual(cigarMeasure('robusto'))
    expect(cigarExtent(cigarMeasure('robusto')).x).toBeGreaterThan(0)
  })

  it('opens its head as it was cut, for every vitola: each cut its own shape, inside the head, nothing of it a hole in the numbers', () => {
    for (const vitola of CIGAR_VITOLAS) {
      const measure = cigarMeasure(vitola)
      const seen = new Set<string>()
      for (const cut of Object.keys(TABLE.cut) as CigarCut[]) {
        const whole = lathe(cutProfile(measure, bodyProfile(measure)), 48)
        const before = Float32Array.from(whole.positions)
        const pressed = pressCut(measure, cut, whole).positions
        let deepest = 0
        for (let i = 0; i < before.length; i += 3) {
          if (before[i]! > measure.band.from) expect(pressed[i]).toBe(before[i])
          deepest = Math.max(deepest, pressed[i]! - before[i]!)
        }
        expect(deepest, `${vitola} ${cut}`).toBeGreaterThan(0.05)
        const made = cutArrays(measure, cut, 32)
        for (const list of [made.positions, made.normals, made.uvs]) expect(list.every(Number.isFinite), `${vitola} ${cut}`).toBe(true)
        for (let i = 0; i < made.positions.length; i += 3) {
          const [x, y, z] = [made.positions[i]!, made.positions[i + 1]!, made.positions[i + 2]!]
          expect(x, `${vitola} ${cut}`).toBeLessThan(measure.band.from)
          // On the head's own outline, but for the hair it lies proud of the leaf.
          expect(Math.hypot(y, z), `${vitola} ${cut}`).toBeLessThanOrEqual(radiusAt(measure, x + 0.03) * 1.02 + 0.02)
        }
        seen.add(Array.from(made.positions).map(n => n.toFixed(3)).join())
      }
      expect(seen.size).toBe(4)
    }
  })
})
