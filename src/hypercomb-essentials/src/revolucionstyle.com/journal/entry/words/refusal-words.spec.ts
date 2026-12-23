// revolucionstyle.com/journal/entry/words/refusal-words.spec.ts
//
// EVERY REFUSAL OF AN ENTRY OR A ROW HAS ITS SENTENCE (W1-32). The codes are
// read from the exported list (`JOURNAL_REFUSAL_CODES`, journal-document.ts),
// never copied here, so a code added there without a sentence in every locale
// fails this file. The fragment beside it is held to the words convention
// (CT8, journal/words/assemble-words.mjs).

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { findFragments, fragmentProblems, paths, placeholders, shippedLocales, type Words } from '../../words/assemble-words.mjs'
import { JOURNAL_REFUSAL_CODES, journalRefusal } from '../journal-document.js'

const here = dirname(fileURLToPath(import.meta.url))
const fragment = JSON.parse(readFileSync(join(here, 'words.json'), 'utf8')) as Words
const locales = shippedLocales(paths.catalogs)
const PREFIX = 'journal.refusal.'

/** A sentence's key, as the refusal itself names it. */
const keyOf = (code: (typeof JOURNAL_REFUSAL_CODES)[number]): string => journalRefusal(code).key

describe('the refusal words of an entry and a row', () => {
  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(fragment, locales)).toEqual([])
  })

  it('say every listed code in every locale', () => {
    const missing: string[] = []
    for (const locale of locales) {
      for (const code of JOURNAL_REFUSAL_CODES) {
        const key = keyOf(code)
        expect(key).toBe(`${PREFIX}${code}`)
        const text = fragment[locale]?.[key]
        if (typeof text !== 'string' || text.trim() === '') missing.push(`${locale} ${key}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('carry no sentence for a code that is not listed', () => {
    const listed = new Set(JOURNAL_REFUSAL_CODES.map(keyOf))
    expect(Object.keys(fragment['en'] ?? {}).filter(key => !listed.has(key))).toEqual([])
  })

  it('are translated, never the English copied', () => {
    const copied: string[] = []
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const code of JOURNAL_REFUSAL_CODES) {
        const key = keyOf(code)
        if (fragment[locale]?.[key] === fragment['en']?.[key]) copied.push(`${locale} ${key}`)
      }
    }
    expect(copied).toEqual([])
  })

  it('fill only the numbers a refusal carries, never a field name or a key', () => {
    // A field or key hole holds the format's own spelling (`aspects.flavour`,
    // `photos[3]`): the code's internals, not the participant's terms.
    for (const key of Object.keys(fragment['en'] ?? {})) {
      for (const hole of placeholders(fragment['en']![key]!)) expect(['{max}', '{most}'], key).toContain(hole)
    }
  })

  it('are said by this fragment alone', () => {
    const mine = new Set(Object.keys(fragment['en'] ?? {}))
    const others = findFragments(paths.domain)
      .filter(found => found.where !== 'journal/entry/words/words.json')
      .flatMap(found => {
        const english = (found.fragment as Words | undefined)?.['en'] ?? {}
        return Object.keys(english).filter(key => mine.has(key)).map(key => `${found.where} ${key}`)
      })
    expect(others).toEqual([])
  })
})
