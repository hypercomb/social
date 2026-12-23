// revolucionstyle.com/cigar/shared/catalog-import.spec.ts
//
// THE CATALOG IMPORTER ONLY EVER DRY-RUNS (W2-23, D-31). An export is read
// and every row worked out into the record it would be, by the one maker
// every cigar goes through, so a row names the signature the same cigar has
// in every journal. A price or a stock column is never read. And it WRITES
// NOTHING: no store, no pool, no browser key, no host, no effect, whatever it
// is handed; the last part of this file proves it.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { makeCigarRecord } from '../cigar-record.js'
import {
  CATALOG_IMPORT_LIMITS,
  CATALOG_IMPORT_MODE,
  catalogImportSummary,
  dryRunCatalogImport,
  refusedRowLine,
  type CatalogImportReport,
} from './catalog-import.js'

const here = dirname(fileURLToPath(import.meta.url))

const sigOf = async (words: Record<string, string>): Promise<string> => {
  const made = await makeCigarRecord(words)
  if (!made.ok) throw new Error(made.refusal.code)
  return made.sig
}

/** Says a key with its holes, so a test reads which sentence was chosen. */
const say = (key: string, params?: Record<string, string | number>): string =>
  params && Object.keys(params).length ? `${key} ${JSON.stringify(params)}` : key

