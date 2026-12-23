// revolucionstyle.com/cigar/catalog-view.spec.ts
//
// THE ONE CATALOG SHIM (W3-R13). Whatever chooses a cigar reads the catalog
// through it: found by key at the moment of use, empty where there is none,
// never throwing; a chooser opening asks for what others offered, once in a
// while and never replayed; a cigar is kept through the catalog, or made
// and its bytes held where there is none; the participant's own entries are
// handed to it, so the cigars they name are theirs again after a reload; and
// no file grows a shim of its own again.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import type { CatalogCigar } from './catalog-sources.js'
import { makeCigarRecord, type CigarWords, type MadeCigarRecord } from './cigar-record.js'
import {
  CIGARS_WANTED, CIGARS_WANTED_EVERY_MS, CIGAR_CATALOG_KEY, catalogHeld, catalogNow, cigarCatalog, hearOwnCigars, keepCigar, recordWords,
  unfoldedWord, wantSharedCigars, type CatalogView,
} from './catalog-view.js'

const here = dirname(fileURLToPath(import.meta.url))
const DOMAIN = join(here, '..')

const made = async (words: CigarWords) => {
  const record = await makeCigarRecord(words)
  if (!record.ok) throw new Error(record.refusal.code)
  return record
}

const cigarOf = async (words: CigarWords, written = true): Promise<CatalogCigar> => {
  const record = await made(words)
  return { sig: record.sig, record: record.record, ...(written ? { written: words } : {}), sources: ['mine'], hosts: [] }
}

const withIoc = (services: Record<string, unknown>): void => {
  Object.defineProperty(globalThis, 'ioc', { configurable: true, writable: true, value: { get: (key: string) => services[key] } })
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'ioc')
  vi.restoreAllMocks()
})

describe('finding the catalog', () => {
  it('is null where none is registered, and where what is registered is no catalog', () => {
    expect(cigarCatalog()).toBeNull()
    withIoc({})
    expect(cigarCatalog()).toBeNull()
    withIoc({ [CIGAR_CATALOG_KEY]: { search: () => [] } })
    expect(cigarCatalog()).toBeNull()
  })

  it('is the one registered under the catalog\'s key, asked each time', () => {
    const first: CatalogView = { cigars: () => [] }
    const services: Record<string, unknown> = {}
    withIoc(services)
    expect(cigarCatalog()).toBeNull()
    // A catalog that arrives late is found the next time it is asked for.
    services[CIGAR_CATALOG_KEY] = first
    expect(cigarCatalog()).toBe(first)
  })

  it('does not throw when the registry does', () => {
    Object.defineProperty(globalThis, 'ioc', { configurable: true, writable: true, value: { get: () => { throw new Error('gone') } } })
    expect(cigarCatalog()).toBeNull()
  })
})

describe('reading what it holds', () => {
  it('holds nothing where there is no catalog, and never throws', async () => {
    expect(catalogHeld(null)).toEqual([])
    expect(catalogHeld(undefined)).toEqual([])
    expect(await catalogNow(null)).toEqual([])
    expect(catalogHeld({ cigars: () => { throw new Error('no') } })).toEqual([])
  })

  it('reads first where the catalog reads, and answers a copy of what it holds', async () => {
    const padron = await cigarOf({ brand: 'Padrón', line: '1964', vitola: 'Torpedo' })
    const held: CatalogCigar[] = []
    const catalog: CatalogView = { load: async () => { held.push(padron) }, cigars: () => held }
    expect(catalogHeld(catalog)).toEqual([])
    const now = await catalogNow(catalog)
    expect(now).toEqual([padron])
    expect(now).not.toBe(held)
  })

  it('answers what is held when the reading fails', async () => {
    const padron = await cigarOf({ brand: 'Padrón' })
    expect(await catalogNow({ load: async () => { throw new Error('offline') }, cigars: () => [padron] })).toEqual([padron])
  })
})

