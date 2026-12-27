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
import { CIGAR_VITOLAS, bodyProfile, cigarExtent, cigarMeasure, cigarWears, cutArrays, cutProfile, pressCut, radiusAt } from './cigar-shapes.js'
import { CIGAR_BANDS_OFF, CIGAR_BANDS_OFF_WORD, CIGAR_BURNT_WORD, CIGAR_NUB, CIGAR_SMOKED_STEPS, CIGAR_SMOKES, CIGAR_UNTOLD, burntAfter, cigarTold, cigarWrap, rowOf, smokedThrough, type CigarCut, type CigarTold } from './cigar-told.js'
import { BANDS_OFF_WORD, BURNT_WORD, POINT_BURNT_END } from '../../../journal/timeline/smoke-points.js'
import { ENTRY_SEED_UNTOLD, entrySeed } from '../../kit/entry-seed.js'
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

  it('seeds its burn with the entry\'s own seed: the when, then how it burned, a stop as its answer', () => {
    expect(told({ when: [1766500000], burn: ['canoed'] }).seed).toBe(entrySeed(1766500000, 'canoed'))
    expect(told({ when: [1766500000], burn: ['canoed', 'canoed-a-long-run'] }).seed).toBe(entrySeed(1766500000, 'canoed'))
    expect(told({ when: [1766500000] }).seed).toBe(entrySeed(1766500000))
    expect(told({ burn: ['canoed'] }).seed).toBe(entrySeed(undefined, 'canoed'))
    expect(told({}).seed).toBe(ENTRY_SEED_UNTOLD)
    // The same seed whether the when is held as a number or as its text.
    expect(told({ when: ['1766500000'], burn: ['even'] }).seed).toBe(told({ when: [1766500000], burn: ['even'] }).seed)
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

describe('the wrapper it is told', () => {
  const words = (): void => {
    ;(window as unknown as { ioc: unknown }).ioc = {
      get: (key: string) => (key === JOURNAL_WORDS_KEY ? { everyWay: (asked: string) => Object.values(WORDS).map(words => words[asked]).filter(Boolean) } : undefined),
    }
  }

  it('has a row for every wrapper the journal offers and every stop of one, each naming its leaf', () => {
    const offered = Object.entries(TUNING.wrapper).flatMap(([answer, stops]) => [answer, ...stops])
    expect(idsOf('wrapper').sort()).toEqual([...new Set(offered)].sort())
    expect(Object.keys(TABLE.wrapper).sort()).toEqual(idsOf('wrapper').sort())
    for (const id of idsOf('wrapper')) expect(cigarWrap(id)?.leaf, id).toBe(id)
    // No two stops of one wrapper are worn alike.
    for (const [answer, stops] of Object.entries(TUNING.wrapper)) {
      const worn = stops.map(stop => { const { seed: _seed, ...look } = cigarWrap(stop)!; return JSON.stringify(look) })
      expect(new Set(worn).size, answer).toBe(stops.length)
    }
  })

  it('is no leaf at all where nobody says one, or says one it does not know', () => {
    expect(told({}).wrap).toBeNull()
    expect(CIGAR_UNTOLD.wrap).toBeNull()
    expect(told({ wrapper: ['tin foil'] }).wrap).toBeNull()
    expect(told({ wrapper: [7, true] }).wrap).toBeNull()
    expect(cigarWrap('tin foil')).toBeNull()
    // Its `tooth` is the leaf's: the burn's own stays as it was.
    expect(told({ wrapper: ['sumatra', 'sumatra-toothy'] }).tooth).toBe(CIGAR_UNTOLD.tooth)
    expect({ ...told({ wrapper: ['maduro'] }), wrap: null }).toEqual(CIGAR_UNTOLD)
  })

  it('is the wrapper as it comes, or at its stop: the stop read over its answer, as a burn\'s is', () => {
    expect(told({ wrapper: ['maduro'] }).wrap).toEqual({ leaf: 'maduro', rough: 0, shine: 1, tooth: 1, of: 'maduro', seed: entrySeed(undefined, 'maduro') })
    const rustic = told({ wrapper: ['maduro', 'maduro-rustic'] }).wrap!
    expect(rustic).toMatchObject({ leaf: 'maduro-rustic', of: 'maduro', rough: 0.05, shine: 0.85, tooth: 1.6 })
    // The stop alone is the same thing.
    expect(told({ wrapper: ['maduro-rustic'] }).wrap).toEqual(rustic)
    expect(told({ wrapper: ['maduro', 'maduro-oily'] }).wrap).toMatchObject({ leaf: 'maduro-oily', shine: 1.1, rough: 0, tooth: 1 })
    // The middle stop is the answer itself.
    expect(told({ wrapper: ['maduro', 'maduro'] }).wrap).toEqual(told({ wrapper: ['maduro'] }).wrap)
    // With more than one wrapper said, the last.
    expect(told({ wrapper: ['claro', 'oscuro', 'oscuro-oily'] }).wrap).toMatchObject({ leaf: 'oscuro-oily', of: 'oscuro' })
    expect(Object.isFrozen(rustic)).toBe(true)
  })

  it('reads a wrapper and its stop however they were written, in any language', () => {
    words()
    for (const [answer, stops] of Object.entries(TUNING.wrapper)) {
      for (const stop of stops) {
        const plain = told({ when: [1766500000], wrapper: [...new Set([answer, stop])] }).wrap
        expect(plain?.leaf, stop).toBe(stop)
        for (const locale of Object.keys(WORDS)) {
          const both = [...new Set([answer, stop])].map(id => WORDS[locale]![`journal.choice.wrapper.${id}`]!)
          expect(both.every(Boolean), `${locale} ${stop}`).toBe(true)
          expect(told({ when: [1766500000], wrapper: both }).wrap, `${locale} ${stop}`).toEqual(plain)
        }
      }
    }
  })

  it('lies as this entry\'s own leaf: the same on every opening, another for another entry, and a stop moves nothing', () => {
    const seed = (when: number[], ...wrapper: string[]): number => told({ when, wrapper }).wrap!.seed
    expect(seed([1766500000], 'maduro')).toBe(seed([1766500000], 'maduro'))
    expect(seed([1766500000], 'maduro')).toBe(entrySeed(1766500000, 'maduro'))
    expect(seed([1766500000], 'maduro')).not.toBe(seed([1766500001], 'maduro'))
    expect(seed([1766500000], 'maduro')).not.toBe(seed([1766500000], 'oscuro'))
    for (const stop of TUNING.wrapper.maduro) expect(seed([1766500000], 'maduro', stop), stop).toBe(seed([1766500000], 'maduro'))
    // How it burned is another picture's seed: the leaf does not move when the burn is told.
    expect(told({ when: [1766500000], wrapper: ['maduro'], burn: ['canoed'] }).wrap!.seed).toBe(seed([1766500000], 'maduro'))
    expect(told({ when: [1766500000], wrapper: ['maduro'], burn: ['canoed'] }).seed).not.toBe(seed([1766500000], 'maduro'))
  })

  it('keeps its numbers within what a leaf can be', () => {
    for (const id of idsOf('wrapper')) {
      const wrap = cigarWrap(id)!
      expect(wrap.rough, id).toBeGreaterThanOrEqual(-0.5)
      expect(wrap.rough, id).toBeLessThanOrEqual(0.5)
      expect(wrap.shine, id).toBeGreaterThanOrEqual(0.2)
      expect(wrap.shine, id).toBeLessThanOrEqual(3)
      expect(wrap.tooth, id).toBeGreaterThanOrEqual(0)
      expect(wrap.tooth, id).toBeLessThanOrEqual(3)
    }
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

describe('one place of its smoke (the timeline)', () => {
  it('is told under the timeline\'s own word, and by nobody else: untold, every number is the whole smoke\'s, as it always was', () => {
    expect(CIGAR_BURNT_WORD).toBe(BURNT_WORD)
    expect(CIGAR_UNTOLD.smoked).toBeNull()
    expect(CIGAR_UNTOLD.burnt).toBeNull()
    expect(told({}).smoked).toBeNull()
    for (const minutes of [5, 30, 60, 120]) {
      const whole = told({ minutes: [minutes] })
      expect(whole.smoked, String(minutes)).toBeNull()
      expect(whole.burnt, String(minutes)).toBe(burntAfter([minutes]))
      // Along its timeline the whole smoke is the whole cigar, whatever its minutes.
      expect(whole.smokes, String(minutes)).toBe(CIGAR_SMOKES)
      // And a place told changes nothing else of it.
      const { smoked: _a, ...rest } = whole, { smoked: _b, ...there } = told({ minutes: [minutes], [BURNT_WORD]: [0.1] })
      expect(there, String(minutes)).toEqual(rest)
    }
    // No time told: the whole smoke is as it always was (`burnt` null), and its timeline ends where the timeline says a smoke does.
    expect(CIGAR_SMOKES).toBe(POINT_BURNT_END)
    expect(told({ [BURNT_WORD]: [0.5 * CIGAR_SMOKES] })).toMatchObject({ burnt: null, smokes: POINT_BURNT_END, smoked: 0.5, unbanded: null })
  })

  it('wins over the minutes for where the cigar is seen: a share of what the whole smoke burns, from the light to the last of it', () => {
    // Whatever its minutes: a smoke that tells its time and one that tells none both run from the light to the nub.
    const end = CIGAR_SMOKES
    for (const minutes of [[], [5], [60], [240]]) {
      for (const t of [0, 0.25, 0.5, 0.75, 1]) expect(told({ minutes, [BURNT_WORD]: [t * end] }).smoked, `${minutes} ${t}`).toBeCloseTo(t, 9)
    }
    // The last told counts, as the last minutes do.
    expect(told({ minutes: [60], [BURNT_WORD]: [0, end] }).smoked).toBe(1)
  })

  it('is held within the smoke: more than the whole smoke burns is its last, less than nothing its light, and what is no number is no place', () => {
    const end = CIGAR_SMOKES
    expect(told({ minutes: [90], [BURNT_WORD]: [7] }).smoked).toBe(1)
    expect(told({ minutes: [90], [BURNT_WORD]: [end * 1.2] }).smoked).toBe(1)
    expect(told({ minutes: [90], [BURNT_WORD]: [-3] }).smoked).toBe(0)
    for (const no of ['0.5', Number.NaN, Infinity, true]) expect(told({ minutes: [90], [BURNT_WORD]: [no] }).smoked, String(no)).toBeNull()
    // A smoke that burns nothing is at its last wherever it is seen; no entry's is one, however short it says it was.
    expect(smokedThrough(0, 0)).toBe(1)
    expect(burntAfter([5])).toBe(0)
    expect(told({ minutes: [5], [BURNT_WORD]: [0] }).smoked).toBe(0)
  })

  it('is told where its band came off under the timeline\'s word for that, counted as the place is; with no place in view, or nobody saying, it is not', () => {
    expect(CIGAR_BANDS_OFF_WORD).toBe(BANDS_OFF_WORD)
    expect(told({ [BURNT_WORD]: [0.25], [BANDS_OFF_WORD]: [0.6] }).unbanded).toBe(smokedThrough(0.6, CIGAR_SMOKES))
    expect(told({ [BURNT_WORD]: [0.25] }).unbanded).toBeNull()
    expect(told({ [BANDS_OFF_WORD]: [0.6] }).unbanded).toBeNull()
    // The place its heading stands at is the place it is off from: both are counted in the same steps.
    expect(told({ [BURNT_WORD]: [0.6], [BANDS_OFF_WORD]: [0.6] })).toMatchObject({ smoked: 14 / 24, unbanded: 14 / 24 })
  })

  it('is counted in whole steps, so places near each other are one shape: a thumb dragged across sixty places asks for no more than the steps there are', () => {
    const end = burntAfter([60])!
    const seen = new Set<number>()
    for (let i = 0; i <= 60; i++) seen.add(told({ minutes: [60], [BURNT_WORD]: [(i / 60) * end] }).smoked!)
    expect(seen.size).toBeLessThanOrEqual(CIGAR_SMOKED_STEPS + 1)
    expect(CIGAR_SMOKED_STEPS).toBe(24)
    for (const one of seen) expect(Math.abs(one * CIGAR_SMOKED_STEPS - Math.round(one * CIGAR_SMOKED_STEPS))).toBeLessThan(1e-9)
    // Sixty moves within one second of a slow drag, a twentieth of the rail: at most three shapes.
    const near = new Set<number>()
    for (let i = 0; i < 60; i++) near.add(told({ minutes: [60], [BURNT_WORD]: [(0.4 + 0.05 * i / 60) * end] }).smoked!)
    expect(near.size).toBeLessThanOrEqual(3)
    // As it falls, where nothing is to be shared.
    expect(smokedThrough(0.123, 0.5, 0)).toBeCloseTo(0.246, 9)
  })
})

describe('its measure at one place of its smoke', () => {
  const at = (vitola: (typeof CIGAR_VITOLAS)[number], minutes: number | null, t: number | null, unbanded: number | null = null) => {
    const burnt = minutes === null ? null : burntAfter([minutes])
    return cigarMeasure(vitola, true, burnt ?? 0, t, CIGAR_SMOKES, unbanded)
  }

  it('freshly lit it is all of its leaf but what the flame took, with a first ash; at the last of it, it is its nub, whatever its minutes', () => {
    expect(CIGAR_NUB).toEqual({ least: 2.5, pastHead: 0.9 })
    for (const vitola of CIGAR_VITOLAS) {
      const whole = cigarMeasure(vitola, false), length = whole.end - whole.head
      for (const minutes of [null, 30, 60, 120]) {
        const rest = at(vitola, minutes, null)
        const fresh = at(vitola, minutes, 0), last = at(vitola, minutes, 1), tag = `${vitola} ${minutes}`
        expect(fresh.burn - fresh.head, tag).toBeCloseTo(length - 0.15, 9)
        expect(fresh.ash, tag).toBeCloseTo(0.3, 9)
        // The last inch or so of leaf, and on a head that closes never into its taper.
        expect(last.burn - last.head, tag).toBeCloseTo(Math.max(CIGAR_NUB.least, whole.cap + CIGAR_NUB.pastHead), 9)
        expect(last.burn - last.head, tag).toBeGreaterThanOrEqual(2.5)
        expect(last.burn - last.head, tag).toBeLessThan(3.5)
        expect(last.burn - last.head, tag).toBeGreaterThan(whole.cap)
        expect(last.ash, tag).toBeCloseTo(rest.ash, 9)
        // The head is where the whole smoke's is, and its bands' places with it.
        for (const one of [fresh, last]) expect([one.head, one.band, one.second], tag).toEqual([rest.head, rest.band, rest.second])
      }
    }
  })

  it('is shorter place by place, evenly, from the light to the nub, its head and its bands\' places where they were, its ash growing to no more than ash holds', () => {
    for (const vitola of CIGAR_VITOLAS) {
      for (const minutes of [null, 45, 90, 600]) {
        const rest = at(vitola, minutes, null)
        let last = Infinity, ash = 0
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          const now = at(vitola, minutes, t), tag = `${vitola} ${minutes} ${t}`
          expect(now.head, tag).toBe(rest.head)
          expect(now.band, tag).toEqual(rest.band)
          expect(now.second, tag).toEqual(rest.second)
          expect(now.burn - now.head, tag).toBeLessThan(last)
          last = now.burn - now.head
          // The burn line goes evenly from where it was lit to where it ends.
          expect(now.burn, tag).toBeCloseTo(now.lights + (now.ends - now.lights) * t, 9)
          expect(now.lights, tag).toBe(rest.lights)
          expect(now.ends, tag).toBe(rest.ends)
          expect(now.smokes, tag).toBe(CIGAR_SMOKES)
          expect(now.ash, tag).toBeGreaterThanOrEqual(ash)
          expect(now.ash, tag).toBeLessThanOrEqual(rest.ash + 1e-9)
          expect(now.end, tag).toBeCloseTo(now.burn + now.ash, 9)
          ash = now.ash
        }
        // By the last of it the ash is as long as ash holds, and it is no shorter half way than a centimetre.
        expect(ash, `${vitola} ${minutes}`).toBeCloseTo(rest.ash, 9)
        expect(at(vitola, minutes, 0.5).ash, `${vitola} ${minutes}`).toBeGreaterThan(1)
        // The whole pan: from the light to the nub is most of the cigar, whatever its minutes.
        expect(rest.lights - rest.ends, `${vitola} ${minutes}`).toBeGreaterThan((rest.lights - rest.head) * 0.7)
      }
    }
  })

  it('wears its bands until the burn nears them: freshly lit both, at its nub neither, never one on ash and the line never nearer one than a band can be', () => {
    expect(CIGAR_BANDS_OFF).toEqual({ near: 1.2, least: 0.5 })
    for (const vitola of CIGAR_VITOLAS) {
      const rest = at(vitola, 60, null)
      // The whole smoke wears every band it has, as it always did.
      expect([rest.off, rest.clear, cigarWears(rest, rest.band.to), cigarWears(rest, rest.second.to)], vitola).toEqual([null, rest.second.to, true, true])
      let worn = 2
      for (let step = 0; step <= 48; step++) {
        const now = at(vitola, 60, step / 48), tag = `${vitola} ${step}`
        const on = [now.band, now.second].filter(one => cigarWears(now, one.to))
        // A band comes off and never goes back on, the one nearer the foot first.
        expect(on.length, tag).toBeLessThanOrEqual(worn)
        worn = on.length
        if (on.length === 1) expect(on[0], tag).toBe(now.band)
        for (const one of on) expect(now.burn - one.to, tag).toBeGreaterThanOrEqual(CIGAR_BANDS_OFF.near - 1e-9)
        // Its line and its char keep clear of what it still wears, and of nothing it does not.
        expect(now.clear, tag).toBe(on.length === 2 ? now.second.to : on.length === 1 ? now.band.to : Math.min(now.burn, now.head + now.cap))
        expect(now.clear, tag).toBeLessThanOrEqual(now.burn)
      }
      expect(cigarWears(at(vitola, 60, 0), rest.second.to), vitola).toBe(true)
      expect(worn, `${vitola}: at its nub`).toBe(0)
    }
  })

  it('where the entry says when its band came off, wears every band until then and none from there, but never one nearer the line than a band can be', () => {
    for (const vitola of CIGAR_VITOLAS) {
      const on = (t: number, unbanded: number): number => { const now = at(vitola, 60, t, unbanded); return [now.band, now.second].filter(one => cigarWears(now, one.to)).length }
      // Said early: off at once from there, though the burn is far from it.
      expect([on(0, 0.25), on(0.125, 0.25), on(0.25, 0.25), on(0.5, 0.25), on(1, 0.25)], vitola).toEqual([2, 2, 0, 0, 0])
      // Said at the very end: on for as long as a band can be, and off before the line is at it.
      for (let step = 0; step <= 48; step++) {
        const now = at(vitola, 60, step / 48, 1)
        for (const one of [now.band, now.second]) if (cigarWears(now, one.to)) expect(now.burn - one.to, `${vitola} ${step}`).toBeGreaterThanOrEqual(CIGAR_BANDS_OFF.least - 1e-9)
      }
      expect(on(1, 1), vitola).toBe(0)
    }
  })

  it('at rest is the measure it always was, whatever its smoke would burn; whole, it has no place', () => {
    for (const vitola of CIGAR_VITOLAS) {
      for (const burnt of [0, 0.3, 1]) {
        const { lights: _l, ends: _e, smokes: _s, ...plain } = cigarMeasure(vitola, true, burnt)
        const { lights: _l2, ends: _e2, smokes: _s2, ...other } = cigarMeasure(vitola, true, burnt, null, 0.9, 0.3)
        expect(other, `${vitola} ${burnt}`).toEqual(plain)
        expect(plain.head, vitola).toBeCloseTo(-(plain.end - plain.head) / 2, 9)
        // Both bands, and a good length of leaf past the second, are always there.
        expect(plain.burn - plain.second.to, `${vitola} ${burnt}`).toBeGreaterThan(1.8 - 1e-9)
        expect([plain.off, plain.clear], `${vitola} ${burnt}`).toEqual([null, plain.second.to])
      }
      const whole = cigarMeasure(vitola, false)
      expect({ ...cigarMeasure(vitola, false, 0, 0.5, 0.9), smokes: whole.smokes }).toEqual(whole)
      expect([whole.lights, whole.ends, whole.off]).toEqual([whole.end, whole.end, null])
    }
  })
})
