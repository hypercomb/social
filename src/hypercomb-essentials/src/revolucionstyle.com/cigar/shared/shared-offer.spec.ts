// revolucionstyle.com/cigar/shared/shared-offer.spec.ts
//
// THE CIGARS YOU OFFER TO THE SHARED CATALOG (W2-23). Publish asks the
// `cigars:record` contribution, as it asks the journal's own: the cigar each
// lit entry names is a member, once each, when this device holds its record;
// a lit tile that is not an entry offers none; a lit tile that could not be
// read leaves the table as it is published. Asking writes nothing.

import { describe, expect, it } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { makeCigarRecord } from '../cigar-record.js'
import { makeJournalDocument } from '../../journal/entry/journal-document.js'
import type { JournalOfferDeps } from '../../journal/offer/journal-offer.js'
import { CIGAR_RECORD_MEANING } from '../cigar-record.js'
import { cigarOfTile, sharedCigarContribution } from './shared-offer.js'

const encoder = new TextEncoder()
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

class BytesBlob {
  constructor(readonly bytes: Uint8Array) {}
  get size(): number { return this.bytes.byteLength }
  async arrayBuffer(): Promise<ArrayBuffer> { return this.bytes.slice().buffer }
}

const path = (segments: readonly string[]): string => segments.join('/')

/** One participant's hive: layers by path, bytes by signature, slots named through envelopes. */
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

  async envelope(sig: string, relation: string): Promise<string> {
    return this.hold(encoder.encode(JSON.stringify({ meta: 1, resource: sig, relation })))
  }

  tile(segments: readonly string[], slots: Record<string, unknown> = {}): void {
    this.layers.set(path(segments), { name: segments.at(-1) ?? '', ...slots })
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
    getResourceResolvedLocal: async (sig: string): Promise<Blob | null> => {
      const held = this.bytes.get(sig)
      if (!held) return null
      try {
        const doc = JSON.parse(new TextDecoder().decode(held)) as { meta?: unknown; resource?: unknown }
        if (doc.meta === 1 && typeof doc.resource === 'string') {
          const target = this.bytes.get(doc.resource)
          return target ? new BytesBlob(target) as unknown as Blob : null
        }
      } catch { /* bytes as they are */ }
      return new BytesBlob(held) as unknown as Blob
    },
    putResource: async (blob: Blob): Promise<string> => {
      const sig = await this.hold((blob as unknown as BytesBlob).bytes)
      this.puts.push(sig)
      return sig
    },
  }

  deps(): JournalOfferDeps {
    return { history: this.history, store: this.store, title: async () => '' }
  }
}

const JOURNAL = ['cigar-journal']
let entries = 0

/** An entry about a cigar: its record held here unless `heldCigar` is false. */
async function entry(hive: Hive, words: { brand: string; vitola?: string }, options: { heldCigar?: boolean } = {}) {
  const record = await makeCigarRecord(words)
  if (!record.ok) throw new Error('record')
  if (options.heldCigar !== false) await hive.hold(record.bytes)
  const doc = await makeJournalDocument({ when: 1_796_000_000 + entries, cigar: record.sig, salt: String(++entries).padStart(32, '0') })
  if (!doc.ok) throw new Error('doc')
  await hive.hold(doc.bytes)
  const route = [...JOURNAL, `entry-${entries}`]
  hive.tile(route, { journal: [await hive.envelope(doc.sig, 'journal')] })
  return { route, record }
}

describe('the cigar a lit tile offers', () => {
  it('is the record its entry names, when this device holds the record', async () => {
    const hive = new Hive()
    const { route, record } = await entry(hive, { brand: 'Padrón', vitola: 'Torpedo' })
    expect(await cigarOfTile(route, hive.deps())).toEqual({ ok: true, sig: record.sig })
  })

  it('is none for an entry whose record is not here, for a tile that is not an entry, and unread for a cold tile', async () => {
    const hive = new Hive()
    const missing = await entry(hive, { brand: 'Oliva' }, { heldCigar: false })
    expect(await cigarOfTile(missing.route, hive.deps())).toEqual({ ok: false })
    hive.tile(JOURNAL)
    expect(await cigarOfTile(JOURNAL, hive.deps())).toEqual({ ok: false })
    const cold = await entry(hive, { brand: 'Padrón' })
    hive.cold.add(path(cold.route))
    expect(await cigarOfTile(cold.route, hive.deps())).toEqual({ ok: false, unread: true })
  })

  it('is none when the bytes held under the cigar\'s name are not its record', async () => {
    const hive = new Hive()
    const { route, record } = await entry(hive, { brand: 'Padrón' })
    hive.bytes.set(record.sig, encoder.encode('{"cigars:record":1,"brand":"oliva"}'))
    expect(await cigarOfTile(route, hive.deps())).toEqual({ ok: false })
  })
})

describe('the shared catalog contribution', () => {
  it('offers the cigar of every lit entry once, under the table cigars:record, and needs nothing beside it', async () => {
    const hive = new Hive()
    const a = await entry(hive, { brand: 'Padrón', vitola: 'Torpedo' })
    const b = await entry(hive, { brand: 'Padrón', vitola: 'Torpedo' })
    const c = await entry(hive, { brand: 'Oliva', vitola: 'Toro' })
    const off = await entry(hive, { brand: 'Arturo Fuente' }, { heldCigar: false })
    hive.tile(JOURNAL)
    const contribution = sharedCigarContribution(hive.deps())
    expect(contribution.meaning).toBe(CIGAR_RECORD_MEANING)
    expect(contribution.label.key).toBe('journal.cigar.shared.count')
    const members = await contribution.membersOf([JOURNAL, a.route, b.route, c.route, off.route])
    expect([...members].sort()).toEqual([a.record.sig, c.record.sig].sort())
    expect(await contribution.closureOf?.(members)).toEqual([])
    // Asking only works the members out.
    expect(hive.puts).toEqual([])
  })

  it('answers nothing when a lit tile could not be read, so Publish leaves the table as it is', async () => {
    const hive = new Hive()
    const a = await entry(hive, { brand: 'Padrón' })
    const cold = await entry(hive, { brand: 'Oliva' })
    hive.cold.add(path(cold.route))
    await expect(sharedCigarContribution(hive.deps()).membersOf([a.route, cold.route])).rejects.toThrow()
  })
})
