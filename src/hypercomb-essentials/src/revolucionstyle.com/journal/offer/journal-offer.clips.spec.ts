// @vitest-environment node
// revolucionstyle.com/journal/offer/journal-offer.clips.spec.ts
//
// What the journal's offer does with videos and voice notes (D-55), and with
// an entry a newer version of the journal wrote: the record and a video's
// still go with the entry, the media after it, and media that cannot go is
// named; a newer entry keeps the row the host already lists (the one for the
// entry as it was published, where it was changed since) and stops nothing
// else; and bytes that are no entry are never taken for a newer one.
import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import type { OfferedPublishResult } from '../../../pools/offered-pool.js'
import { publishLitPools } from '../../../pools/pool-contributions.js'
import { makeClipRecord } from '../clips/clip-record.js'
import LIMITS from '../clips/clips.json'
import { makeJournalDocument } from '../entry/journal-document.js'
import { JOURNAL_ENTRY_MEANING, makeJournalRow, parseJournalRow } from '../entry/journal-row.js'
import { journalEntryContribution, journalRowOfTile, type JournalOfferDeps, type ListedJournalRow } from './journal-offer.js'

const utf8 = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text)
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const path = (segments: readonly string[]): string => segments.join('/')
const mp4 = (fill: number, size = 64): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(size).fill(fill)
  bytes.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])
  return bytes
}
const jpeg = (fill: number): Uint8Array<ArrayBuffer> => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, fill, fill, 0xff, 0xd9])

const JOURNAL = ['cigar-journal']
const ONE = [...JOURNAL, 'one']
const TWO = [...JOURNAL, 'two']
const WHEN = 1_796_000_000
const SALT = 'c'.repeat(32)

/** One participant's hive: layers by path, bytes by signature. Every read of the store is counted. */
class Hive {
  readonly layers = new Map<string, Record<string, unknown>>()
  /** Every layer a tile has had, the oldest first, as the history keeps them. */
  readonly past = new Map<string, Record<string, unknown>[]>()
  /** Whether the history can be listed at all; `'cold'` when listing fails. */
  listing: boolean | 'cold' = true
  /** The layers by signature, and the ones this device no longer holds. */
  readonly kept = new Map<string, Record<string, unknown>>()
  readonly lost = new Set<string>()
  layerSig(layer: Record<string, unknown>): string {
    const sig = sha256(utf8(JSON.stringify(layer)))
    this.kept.set(sig, layer)
    return sig
  }
  readonly bytes = new Map<string, Uint8Array<ArrayBuffer>>()
  readonly reads: string[] = []
  readonly puts: string[] = []

  hold(bytes: Uint8Array): string {
    const sig = sha256(bytes)
    this.bytes.set(sig, new Uint8Array(bytes))
    return sig
  }

  tile(segments: readonly string[], slots: Record<string, unknown> = {}): this {
    const layer = { name: segments.at(-1) ?? '', ...slots }
    this.layers.set(path(segments), layer)
    this.past.set(path(segments), [...this.past.get(path(segments)) ?? [], layer])
    return this
  }

  deps(over: Partial<JournalOfferDeps> = {}): JournalOfferDeps {
    return {
      history: {
        sign: async lineage => `at:${path(lineage.explorerSegments())}`,
        currentLayerAt: async location => this.layers.get(location.slice(3)) ?? null,
        ...(this.listing ? {
          listLayers: async (location: string) => {
            if (this.listing === 'cold') throw new Error('cold')
            return (this.past.get(location.slice(3)) ?? []).map(layer => ({ layerSig: this.layerSig(layer) }))
          },
          getLayerBySig: async (layerSig: string) => this.lost.has(layerSig) ? null : this.kept.get(layerSig) ?? null,
        } : {}),
      },
      store: {
        getResourceResolvedLocal: async sig => {
          this.reads.push(sig)
          const held = this.bytes.get(sig)
          return held ? new Blob([held]) : null
        },
        putResource: async blob => {
          const sig = this.hold(new Uint8Array(await blob.arrayBuffer()))
          this.puts.push(sig)
          return sig
        },
      },
      title: async () => '',
      // Nothing here asks a host unless a case hands a list in.
      listed: async () => { throw new Error('the host was asked') },
      ...over,
    }
  }
}

