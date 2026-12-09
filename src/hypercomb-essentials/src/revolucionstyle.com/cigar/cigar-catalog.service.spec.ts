// revolucionstyle.com/cigar/cigar-catalog.service.spec.ts
//
// The catalog index lives in the participant's `cigars:catalog` document, not
// a browser key: a cigar added is written there, and a later load reads it
// back — waiting for the pool rather than settling for the first frame.
//
// The catalog of records (W1-14) is fed by hearing: the kept index, the
// participant's own entries and a cigar just kept are mine; the rows others
// offered are shared. Once you have written, it is never empty.

import { beforeAll, describe, expect, it } from 'vitest'
import type { Cigar } from '../journal/journal-entry.js'

const pools = new Map<string, ArrayBuffer>()
const resources = new Map<string, string>()
// The test DOM's Blob has no text(): read it the way a browser could, and hand
// back a record that answers text().
const textOf = (blob: Blob): Promise<string> => new Promise(resolve => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.readAsText(blob)
})
const sha = async (bytes: Uint8Array): Promise<string> => {
  const { SignatureService } = await import('@hypercomb/core')
  return SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
}
const fakeStore = {
  getPool: async (meaning: string) => ({ name: meaning }),
  openPool: async (meaning: string) => (pools.has(meaning) ? { name: meaning } : null),
  getPoolDoc: async (pool: { name: string } | undefined) => (pool ? pools.get(pool.name) ?? null : null),
  putPoolDoc: async (pool: { name: string }, bytes: ArrayBuffer) => { pools.set(pool.name, bytes); return 'sig' },
  // Held under the signature of the bytes, as the store holds them: an entry names a record by it.
  putResource: async (blob: Blob) => { const text = await textOf(blob); const sig = await sha(new TextEncoder().encode(text)); resources.set(sig, text); return sig },
  getResource: async (sig: string) => (resources.has(sig) ? { text: async () => resources.get(sig)! } as unknown as Blob : null),
}

/** Every key anything registered while this spec ran, core's own included. */
const registered: string[] = []

beforeAll(async () => {
  Object.defineProperty(window, 'ioc', {
    configurable: true,
    value: {
      get: (key: string) => (key === '@hypercomb.social/Store' ? fakeStore : undefined),
      register: (key: string) => { registered.push(key) },
      whenReady: (key: string, cb: (v: unknown) => void) => { if (key === '@hypercomb.social/Store') cb(fakeStore) },
    },
  })
  // Load the module (and core behind it) here, not inside a test: on a busy
  // machine the first load alone can outlast a test's own time limit.
  await import('./cigar-catalog.service.js')
}, 60_000)

const robusto: Cigar = {
  brand: 'Padron', line: '1964', name: 'Anniversary', vitola: 'Robusto',
  wrapper: 'Maduro', origin: 'Nicaragua', strength: 'full' as Cigar['strength'],
}

describe('the cigar catalog index', () => {
  it('is written to its pool document and read back by a later load', async () => {
    const { CigarCatalogService } = await import('./cigar-catalog.service.js')
    const first = new CigarCatalogService()
    const sig = await first.add(robusto)
    await new Promise(r => setTimeout(r, 0))   // the pool write is async

    const index = JSON.parse(new TextDecoder().decode(pools.get('cigars:catalog')!)) as Record<string, string>
    expect(Object.values(index)).toEqual([sig])
    expect(localStorage.getItem('hc:cigar-catalog-index')).toBeNull()

    const later = new CigarCatalogService()
    await later.load()
    expect(later.search('padron').map(c => c.name)).toEqual(['Anniversary'])
  })

  it('is a dependency: loading and using the service registers nothing (its bee does, cigar-catalog.drone.ts)', async () => {
    const { CigarCatalogService } = await import('./cigar-catalog.service.js')
    await new CigarCatalogService().load()
    // Core registers a few keys of its own as it loads; none is this domain's.
    expect(registered.filter(key => key.startsWith('@revolucionstyle.com/'))).toEqual([])
  })
})

