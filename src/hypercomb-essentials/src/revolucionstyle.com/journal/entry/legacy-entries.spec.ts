// revolucionstyle.com/journal/entry/legacy-entries.spec.ts
//
// THE OLD JOURNAL'S RECORDS (D-35). Read only when asked: the list from the
// `journal:entries` pool (or the retired key's list handed in), each record as
// the old form wrote it, newest smoke first. Opening never makes the pool, and
// nothing is ever written.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import type { JournalEntry } from '../journal-entry.js'
import {
  LEGACY_ENTRIES_MEANING,
  LEGACY_LIMITS,
  legacyEntryOf,
  legacyIndexOf,
  readLegacyEntries,
  readLegacyIndex,
  type LegacyEntriesSource,
} from './legacy-entries.js'

const encoder = new TextEncoder()
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

/** A Blob that keeps its bytes and reads them back either way. */
class BytesBlob {
  readonly #bytes: Uint8Array
  constructor(bytes: Uint8Array) { this.#bytes = bytes }
  async arrayBuffer(): Promise<ArrayBuffer> { return this.#bytes.slice().buffer }
  async text(): Promise<string> { return new TextDecoder().decode(this.#bytes) }
}

const POOL = { kind: 'directory', name: 'journal-entries-pool' } as unknown as FileSystemDirectoryHandle

/** A store holding resources and, maybe, the pool's one document. Every call is logged by name. */
class Source {
  readonly resources = new Map<string, Uint8Array>()
  readonly calls: string[] = []
  pool: FileSystemDirectoryHandle | null = null
  doc: Uint8Array | null = null

  async hold(text: string): Promise<string> {
    const bytes = encoder.encode(text)
    const sig = await sha(bytes)
    this.resources.set(sig, bytes)
    return sig
  }

  list(value: unknown): this {
    this.pool = POOL
    this.doc = encoder.encode(JSON.stringify(value))
    return this
  }

  /** Only the three reads: anything else asked of it is logged, and fails the spec that checks. */
  readonly source: LegacyEntriesSource = new Proxy({
    openPool: async (meaning: string) => { this.calls.push(`openPool:${meaning}`); return this.pool },
    getPoolDoc: async (pool: FileSystemDirectoryHandle) => {
      this.calls.push('getPoolDoc')
      return pool === this.pool && this.doc ? this.doc.slice().buffer : null
    },
    getResource: async (sig: string) => {
      this.calls.push('getResource')
      const bytes = this.resources.get(sig)
      return bytes ? new BytesBlob(bytes) as unknown as Blob : null
    },
  }, {
    get: (target, name) => {
      if (typeof name === 'string' && !(name in target)) this.calls.push(`asked:${name}`)
      return (target as Record<string | symbol, unknown>)[name]
    },
  }) as LegacyEntriesSource
}

/** An entry as the old dark form saved it (journal.service.ts: JSON.stringify(entry, null, 2)). */
const oldEntry = (over: Partial<JournalEntry> = {}): string => JSON.stringify({
  cigar: { brand: 'Padron', line: '1964 Anniversary', name: 'Exclusivo', vitola: 'robusto', wrapper: 'maduro', origin: 'Nicaragua', strength: 'medium-full' },
  smokedAt: 1_765_152_000_000,
  durationMinutes: 75,
  flavors: { selected: ['cocoa', 'espresso'] },
  ratings: { draw: 4, burn: 0, construction: 5, flavor: 4, overall: 0 },
  notes: 'Even burn.',
  pairings: [{ type: 'coffee', name: 'Cortado' }],
  occasion: 'After dinner',
  photoSigs: [],
  ...over,
}, null, 2)

let source: Source

beforeEach(() => { source = new Source() })
afterEach(() => { vi.restoreAllMocks() })

describe('the old list', () => {
  it('reads signatures only, each once, in the order listed', () => {
    const a = 'a'.repeat(64)
    const b = 'b'.repeat(64)
    expect(legacyIndexOf([a, 'nope', b, a, 7, null, 'A'.repeat(64)])).toEqual([a, b])
    expect(legacyIndexOf({ entries: [a] })).toEqual([])
    expect(legacyIndexOf(undefined)).toEqual([])
  })

  it('reads no more than the limit', () => {
    const many = Array.from({ length: LEGACY_LIMITS.records + 3 }, (_, at) => at.toString(16).padStart(64, '0'))
    expect(legacyIndexOf(many)).toHaveLength(LEGACY_LIMITS.records)
  })

  it('reads the pool\'s list, opening the pool by its meaning', async () => {
    const a = 'a'.repeat(64)
    source.list([a])
    expect(await readLegacyIndex(source.source, { fallbackIndex: ['b'.repeat(64)] })).toEqual([a])
    expect(source.calls).toContain(`openPool:${LEGACY_ENTRIES_MEANING}`)
    expect(LEGACY_ENTRIES_MEANING).toBe('journal:entries')
  })

  it('a list the pool holds is the list, even an empty one', async () => {
    source.list([])
    expect(await readLegacyIndex(source.source, { fallbackIndex: ['b'.repeat(64)] })).toEqual([])
  })

  it('reads the retired key\'s list, handed in, when there is no pool or no list in it', async () => {
    const b = 'b'.repeat(64)
    expect(await readLegacyIndex(source.source, { fallbackIndex: [b] })).toEqual([b])
    source.pool = POOL
    source.doc = encoder.encode('not json')
    expect(await readLegacyIndex(source.source, { fallbackIndex: [b] })).toEqual([b])
    expect(await readLegacyIndex(source.source)).toEqual([])
  })

  it('answers the fallback when the store throws', async () => {
    const throwing: LegacyEntriesSource = {
      openPool: async () => { throw new Error('no store') },
      getPoolDoc: async () => null,
      getResource: async () => null,
    }
    expect(await readLegacyIndex(throwing, { fallbackIndex: ['c'.repeat(64)] })).toEqual(['c'.repeat(64)])
  })
})

describe('one old record', () => {
  it('reads what the old form wrote: marks of 0 are no marks', () => {
    const entry = legacyEntryOf(JSON.parse(oldEntry()))
    expect(entry).toEqual({
      cigar: { brand: 'Padron', line: '1964 Anniversary', name: 'Exclusivo', vitola: 'robusto', wrapper: 'maduro', origin: 'Nicaragua', strength: 'medium-full' },
      smokedAt: 1_765_152_000_000,
      minutes: 75,
      flavours: ['cocoa', 'espresso'],
      ratings: { construction: 5, draw: 4, flavor: 4 },
      notes: 'Even burn.',
      pairings: [{ type: 'coffee', name: 'Cortado' }],
      occasion: 'After dinner',
      photos: [],
    })
    expect(Object.isFrozen(entry)).toBe(true)
  })

  it('leaves out a field of the wrong type, and keeps the rest', () => {
    const entry = legacyEntryOf({
      ...JSON.parse(oldEntry()),
      durationMinutes: 'long',
      flavors: { selected: ['cocoa', 3, ''] },
      ratings: { draw: 'good', burn: 7, overall: 3 },
      notes: 12,
      pairings: [null, { type: 'rum' }, 'whiskey'],
      occasion: '',
      photoSigs: ['d'.repeat(64), 'not a sig', 'd'.repeat(64)],
    })
    expect(entry).toMatchObject({
      flavours: ['cocoa'],
      ratings: { overall: 3 },
      notes: '',
      pairings: [{ type: 'rum', name: '' }],
      photos: ['d'.repeat(64)],
    })
    expect(entry && 'minutes' in entry).toBe(false)
    expect(entry && 'occasion' in entry).toBe(false)
  })

  it('is not an old entry without a cigar or a time', () => {
    const raw = JSON.parse(oldEntry())
    expect(legacyEntryOf({ ...raw, cigar: undefined })).toBeNull()
    expect(legacyEntryOf({ ...raw, smokedAt: 'yesterday' })).toBeNull()
    expect(legacyEntryOf([raw])).toBeNull()
    expect(legacyEntryOf(null)).toBeNull()
  })
})

describe('reading them all, when the participant asks', () => {
  it('answers newest smoke first, and lists what it could not read', async () => {
    const older = await source.hold(oldEntry({ smokedAt: 1000 }))
    const newer = await source.hold(oldEntry({ smokedAt: 2000 }))
    const garbage = await source.hold('{"not":"an entry"}')
    const missing = 'e'.repeat(64)
    source.list([older, garbage, newer, missing])
    const read = await readLegacyEntries(source.source)
    expect(read.entries.map(record => record.sig)).toEqual([newer, older])
    expect(read.unread).toEqual([garbage, missing])
  })

  it('keeps the list\'s newer record first when two were smoked at the same time', async () => {
    const first = await source.hold(oldEntry({ notes: 'first' }))
    const second = await source.hold(oldEntry({ notes: 'second' }))
    source.list([first, second])
    expect((await readLegacyEntries(source.source)).entries.map(record => record.entry.notes)).toEqual(['second', 'first'])
  })

  it('does not read bytes that are not what they were listed under', async () => {
    const sig = await source.hold(oldEntry())
    source.resources.set(sig, encoder.encode(oldEntry({ notes: 'swapped' })))
    source.list([sig])
    expect(await readLegacyEntries(source.source)).toEqual({ entries: [], unread: [sig] })
  })

  it('does not read a record past the size limit', async () => {
    const sig = await source.hold(oldEntry({ notes: 'x'.repeat(LEGACY_LIMITS.recordBytes) }))
    source.list([sig])
    expect((await readLegacyEntries(source.source)).unread).toEqual([sig])
  })

  it('asks only to open, to read the pool\'s document and to read resources: nothing is made or written', async () => {
    const sig = await source.hold(oldEntry())
    source.list([sig])
    await readLegacyEntries(source.source)
    expect(new Set(source.calls.map(call => call.split(':')[0]))).toEqual(new Set(['openPool', 'getPoolDoc', 'getResource']))
  })

  it('answers nothing, and asks for no resource, when there is no list', async () => {
    expect(await readLegacyEntries(source.source)).toEqual({ entries: [], unread: [] })
    expect(source.calls).toEqual([`openPool:${LEGACY_ENTRIES_MEANING}`])
  })
})