/** A clip kept in the hive: its media, a video's still, and the record that names them. */
async function clip(hive: Hive, fill: number, options: { still?: boolean; type?: string; size?: number; held?: boolean } = {}) {
  const media = mp4(fill, options.size ?? 64)
  const still = options.still === false ? undefined : jpeg(fill)
  const type = options.type ?? 'video/mp4'
  const made = await makeClipRecord({
    type, seconds: 12, bytes: media.byteLength, media: sha256(media),
    ...(still && type.startsWith('video/') ? { still: sha256(still) } : {}),
  })
  if (!made.ok) throw new Error(made.refusal.code)
  hive.hold(made.bytes)
  if (options.held !== false) hive.hold(media)
  if (still && type.startsWith('video/')) hive.hold(still)
  return { sig: made.sig, media: sha256(media), still: made.record.still, bytes: media.byteLength }
}

/** The first bytes of a WebP file, then filler that makes each picture its own bytes. */
const webp = (fill: number, size = 96): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(size).fill(fill)
  bytes.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20])
  return bytes
}

/** A picture at a moment kept in the hive: its media, its small copy, and the record that names them (no length). */
async function picture(hive: Hive, fill: number, options: { small?: boolean; size?: number; held?: boolean } = {}) {
  const media = webp(fill, options.size ?? 96)
  const small = options.small === false ? undefined : webp(fill, 32)
  const made = await makeClipRecord({ type: 'image/webp', bytes: media.byteLength, media: sha256(media), ...(small ? { still: sha256(small) } : {}) })
  if (!made.ok) throw new Error(made.refusal.code)
  hive.hold(made.bytes)
  if (options.held !== false) hive.hold(media)
  if (small) hive.hold(small)
  return { sig: made.sig, media: sha256(media), still: made.record.still, bytes: media.byteLength }
}

/**
 * The hive's store with a root to look in, as the hive's own has: a part is
 * MEASURED there (its file's size) and `opened` names every file whose bytes
 * were actually read.
 */
function rooted(hive: Hive): { deps: JournalOfferDeps; opened: string[] } {
  const opened: string[] = []
  const hypercombRoot = {
    getFileHandle: async (name: string) => {
      const held = hive.bytes.get(name)
      if (!held) throw new DOMException('none', 'NotFoundError')
      return {
        getFile: async () => ({
          size: held.byteLength,
          type: '',
          arrayBuffer: async () => { opened.push(name); return held.buffer.slice(0) },
        }) as unknown as Blob,
      }
    },
  }
  return { deps: hive.deps({ store: { ...hive.deps().store, hypercombRoot } }), opened }
}

/** An entry on a tile, with the clips given. */
async function entry(hive: Hive, route: readonly string[], clips?: Record<string, readonly string[]>, when = WHEN) {
  const words = hive.hold(utf8(`Words of ${route.at(-1)}.`))
  const doc = await makeJournalDocument({ when, words, ...(clips ? { clips } : {}), salt: SALT })
  if (!doc.ok) throw new Error(doc.refusal.code)
  hive.hold(doc.bytes)
  hive.tile(route, { journal: [doc.sig] })
  return { doc, words }
}

/** An entry a newer version of the journal wrote: a field this build does not know. `n` tells one writing of it from the next. */
function newerEntry(hive: Hive, route: readonly string[], n = 1): string {
  const bytes = utf8(`{"journal":1,"when":${WHEN},"later":{"n":${n}},"salt":"${SALT}"}`)
  const sig = hive.hold(bytes)
  hive.tile(route, { journal: [sig] })
  return sig
}

// ── clips ───────────────────────────────────────────────────────────────────

describe('an entry with no clip offers exactly what it offered', () => {
  it('the same row, the same closure, and no word of clips', async () => {
    const hive = new Hive()
    const { doc, words } = await entry(hive, ONE)
    const row = await makeJournalRow({ name: 'one', journal: doc.sig })
    if (!row.ok) throw new Error('row')
    expect(await journalRowOfTile(ONE, hive.deps())).toEqual({
      ok: true, sig: row.sig, bytes: row.bytes, row: row.row, closure: [doc.sig, words], maker: false,
    })
    const contribution = journalEntryContribution(hive.deps())
    const members = await contribution.membersOf([ONE])
    expect(await contribution.closureOf!(members)).toEqual([doc.sig, words])
    expect(await contribution.extrasOf!(members)).toEqual([])
    expect(await contribution.staysOf!(members)).toEqual([])
  })
})

