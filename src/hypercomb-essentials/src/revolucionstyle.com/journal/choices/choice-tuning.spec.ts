// revolucionstyle.com/journal/choices/choice-tuning.spec.ts
//
// Answers along their stops (D-56): the answer stays, its stop is said after it.

import { describe, expect, it } from 'vitest'
import TUNING from './choice-tuning.json'
import SEAL_WORDS from '../../decor/artifacts/seal/words/words.json'
import OWN_WORDS from './words/words.json'
import { shadeOf } from '../../cigar/cigar-form.js'
import { foldValue } from '../../cigar/cigar-words.js'
import { tunedAnswer, tunedTo, tunedWhole, tuningOf } from './choice-tuning.js'

/** An answer's name is in the fragment of whoever shows it. A stop's is in that one or in this folder's own: one key
 *  is in one fragment, and this spec does not say which. */
const WORDS: Readonly<Record<string, Readonly<Record<string, string>>>> = Object.fromEntries(
  Object.keys(SEAL_WORDS).map(locale => [locale, { ...(SEAL_WORDS as Record<string, Record<string, string>>)[locale], ...(OWN_WORDS as Record<string, Record<string, string>>)[locale] }]),
)
const nameOf = (locale: string, word: string, id: string): string => WORDS[locale]![`journal.choice.${word}.${id}`] ?? ''

describe('an answer along its stops', () => {
  it('has the plain answer among its own stops, and no stop belongs to two answers', () => {
    for (const rows of Object.values(TUNING)) {
      const all = Object.entries(rows).flatMap(([answer, stops]) => { expect(stops, answer).toContain(answer); return stops })
      expect(new Set(all).size).toBe(all.length)
    }
  })

  it('has each stop\u2019s English name for its id, so a package that knows no stops finds it said', () => {
    const plain = (text: string): string => text.toLowerCase().replace(/[-_\s]+/g, ' ')
    for (const [word, rows] of Object.entries(TUNING)) {
      for (const id of Object.entries(rows).flatMap(([answer, stops]) => stops.filter(stop => stop !== answer))) {
        const name = nameOf('en', word, id)
        expect(foldValue(name), `${word} ${id}`).toBe(id)
        // As that package looks for it (pages-whole.ts before stops).
        expect(plain(`Burn: Canoed, ${name}`)).toContain(plain(id))
      }
    }
  })

  it('never leaves a stop without its answer', () => {
    expect(tunedWhole('burn', ['a-long-run'])).toEqual(['canoed', 'a-long-run'])
    expect(tunedWhole('burn', ['even', 'a-long-run', 'relit-twice'])).toEqual(['even', 'canoed', 'a-long-run', 'needed-relighting', 'relit-twice'])
    expect(tunedWhole('burn', ['a-long-run', 'canoed'])).toEqual(['a-long-run', 'canoed'])
    expect(tunedWhole('burn', ['sideways'])).toEqual(['sideways'])
  })

  it('says where an entry stands: the plain answer until a stop is held', () => {
    expect(tuningOf('burn', 'canoed')).toEqual({ stops: TUNING.burn.canoed, at: 1 })
    expect(tuningOf('burn', 'canoed', ['canoed', 'ran-right-down-one-side'])!.at).toBe(3)
    expect(tuningOf('burn', 'canoed', ['deep-waves'])!.at).toBe(1)
    expect(tuningOf('cut', 'punch')).toBeNull()
    expect(tuningOf('burn', 'toString')).toBeNull()
  })

  it('knows whose stop one is', () => {
    expect(tunedAnswer('burn', 'relit-twice')).toBe('needed-relighting')
    expect(tunedAnswer('burn', 'even')).toBe('even')
    expect(tunedAnswer('burn', 'sideways')).toBe('')
    expect(tunedAnswer('constructor', 'even')).toBe('')
  })

  it('keeps the answer, then its one stop, and every other answer where it was', () => {
    expect(tunedTo('burn', 'canoed', 'a-long-run', ['even', 'canoed', 'deep-waves'])).toEqual(['even', 'canoed', 'a-long-run', 'deep-waves'])
    expect(tunedTo('burn', 'canoed', 'ran-right-down-one-side', ['canoed', 'a-long-run'])).toEqual(['canoed', 'ran-right-down-one-side'])
    expect(tunedTo('burn', 'canoed', 'canoed', ['canoed', 'a-long-run'])).toEqual(['canoed'])
    expect(tunedTo('burn', 'canoed', 'a-long-run', [])).toEqual(['canoed', 'a-long-run'])
  })
})

