// revolucionstyle.com/journal/offer/journal-offer.spec.ts
//
// A LIT JOURNAL ENTRY IS A ROW SOMEONE OFFERS (W1-08). Publish asks the
// journal's contribution, as it asks recipe's, and leaves one row per lit
// entry in `journal:entry`: the tile's title, its entry by signature, and a
// held picture as the cover; the closure is what this device holds. A tile
// brought home from a phone offers its maker's row under the maker's
// signature while its entry is as it came. Slots name their documents
// through envelopes, and a tile that could not be read leaves the pool as it
// is published. The offer bee hands in the contribution and the entry form.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import type { OfferedPublishResult } from '../../../pools/offered-pool.js'
import { publishLitPools } from '../../../pools/pool-contributions.js'
import { makeCigarRecord } from '../../cigar/cigar-record.js'
import { journalWords, makeJournalDocument, makeJournalPost } from '../entry/journal-document.js'
import { JOURNAL_ENTRY_MEANING, JOURNAL_ENTRY_SLOT, journalRowOfPost, makeJournalRow, parseJournalRow } from '../entry/journal-row.js'
import { journalEntryContribution, journalRowOfTile, type JournalOfferDeps } from './journal-offer.js'

// ── the world ───────────────────────────────────────────────────────────────

const encoder = new TextEncoder()
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

/** A Blob that keeps its bytes. */
class BytesBlob {
  readonly bytes: Uint8Array
  constructor(parts: readonly unknown[] = []) {
    const part = parts[0]
    this.bytes = typeof part === 'string' ? encoder.encode(part)
      : ArrayBuffer.isView(part) ? new Uint8Array(part.buffer, part.byteOffset, part.byteLength).slice()
        : new Uint8Array(part as ArrayBuffer)
  }
  get size(): number { return this.bytes.byteLength }
  async arrayBuffer(): Promise<ArrayBuffer> { return this.bytes.slice().buffer }
}

const path = (segments: readonly string[]): string => segments.join('/')

/** One participant's hive: layers by path, bytes by signature, and the envelope the history wraps a slot's reference in. */
class Hive {
  readonly layers = new Map<string, Record<string, unknown>>()
  readonly bytes = new Map<string, Uint8Array>()
  readonly cold = new Set<string>()
  readonly puts: string[] = []

  async hold(bytes: Uint8Array): Promise<string> {
    const sig = await sha(bytes)
    this.bytes.set(sig, bytes)
    return sig
  }

  /** What a slot holds once the history writes it: `{ meta: 1, resource, relation }`, by its own signature. */
  async envelope(sig: string, relation: string): Promise<string> {
    return this.hold(encoder.encode(JSON.stringify({ meta: 1, resource: sig, relation })))
  }

  tile(segments: readonly string[], slots: Record<string, unknown> = {}): this {
    this.layers.set(path(segments), { name: segments.at(-1) ?? '', ...slots })
    return this
  }

  readonly history = {
    sign: async (lineage: { explorerSegments: () => readonly string[] }): Promise<string> => `at:${path(lineage.explorerSegments())}`,
    currentLayerAt: async (location: string, stats?: { cold?: boolean }): Promise<Record<string, unknown> | null> => {
      const at = location.slice(3)
      if (this.cold.has(at)) { if (stats) stats.cold = true; return null }
      return this.layers.get(at) ?? null
    },
  }

  readonly store = {
    /** Follows one envelope, as the store's resolved read does. */
    getResourceResolvedLocal: async (sig: string): Promise<Blob | null> => {
      const held = this.bytes.get(sig)
      if (!held) return null
      try {
        const doc = JSON.parse(new TextDecoder().decode(held)) as { meta?: unknown; resource?: unknown }
        if (doc.meta === 1 && typeof doc.resource === 'string') {
          const target = this.bytes.get(doc.resource)
          return target ? new BytesBlob([target]) as unknown as Blob : null
        }
      } catch { /* not JSON: bytes as they are */ }
      return new BytesBlob([held]) as unknown as Blob
    },
    putResource: async (blob: Blob): Promise<string> => {
      const sig = await this.hold((blob as unknown as BytesBlob).bytes)
      this.puts.push(sig)
      return sig
    },
  }

  deps(titles: Record<string, string> = {}): JournalOfferDeps {
    return { history: this.history, store: this.store, title: async route => titles[path(route)] ?? '' }
  }
}