describe('an entry with videos and voice notes', () => {
  it('carries each record and a video\'s still with it, as a picture goes; the media is not in its closure', async () => {
    const hive = new Hive()
    const video = await clip(hive, 1)
    const voice = await clip(hive, 2, { type: 'audio/mp4' })
    const { doc, words } = await entry(hive, ONE, { final: [video.sig], whole: [voice.sig] })
    const made = await journalRowOfTile(ONE, hive.deps())
    if (!made.ok) throw new Error('no row')
    expect(new Set(made.closure)).toEqual(new Set([doc.sig, words, video.sig, voice.sig, video.still]))
    expect(made.closure).not.toContain(video.media)
    expect(made.closure).not.toContain(voice.media)
    expect(new Set(made.clips)).toEqual(new Set([
      { clip: video.sig, media: video.media, bytes: video.bytes },
      { clip: voice.sig, media: voice.media, bytes: voice.bytes },
    ]))
    // The row itself is the row of the entry: clips change nothing a wall joins by.
    expect(made.row).toEqual({ name: 'one', journal: doc.sig, sig: made.sig })
  })

  it('working out the row reads no media: only a publish does', async () => {
    const hive = new Hive()
    const video = await clip(hive, 3)
    await entry(hive, ONE, { final: [video.sig] })
    const contribution = journalEntryContribution(hive.deps())
    const members = await contribution.membersOf([ONE])
    await contribution.closureOf!(members)
    expect(hive.reads).not.toContain(video.media)
    expect(await contribution.extrasOf!(members)).toEqual([video.media])
    expect(hive.reads).toContain(video.media)
  })

  it('sends beside the row only media held here whole, and small enough to publish', async () => {
    const hive = new Hive()
    const here = await clip(hive, 4)
    const elsewhere = await clip(hive, 5, { held: false })
    const large = await clip(hive, 6, { size: LIMITS.published.bytes + 1, still: false })
    const cut = await clip(hive, 7, { still: false })
    hive.bytes.set(cut.media, mp4(7, 20))                     // a write cut short, under the media's name
    await entry(hive, ONE, { whole: [here.sig, elsewhere.sig, large.sig, cut.sig] })
    const contribution = journalEntryContribution(hive.deps())
    const members = await contribution.membersOf([ONE])
    expect(await contribution.extrasOf!(members)).toEqual([here.media])
  })

  it('names the media that cannot go from here, so it is said and never passed over', async () => {
    const hive = new Hive()
    const here = await clip(hive, 4)
    const elsewhere = await clip(hive, 5, { held: false })
    const large = await clip(hive, 6, { size: LIMITS.published.bytes + 1, still: false })
    const cut = await clip(hive, 7, { still: false })
    hive.bytes.set(cut.media, mp4(7, 20))
    await entry(hive, ONE, { whole: [here.sig, elsewhere.sig, large.sig, cut.sig] })
    // The same media under another entry is named once.
    await entry(hive, TWO, { final: [large.sig] }, WHEN + 86_400)
    const contribution = journalEntryContribution(hive.deps())
    const members = await contribution.membersOf([ONE, TWO])
    expect(await contribution.staysOf!(members)).toEqual([elsewhere.media, large.media, cut.media])
    // What stays and what goes never overlap, and together they are every clip's media.
    expect(await contribution.extrasOf!(members)).toEqual([here.media])
    expect(contribution.stayedSaid!(1)).toBe('A picture, video or voice note stayed behind: it is too large to publish, or it is not on this device.')
    expect(contribution.stayedSaid!(2)).toBe('2 pictures, videos or voice notes stayed behind: they are too large to publish, or they are not on this device.')
  })

  it('a clip whose record this device does not hold is left out, and the entry is still offered', async () => {
    const hive = new Hive()
    const { doc } = await entry(hive, ONE, { final: ['e'.repeat(64)] })
    const made = await journalRowOfTile(ONE, hive.deps())
    expect(made.ok && made.row.journal).toBe(doc.sig)
    expect(made.ok && 'clips' in made).toBe(false)
  })

  it('says what was left behind in the journal\'s own words', () => {
    const contribution = journalEntryContribution(new Hive().deps())
    expect(contribution.leftSaid!(1)).toBe('A video or voice note did not go with it. Publish again to send it.')
    expect(contribution.leftSaid!(3)).toBe('3 videos or voice notes did not go with them. Publish again to send them.')
  })

  it('through Publish: the media goes after the list, and what did not go or cannot go is named', async () => {
    const hive = new Hive()
    const video = await clip(hive, 8)
    const elsewhere = await clip(hive, 9, { held: false, still: false })
    const { doc } = await entry(hive, ONE, { final: [video.sig, elsewhere.sig] })
    const publish = vi.fn(async (host: string, meaning: string, members: readonly string[], _options?: { closure?: readonly string[] }): Promise<OfferedPublishResult> =>
      ({ ok: true, host, meaning, count: members.length }))
    const beside = vi.fn(async (_host: string, files: { extras: readonly string[]; stays: readonly string[] }) => ({ left: files.extras, stayed: files.stays }))
    const done = await publishLitPools({
      host: () => 'journal.example.com', lit: async () => [{ segments: ONE, branch: false }],
      contributions: () => [journalEntryContribution(hive.deps())], publish, beside, now: () => 1,
    })
    const options = publish.mock.calls[0]![3]!
    expect(Object.keys(options)).toEqual(['closure'])
    expect(options.closure).toEqual(expect.arrayContaining([doc.sig, video.sig, video.still]))
    expect(options.closure).not.toContain(video.media)
    expect(beside.mock.calls).toEqual([['journal.example.com', { extras: [video.media], stays: [elsewhere.media] }]])
    expect(done).toEqual({
      at: 1, ok: true, host: 'journal.example.com',
      pools: [{ meaning: JOURNAL_ENTRY_MEANING, count: 1, left: [video.media], stayed: [elsewhere.media] }],
      left: [video.media], stayed: [elsewhere.media],
    })
  })
})

