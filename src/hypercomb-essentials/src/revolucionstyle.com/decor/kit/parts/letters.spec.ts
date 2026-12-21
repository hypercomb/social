// revolucionstyle.com/decor/kit/parts/letters.spec.ts
//
// The one letter splitter: a run of words as the letters a reader sees.
//
// Five files split text their own way (documentation/
// journal-traits-and-units.md, 2.8): three with these same two lines, two
// with a splitter that fell back to code points. This holds the kept one.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { letterCount, letters } from './letters.js'

const SAMPLES = [
  '',
  'cedar',
  'Maduro San Andrés',
  'e\u0301te\u0301',                              // a base and a mark it carries
  '\u0915\u094d\u0937\u093f',                     // a Devanagari conjunct with a vowel sign
  '\ud83d\udc68\u200d\ud83d\udc69\u200d\ud83d\udc67', // a family, joined
  '\ud83c\uddf3\ud83c\uddee',                     // a flag
  'line\r\nline',
  '\u0633\u064a\u062c\u0627\u0631',               // Arabic
  '\u8449\u5dfb',                                  // Han
  'a\u200db',
] as const

describe('letters', () => {
  it('joined back, the letters are the text', () => {
    for (const text of SAMPLES) expect(letters(text).join('')).toBe(text)
  })

  it('a base with its mark is one letter', () => {
    expect(letters('e\u0301te\u0301')).toEqual(['e\u0301', 't', 'e\u0301'])
    expect(letterCount('Maduro San Andre\u0301s')).toBe(17)
    expect(letterCount('Maduro San Andrés')).toBe(17)
  })

  it('an emoji joined of several is one letter; a line end is one', () => {
    expect(letterCount('\ud83d\udc68\u200d\ud83d\udc69\u200d\ud83d\udc67')).toBe(1)
    expect(letterCount('\ud83c\uddf3\ud83c\uddee')).toBe(1)
    expect(letters('a\r\nb')).toEqual(['a', '\r\n', 'b'])
  })

  it('nothing is no letters', () => {
    expect(letters('')).toEqual([])
    expect(letterCount('')).toBe(0)
  })

  it('counts what it splits', () => {
    for (const text of SAMPLES) expect(letterCount(text)).toBe(letters(text).length)
  })
})

describe('where there is no segmenter', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

  /** The splitter as a page without `Intl.Segmenter` loads it. */
  async function without(): Promise<typeof import('./letters.js')> {
    vi.resetModules()
    const { Segmenter: _gone, ...rest } = Intl as typeof Intl & { Segmenter?: unknown }
    vi.stubGlobal('Intl', rest)
    return import('./letters.js')
  }

  it('the letters still join back to the text', async () => {
    const plain = await without()
    for (const text of SAMPLES) expect(plain.letters(text).join('')).toBe(text)
  })

  it('a mark stays on its base and a joined emoji stays whole', async () => {
    const plain = await without()
    expect(plain.letters('e\u0301te\u0301')).toEqual(['e\u0301', 't', 'e\u0301'])
    expect(plain.letterCount('\ud83d\udc68\u200d\ud83d\udc69\u200d\ud83d\udc67')).toBe(1)
    expect(plain.letters('a\r\nb')).toEqual(['a', '\r\n', 'b'])
    expect(plain.letterCount('cedar')).toBe(5)
    expect(plain.letters('')).toEqual([])
  })

  it('agrees with the segmenter on plain words and marked ones', async () => {
    const plain = await without()
    for (const text of ['cedar', 'Maduro San Andrés', 'e\u0301te\u0301', 'line\r\nline', '\u8449\u5dfb', '\u0633\u064a\u062c\u0627\u0631']) {
      expect(plain.letters(text)).toEqual(letters(text))
    }
  })
})
