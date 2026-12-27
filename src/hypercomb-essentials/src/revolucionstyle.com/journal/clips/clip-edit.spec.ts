// @vitest-environment node
// revolucionstyle.com/journal/clips/clip-edit.spec.ts
//
// AN EDIT WRITES NO MEDIA AGAIN (D-55). A clip is kept once, by its record's
// name. The entry names it, and every later keep of the entry (its words
// changed, an answer added) writes the words and the document and nothing
// else: the real journal store over a hive that counts every write.
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { parseJournalDocument } from '../entry/journal-document.js'
import { JournalStore, type EntryHive } from '../entry/journal-store.js'
import { holdClip, type ClipStore } from './clip-store.js'

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const ENTRY = ['cigar-journal', 'padron-1964-2026-12-08-a1b2']
const WHEN = 1_765_152_000
const mp4 = (fill: number, size: number): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(size).fill(fill)
  bytes.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])
  return bytes
}

/** A hive that counts every write, by signature and by size. */
function hive() {
  const held = new Map<string, Uint8Array<ArrayBuffer>>()
  const layers = new Map<string, Record<string, unknown>>()
  const puts: { sig: string; size: number; emit: boolean | undefined }[] = []
  const store: ClipStore & EntryHive['store'] = {
    putResource: async (blob: Blob, options?: { emit?: boolean }) => {
      const bytes = new Uint8Array(await blob.arrayBuffer())
      const sig = sha256(bytes)
      held.set(sig, bytes)
      puts.push({ sig, size: bytes.byteLength, emit: options?.emit })
      return sig
    },
    getResource: async sig => { const bytes = held.get(sig); return bytes ? new Blob([bytes]) : null },
  }
  const services: EntryHive = {
    history: {
      sign: async lineage => lineage.explorerSegments().join('/'),
      currentLayerAt: async location => layers.get(location) ?? null,
    },
    store,
    committer: {
      update: async (segments, layer) => {
        const path = segments.join('/')
        layers.set(path, { ...layers.get(path), ...layer })
        return 'f'.repeat(64)
      },
    },
  }
  return { held, puts, store, services }
}

describe('an entry that names a clip', () => {
  it('is edited again and again without the clip being written again', async () => {
    const world = hive()
    const media = mp4(1, 200_000)
    const clip = await holdClip({ type: 'video/mp4', seconds: 12, still: new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])]) }, new Blob([media]), { store: world.store, visitor: () => false })
    if (!clip.ok) throw new Error(clip.why)
    // The clip: its media, its still, its record, each once and announced to nothing.
    expect(world.puts.map(put => put.sig)).toEqual([clip.record.media, clip.record.still, clip.sig])
    expect(world.puts.every(put => put.emit === false)).toBe(true)

    const journal = new JournalStore(world.services)
    const first = await journal.keep(ENTRY, { fields: { when: WHEN, clips: { final: [clip.sig] } }, text: 'Cedar first.' })
    if (!first.ok) throw new Error('not kept')
    const before = world.puts.length

    // Three edits: the words change, then an answer is added. Each hands back the fields the entry has, as the page does.
    let held = await journal.read(ENTRY)
    for (const [text, aspects] of [['Cedar first, then cocoa.', undefined], ['Cedar first, then cocoa. A long finish.', undefined], ['Cedar first, then cocoa. A long finish.', { strength: ['medium'] }]] as const) {
      if (held.from !== 'journal') throw new Error('not read')
      const kept = await journal.keep(ENTRY, { fields: { ...held.journal, ...(aspects ? { aspects } : {}) }, text })
      if (!kept.ok) throw new Error('not kept')
      held = await journal.read(ENTRY)
    }
    if (held.from !== 'journal') throw new Error('not read')
    expect(held.journal.clips).toEqual({ final: [clip.sig] })
    expect(held.journal.aspects).toEqual({ strength: ['medium'] })

    // Everything written by the edits is words or a document: small, and never the media, the still or the record.
    const edits = world.puts.slice(before)
    expect(edits.length).toBeGreaterThan(0)
    for (const put of edits) {
      expect([clip.record.media, clip.record.still, clip.sig]).not.toContain(put.sig)
      expect(put.size).toBeLessThan(4096)
    }
    expect(world.puts.filter(put => put.sig === clip.record.media)).toHaveLength(1)

    // And the document on the tile names the clip, and reads back whole.
    const named = [...world.held.entries()].find(([sig]) => sig === held.sig)
    const read = named ? await parseJournalDocument(named[1], named[0]) : null
    expect(read?.ok && read.journal.clips).toEqual({ final: [clip.sig] })
  })
})