const JOURNAL = ['cigar-journal']
const ENTRY = [...JOURNAL, 'padron-1964-anniversary-torpedo-2026-12-09-a1b2c3']
const PADRON = { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' }
const WHEN = 1_796_000_000

/** An entry written in the room: its cigar, its words, and two pictures, only the second held here. */
async function writtenEntry(hive: Hive) {
  const record = await makeCigarRecord(PADRON)
  const words = await journalWords('Cedar first, then cocoa.')
  if (!record.ok || !words.ok) throw new Error('pieces')
  await hive.hold(record.bytes)
  await hive.hold(words.bytes)
  const missing = await sha(encoder.encode('a picture this device never had'))
  const picture = await hive.hold(encoder.encode('a picture this device holds'))
  const doc = await makeJournalDocument({ when: WHEN, cigar: record.sig, words: words.sig, photos: [missing, picture], salt: 'c'.repeat(32) })
  if (!doc.ok) throw new Error('doc')
  await hive.hold(doc.bytes)
  hive.tile(JOURNAL, { children: [ENTRY.at(-1)] })
  hive.tile(ENTRY, { journal: [await hive.envelope(doc.sig, 'journal')] })
  hive.tile([...ENTRY, 'flavour'])
  return { record, words, picture, missing, doc }
}

beforeEach(() => { vi.stubGlobal('Blob', BytesBlob) })
afterEach(() => { vi.unstubAllGlobals() })

// ── the row a lit entry offers ──────────────────────────────────────────────

describe('a lit entry offers one row in journal:entry', () => {
  it('offers its title, its entry by signature and a held picture as the cover; nothing for tiles that hold no entry', async () => {
    const hive = new Hive()
    const { doc, picture } = await writtenEntry(hive)
    const contribution = journalEntryContribution(hive.deps({ [path(ENTRY)]: 'Padrón at the lounge' }))
    expect(contribution.meaning).toBe(JOURNAL_ENTRY_MEANING)
    const members = await contribution.membersOf([JOURNAL, ENTRY, [...ENTRY, 'flavour']])
    const expected = await makeJournalRow({ name: 'Padrón at the lounge', journal: doc.sig, cover: picture })
    if (!expected.ok) throw new Error('row')
    expect(members).toEqual([expected.sig])
    // Asking for the members wrote nothing.
    expect(hive.puts).toEqual([])
  })

  it('names the entry by the hash of the bytes its slot reaches, never by the slot\'s envelope', async () => {
    const hive = new Hive()
    const { doc } = await writtenEntry(hive)
    const read = await journalRowOfTile(ENTRY, hive.deps())
    expect(read.ok && read.row.journal).toBe(doc.sig)
    expect((hive.layers.get(path(ENTRY))!['journal'] as string[])[0]).not.toBe(doc.sig)
  })

  it('carries the tile\'s name when it has no title', async () => {
    const hive = new Hive()
    await writtenEntry(hive)
    const read = await journalRowOfTile(ENTRY, hive.deps())
    expect(read.ok && read.row.name).toBe(ENTRY.at(-1))
  })

  it('offers as its closure the entry and only what this device holds of what it names, and keeps the row when a publish asks', async () => {
    const hive = new Hive()
    const { doc, record, words, picture, missing } = await writtenEntry(hive)
    const contribution = journalEntryContribution(hive.deps())
    const [member] = await contribution.membersOf([ENTRY])
    const closure = await contribution.closureOf!([member!])
    expect(closure).toEqual([doc.sig, record.ok && record.sig, words.ok && words.sig, picture])
    expect(closure).not.toContain(missing)
    expect(hive.puts).toEqual([member])
    expect((await parseJournalRow(hive.bytes.get(member!)!, member)).ok).toBe(true)
  })

  it('answers nothing for an entry whose document this device does not hold', async () => {
    const hive = new Hive()
    hive.tile(ENTRY, { journal: ['d'.repeat(64)] })
    expect(await journalRowOfTile(ENTRY, hive.deps())).toEqual({ ok: false })
    expect(await journalEntryContribution(hive.deps()).membersOf([ENTRY])).toEqual([])
  })
})

describe('a brought entry offers its maker\'s row', () => {
  async function brought(hive: Hive) {
    const post = await makeJournalPost({ when: WHEN, cigar: PADRON, words: { text: 'Smooth draw.' }, salt: 'e'.repeat(32) })
    if (!post.ok) throw new Error('post')
    const maker = await journalRowOfPost({ title: 'Lounge night', content: post.content })
    if (!maker.ok) throw new Error('row')
    for (const atom of post.closure) await hive.hold(atom.bytes)
    await hive.hold(post.bytes)
    await hive.hold(maker.bytes)
    hive.tile(ENTRY, {
      journal: [await hive.envelope(post.sig, 'journal')],
      [JOURNAL_ENTRY_SLOT]: [await hive.envelope(maker.sig, JOURNAL_ENTRY_SLOT)],
    })
    return { post, maker }
  }

  it('under the maker\'s signature, whatever the tile is titled', async () => {
    const hive = new Hive()
    const { post, maker } = await brought(hive)
    const contribution = journalEntryContribution(hive.deps({ [path(ENTRY)]: 'Padrón 1964, 9 Dec 2026' }))
    expect(await contribution.membersOf([ENTRY])).toEqual([maker.sig])
    const read = await journalRowOfTile(ENTRY, hive.deps())
    expect(read.ok && read.maker).toBe(true)
    expect(read.ok && read.row).toEqual(maker.row)
    expect(read.ok && read.closure[0]).toBe(post.sig)
  })

  it('and its own row once the keeper has changed the entry', async () => {
    const hive = new Hive()
    const { post, maker } = await brought(hive)
    const changed = await makeJournalDocument({ ...post.journal, minutes: 50, salt: 'f'.repeat(32) })
    if (!changed.ok) throw new Error('changed')
    await hive.hold(changed.bytes)
    const layer = hive.layers.get(path(ENTRY))!
    layer['journal'] = [...layer['journal'] as string[], await hive.envelope(changed.sig, 'journal')]
    const read = await journalRowOfTile(ENTRY, hive.deps())
    expect(read.ok && read.maker).toBe(false)
    expect(read.ok && read.row.journal).toBe(changed.sig)
    expect(read.ok && read.sig).not.toBe(maker.sig)
  })
})

describe('a lit tile that could not be read is not a tile with nothing to offer', () => {
  it('answers no members, so Publish leaves journal:entry as it is published', async () => {
    const hive = new Hive()
    await writtenEntry(hive)
    hive.cold.add(path(ENTRY))
    const contribution = journalEntryContribution(hive.deps())
    await expect(contribution.membersOf([ENTRY])).rejects.toThrow()
    const publish = vi.fn(async (host: string, meaning: string): Promise<OfferedPublishResult> => ({ ok: true, host, meaning, count: 0 }))
    const done = await publishLitPools({
      host: () => 'journal.example.com',
      lit: async () => [{ segments: ENTRY, branch: false }],
      contributions: () => [contribution],
      publish,
      now: () => 1,
    })
    expect(publish).not.toHaveBeenCalled()
    expect(done.ok).toBe(false)
  })
})

describe('Publish leaves the journal\'s rows on the participant\'s own root domain', () => {
  it('through publishLitPools, as recipe\'s rows are left', async () => {
    const hive = new Hive()
    const { doc } = await writtenEntry(hive)
    const children: Record<string, string[]> = { [path(JOURNAL)]: [ENTRY.at(-1)!], [path(ENTRY)]: ['flavour'] }
    const publish = vi.fn(async (host: string, meaning: string, members: readonly string[], _options?: { closure?: readonly string[] }): Promise<OfferedPublishResult> => ({ ok: true, host, meaning, count: members.length }))
    const done = await publishLitPools({
      host: () => 'journal.example.com',
      lit: async () => [{ segments: JOURNAL, branch: true }],
      childrenOf: async segments => children[path(segments)] ?? [],
      contributions: () => [journalEntryContribution(hive.deps())],
      publish,
      now: () => 1,
    })
    expect(done).toMatchObject({ ok: true, host: 'journal.example.com', pools: [{ meaning: JOURNAL_ENTRY_MEANING, count: 1 }] })
    const [host, meaning, members, options] = publish.mock.calls[0] as unknown as [string, string, string[], { closure: string[] }]
    expect([host, meaning]).toEqual(['journal.example.com', JOURNAL_ENTRY_MEANING])
    expect(members).toHaveLength(1)
    expect(options.closure[0]).toBe(doc.sig)
  })
})

// ── the bee ─────────────────────────────────────────────────────────────────

describe('the offer bee', () => {
  it('hands in the contribution and the entry form at load, and brings nothing in until asked', async () => {
    const registered = new Map<string, unknown>()
    vi.stubGlobal('ioc', { register: (key: string, value: unknown) => { registered.set(key, value) }, get: () => undefined, whenReady: () => undefined })
    ;(window as unknown as { ioc: unknown }).ioc = (globalThis as unknown as { ioc: unknown }).ioc
    await import('./journal-offer.drone.js')
    const { poolContributions } = await import('../../../pools/pool-contributions.js')
    const { entryForms } = await import('../../../pools/open-entries-forms.js')
    expect(poolContributions().map(one => one.meaning)).toContain(JOURNAL_ENTRY_MEANING)
    const form = entryForms().find(one => one.meaning === JOURNAL_ENTRY_MEANING)
    expect(form?.bring).toBeTypeOf('function')
    const templates = await form!.templates()
    expect(templates).toHaveLength(1)
    expect(await form!.bring!([], { pool: 'a'.repeat(64), page: 'https://journal.example.com', template: templates[0]!.sig, title: 'Tonight' }))
      .toMatchObject({ brought: 0 })
    expect(registered.has('@revolucionstyle.com/JournalOfferDrone')).toBe(true)
  })
})
