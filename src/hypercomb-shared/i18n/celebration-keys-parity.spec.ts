import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CELEBRATION_WORDS } from '../../hypercomb-essentials/src/celebration/celebration-words.js'

// A CELEBRATION IS READ IN EVERY LANGUAGE.
//
// A family's page is opened by people in many countries, most of them once.
// Every word the celebration says (celebration/celebration-words.ts) is in the
// English catalog exactly as the code says it where no catalog answers, and in
// every other catalog with every placeholder intact.

const DIR = __dirname
const KEYS = Object.keys(CELEBRATION_WORDS) as (keyof typeof CELEBRATION_WORDS)[]
const placeholders = (text: string): string[] => [...new Set(text.match(/\{[A-Za-z0-9_]+\}/g) ?? [])]
const catalogs = readdirSync(DIR).filter(file => file.endsWith('.json'))
const read = (file: string): Record<string, string> => JSON.parse(readFileSync(join(DIR, file), 'utf8')) as Record<string, string>

describe('celebration of life: catalog parity', () => {
  it('finds every catalog, and the English says what the code says', () => {
    expect(catalogs.length).toBeGreaterThanOrEqual(14)
    const en = read('en.json')
    expect(KEYS.filter(key => en[key] !== CELEBRATION_WORDS[key])).toEqual([])
    // No celebration word in the catalog that the code no longer says.
    expect(Object.keys(en).filter(key => /^(celebration\.|view\.celebration|slash\.celebration)/.test(key) && !(key in CELEBRATION_WORDS))).toEqual([])
  })

  it('every word that counts has both its forms', () => {
    const stems = KEYS.filter(key => key.endsWith('.other')).map(key => key.slice(0, -'.other'.length))
    expect(stems.length).toBeGreaterThan(5)
    expect(stems.filter(stem => !(`${stem}.one` in CELEBRATION_WORDS))).toEqual([])
  })

  for (const file of catalogs) {
    it(`${file} carries every celebration word, placeholders intact`, () => {
      const json = read(file)
      const missing = KEYS.filter(key => typeof json[key] !== 'string' || json[key].trim() === '')
      expect(missing, `${file} is missing ${missing.length}: ${missing.slice(0, 8).join(', ')}`).toEqual([])
      const lost = KEYS.flatMap(key => placeholders(CELEBRATION_WORDS[key]).filter(token => !json[key]!.includes(token)).map(token => `${key} ${token}`))
      expect(lost, `${file} lost placeholders`).toEqual([])
    })
  }
})
