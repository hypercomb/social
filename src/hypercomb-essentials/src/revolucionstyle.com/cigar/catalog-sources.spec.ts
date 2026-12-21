// revolucionstyle.com/cigar/catalog-sources.spec.ts
//
// WHERE A CIGAR IN THE CATALOG CAME FROM (W1-14). Every cigar is heard from a
// source and wears its label; the same cigar from two sources is one cigar
// with two labels; nothing else is a source, and nothing invented is ever in.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import type { Cigar } from '../journal/journal-entry.js'
import {
  CATALOG_SOURCES,
  catalogFrom,
  catalogSourceKey,
  cigarsOfEntries,
  cigarsOfKept,
  cigarsOfRows,
  isCatalogSource,
  matchCatalog,
  mergeCatalog,
  type HeardCigar,
} from './catalog-sources.js'
import { cigarWordsOf } from './cigar.js'
import { makeCigarRecord, type CigarWords } from './cigar-record.js'

const here = dirname(fileURLToPath(import.meta.url))
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

/** A record made from words, with its bytes and signature. */
const record = async (words: CigarWords) => {
  const made = await makeCigarRecord(words)
  if (!made.ok) throw new Error(made.refusal.code)
  return made
}

const oldCigar = (fields: Partial<Cigar>): Cigar => ({
  brand: '', line: '', name: '', vitola: 'robusto', wrapper: 'natural', origin: '', strength: 'medium', ...fields,
})

describe('the old form\'s cigar as a record\'s words', () => {
  it('joins the line and the name, and leaves strength out', () => {
    expect(cigarWordsOf(oldCigar({ brand: 'Padron', line: '1964', name: 'Anniversary', vitola: 'Toro', wrapper: 'Maduro', origin: 'Nicaragua', strength: 'full' })))
      .toEqual({ brand: 'Padron', line: '1964 Anniversary', vitola: 'Toro', wrapper: 'Maduro', origin: 'Nicaragua' })
  })

  it('does not say an empty field, nor "other", and spells each as one clean line', () => {
    expect(cigarWordsOf(oldCigar({ brand: '  Arturo   Fuente ', name: 'Opus X', vitola: 'other', wrapper: 'Other' })))
      .toEqual({ brand: 'Arturo Fuente', line: 'Opus X' })
  })

  it('is nothing without a brand', () => {
    expect(cigarWordsOf(oldCigar({ line: '1964' }))).toBeNull()
    expect(cigarWordsOf(null)).toBeNull()
    expect(cigarWordsOf(undefined)).toBeNull()
  })
})

describe('hearing a source', () => {
  it('makes the old form\'s kept cigars into records, mine, keeping the words as written', async () => {
    const heard = await cigarsOfKept([
      oldCigar({ brand: 'Padron', line: '1964', name: 'Anniversary', vitola: 'Petit Corona' }),
      oldCigar({ line: 'no brand' }),
      oldCigar({ brand: '!!!' }),
    ])
    const padron = await record({ brand: 'Padron', line: '1964 Anniversary', vitola: 'Petit Corona', wrapper: 'natural' })
    expect(heard).toHaveLength(1)
    expect(heard[0]).toMatchObject({ sig: padron.sig, source: 'mine', written: { brand: 'Padron', vitola: 'Petit Corona' } })
    expect(heard[0]!.record.vitola).toBe('petit-corona')
  })

  it('reads the cigar each entry names from the bytes held under it, once each', async () => {
    const padron = await record({ brand: 'Padron' })
    const fuente = await record({ brand: 'Arturo Fuente' })
    const held = new Map([[padron.sig, padron.bytes], [fuente.sig, fuente.bytes]])
    const asked: string[] = []
    const heard = await cigarsOfEntries(
      [{ cigar: padron.sig }, { cigar: padron.sig }, {}, { cigar: fuente.sig }, { cigar: 'not a signature' }],
      async sig => { asked.push(sig); return held.get(sig) ?? null },
    )
    expect(heard.map(cigar => [cigar.sig, cigar.source])).toEqual([[padron.sig, 'mine'], [fuente.sig, 'mine']])
    expect(asked).toEqual([padron.sig, fuente.sig])
  })

  it('leaves out an entry\'s cigar that is not here, or whose bytes are another record, or no record', async () => {
    const padron = await record({ brand: 'Padron' })
    const fuente = await record({ brand: 'Arturo Fuente' })
    const missing = await record({ brand: 'Davidoff' })
    const held = new Map<string, Uint8Array>([
      [padron.sig, fuente.bytes],                                   // another record under this name
      [fuente.sig, new TextEncoder().encode('{"brand":"x"}')],     // not a record
    ])
    const heard = await cigarsOfEntries([{ cigar: padron.sig }, { cigar: fuente.sig }, { cigar: missing.sig }], async sig => held.get(sig) ?? null)
    expect(heard).toEqual([])
    // A reader that fails is a cigar not read, never a thrown hearing.
    await expect(cigarsOfEntries([{ cigar: padron.sig }], async () => { throw new Error('gone') })).resolves.toEqual([])
  })

  it('takes an offered row only when it is a record under its own signature, shared, with its hosts', async () => {
    const padron = await record({ brand: 'Padron', vitola: 'Robusto' })
    const fuente = await record({ brand: 'Arturo Fuente' })
    const salted = new TextEncoder().encode('{"cigars:record":1,"brand":"padron","salt":"00"}')
    const rows = [
      { sig: padron.sig, bytes: padron.bytes, host: 'c.example', hosts: ['c.example', 'b.example'] },
      { sig: padron.sig, bytes: padron.bytes, host: 'a.example' },   // once each: one cigar, every host that offered it
      { sig: fuente.sig, bytes: padron.bytes, host: 'd.example' },   // bytes that are not its name: its host is not heard either
      { sig: await sha(salted), bytes: salted },                     // a record is never salted
      { sig: 'nope', bytes: padron.bytes },
    ]
    const heard = await cigarsOfRows(rows)
    expect(heard).toHaveLength(1)
    expect(heard[0]).toMatchObject({ sig: padron.sig, source: 'shared', hosts: ['a.example', 'b.example', 'c.example'] })
    // Hosts answer in whatever order they do: the rows heard backwards are the same hearing.
    expect(await cigarsOfRows([...rows].reverse())).toEqual(heard)
  })
})