describe('the catalog of records, labelled by source', () => {
  it('is never empty once you have written: what the old form kept is yours, and still there after a reload', async () => {
    const { CigarCatalogService } = await import('./cigar-catalog.service.js')
    const first = new CigarCatalogService()
    await first.load()
    await first.add({ ...robusto, brand: 'Oliva', line: 'Serie V', name: 'Melanio' })
    const oliva = first.cigars('oliva')
    expect(oliva).toHaveLength(1)
    expect(oliva[0]).toMatchObject({ sources: ['mine'], hosts: [], written: { brand: 'Oliva', line: 'Serie V Melanio' } })
    await new Promise(r => setTimeout(r, 0))   // the pool write is async

    const later = new CigarCatalogService()
    expect(later.cigars()).toEqual([])          // nothing heard yet: nothing shipped
    await later.load()
    expect(later.cigars('oliva').map(cigar => cigar.sig)).toEqual([oliva[0]!.sig])
    expect(later.cigars().every(cigar => cigar.sources.includes('mine'))).toBe(true)
  })

  it('keeps a cigar just written: its record is held under its signature, and an entry naming it is heard back', async () => {
    const { CigarCatalogService } = await import('./cigar-catalog.service.js')
    const writer = new CigarCatalogService()
    const made = await writer.keep({ brand: 'Davidoff', line: 'Winston Churchill', vitola: 'Petit Corona' })
    if (!made.ok) throw new Error(made.refusal.code)
    expect(resources.has(made.sig)).toBe(true)
    expect(writer.cigarBySig(made.sig)).toMatchObject({ sources: ['mine'], written: { brand: 'Davidoff', vitola: 'Petit Corona' } })

    // Another session hears the participant's entries: the cigar each names is read back from its bytes.
    const reader = new CigarCatalogService()
    const heard = await reader.hearEntries([{ cigar: made.sig }, { cigar: made.sig }, {}])
    expect(heard).toBe(1)
    expect(reader.cigars('petit corona')).toMatchObject([{ sig: made.sig, sources: ['mine'] }])
    expect(reader.cigarBySig(made.sig)!.record.vitola).toBe('petit-corona')
  })

  it('keeps nothing and writes nothing for words that make no record', async () => {
    const { CigarCatalogService } = await import('./cigar-catalog.service.js')
    const catalog = new CigarCatalogService()
    const before = resources.size
    const made = await catalog.keep({ brand: '' })
    expect(made.ok).toBe(false)
    expect(resources.size).toBe(before)
    expect(catalog.cigars()).toEqual([])
  })

  it('hears what others offered as shared, with its hosts; the next hearing takes its place, and yours stays yours', async () => {
    const { CigarCatalogService } = await import('./cigar-catalog.service.js')
    const { makeCigarRecord } = await import('./cigar-record.js')
    const catalog = new CigarCatalogService()
    const changes: number[] = []
    catalog.addEventListener('change', () => changes.push(catalog.cigars().length))

    const mine = await catalog.keep({ brand: 'Padron', vitola: 'Robusto' })
    const theirs = await makeCigarRecord({ brand: 'My Father', line: 'Le Bijou 1922' })
    if (!mine.ok || !theirs.ok) throw new Error('no record')

    expect(await catalog.hearShared([
      { sig: mine.sig, bytes: mine.bytes, host: 'a.example' },
      { sig: theirs.sig, bytes: theirs.bytes, host: 'b.example' },
      { sig: theirs.sig, bytes: mine.bytes, host: 'c.example' },   // not its record: refused
    ])).toBe(2)
    expect(catalog.cigars().map(cigar => [cigar.record.brand, cigar.sources, cigar.hosts])).toEqual([
      ['my-father', ['shared'], ['b.example']],
      ['padron', ['mine', 'shared'], ['a.example']],
    ])

    // The source is switched off: its caller hands over nothing.
    await catalog.hearShared([])
    expect(catalog.cigars().map(cigar => [cigar.record.brand, cigar.sources, cigar.hosts])).toEqual([['padron', ['mine'], []]])
    expect(changes).toEqual([1, 2, 1])
  })

  it('says a source\'s label by its key, through the journal\'s words', async () => {
    const { CigarCatalogService } = await import('./cigar-catalog.service.js')
    // No language service in this spec: a word is answered by its key.
    expect(new CigarCatalogService().sourceLabel('shared')).toBe('journal.cigar.source.shared')
  })
})

describe('hearings that overlap', () => {
  it('end on the last one handed over, even when an earlier one finishes after it', async () => {
    const { CigarCatalogService } = await import('./cigar-catalog.service.js')
    const { makeCigarRecord } = await import('./cigar-record.js')
    const catalog = new CigarCatalogService()
    const theirs = await makeCigarRecord({ brand: 'Tatuaje' })
    if (!theirs.ok) throw new Error('no record')
    const slow = catalog.hearShared([{ sig: theirs.sig, bytes: theirs.bytes, host: 'a.example' }])
    const last = catalog.hearShared([])
    await Promise.all([slow, last])
    expect(catalog.cigars()).toEqual([])
  })
})
