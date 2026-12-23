// revolucionstyle.com/cigar/words/refusal-words.spec.ts
//
// EVERY REFUSAL OF A CIGAR RECORD HAS ITS SENTENCE (W1-32). The codes are read
// from the exported list (`CIGAR_RECORD_REFUSAL_CODES`, cigar-record.ts), never
// copied here, so a code added there without a sentence in every locale fails
// this file. The fragment beside it is the cigar directory's one fragment
// (CT8): it also carries the catalog's source labels (`journal.cigar.source.*`,
// catalog-sources.ts), which catalog-sources.spec.ts holds; this file holds
// only the `journal.cigar.refusal.*` keys and the soundness of the whole.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { findFragments, fragmentProblems, paths, placeholders, shippedLocales, type Words } from '../../journal/words/assemble-words.mjs'
import { CIGAR_RECORD_REFUSAL_CODES, cigarRecordRefusal } from '../cigar-record.js'

const here = dirname(fileURLToPath(import.meta.url))
const fragment = JSON.parse(readFileSync(join(here, 'words.json'), 'utf8')) as Words
const locales = shippedLocales(paths.catalogs)
const PREFIX = 'journal.cigar.refusal.'

/** A sentence's key, as the refusal itself names it. */
const keyOf = (code: (typeof CIGAR_RECORD_REFUSAL_CODES)[number]): string => cigarRecordRefusal(code).key
const refusalKeys = (): string[] => Object.keys(fragment['en'] ?? {}).filter(key => key.startsWith(PREFIX))

describe('the refusal words of a cigar record', () => {
  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(fragment, locales)).toEqual([])
  })

  it('say every listed code in every locale', () => {
    const missing: string[] = []
    for (const locale of locales) {
      for (const code of CIGAR_RECORD_REFUSAL_CODES) {
        const key = keyOf(code)
        expect(key).toBe(`${PREFIX}${code}`)
        const text = fragment[locale]?.[key]
        if (typeof text !== 'string' || text.trim() === '') missing.push(`${locale} ${key}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('carry no sentence for a code that is not listed', () => {
    const listed = new Set(CIGAR_RECORD_REFUSAL_CODES.map(keyOf))
    expect(refusalKeys().filter(key => !listed.has(key))).toEqual([])
  })

  it('are translated, never the English copied', () => {
    const copied: string[] = []
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const code of CIGAR_RECORD_REFUSAL_CODES) {
        const key = keyOf(code)
        if (fragment[locale]?.[key] === fragment['en']?.[key]) copied.push(`${locale} ${key}`)
      }
    }
    expect(copied).toEqual([])
  })

  it('fill only the numbers a refusal carries, never a field name or a key', () => {
    // A field hole holds the record's own spelling (`brand`, `vitola`): an
    // English word no translation could put into its sentence.
    for (const key of refusalKeys()) {
      for (const hole of placeholders(fragment['en']![key]!)) expect(['{max}'], key).toContain(hole)
    }
  })

  it('are said by this fragment alone', () => {
    const mine = new Set(refusalKeys())
    const others = findFragments(paths.domain)
      .filter(found => found.where !== 'cigar/words/words.json')
      .flatMap(found => {
        const english = (found.fragment as Words | undefined)?.['en'] ?? {}
        return Object.keys(english).filter(key => mine.has(key)).map(key => `${found.where} ${key}`)
      })
    expect(others).toEqual([])
  })
})
