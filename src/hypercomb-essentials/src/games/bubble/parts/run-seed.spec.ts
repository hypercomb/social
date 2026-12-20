// games/bubble/parts/run-seed.spec.ts
//
// A run's seed as seven Crockford characters, 3-4: written for a person to
// read aloud, read back however they type it.

import { describe, expect, it } from 'vitest'
import { readRunSeed, writeRunSeed } from './run-seed.js'

describe('the run seed as text', () => {
  it('writes seven characters grouped three and four, without I, L, O or U', () => {
    expect(writeRunSeed(0)).toBe('000-0000')
    expect(writeRunSeed(31)).toBe('000-000Z')
    expect(writeRunSeed(32)).toBe('000-0010')
    expect(writeRunSeed(2 ** 32 - 1)).toBe('3ZZ-ZZZZ')
    for (const seed of [1, 12345, 987654321, 2 ** 31, 4000000000]) {
      const text = writeRunSeed(seed)
      expect(text).toMatch(/^[0-9A-HJKMNP-TV-Z]{3}-[0-9A-HJKMNP-TV-Z]{4}$/)
      expect(readRunSeed(text)).toBe(seed)
    }
  })

  it('writes nothing for a value no run has', () => {
    for (const seed of [-1, 1.5, 2 ** 32, Number.NaN, Infinity]) expect(writeRunSeed(seed)).toBe('')
  })

  it('reads any case, with or without spaces and dashes, I and L as 1 and O as 0', () => {
    const seed = readRunSeed('1K7-Q3MZ')
    expect(seed).not.toBeNull()
    expect(readRunSeed('1k7q3mz')).toBe(seed)
    expect(readRunSeed(' 1k7 - q3 mz ')).toBe(seed)
    expect(readRunSeed('IL0-0000')).toBe(readRunSeed('110-0000'))
    expect(readRunSeed('OOO-OOOO')).toBe(0)
  })

  it('refuses U, any other character, any length but seven, and values past 32 bits', () => {
    expect(readRunSeed('1K7-Q3MU')).toBeNull()
    expect(readRunSeed('1K7-Q3M!')).toBeNull()
    expect(readRunSeed('1K7-Q3M')).toBeNull()
    expect(readRunSeed('1K7-Q3MZP')).toBeNull()
    expect(readRunSeed('')).toBeNull()
    expect(readRunSeed('400-0000')).toBeNull()
    expect(readRunSeed('3ZZ-ZZZZ')).toBe(2 ** 32 - 1)
  })
})