describe('the catalog', () => {
  it('is one cigar per signature, wearing every source it was heard from, yours first', async () => {
    const padron = await record({ brand: 'Padron', vitola: 'Robusto' })
    // The shared spelling is heard BEFORE yours, and sorts before it by code unit
    // ("PADRON" < "Padrón"), so only the source's rank can put yours first.
    const theirs: CigarWords = { brand: 'PADRON', vitola: 'Robusto' }
    const yours: CigarWords = { brand: 'Padrón', vitola: 'Robusto' }
    const heard: HeardCigar[] = [
      { sig: padron.sig, record: padron.record, source: 'shared', hosts: ['b.example', 'a.example'], written: theirs },
      { sig: padron.sig, record: padron.record, source: 'mine', written: yours },
      { sig: padron.sig, record: padron.record, source: 'shared', hosts: ['a.example'] },
    ]
    const catalog = mergeCatalog(heard)
    expect(catalog).toHaveLength(1)
    expect(catalog[0]).toMatchObject({ sig: padron.sig, sources: ['mine', 'shared'], hosts: ['a.example', 'b.example'] })
    // Your own words are the ones it is shown by, whoever was heard first.
    expect(catalog[0]!.written).toEqual(yours)
    expect(mergeCatalog([...heard].reverse())[0]!.written).toEqual(yours)
  })

  it('labels a cigar only you wrote as yours, with no host', async () => {
    const fuente = await record({ brand: 'Arturo Fuente' })
    expect(mergeCatalog([{ sig: fuente.sig, record: fuente.record, source: 'mine' }])[0])
      .toMatchObject({ sources: ['mine'], hosts: [] })
  })

  it('has two sources and no other: no stock, no starter list, nothing invented', async () => {
    expect([...CATALOG_SOURCES]).toEqual(['mine', 'shared'])
    expect(Object.isFrozen(CATALOG_SOURCES)).toBe(true)
    for (const label of ['stock', 'invented', 'starter', 'featured', 'site', '']) expect(isCatalogSource(label)).toBe(false)

    const padron = await record({ brand: 'Padron' })
    const forged = [
      { sig: padron.sig, record: padron.record, source: 'stock' },
      { sig: padron.sig, record: padron.record, source: 'invented' },
    ] as unknown as HeardCigar[]
    expect(mergeCatalog(forged)).toEqual([])
  })

  it('drops a hearing whose record is not the cigar its signature names', async () => {
    const padron = await record({ brand: 'Padron' })
    const fuente = await record({ brand: 'Arturo Fuente' })
    expect(mergeCatalog([{ sig: padron.sig, record: fuente.record, source: 'mine' }])).toEqual([])
  })

  it('is empty when nothing was heard: it ships no cigar', async () => {
    expect(mergeCatalog([])).toEqual([])
    expect(await cigarsOfKept([])).toEqual([])
    expect(await cigarsOfEntries([], async () => null)).toEqual([])
    expect(await cigarsOfRows([])).toEqual([])
  })

  it('never carries the site\'s invented humidor: none of its names is anywhere in this directory\'s code', () => {
    // The site's starter catalog, marked "INVENTED — no real brands" (scripts/intel-build-revolucion-site.ts).
    // Read, never run.
    const site = readFileSync(join(here, '..', '..', '..', '..', 'scripts', 'intel-build-revolucion-site.ts'), 'utf8')
    const block = site.slice(site.indexOf('starter catalog (INVENTED'), site.indexOf('starter catalog (INVENTED') + 4000)
    const invented = [...block.matchAll(/\{ n: '([^']+)'/g)].map(match => match[1]!)
    expect(invented.length).toBeGreaterThan(5)
    const code = readdirSync(here).filter(file => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
      .map(file => readFileSync(join(here, file), 'utf8')).join('\n')
    for (const name of invented) expect(code.includes(name), name).toBe(false)
  })

  it('is the same catalog whatever order it was heard in', async () => {
    const cigars = await Promise.all([{ brand: 'Padron' }, { brand: 'Arturo Fuente', line: 'Opus X' }, { brand: 'Davidoff' }].map(record))
    // Two shared hearings of each cigar, from different hosts and spelled differently,
    // as two hosts answering in either order would hand them over.
    const heard: HeardCigar[] = cigars.flatMap(made => [
      { sig: made.sig, record: made.record, source: 'shared' as const, hosts: ['b.example'], written: { brand: 'b ' + made.record.brand } },
      { sig: made.sig, record: made.record, source: 'shared' as const, hosts: ['a.example'], written: { brand: 'a ' + made.record.brand } },
    ])
    const forward = mergeCatalog(heard)
    const backward = mergeCatalog([...heard].reverse())
    expect(backward).toEqual(forward)
    expect(forward.map(cigar => cigar.record.brand)).toEqual(['arturo-fuente', 'davidoff', 'padron'])
    // The hosts in one order, and the spelling chosen by a fixed rule, never by who answered first.
    for (const cigar of forward) {
      expect(cigar.hosts).toEqual(['a.example', 'b.example'])
      expect(cigar.written?.brand).toBe('a ' + cigar.record.brand)
    }
    // Yours still outranks a spelling that sorts first: mine is heard last here, and wins.
    const withMine = [...heard, { sig: cigars[0]!.sig, record: cigars[0]!.record, source: 'mine' as const, written: { brand: 'z mine' } }]
    expect(mergeCatalog(withMine)).toEqual(mergeCatalog([...withMine].reverse()))
    expect(mergeCatalog(withMine).find(cigar => cigar.sig === cigars[0]!.sig)?.written?.brand).toBe('z mine')
  })

  it('finds a cigar by its words folded, or as they were written', async () => {
    const padron = await record({ brand: 'Padron', line: '1964 Anniversary', vitola: 'Petit Corona' })
    const fuente = await record({ brand: 'Arturo Fuente', line: 'Opus X' })
    const catalog = mergeCatalog([
      { sig: padron.sig, record: padron.record, source: 'mine', written: { brand: 'Padrón', line: '1964 Anniversary' } },
      { sig: fuente.sig, record: fuente.record, source: 'shared' },
    ])
    const brands = (query: string): string[] => matchCatalog(catalog, query).map(cigar => cigar.record.brand)
    expect(brands('')).toEqual(['arturo-fuente', 'padron'])
    expect(brands('petit-corona')).toEqual(['padron'])
    expect(brands('Petit Corona')).toEqual(['padron'])
    expect(brands('Padron 1964')).toEqual(['padron'])
    expect(brands('padrón')).toEqual(['padron'])
    expect(brands('opus')).toEqual(['arturo-fuente'])
    expect(brands('davidoff')).toEqual([])
    expect(catalogFrom(catalog, 'shared').map(cigar => cigar.record.brand)).toEqual(['arturo-fuente'])
  })
})

describe('the words a source is labelled with', () => {
  it('are a key per source, in the fragment beside this file, sound in every locale the shell ships', async () => {
    const fragment = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>
    const assembler = pathToFileURL(join(here, '..', 'journal', 'words', 'assemble-words.mjs')).href
    const { fragmentProblems, shippedLocales, paths } = await import(/* @vite-ignore */ assembler) as {
      fragmentProblems(fragment: unknown, locales: readonly string[]): string[]
      shippedLocales(directory: string): string[]
      paths: { catalogs: string }
    }
    const locales = shippedLocales(paths.catalogs)
    expect(locales).toHaveLength(14)
    expect(fragmentProblems(fragment, locales)).toEqual([])
    // Every source has its label, and no label is said for a source there is not.
    const sourceKeys = CATALOG_SOURCES.map(catalogSourceKey)
    expect(Object.keys(fragment['en']!).filter(key => key.startsWith('journal.cigar.source.')).sort()).toEqual([...sourceKeys].sort())
    // Translated, never English copied.
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of sourceKeys) expect(fragment[locale]![key], `${locale} ${key}`).not.toBe(fragment['en']![key])
    }
  })
})