describe('a chooser opening', () => {
  it('asks for the cigars others offered, once in a while, and is not replayed to a late listener', () => {
    const heard: unknown[] = []
    const off = EffectBus.on(CIGARS_WANTED, asked => heard.push(asked))
    const start = 5_000_000_000_000
    expect(wantSharedCigars(start)).toBe(true)
    expect(wantSharedCigars(start + 1)).toBe(false)
    expect(wantSharedCigars(start + CIGARS_WANTED_EVERY_MS - 1)).toBe(false)
    expect(wantSharedCigars(start + CIGARS_WANTED_EVERY_MS)).toBe(true)
    off()
    expect(heard).toEqual([{ at: start }, { at: start + CIGARS_WANTED_EVERY_MS }])
    // A command: whoever listens later is not handed the last asking.
    const late: unknown[] = []
    const offLate = EffectBus.on(CIGARS_WANTED, asked => late.push(asked))
    offLate()
    expect(late).toEqual([])
  })

  it('is spelled as the shared catalog\'s bee hears it', () => {
    const bee = readFileSync(join(here, 'shared', 'cigar-shared.drone.ts'), 'utf8')
    expect(bee).toContain(`export const CIGARS_SHARED_WANTED = '${CIGARS_WANTED}'`)
  })
})

describe('keeping a cigar', () => {
  it('keeps through the catalog where it keeps', async () => {
    const record = await made({ brand: 'Padrón', vitola: 'Torpedo' })
    const keep = vi.fn(async (_written: CigarWords): Promise<MadeCigarRecord> => record)
    const hold = vi.fn(async () => undefined)
    expect(await keepCigar({ cigars: () => [], keep }, { brand: 'Padrón', vitola: 'Torpedo' }, hold)).toBe(record)
    expect(keep).toHaveBeenCalledWith({ brand: 'Padrón', vitola: 'Torpedo' })
    expect(hold).not.toHaveBeenCalled()
  })

  it('makes the record and hands its bytes to be held where no catalog can keep', async () => {
    const record = await made({ brand: 'Padrón', vitola: 'Torpedo' })
    const hold = vi.fn(async (_bytes: Uint8Array) => undefined)
    for (const catalog of [null, undefined, { cigars: () => [] } as CatalogView]) {
      hold.mockClear()
      const kept = await keepCigar(catalog, { brand: 'Padrón', vitola: 'Torpedo' }, hold)
      expect(kept.ok && kept.sig).toBe(record.sig)
      expect(hold).toHaveBeenCalledOnce()
      expect([...hold.mock.calls[0]![0]]).toEqual([...record.bytes])
    }
  })

  it('says why words make no cigar, and holds nothing', async () => {
    const hold = vi.fn(async () => undefined)
    const kept = await keepCigar(null, { brand: '' }, hold)
    expect(kept.ok).toBe(false)
    expect(hold).not.toHaveBeenCalled()
  })

  it('never rejects: a keep that fails is a cigar not read', async () => {
    const failing = await keepCigar({ cigars: () => [], keep: async () => { throw new Error('store') } }, { brand: 'Padrón' })
    expect(failing).toMatchObject({ ok: false, refusal: { code: 'unread' } })
    const unheld = await keepCigar(null, { brand: 'Padrón' }, async () => { throw new Error('no store') })
    expect(unheld).toMatchObject({ ok: false, refusal: { code: 'unread' } })
  })
})