// ── a picture at a moment ───────────────────────────────────────────────────

describe('an entry with a picture at a moment', () => {
  it('carries the picture itself with it, as pictures go: the record, the media and the small copy are in its closure', async () => {
    const hive = new Hive()
    const shot = await picture(hive, 1)
    const { doc, words } = await entry(hive, ONE, { final: [shot.sig] })
    const made = await journalRowOfTile(ONE, hive.deps())
    if (!made.ok) throw new Error('no row')
    expect(made.closure).toHaveLength(5)
    expect(new Set(made.closure)).toEqual(new Set([doc.sig, words, shot.sig, shot.media, shot.still]))
    // It is not among the clips whose media goes after the row: the row says no word of clips at all.
    expect('clips' in made).toBe(false)
    expect(made.row).toEqual({ name: 'one', journal: doc.sig, sig: made.sig })

    const contribution = journalEntryContribution(hive.deps())
    const members = await contribution.membersOf([ONE])
    expect(new Set(await contribution.closureOf!(members))).toEqual(new Set([doc.sig, words, shot.sig, shot.media, shot.still]))
    // Nothing is sent after the row for it, and nothing is said to stay behind.
    expect(await contribution.extrasOf!(members)).toEqual([])
    expect(await contribution.staysOf!(members)).toEqual([])
  })

  it('beside a video and a voice note: only their media goes after the row', async () => {
    const hive = new Hive()
    const shot = await picture(hive, 2)
    const video = await clip(hive, 3)
    const voice = await clip(hive, 4, { type: 'audio/mp4' })
    const { doc, words } = await entry(hive, ONE, { final: [video.sig, shot.sig], whole: [voice.sig] })
    const made = await journalRowOfTile(ONE, hive.deps())
    if (!made.ok) throw new Error('no row')
    expect(new Set(made.closure)).toEqual(new Set([doc.sig, words, video.sig, shot.sig, voice.sig, video.still, shot.media, shot.still]))
    expect(made.closure).toHaveLength(8)
    expect(made.closure).not.toContain(video.media)
    expect(made.closure).not.toContain(voice.media)
    expect(new Set(made.clips)).toEqual(new Set([
      { clip: video.sig, media: video.media, bytes: video.bytes },
      { clip: voice.sig, media: voice.media, bytes: voice.bytes },
    ]))
    const contribution = journalEntryContribution(hive.deps())
    const members = await contribution.membersOf([ONE])
    expect(new Set(await contribution.extrasOf!(members))).toEqual(new Set([video.media, voice.media]))
    expect(await contribution.staysOf!(members)).toEqual([])
  })

  it('a picture with no small copy, and one picture named by two records, is listed once', async () => {
    const hive = new Hive()
    const withSmall = await picture(hive, 5)
    const bare = await picture(hive, 5, { small: false })      // the same media, another record
    expect(bare.media).toBe(withSmall.media)
    expect(bare.sig).not.toBe(withSmall.sig)
    const { doc, words } = await entry(hive, ONE, { final: [withSmall.sig], whole: [bare.sig] })
    const made = await journalRowOfTile(ONE, hive.deps())
    if (!made.ok) throw new Error('no row')
    expect([...made.closure].sort()).toEqual([doc.sig, words, withSmall.sig, bare.sig, withSmall.media, withSmall.still!].sort())
    expect('clips' in made).toBe(false)
  })

  it('a picture whose media is not held here, is cut short, or is larger than a publish carries is a clip like any other, and is said to stay', async () => {
    const hive = new Hive()
    const here = await picture(hive, 6)
    const elsewhere = await picture(hive, 7, { held: false })
    const large = await picture(hive, 8, { size: LIMITS.published.bytes + 1, small: false })
    const cut = await picture(hive, 9, { small: false })
    hive.bytes.set(cut.media, webp(9, 20))                     // a write cut short, under the media's name
    await entry(hive, ONE, { whole: [here.sig, elsewhere.sig, large.sig, cut.sig] })
    const made = await journalRowOfTile(ONE, hive.deps())
    if (!made.ok) throw new Error('no row')
    expect(made.closure).toContain(here.media)
    for (const not of [elsewhere, large, cut]) expect(made.closure).not.toContain(not.media)
    // Its small copy still goes with the entry, as a video's still does.
    expect(made.closure).toContain(elsewhere.still)
    expect(made.clips).toEqual([
      { clip: elsewhere.sig, media: elsewhere.media, bytes: elsewhere.bytes },
      { clip: large.sig, media: large.media, bytes: large.bytes },
      { clip: cut.sig, media: cut.media, bytes: cut.bytes },
    ])
    const contribution = journalEntryContribution(hive.deps())
    const members = await contribution.membersOf([ONE])
    expect(await contribution.extrasOf!(members)).toEqual([])
    expect(await contribution.staysOf!(members)).toEqual([elsewhere.media, large.media, cut.media])
  })

  it('working out the row reads no media: a picture is measured where the store keeps it, never read', async () => {
    const hive = new Hive()
    const shot = await picture(hive, 10)
    const video = await clip(hive, 11)
    await entry(hive, ONE, { final: [shot.sig, video.sig] })
    const { deps, opened } = rooted(hive)
    const made = await journalRowOfTile(ONE, deps)
    if (!made.ok) throw new Error('no row')
    expect(made.closure).toContain(shot.media)
    // The records were read (they are what says where the media is); no media and no still was.
    expect(new Set(opened)).toEqual(new Set([shot.sig, video.sig]))
    for (const sig of [shot.media, shot.still!, video.media, video.still!]) {
      expect(opened).not.toContain(sig)
      expect(hive.reads).not.toContain(sig)
    }
    // Nor does saying what goes after the row and what stays.
    const contribution = journalEntryContribution(deps)
    const members = await contribution.membersOf([ONE])
    expect(await contribution.extrasOf!(members)).toEqual([video.media])
    expect(await contribution.staysOf!(members)).toEqual([])
    expect(opened).not.toContain(shot.media)
    expect(opened).not.toContain(video.media)
    expect(hive.reads).not.toContain(shot.media)
  })

  it('through Publish: the picture is in the closure the list is sent with, and is never beside it', async () => {
    const hive = new Hive()
    const shot = await picture(hive, 12)
    const away = await picture(hive, 13, { held: false, small: false })
    const { doc } = await entry(hive, ONE, { final: [shot.sig, away.sig] })
    const publish = vi.fn(async (host: string, meaning: string, members: readonly string[], _options?: { closure?: readonly string[] }): Promise<OfferedPublishResult> =>
      ({ ok: true, host, meaning, count: members.length }))
    const beside = vi.fn(async (_host: string, files: { extras: readonly string[]; stays: readonly string[] }) => ({ left: files.extras, stayed: files.stays }))
    const done = await publishLitPools({
      host: () => 'journal.example.com', lit: async () => [{ segments: ONE, branch: false }],
      contributions: () => [journalEntryContribution(hive.deps())], publish, beside, now: () => 1,
    })
    const options = publish.mock.calls[0]![3]!
    expect(options.closure).toEqual(expect.arrayContaining([doc.sig, shot.sig, shot.media, shot.still, away.sig]))
    expect(options.closure).not.toContain(away.media)
    expect(beside.mock.calls).toEqual([['journal.example.com', { extras: [], stays: [away.media] }]])
    // Nothing was left behind (the publish says no word of it); only the picture that is not here is named.
    expect(done).toMatchObject({ ok: true, stayed: [away.media] })
    expect((done as { left?: readonly string[] }).left ?? []).toEqual([])
  })
})

