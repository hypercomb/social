// revolucionstyle.com/journal/kin/kin-words.spec.ts
//
// The kindred's words: every key the board says is in the fragment, in all 14
// locales, each locale with the same keys and the same holes as English, and
// no locale left in English where it should be translated.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import WORDS from './words/words.json'
import { kinShares, type KinCigarName } from './kin-view.js'
import type { Kindred } from './kin-read.js'

const LOCALES = ['en', 'ar', 'de', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh']
const words = WORDS as Record<string, Record<string, string>>
const here = dirname(fileURLToPath(import.meta.url))
const holes = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]!).sort()

describe('the kindred\'s words', () => {
  it('are in all 14 locales, with the same keys and the same holes', () => {
    expect(Object.keys(words).sort()).toEqual([...LOCALES].sort())
    const english = words['en']!
    for (const locale of LOCALES) {
      const catalog = words[locale]!
      expect(Object.keys(catalog).sort(), locale).toEqual(Object.keys(english).sort())
      for (const [key, text] of Object.entries(english)) {
        expect(typeof catalog[key], `${locale} ${key}`).toBe('string')
        expect(catalog[key]!.trim(), `${locale} ${key}`).not.toBe('')
        // A plural's "one" may say its one in words; every other string keeps English's holes.
        if (!key.endsWith('.one')) expect(holes(catalog[key]!), `${locale} ${key}`).toEqual(holes(text))
      }
    }
  })

  it('are every one under journal.kin, and every key the board says is there', () => {
    const english = words['en']!
    for (const key of Object.keys(english)) expect(key.startsWith('journal.kin.')).toBe(true)
    const said = new Set<string>()
    for (const file of ['kin-view.ts', 'kin-mount.ts']) {
      const source = readFileSync(join(here, file), 'utf8')
      for (const match of source.matchAll(/'(journal\.kin\.[\w.-]+)'/g)) said.add(match[1]!)
    }
    expect(said.size).toBeGreaterThan(10)
    for (const key of said) {
      const known = key in english || (`${key}.one` in english && `${key}.other` in english)
      expect(known, key).toBe(true)
    }
  })

  it('are translated: no locale but English says the title or the lead in English', () => {
    for (const locale of LOCALES.filter(one => one !== 'en')) {
      for (const key of ['journal.kin.title', 'journal.kin.lead.wall', 'journal.kin.none.body', 'journal.kin.pairings.lead.room']) {
        expect(words[locale]![key], `${locale} ${key}`).not.toBe(words['en']![key])
      }
    }
  })
})

describe('the face of a card that shares more than a few things', () => {
  const ISOLATED = /\u2068([^\u2069]*)\u2069/g
  const sayIn = (locale: string) => (key: string, params?: Record<string, string | number>): string => {
    const catalog = words[locale]!
    const count = params?.['count']
    const text = (typeof count === 'number' && catalog[`${key}.${count === 1 ? 'one' : 'other'}`]) || catalog[key] || key
    return text.replace(/\{(\w+)\}/g, (hole, name: string) => (params && name in params ? String(params[name]) : hole))
  }
  const A = 'a'.repeat(64), B = 'b'.repeat(64)
  const cigars = new Map<string, KinCigarName>([[A, { label: 'Padrón 1964 Anniversary Torpedo' }], [B, { label: 'Arturo Fuente Opus X Robusto' }]])
  const kin: Kindred = { key: 'ana', hosts: [], score: 1, entries: 2, cigars: [A, B], because: { flavour: ['cedar', 'cocoa', 'leather'], moment: ['evening'] } }
  const face = (locale: string): string => {
    document.documentElement.lang = locale
    return kinShares(sayIn(locale), kin, cigars, stored => (stored === 'cedar' ? 'Zeder' : stored))
  }
  afterEach(() => { document.documentElement.lang = '' })

  // The locale's own list joins once: its one 'and' (or its 、), and nothing the template adds.
  const AND: Record<string, RegExp> = { de: / und /g, zh: /和/g, ja: /と|および/g, en: / and /g }

  it('names every thing apart, and says "and" once, in German, Japanese, Chinese and English', () => {
    for (const locale of ['de', 'ja', 'zh', 'en']) {
      const said = face(locale)
      const names = [...said.matchAll(ISOLATED)].map(match => match[1])
      expect(names, locale).toEqual(['Padrón 1964 Anniversary Torpedo', 'Arturo Fuente Opus X Robusto', 'Zeder'])
      expect(said, locale).toContain(sayIn(locale)('journal.kin.person.others', { count: 3 }))
      // Between every two things there is a separator, never a bare run of letters.
      const between = said.split(ISOLATED).filter((_, at) => at % 2 === 0).slice(1, 3)
      for (const gap of between) expect(gap.trim().length, `${locale} ${JSON.stringify(gap)}`).toBeGreaterThan(0)
      const ands = (said.match(AND[locale]!) ?? []).length
      expect(ands, `${locale} ${said}`).toBe(locale === 'ja' ? 0 : 1)
    }
    expect(face('ja')).toMatch(/\u2069、\u2068/)
    expect(face('zh')).toMatch(/\u2069、\u2068/)
  })

  it('keeps each Latin name whole in Arabic, and never doubles its و', () => {
    const said = face('ar')
    expect([...said.matchAll(ISOLATED)].map(match => match[1])).toEqual(['Padrón 1964 Anniversary Torpedo', 'Arturo Fuente Opus X Robusto', 'Zeder'])
    expect(said).not.toMatch(/و\s*و/)
    expect(said).toContain(sayIn('ar')('journal.kin.person.others', { count: 3 }))
  })

  it('lists a few things with no count when there are no more', () => {
    document.documentElement.lang = 'de'
    const few: Kindred = { ...kin, cigars: [A], because: { flavour: ['cedar'] } }
    const said = kinShares(sayIn('de'), few, cigars, stored => (stored === 'cedar' ? 'Zeder' : stored))
    expect(said.replace(/[\u2068\u2069]/g, '')).toBe('Padrón 1964 Anniversary Torpedo und Zeder')
  })
})