describe('words that make exactly a cigar\'s record', () => {
  it('are the words as written where they make it', async () => {
    const cigar = await cigarOf({ brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo', wrapper: 'Maduro' })
    expect(await recordWords(cigar)).toEqual({ brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo', wrapper: 'Maduro' })
  })

  it('are its folds, unfolded, where nobody\'s words were heard, and make the same signature', async () => {
    const cigar = await cigarOf({ brand: 'Arturo Fuente', line: 'Opus X', vitola: 'Petit Corona' }, false)
    const words = await recordWords(cigar)
    expect(words).toEqual({ brand: 'Arturo Fuente', line: 'Opus X', vitola: 'Petit Corona' })
    expect((await made(words!)).sig).toBe(cigar.sig)
  })

  it('are never words that make another cigar: written words that do not hash to it are passed over', async () => {
    const cigar = await cigarOf({ brand: 'Padrón', vitola: 'Torpedo' }, false)
    const lying: CatalogCigar = { ...cigar, written: { brand: 'Cohiba', vitola: 'Robusto' } }
    const words = await recordWords(lying)
    expect((await made(words!)).sig).toBe(cigar.sig)
  })

  it('is null for a signature no words of its record make', async () => {
    const cigar = await cigarOf({ brand: 'Padrón' }, false)
    expect(await recordWords({ ...cigar, sig: 'f'.repeat(64) })).toBeNull()
  })
})

describe('the participant\'s own entries', () => {
  it('are handed to the catalog, only the ones that name a cigar, and it says how many it read', async () => {
    const hearEntries = vi.fn(async (entries: readonly { readonly cigar?: string }[]) => entries.length)
    const catalog: CatalogView = { cigars: () => [], hearEntries }
    expect(await hearOwnCigars(catalog, [{ cigar: 'a'.repeat(64) }, {}, { cigar: '' }, { cigar: 'b'.repeat(64) }])).toBe(2)
    expect(hearEntries).toHaveBeenCalledWith([{ cigar: 'a'.repeat(64) }, { cigar: 'b'.repeat(64) }])
  })

  it('are not handed over where none names a cigar, and nothing is heard where the catalog cannot hear or there is none', async () => {
    const hearEntries = vi.fn(async () => 0)
    expect(await hearOwnCigars({ cigars: () => [], hearEntries }, [{}, { cigar: '' }])).toBe(0)
    expect(hearEntries).not.toHaveBeenCalled()
    expect(await hearOwnCigars({ cigars: () => [] }, [{ cigar: 'a'.repeat(64) }])).toBe(0)
    expect(await hearOwnCigars(null, [{ cigar: 'a'.repeat(64) }])).toBe(0)
  })

  it('never rejects: a hearing that fails read nothing', async () => {
    const failing: CatalogView = { cigars: () => [], hearEntries: async () => { throw new Error('store') } }
    expect(await hearOwnCigars(failing, [{ cigar: 'a'.repeat(64) }])).toBe(0)
  })
})

describe('a record\'s folded word, as words', () => {
  it('is written here once: hyphens to spaces, each word begun with its capital', () => {
    expect(unfoldedWord('arturo-fuente')).toBe('Arturo Fuente')
    expect(unfoldedWord('1964-anniversary')).toBe('1964 Anniversary')
    expect(unfoldedWord(undefined)).toBe('')
  })
})

describe('one shim', () => {
  /** Every source file of the domain, specs left out. */
  const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sources(path)
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts') && !entry.name.endsWith('.test.ts') ? [path] : []
  })
  const code = (path: string): string =>
    readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

  it('nothing else spells the catalog\'s key: the list of files that still do may only shrink', () => {
    const spelling = sources(DOMAIN)
      .filter(path => code(path).includes(CIGAR_CATALOG_KEY))
      .map(path => relative(DOMAIN, path).replace(/\\/g, '/'))
      .sort()
    // The shim, the bee that registers the catalog, and the debt: the two
    // artifact shims this file takes the place of (theirs to delete), the
    // old form (W3-14), and three readers that are not choosers.
    const allowed = [
      'cigar/catalog-view.ts',
      'cigar/cigar-catalog.drone.ts',
      'cigar/shared/cigar-shared.drone.ts',
      'cigar/shared/shared-read.ts',
      'decor/artifacts/brand/brand-catalog.ts',
      'decor/artifacts/humidor/humidor-catalog.ts',
      'decor/artifacts/sheaf/sheaf-source.ts',
      'journal/journal-entry.drone.ts',
    ]
    expect(spelling.filter(path => !allowed.includes(path))).toEqual([])
    expect(spelling).toContain('cigar/catalog-view.ts')
  })

  it('reaches no store and registers nothing', () => {
    const source = code(join(here, 'catalog-view.ts'))
    expect(source).not.toMatch(/\.register\(/)
    expect(source).not.toMatch(/getPool|openPool|putPoolDoc|putResource|localStorage/)
  })
})