describe('the wrapper along its stops', () => {
  const rows: Readonly<Record<string, readonly string[]>> = TUNING.wrapper
  const all = Object.values(rows).flat()

  it('has the nine leaves, each from one end of what a smoker says of it to the other, the plain answer in the middle', () => {
    expect(rows).toEqual({
      claro: ['claro-straw', 'claro', 'claro-golden'],
      connecticut: ['connecticut-silky', 'connecticut', 'connecticut-veined'],
      natural: ['natural-light', 'natural', 'natural-sun-browned'],
      colorado: ['colorado-rosy', 'colorado', 'colorado-deep-red'],
      'colorado-maduro': ['colorado-maduro-mellow', 'colorado-maduro', 'colorado-maduro-oily'],
      habano: ['habano-satin', 'habano', 'habano-oily'],
      sumatra: ['sumatra-fine', 'sumatra', 'sumatra-toothy'],
      maduro: ['maduro-mellow', 'maduro', 'maduro-oily', 'maduro-rustic'],
      oscuro: ['oscuro-dry', 'oscuro', 'oscuro-oily'],
    })
    expect(all).toHaveLength(28)
    for (const [answer, stops] of Object.entries(rows)) expect(stops.indexOf(answer), answer).toBe(1)
  })

  it('names every stop in every language the shell ships, and no name is two leaves', () => {
    expect(Object.keys(WORDS)).toHaveLength(14)
    const read = new Map<string, string>()
    for (const locale of Object.keys(WORDS)) {
      for (const id of all) {
        const name = nameOf(locale, 'wrapper', id)
        expect(name.trim().length, `${locale} ${id}`).toBeGreaterThan(0)
        const folded = foldValue(name)
        // One name, in whatever language it is written, reads back to one id.
        expect(read.get(folded) ?? id, `${locale} ${name}`).toBe(id)
        read.set(folded, id)
      }
    }
    // The ids themselves are read too: none is another leaf's name.
    for (const id of all) expect(read.get(id) ?? id).toBe(id)
  })

  it('keeps the nine answers where they were, and each new name in one fragment only', () => {
    for (const locale of Object.keys(WORDS)) {
      const seal = (SEAL_WORDS as Record<string, Record<string, string>>)[locale]!, own = (OWN_WORDS as Record<string, Record<string, string>>)[locale]!
      for (const [answer, stops] of Object.entries(rows)) {
        expect(Object.hasOwn(seal, `journal.choice.wrapper.${answer}`), `${locale} ${answer}`).toBe(true)
        for (const stop of stops.filter(one => one !== answer)) {
          const key = `journal.choice.wrapper.${stop}`
          expect(Number(Object.hasOwn(own, key)) + Number(Object.hasOwn(seal, key)), `${locale} ${stop}`).toBe(1)
        }
      }
    }
  })

  it('is still its own leaf to whoever knows no stops: a stop reads as its answer\u2019s shade', () => {
    for (const [answer, stops] of Object.entries(rows)) for (const stop of stops) expect(shadeOf(stop), stop).toBe(answer)
  })

  it('is kept as a burn\u2019s is: the answer, then its one stop', () => {
    expect(tunedTo('wrapper', 'maduro', 'maduro-oily', ['maduro'])).toEqual(['maduro', 'maduro-oily'])
    expect(tunedTo('wrapper', 'maduro', 'maduro-rustic', ['maduro', 'maduro-oily'])).toEqual(['maduro', 'maduro-rustic'])
    expect(tunedTo('wrapper', 'maduro', 'maduro', ['maduro', 'maduro-oily'])).toEqual(['maduro'])
    expect(tunedWhole('wrapper', ['colorado-maduro-oily'])).toEqual(['colorado-maduro', 'colorado-maduro-oily'])
    expect(tunedAnswer('wrapper', 'colorado-maduro-mellow')).toBe('colorado-maduro')
    expect(tunedAnswer('wrapper', 'colorado-deep-red')).toBe('colorado')
    expect(tuningOf('wrapper', 'maduro', ['maduro', 'maduro-rustic'])).toEqual({ stops: rows['maduro'], at: 3 })
    expect(tuningOf('wrapper', 'habano')!.at).toBe(1)
    // A stop of one word is none of another's.
    expect(tunedAnswer('burn', 'maduro-oily')).toBe('')
  })
})