describe('reading a CSV export', () => {
  it('names the signature each row would be, and never reads a price or a stock count', async () => {
    const csv = [
      'Brand,Line,Vitola,Wrapper,Origin,Price,Stock',
      'Padrón,1964 Anniversary,Torpedo,Maduro,Nicaragua,24.50,12',
      'Arturo Fuente,Hemingway,Short Story,,Dominican Republic,9.00,0',
    ].join('\n')
    const report = await dryRunCatalogImport(csv)
    expect(report.mode).toBe(CATALOG_IMPORT_MODE)
    expect(report.mode).toBe('dry-run')
    expect(report.written).toBe(0)
    expect(report.format).toBe('csv')
    expect(report.rows).toBe(2)
    expect(report.problem).toBeUndefined()
    expect(report.wouldImport.map(cigar => cigar.row)).toEqual([2, 3])
    expect(report.wouldImport[0]!.sig).toBe(await sigOf({ brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo', wrapper: 'Maduro', origin: 'Nicaragua' }))
    expect(report.wouldImport[1]!.sig).toBe(await sigOf({ brand: 'Arturo Fuente', line: 'Hemingway', vitola: 'Short Story', origin: 'Dominican Republic' }))
    expect(report.wouldImport[1]!.written).toEqual({ brand: 'Arturo Fuente', line: 'Hemingway', vitola: 'Short Story', origin: 'Dominican Republic' })
    expect(report.ignored).toEqual(['Price', 'Stock'])
    // Nothing in the report carries a price or a count: a cigar is its five words, and the columns are only named.
    expect(JSON.stringify({ ...report, ignored: [] })).not.toMatch(/24\.50|9\.00|price|stock/i)
  })

  it('reads quoted cells, doubled quotes, CRLF, a byte-order mark and blank rows', async () => {
    const csv = '﻿brand,line,note\r\n"Oliva","Serie ""V"" Melanio","a, b"\r\n\r\n , ,\r\n"Padrón","1926\r\nSerie",x\r\n'
    const report = await dryRunCatalogImport(csv)
    expect(report.rows).toBe(2)
    expect(report.refused).toEqual([])
    // A quoted line break is one line once its spaces are collapsed. The blank rows are not rows.
    expect(report.wouldImport.map(cigar => [cigar.row, cigar.written])).toEqual([
      [2, { brand: 'Oliva', line: 'Serie "V" Melanio' }],
      [5, { brand: 'Padrón', line: '1926 Serie' }],
    ])
    expect(report.wouldImport[0]!.record.line).toBe('serie-v-melanio')
    expect(report.ignored).toEqual(['note'])
  })

  it('finds the separator in the header: semicolon and tab as well as comma', async () => {
    const semi = await dryRunCatalogImport('brand;vitola\nPadrón;Robusto\n')
    const tab = await dryRunCatalogImport('brand\tvitola\nPadrón\tRobusto\n')
    const sig = await sigOf({ brand: 'Padrón', vitola: 'Robusto' })
    expect(semi.wouldImport.map(cigar => cigar.sig)).toEqual([sig])
    expect(tab.wouldImport.map(cigar => cigar.sig)).toEqual([sig])
  })

  it('takes what an export calls its columns from the caller, never from a list of its own', async () => {
    const csv = 'Manufacturer,Size,Brand\nPadrón,Robusto,unused\n'
    const plain = await dryRunCatalogImport(csv)
    expect(plain.wouldImport.map(cigar => cigar.written.brand)).toEqual(['unused'])
    const mapped = await dryRunCatalogImport(csv, { columns: { brand: 'Manufacturer', vitola: 'size' } })
    expect(mapped.wouldImport.map(cigar => cigar.written)).toEqual([{ brand: 'Padrón', vitola: 'Robusto' }])
    expect(mapped.ignored).toEqual(['Brand'])
  })
})

describe('what each row would do', () => {
  it('says which cigars are new, which the catalog already holds, and which rows repeat one', async () => {
    const known = await sigOf({ brand: 'Padrón', vitola: 'Robusto' })
    const csv = [
      'brand,vitola',
      'Padrón,Robusto',
      'Oliva,Toro',
      'oliva,TORO',
      'Oliva,  Toro ',
    ].join('\n')
    const report = await dryRunCatalogImport(csv, { known: [known] })
    expect(report.already.map(cigar => [cigar.row, cigar.sig])).toEqual([[2, known]])
    const oliva = await sigOf({ brand: 'Oliva', vitola: 'Toro' })
    expect(report.wouldImport.map(cigar => [cigar.row, cigar.sig])).toEqual([[3, oliva]])
    // One cigar is one signature, however it is spelled (CT5): later spellings repeat the first.
    expect(report.repeated).toEqual([{ row: 4, sig: oliva, first: 3 }, { row: 5, sig: oliva, first: 3 }])
  })

  it('refuses a row that makes no record with the record\'s own refusal', async () => {
    const report = await dryRunCatalogImport('brand,vitola\n,Robusto\n!!!,Toro\nPadrón,Robusto\n')
    expect(report.refused.map(row => [row.row, row.refusal.code])).toEqual([[2, 'noBrand'], [3, 'notWord']])
    expect(report.refused[0]!.refusal.key).toBe('journal.cigar.refusal.noBrand')
    expect(refusedRowLine(report.refused[0]!, say)).toBe('journal.cigar.import.row {"row":2,"reason":"journal.cigar.refusal.noBrand"}')
    expect(report.wouldImport).toHaveLength(1)
  })
})

describe('reading a JSON export', () => {
  it('reads an array of objects, a number as the word it is written as', async () => {
    const json = JSON.stringify([
      { brand: 'Padrón', line: 1964, vitola: 'Torpedo', price: 24.5, sku: 'PD-64-T' },
      'not a cigar',
      { Brand: 'Oliva', VITOLA: ' Toro ' },
      { brand: 'Padrón', line: '1964', vitola: 'torpedo' },
      { brand: ['Padrón'] },
    ])
    const report = await dryRunCatalogImport(json)
    expect(report.format).toBe('json')
    expect(report.rows).toBe(5)
    expect(report.wouldImport.map(cigar => [cigar.row, cigar.written])).toEqual([
      [1, { brand: 'Padrón', line: '1964', vitola: 'Torpedo' }],
      [3, { brand: 'Oliva', vitola: 'Toro' }],
    ])
    expect(report.repeated).toEqual([{ row: 4, sig: report.wouldImport[0]!.sig, first: 1 }])
    expect(report.refused.map(row => [row.row, row.refusal.code])).toEqual([[2, 'notObject'], [5, 'notText']])
    expect(report.ignored).toEqual(['price', 'sku'])
  })
})

describe('an export that cannot be read as a whole', () => {
  const problem = async (text: unknown, options = {}) => (await dryRunCatalogImport(text, options)).problem?.code

  it('is refused with a code of its own, and every list is empty', async () => {
    expect(await problem(42)).toBe('notText')
    expect(await problem('   \n ')).toBe('empty')
    expect(await problem(',,\nPadrón,Robusto')).toBe('empty')
    expect(await problem('brand,line\n"Padrón,1964\n')).toBe('notTable')
    expect(await problem('{"brand":"Padrón"}')).toBe('notTable')
    expect(await problem('[{"brand":"Padrón"')).toBe('notTable')
    expect(await problem('vitola,line\nRobusto,1964\n')).toBe('noBrandColumn')
    expect(await problem('brand,Brand\nPadrón,Oliva\n')).toBe('columnTwice')
    expect(await problem('[{"brand":"Padrón","BRAND":"Oliva"}]')).toBe('columnTwice')
    expect(await problem('x'.repeat(CATALOG_IMPORT_LIMITS.text + 1))).toBe('tooLarge')
    const many = ['brand', ...Array.from({ length: CATALOG_IMPORT_LIMITS.rows + 1 }, (_, at) => `Brand ${at}`)].join('\n')
    expect(await problem(many)).toBe('tooManyRows')
    const report = await dryRunCatalogImport('vitola\nRobusto')
    expect(report.problem?.key).toBe('journal.cigar.import.refusal.noBrandColumn')
    expect([report.wouldImport, report.already, report.repeated, report.refused, report.ignored].every(list => list.length === 0)).toBe(true)
    expect(report.written).toBe(0)
  }, 30_000)
})

describe('saying the report', () => {
  it('says the counts that are not zero, the ignored columns, and always last that nothing was written', async () => {
    const report = await dryRunCatalogImport('brand,price\nPadrón,1\nPadrón,2\n,3\n', { known: [] })
    expect(catalogImportSummary(report, say)).toEqual([
      'journal.cigar.import.would {"count":1}',
      'journal.cigar.import.repeated {"count":1}',
      'journal.cigar.import.refused {"count":1}',
      'journal.cigar.import.ignored {"columns":"price"}',
      'journal.cigar.import.dryRun',
    ])
    const refused = await dryRunCatalogImport('')
    expect(catalogImportSummary(refused, say)).toEqual(['journal.cigar.import.refusal.empty', 'journal.cigar.import.dryRun'])
  })
})

// ── it writes nothing ───────────────────────────────────────────────────────

describe('the importer writes nothing', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

  it('touches no store, pool, browser key, host or effect, whatever it reads', async () => {
    const calls: string[] = []
    const spy = (name: string) => (..._: unknown[]): never => { calls.push(name); throw new Error(`wrote through ${name}`) }
    const store = new Proxy({}, { get: (_target, name) => spy(`store.${String(name)}`) })
    const ioc = { get: (key: string) => { calls.push(`ioc.get ${key}`); return store }, register: spy('ioc.register'), whenReady: spy('ioc.whenReady') }
    vi.stubGlobal('ioc', ioc)
    vi.stubGlobal('fetch', spy('fetch'))
    vi.stubGlobal('indexedDB', { open: spy('indexedDB.open'), deleteDatabase: spy('indexedDB.deleteDatabase') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(spy('localStorage.setItem'))
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(spy('localStorage.removeItem'))
    vi.spyOn(EffectBus, 'emit').mockImplementation(spy('EffectBus.emit'))
    vi.spyOn(EffectBus, 'emitTransient').mockImplementation(spy('EffectBus.emitTransient'))
    if (typeof navigator !== 'undefined') vi.stubGlobal('navigator', { ...navigator, storage: { getDirectory: spy('navigator.storage.getDirectory'), persist: spy('navigator.storage.persist') } })

    const reports: CatalogImportReport[] = [
      await dryRunCatalogImport('brand,line,vitola,price,stock\nPadrón,1964,Torpedo,24,12\nOliva,V,Toro,9,0\n', { known: ['a'.repeat(64)] }),
      await dryRunCatalogImport(JSON.stringify([{ brand: 'Padrón', qty: 3 }, { brand: '' }])),
      await dryRunCatalogImport('vitola\nRobusto\n'),
      await dryRunCatalogImport(undefined),
    ]

    expect(calls).toEqual([])
    for (const report of reports) {
      expect(report.mode).toBe('dry-run')
      expect(report.written).toBe(0)
      expect(Object.isFrozen(report)).toBe(true)
    }
    expect(reports[0]!.wouldImport).toHaveLength(2)
  })

  it('has no way to write: it imports only the record maker, the fold and the words, and names no writing call', () => {
    const source = readFileSync(join(here, 'catalog-import.ts'), 'utf8')
    const imports = [...source.matchAll(/^import[\s\S]*?from '([^']+)'/gm)].map(match => match[1]).sort()
    expect(imports).toEqual(['../../journal/words/journal-words.js', '../cigar-record.js', '../cigar-words.js'])
    const code = source.split('\n').filter(line => !line.trim().startsWith('//')).join('\n')
    for (const writing of ['putResource', 'putPoolDoc', 'getPool(', 'setItem', 'createWritable', 'removeEntry', 'fetch(', 'emitEffect', 'EffectBus', 'register(', 'ioc', 'indexedDB', 'navigator', 'import(']) {
      expect(code.includes(writing), writing).toBe(false)
    }
    // There is one mode, and it is not an option.
    expect(code).not.toMatch(/mode\s*\?:|dryRun\s*\?:|write\s*\?:|commit\s*\?:/)
  })
})
