// revolucionstyle.com/journal/choices/choice-tuning.spec.ts
//
// Answers along their stops (D-56): the answer stays, its stop is said after it.

import { describe, expect, it } from 'vitest'
import TUNING from './choice-tuning.json'
import WORDS from '../../decor/artifacts/seal/words/words.json'
import { foldValue } from '../../cigar/cigar-words.js'
import { tunedAnswer, tunedTo, tunedWhole, tuningOf } from './choice-tuning.js'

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
        const name = (WORDS.en as Record<string, string>)[`journal.choice.${word}.${id}`]!
        expect(foldValue(name)).toBe(id)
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