// ── an entry a newer version wrote ──────────────────────────────────────────

describe('an entry a newer version of the journal wrote', () => {
  const listedRow = async (journal: string, name = 'kept name'): Promise<ListedJournalRow> => {
    const row = await makeJournalRow({ name, journal })
    if (!row.ok) throw new Error('row')
    return { sig: row.sig, bytes: row.bytes, row: row.row }
  }

  it('offers the row the home host already lists for it, exactly as it is', async () => {
    const hive = new Hive()
    const journal = newerEntry(hive, ONE)
    const listed = await listedRow(journal)
    const other = await listedRow('d'.repeat(64), 'another entry')
    const made = await journalRowOfTile(ONE, hive.deps({ listed: async () => [other, listed] }))
    expect(made).toEqual({ ok: true, sig: listed.sig, bytes: listed.bytes, row: listed.row, closure: [journal], maker: false, carried: true })
  })

  it('answers `unread` where that list could not be read, and the pool is left as it is', async () => {
    const hive = new Hive()
    newerEntry(hive, ONE)
    expect(await journalRowOfTile(ONE, hive.deps({ listed: async () => null }))).toEqual({ ok: false, unread: true })
    expect(await journalRowOfTile(ONE, hive.deps({ listed: async () => { throw new Error('offline') } }))).toEqual({ ok: false, unread: true })
    const contribution = journalEntryContribution(hive.deps({ listed: async () => null }))
    await expect(contribution.membersOf([ONE])).rejects.toThrow()
    const publish = vi.fn(async (host: string, meaning: string): Promise<OfferedPublishResult> => ({ ok: true, host, meaning, count: 0 }))
    const done = await publishLitPools({
      host: () => 'journal.example.com', lit: async () => [{ segments: ONE, branch: false }],
      contributions: () => [contribution], publish, now: () => 1,
    })
    expect(publish).not.toHaveBeenCalled()
    expect(done.ok).toBe(false)
  })

  it('offers nothing where the host lists no row for it: it was never published', async () => {
    const hive = new Hive()
    newerEntry(hive, ONE)
    expect(await journalRowOfTile(ONE, hive.deps({ listed: async () => [await listedRow('d'.repeat(64))] }))).toEqual({ ok: false })
    expect(await journalRowOfTile(ONE, hive.deps({ listed: async () => [] }))).toEqual({ ok: false })
  })

  it('changed after it was published: the row for the entry as it was published is the one kept', async () => {
    const hive = new Hive()
    const published = newerEntry(hive, ONE, 1)
    const stays = await listedRow(published)
    // The newer version changed the entry twice and did not publish it again.
    newerEntry(hive, ONE, 2)
    const now = newerEntry(hive, ONE, 3)
    expect(now).not.toBe(published)
    const made = await journalRowOfTile(ONE, hive.deps({ listed: async () => [await listedRow('d'.repeat(64), 'another'), stays] }))
    // The site goes on showing what the person published: the row, and the document it names, exactly as they are.
    expect(made).toEqual({ ok: true, sig: stays.sig, bytes: stays.bytes, row: stays.row, closure: [published], maker: false, carried: true })

    // Through a publish it stays in the pool, and the other entry beside it is published.
    const { doc } = await entry(hive, TWO)
    const mine = await makeJournalRow({ name: 'two', journal: doc.sig })
    if (!mine.ok) throw new Error('row')
    const sent: string[][] = []
    const done = await publishLitPools({
      host: () => 'journal.example.com', lit: async () => [ONE, TWO].map(segments => ({ segments, branch: false })),
      contributions: () => [journalEntryContribution(hive.deps({ listed: async () => [stays] }))], now: () => 1,
      publish: async (host, meaning, members) => { sent.push([...members]); return { ok: true, host, meaning, count: members.length } },
    })
    expect(done).toMatchObject({ ok: true, pools: [{ meaning: JOURNAL_ENTRY_MEANING, count: 2 }] })
    expect(sent).toEqual([[stays.sig, mine.sig]])
  })

  it('changed and published from the newer version: the row for the entry as it is now wins over an older one', async () => {
    const hive = new Hive()
    const before = await listedRow(newerEntry(hive, ONE, 1), 'before')
    const now = await listedRow(newerEntry(hive, ONE, 2), 'now')
    expect(await journalRowOfTile(ONE, hive.deps({ listed: async () => [before, now] }))).toMatchObject({ ok: true, sig: now.sig, carried: true })
  })

  it('of several earlier writings the newest that is listed is kept', async () => {
    const hive = new Hive()
    const first = await listedRow(newerEntry(hive, ONE, 1), 'first')
    const second = await listedRow(newerEntry(hive, ONE, 2), 'second')
    newerEntry(hive, ONE, 3)
    expect(await journalRowOfTile(ONE, hive.deps({ listed: async () => [first, second] }))).toMatchObject({ ok: true, sig: second.sig, carried: true })
  })

  it('answers `unread` where the tile\'s own history could not be read, and offers nothing where it has none to read', async () => {
    const hive = new Hive()
    const stays = await listedRow(newerEntry(hive, ONE, 1))
    newerEntry(hive, ONE, 2)
    hive.listing = 'cold'
    expect(await journalRowOfTile(ONE, hive.deps({ listed: async () => [stays] }))).toEqual({ ok: false, unread: true })
    // A history that cannot list at all (an older runtime) is what it was before: the row is not found.
    hive.listing = false
    expect(await journalRowOfTile(ONE, hive.deps({ listed: async () => [stays] }))).toEqual({ ok: false })
  })

  it('a layer this device no longer holds is passed over, and the rest of the history is still read', async () => {
    const hive = new Hive()
    const first = await listedRow(newerEntry(hive, ONE, 1), 'first')
    newerEntry(hive, ONE, 2)
    newerEntry(hive, ONE, 3)
    // The layer in between is gone from this device.
    hive.lost.add(hive.layerSig(hive.past.get(path(ONE))![1]!))
    expect(await journalRowOfTile(ONE, hive.deps({ listed: async () => [first] }))).toMatchObject({ ok: true, sig: first.sig, carried: true })
  })

  it('the history is not read at all where the host lists the entry as it is, or lists nothing', async () => {
    const hive = new Hive()
    const journal = newerEntry(hive, ONE)
    hive.listing = 'cold'
    expect(await journalRowOfTile(ONE, hive.deps({ listed: async () => [await listedRow(journal)] }))).toMatchObject({ ok: true, carried: true })
    expect(await journalRowOfTile(ONE, hive.deps({ listed: async () => [] }))).toEqual({ ok: false })
  })

  it('another version of the format is carried over the same way', async () => {
    const hive = new Hive()
    const bytes = utf8(`{"journal":2,"when":${WHEN},"salt":"${SALT}"}`)
    hive.tile(ONE, { journal: [hive.hold(bytes)] })
    const listed = await listedRow(sha256(bytes))
    expect(await journalRowOfTile(ONE, hive.deps({ listed: async () => [listed] }))).toMatchObject({ ok: true, sig: listed.sig, carried: true })
  })

  it('an entry that is simply broken is not carried over: it offers nothing, as before', async () => {
    const hive = new Hive()
    hive.tile(ONE, { journal: [hive.hold(utf8('{"journal":1,'))] })
    const asked = vi.fn(async () => [])
    expect(await journalRowOfTile(ONE, hive.deps({ listed: asked }))).toEqual({ ok: false })
    expect(asked).not.toHaveBeenCalled()
  })

  it('bytes that are no entry are never taken for a newer one: they offer nothing, and the host is not asked', async () => {
    // Each is refused with the same word as a later format (`version`): only a whole number above this format's says "later".
    const others = ['{"note":"some other record"}', '{}', '[1,2,3]', '{"journal":"1"}', '{"journal":0}', '{"journal":1.5}', '{"journal":null}', '{"journal":-2}', '"journal"', '7']
    for (const text of others) {
      const hive = new Hive()
      hive.tile(ONE, { journal: [hive.hold(utf8(text))] })
      const asked = vi.fn(async () => null)
      expect(await journalRowOfTile(ONE, hive.deps({ listed: asked })), text).toEqual({ ok: false })
      expect(asked, text).not.toHaveBeenCalled()
    }
  })

  it('so one such thing in the journal never holds the pool back while the host does not answer', async () => {
    const hive = new Hive()
    hive.tile(ONE, { journal: [hive.hold(utf8('{"note":"some other record"}'))] })
    const { doc } = await entry(hive, TWO)
    const mine = await makeJournalRow({ name: 'two', journal: doc.sig })
    if (!mine.ok) throw new Error('row')
    const sent: string[][] = []
    const done = await publishLitPools({
      host: () => 'journal.example.com', lit: async () => [ONE, TWO].map(segments => ({ segments, branch: false })),
      // The host is silent: its list cannot be read.
      contributions: () => [journalEntryContribution(hive.deps({ listed: async () => null }))], now: () => 1,
      publish: async (host, meaning, members) => { sent.push([...members]); return { ok: true, host, meaning, count: members.length } },
    })
    expect(done).toMatchObject({ ok: true, pools: [{ meaning: JOURNAL_ENTRY_MEANING, count: 1 }] })
    expect(sent).toEqual([[mine.sig]])
  })

  it('never freezes the journal: beside it another entry is published and taken back, and it stays', async () => {
    const hive = new Hive()
    const journal = newerEntry(hive, ONE)
    const stays = await listedRow(journal)
    const { doc } = await entry(hive, TWO)
    const asked = vi.fn(async () => [stays])
    const published: string[][] = []
    const publish = async (host: string, meaning: string, members: readonly string[]): Promise<OfferedPublishResult> => {
      published.push([...members])
      return { ok: true, host, meaning, count: members.length }
    }
    const contribution = journalEntryContribution(hive.deps({ listed: asked }))
    const run = (lit: readonly (readonly string[])[]) => publishLitPools({
      host: () => 'journal.example.com', lit: async () => lit.map(segments => ({ segments, branch: false })),
      contributions: () => [contribution], publish, now: () => 1,
    })

    // The other entry is lit and published: both rows are in the list.
    const first = await run([ONE, TWO])
    expect(first).toMatchObject({ ok: true, pools: [{ meaning: JOURNAL_ENTRY_MEANING, count: 2 }] })
    const mine = await makeJournalRow({ name: 'two', journal: doc.sig })
    if (!mine.ok) throw new Error('row')
    expect(published[0]).toEqual([stays.sig, mine.sig])
    // The carried row is kept here as it is, so the publish can send the list that names it.
    expect((await parseJournalRow(hive.bytes.get(stays.sig)!, stays.sig)).ok).toBe(true)

    // The other entry is taken back: the unreadable one is still there, alone.
    const second = await run([ONE])
    expect(second).toMatchObject({ ok: true, pools: [{ meaning: JOURNAL_ENTRY_MEANING, count: 1 }] })
    expect(published[1]).toEqual([stays.sig])
    // The host's list was asked once for each publish, not once for each tile.
    expect(asked).toHaveBeenCalledTimes(2)
  })

  it('the host is not asked at all when every lit entry can be read', async () => {
    const hive = new Hive()
    await entry(hive, ONE)
    const asked = vi.fn(async () => [])
    expect(await journalEntryContribution(hive.deps({ listed: asked })).membersOf([ONE])).toHaveLength(1)
    expect(asked).not.toHaveBeenCalled()
  })
})
