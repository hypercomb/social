// revolucionstyle.com/cigar/shared/words/shared-words.spec.ts
//
// THE SHARED CATALOG'S WORDS (W2-23, CT8). The fragment beside this file is
// sound in the fourteen locales the shell ships; every refusal of a whole
// export has its sentence, read from the exported list and never copied
// here; every key the importer's summary and the contribution's count say is
// there; and no locale copies the English.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { findFragments, fragmentProblems, gather, paths, shippedLocales, type Words } from '../../../journal/words/assemble-words.mjs'
import { CATALOG_IMPORT_REFUSAL_CODES, catalogImportRefusal, catalogImportSummary, dryRunCatalogImport } from '../catalog-import.js'

const here = dirname(fileURLToPath(import.meta.url))
const fragment = JSON.parse(readFileSync(join(here, 'words.json'), 'utf8')) as Words
const locales = shippedLocales(paths.catalogs)
const english = fragment['en'] ?? {}

/** The keys a plural count is said through: the provider picks `.one` or `.other` (and `.zero` when there is one). */
const plural = (base: string): string[] => [`${base}.one`, `${base}.other`]

describe('the shared catalog words', () => {
  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(fragment, locales)).toEqual([])
  })

  it('name no key another fragment names', () => {
    const found = findFragments(paths.domain)
    expect(found.map(({ where }) => where)).toContain('cigar/shared/words/words.json')
    const { problems } = gather(found, locales)
    expect(problems.filter((problem: string) => problem.includes('cigar/shared'))).toEqual([])
  })

  it('say every refusal of a whole export, and no refusal that is not listed', () => {
    const listed = CATALOG_IMPORT_REFUSAL_CODES.map(code => catalogImportRefusal(code).key)
    for (const key of listed) expect(english[key], key).toBeTruthy()
    const said = Object.keys(english).filter(key => key.startsWith('journal.cigar.import.refusal.'))
    expect(said.filter(key => !listed.includes(key))).toEqual([])
  })

  it('carry every key the summary and the count say', async () => {
    const keys = [
      ...plural('journal.cigar.shared.count'),
      'journal.cigar.import.would.zero', ...plural('journal.cigar.import.would'),
      ...plural('journal.cigar.import.already'), ...plural('journal.cigar.import.repeated'), ...plural('journal.cigar.import.refused'),
      'journal.cigar.import.ignored', 'journal.cigar.import.dryRun', 'journal.cigar.import.row',
    ]
    for (const key of keys) expect(english[key], key).toBeTruthy()
    // Every key the summary asks for, with or without a count, is one of those or a plural of one.
    const asked: string[] = []
    const say = (key: string) => { asked.push(key); return key }
    catalogImportSummary(await dryRunCatalogImport('brand,price\nPadrón,1\nPadrón,2\n,3\n', { known: [] }), say)
    for (const key of asked) expect(Object.hasOwn(english, key) || Object.hasOwn(english, `${key}.other`), key).toBe(true)
  })

  it('are translated, never the English copied', () => {
    const copied: string[] = []
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of Object.keys(english)) if (fragment[locale]?.[key] === english[key]) copied.push(`${locale} ${key}`)
    }
    expect(copied).toEqual([])
  })
})
