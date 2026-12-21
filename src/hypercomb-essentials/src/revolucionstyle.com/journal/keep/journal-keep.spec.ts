// revolucionstyle.com/journal/keep/journal-keep.spec.ts
//
// PHONE POSTS COME HOME AS ENTRY TILES (W1-08 `bring`). On the leader's
// press each journal post in the pool becomes an entry tile in the journal
// the leader stands in, through the making's `keepBrought`: kept under the
// signature its maker's bytes hash to, named from it, with the maker's row
// beside it so a re-offer is the maker's own row. It is brought ONCE: a
// second press, or a second poster of the same entry, makes no second tile,
// and the leader's count of what is not home drops to nothing. A member that
// is not a journal post stays in the pool, a visitor keeps nothing, and the
// hive root is no journal. Every refusal the making can give has words, in
// all fourteen locales.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { entriesNotHome } from '../../../pools/open-entries-leader.js'
import type { EntryRow } from '../../../pools/open-entries.js'
import { ENTRY_CREATE_REFUSALS, type EntryCreateDeps } from '../entry/entry-create.js'
import { entryName, entrySuffix } from '../entry/entry-name.js'
import { JOURNAL_SLOT, makeJournalPost, type JournalPostDocument } from '../entry/journal-document.js'
import { JOURNAL_ENTRY_SLOT, journalRowOfPost, parseJournalRow } from '../entry/journal-row.js'
import { journalEntryContribution } from '../offer/journal-offer.js'
import { bringJournalPosts, keepRefusalWords, keepWord, type JournalKeepDeps } from './journal-keep.js'

const HERE = dirname(fileURLToPath(import.meta.url))

// ── the world ───────────────────────────────────────────────────────────────

const encoder = new TextEncoder()
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

/** A Blob that keeps its bytes. */
class BytesBlob {
  readonly bytes: Uint8Array
  readonly type: string
  constructor(parts: readonly unknown[] = [], options: { type?: string } = {}) {
    const part = parts[0]
    this.bytes = typeof part === 'string' ? encoder.encode(part)
      : ArrayBuffer.isView(part) ? new Uint8Array(part.buffer, part.byteOffset, part.byteLength).slice()
        : new Uint8Array(part as ArrayBuffer)
    this.type = options.type ?? ''
  }
  get size(): number { return this.bytes.byteLength }
  async arrayBuffer(): Promise<ArrayBuffer> { return this.bytes.slice().buffer }
}

const pathOf = (segments: readonly string[]): string => segments.join('/')

/**
 * The leader's hive: layers by path, bytes by signature; a commit combines
 * into the head, as the committer does. By default it is the LIVE hive's
 * shape: at the write boundary the history wraps every slot reference in a
 * meta envelope `{ meta: 1, resource, relation }` (core `healLegacyLayer`),
 * so a slot names the envelope's signature, and the store's resolved read
 * follows it. `plain` keeps slot values as given.
 */
class Hive {
  readonly layers = new Map<string, Record<string, unknown>>()
  readonly resources = new Map<string, Uint8Array>()
  readonly commits: { segments: string[]; layer: Record<string, unknown> }[] = []
  /** Signatures the store will not keep (it answers no signature). */
  readonly refuse = new Set<string>()
  /** A commit that names a maker's row throws. */
  breakRow = false

  constructor(readonly plain = false) {}

  tile(segments: readonly string[], slots: Record<string, unknown> = {}): this {
    const path = pathOf(segments)
    this.layers.set(path, { name: segments.at(-1) ?? '', ...this.layers.get(path), ...slots })
    return this
  }

  #envelopeOf(bytes: Uint8Array | undefined): string | null {
    if (!bytes) return null
    try {
      const doc = JSON.parse(new TextDecoder().decode(bytes)) as { meta?: unknown; resource?: unknown }
      return doc.meta === 1 && typeof doc.resource === 'string' ? doc.resource : null
    } catch { return null }
  }

  /** What the history writes for a slot's reference. */
  async envelope(sig: string, relation: string): Promise<string> {
    const bytes = encoder.encode(JSON.stringify({ meta: 1, resource: sig, relation }))
    const at = await sha(bytes)
    this.resources.set(at, bytes)
    return at
  }

  /** The signature a slot reaches: through its envelope, as the store's resolved read follows it. */
  reaches(held: unknown): string | undefined {
    const last = Array.isArray(held) ? held.at(-1) : held
    if (typeof last !== 'string') return undefined
    return this.#envelopeOf(this.resources.get(last)) ?? last
  }

  readonly history = {
    sign: async (lineage: { explorerSegments: () => readonly string[] }): Promise<string> => `at:${pathOf(lineage.explorerSegments())}`,
    currentLayerAt: async (location: string): Promise<Record<string, unknown> | null> => this.layers.get(location.slice(3)) ?? null,
  }

  readonly store = {
    putResource: async (blob: Blob): Promise<string> => {
      const bytes = (blob as unknown as BytesBlob).bytes
      const sig = await sha(bytes)
      if (this.refuse.has(sig)) return ''
      this.resources.set(sig, bytes)
      return sig
    },
    getResourceLocal: async (sig: string): Promise<Blob | null> => {
      const bytes = this.resources.get(sig)
      return bytes ? new BytesBlob([bytes]) as unknown as Blob : null
    },
    /** Follows one envelope, as the store's resolved read does. */
    getResourceResolvedLocal: async (sig: string): Promise<Blob | null> =>
      this.store.getResourceLocal(this.#envelopeOf(this.resources.get(sig)) ?? sig),
    getResource: async (sig: string): Promise<Blob | null> => this.store.getResourceResolvedLocal(sig),
  }

  readonly committer = {
    importTree: async (updates: { segments: readonly string[]; layer: { name?: string; [slot: string]: unknown } }[]): Promise<void> => {
      for (const update of updates) {
        if (this.breakRow && update.layer[JOURNAL_ENTRY_SLOT]) throw new Error('the committer threw')
        this.commits.push({ segments: [...update.segments], layer: { ...update.layer } })
        const written: Record<string, unknown> = { ...update.layer }
        if (!this.plain) {
          for (const [slot, value] of Object.entries(written)) {
            if (slot === 'name' || slot === 'children' || !Array.isArray(value)) continue
            written[slot] = await Promise.all(value.map(async sig =>
              typeof sig === 'string' && !this.#envelopeOf(this.resources.get(sig)) ? this.envelope(sig, slot) : sig))
          }
        }
        const head = this.layers.get(pathOf(update.segments)) ?? {}
        // Combine: own wins, incoming fills what is absent.
        this.tile(update.segments, { ...written, ...head })
        const parent = update.segments.slice(0, -1)
        const listed = (this.layers.get(pathOf(parent))?.['children'] as string[] | undefined) ?? []
        if (!listed.includes(String(update.layer.name))) this.tile(parent, { children: [...listed, String(update.layer.name)] })
      }
    },
  }

  readonly held = async (sig: string): Promise<boolean> => this.resources.has(sig)

  readonly takenAt = async (route: readonly string[]): Promise<boolean> => {
    const listed = (this.layers.get(pathOf(route.slice(0, -1)))?.['children'] as string[] | undefined) ?? []
    return listed.includes(route.at(-1) ?? '') || this.layers.has(pathOf(route))
  }
}

const NOW = new Date(2026, 11, 9, 21, 30, 0).getTime()
let ticks = 0
const JOURNAL = ['cigar-journal']
const PADRON = { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' }

/** The making's own deps, with nothing reaching for the live hive's decorations or bus. */
const making = (hive: Hive, more: Partial<EntryCreateDeps> = {}): JournalKeepDeps['create'] => ({
  takenAt: hive.takenAt,
  traits: () => ['cigar', 'scroll', 'flavour'],
  mark: async () => undefined,
  title: async () => 'set',
  locale: () => 'en',
  readonly: () => false,
  announce: () => undefined,
  ...more,
})

function depsFor(hive: Hive, more: Partial<JournalKeepDeps> = {}, create: Partial<EntryCreateDeps> = {}): JournalKeepDeps {
  return {
    hive,
    held: hive.held,
    standing: () => JOURNAL,
    // Every bringing is a fresh press: the clock moves on.
    now: () => NOW + (ticks += 1),
    create: making(hive, create),
    ...more,
  }
}

/** A phone's post as the pool's reader draws it (pools/open-entries.ts EntryRow). */
async function postRow(doc: Partial<JournalPostDocument> & { salt: string }, title = 'Lounge night', signer = '1'.repeat(64)) {
  const post = await makeJournalPost({ when: Math.floor(NOW / 1000), ...doc })
  if (!post.ok) throw new Error(`post: ${post.refusal.code}`)
  const row: EntryRow = {
    signer, label: 'Ana', title, page: '2'.repeat(64), at: Math.floor(NOW / 1000), content: post.content,
    member: '3'.repeat(64), bytes: encoder.encode('a member'),
  }
  const maker = await journalRowOfPost({ title, content: post.content })
  if (!maker.ok) throw new Error('row')
  return { post, row, maker }
}

const SOURCE = { pool: 'a'.repeat(64), page: 'https://journal.example.com', template: 'b'.repeat(64), title: 'Tonight' }

beforeEach(() => {
  vi.stubGlobal('Blob', BytesBlob)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

// ── bringing ────────────────────────────────────────────────────────────────

describe('a phone post comes home as an entry tile, keeping its maker\'s signature', () => {
  it('kept under the signature the maker\'s bytes hash to, named from it, with the maker\'s row beside it', async () => {
    const hive = new Hive().tile(JOURNAL)
    const { post, row, maker } = await postRow({ cigar: PADRON, words: { text: 'Cedar, then cocoa.' }, salt: 'a'.repeat(32) })
    const done = await bringJournalPosts([row], SOURCE, depsFor(hive))
    expect(done).toMatchObject({ brought: 1, home: 0, strangers: 0 })
    expect(done.reason).toBeUndefined()
    const [kept] = done.kept
    expect(kept).toMatchObject({ entry: post.sig, row: maker.sig, rowed: true })
    expect(kept!.segments.slice(0, -1)).toEqual(JOURNAL)
    expect(kept!.segments.at(-1)!.endsWith(entrySuffix(post.sig))).toBe(true)
    expect(kept!.home).toBe(true)
    const layer = hive.layers.get(pathOf(kept!.segments))!
    // The history wrapped both references; each still reaches the maker's own bytes.
    expect(layer[JOURNAL_SLOT]).not.toEqual([post.sig])
    expect(hive.reaches(layer[JOURNAL_SLOT])).toBe(post.sig)
    expect(hive.reaches(layer[JOURNAL_ENTRY_SLOT])).toBe(maker.sig)
    expect(await entriesNotHome([row], hive.held)).toBe(0)
    // The maker's bytes, exactly: the entry, what it names, the row, and the post itself.
    expect([...hive.resources.get(post.sig)!]).toEqual([...post.bytes])
    for (const atom of post.closure) expect([...hive.resources.get(atom.sig)!]).toEqual([...atom.bytes])
    expect((await parseJournalRow(hive.resources.get(maker.sig)!, maker.sig)).ok).toBe(true)
    expect(hive.resources.has(await sha(encoder.encode(post.content)))).toBe(true)
  })

  it('so the tile, lit and published, offers the maker\'s own row', async () => {
    const hive = new Hive().tile(JOURNAL)
    const { row, maker } = await postRow({ words: { text: 'Even burn.' }, salt: 'b'.repeat(32) })
    const done = await bringJournalPosts([row], SOURCE, depsFor(hive))
    const contribution = journalEntryContribution({ history: hive.history, store: hive.store, title: async () => 'Padrón, 9 Dec 2026' })
    expect(await contribution.membersOf([done.kept[0]!.segments])).toEqual([maker.sig])
  })

  it('where the history keeps slot values as given, the making\'s own answer is the tile, and the row is beside it', async () => {
    const hive = new Hive(true).tile(JOURNAL)
    const { post, row, maker } = await postRow({ cigar: PADRON, salt: '3'.repeat(32) })
    const done = await bringJournalPosts([row], SOURCE, depsFor(hive))
    expect(done).toMatchObject({ brought: 1, kept: [{ entry: post.sig, row: maker.sig, rowed: true, home: true }] })
    const layer = hive.layers.get(pathOf(done.kept[0]!.segments))!
    expect(layer[JOURNAL_SLOT]).toEqual([post.sig])
    expect(layer[JOURNAL_ENTRY_SLOT]).toEqual([maker.sig])
  })

  it('every entry is handed to the making with its maker\'s row, so a making that keeps it in the tile\'s own commit needs no second one', async () => {
    const hive = new Hive().tile(JOURNAL)
    const { post, row, maker } = await postRow({ salt: '4'.repeat(32) })
    // The one-commit making asked of W1-28: the row is kept, and named, in the same importTree as the entry.
    const oneCommit: JournalKeepDeps['keep'] = async request => Promise.all(request.entries.map(async entry => {
      const handed = entry as typeof entry & { row?: { sig: string; bytes: Uint8Array } }
      expect(handed.row?.sig).toBe(maker.sig)
      const named = entryName({ cigar: null, when: post.journal.when, sig: entry.sig })
      if (!named.ok || !handed.row) throw new Error('name')
      for (const atom of [...entry.closure ?? [], { sig: entry.sig, bytes: entry.bytes }, handed.row]) await hive.store.putResource(new Blob([atom.bytes as Uint8Array<ArrayBuffer>]))
      const segments = [...request.journal, named.name]
      await hive.committer.importTree([{ segments, layer: { name: named.name, [JOURNAL_SLOT]: [entry.sig], [JOURNAL_ENTRY_SLOT]: [handed.row.sig] } }])
      return { ok: true as const, segments, name: named.name, sig: entry.sig, journal: post.journal, marked: true, titled: true }
    }))
    const done = await bringJournalPosts([row], SOURCE, depsFor(hive, { keep: oneCommit }))
    expect(done).toMatchObject({ brought: 1, kept: [{ rowed: true, home: true }] })
    expect(hive.commits).toHaveLength(1)
    expect(await entriesNotHome([row], hive.held)).toBe(0)
  })

  it('in the journal the leader stands in: beside the entry, when they stand in one', async () => {
    const hive = new Hive().tile(JOURNAL)
    const first = await postRow({ salt: 'c'.repeat(32) })
    const [kept] = (await bringJournalPosts([first.row], SOURCE, depsFor(hive))).kept
    const second = await postRow({ salt: 'd'.repeat(32) }, 'Second smoke')
    const done = await bringJournalPosts([second.row], SOURCE, depsFor(hive, { standing: () => [...kept!.segments, 'flavour'] }))
    expect(done.kept[0]!.segments.slice(0, -1)).toEqual(JOURNAL)
  })
})

describe('a post is brought once', () => {
  it('a second press brings nothing more, and the leader\'s count of what is not home is nothing', async () => {
    const hive = new Hive().tile(JOURNAL)
    const { row } = await postRow({ salt: 'e'.repeat(32) })
    expect(await entriesNotHome([row], hive.held)).toBe(1)
    expect((await bringJournalPosts([row], SOURCE, depsFor(hive))).brought).toBe(1)
    const commits = hive.commits.length
    const again = await bringJournalPosts([row], SOURCE, depsFor(hive))
    expect(again).toMatchObject({ brought: 0, home: 1, kept: [] })
    expect(again.reason).toBeUndefined()
    expect(hive.commits).toHaveLength(commits)
    expect(await entriesNotHome([row], hive.held)).toBe(0)
  })

  it('the same entry posted twice in one pool is one tile', async () => {
    const hive = new Hive().tile(JOURNAL)
    const { row } = await postRow({ salt: 'f'.repeat(32) })
    const echoed: EntryRow = { ...row, signer: '4'.repeat(64), page: '5'.repeat(64) }
    const done = await bringJournalPosts([row, echoed], SOURCE, depsFor(hive))
    expect(done).toMatchObject({ brought: 1, home: 1 })
    expect(hive.commits.filter(commit => commit.layer[JOURNAL_SLOT])).toHaveLength(1)
  })

  it('a tile of that name holding another entry is refused, never renamed, and says so', async () => {
    const hive = new Hive().tile(JOURNAL)
    const { row, post } = await postRow({ salt: '0'.repeat(32) })
    const named = entryName({ cigar: null, when: post.journal.when, sig: post.sig })
    if (!named.ok) throw new Error('name')
    const other = [...JOURNAL, named.name]
    hive.tile(JOURNAL, { children: [named.name] }).tile(other, { [JOURNAL_SLOT]: [await hive.envelope('7'.repeat(64), JOURNAL_SLOT)] })
    const before = { ...hive.layers.get(pathOf(other)) }
    const done = await bringJournalPosts([row], SOURCE, depsFor(hive))
    expect(done).toMatchObject({ brought: 0, reason: keepRefusalWords('taken'), kept: [] })
    expect(hive.layers.get(pathOf(other))).toEqual(before)
    expect([...hive.layers.keys()].filter(key => key.startsWith('cigar-journal/'))).toEqual([pathOf(other)])
    expect(await entriesNotHome([row], hive.held)).toBe(1)
  })

  it('its own tile, left by a bringing whose post bytes are gone, is finished, not refused: no second tile', async () => {
    const hive = new Hive().tile(JOURNAL)
    const { row, post } = await postRow({ words: { text: 'Leather, then cream.' }, salt: '5'.repeat(32) })
    expect(await sha(encoder.encode(post.content))).not.toBe(post.sig)
    const first = await bringJournalPosts([row], SOURCE, depsFor(hive))
    const tiles = hive.commits.filter(commit => commit.layer[JOURNAL_SLOT]).length
    // The post's own bytes are gone (a hive restored from before the bringing): the tile is still there.
    hive.resources.delete(await sha(encoder.encode(post.content)))
    expect(await entriesNotHome([row], hive.held)).toBe(1)
    const again = await bringJournalPosts([row], SOURCE, depsFor(hive))
    expect(again).toMatchObject({ brought: 1, kept: [{ segments: first.kept[0]!.segments, rowed: true, home: true }] })
    expect(again.reason).toBeUndefined()
    expect(hive.commits.filter(commit => commit.layer[JOURNAL_SLOT])).toHaveLength(tiles)
    expect([...hive.layers.keys()].filter(key => key.startsWith('cigar-journal/'))).toEqual([pathOf(first.kept[0]!.segments)])
    expect(await entriesNotHome([row], hive.held)).toBe(0)
  })

  it('a maker\'s row the commit cannot take makes no tile at all and says so; the next press makes the tile with its row in one commit', async () => {
    const hive = new Hive().tile(JOURNAL)
    const { row, post, maker } = await postRow({ cigar: PADRON, salt: '1'.repeat(32) })
    hive.breakRow = true
    // The row rides in the entry's own commit (entry-create.ts `make`): a commit that cannot take the row takes nothing,
    // so no tile is ever left holding the entry without its row.
    const failing = await bringJournalPosts([row], SOURCE, depsFor(hive))
    expect(failing).toMatchObject({ brought: 0, reason: keepRefusalWords('commit'), kept: [] })
    expect(hive.commits).toEqual([])
    expect([...hive.layers.keys()].filter(key => key.startsWith('cigar-journal/'))).toEqual([])
    expect(await entriesNotHome([row], hive.held)).toBe(1)

    hive.breakRow = false
    const again = await bringJournalPosts([row], SOURCE, depsFor(hive))
    expect(again).toMatchObject({ brought: 1, kept: [{ entry: post.sig, row: maker.sig, rowed: true, home: true }] })
    expect(again.reason).toBeUndefined()
    // ONE commit names both the entry and the maker's row.
    expect(hive.commits).toHaveLength(1)
    expect(hive.commits[0]!.layer[JOURNAL_SLOT]).toEqual([post.sig])
    expect(hive.commits[0]!.layer[JOURNAL_ENTRY_SLOT]).toEqual([maker.sig])
    const tile = again.kept[0]!.segments
    expect(hive.reaches(hive.layers.get(pathOf(tile))![JOURNAL_SLOT])).toBe(post.sig)
    expect(hive.reaches(hive.layers.get(pathOf(tile))![JOURNAL_ENTRY_SLOT])).toBe(maker.sig)
    expect(await entriesNotHome([row], hive.held)).toBe(0)
  })

  it('a tile an older bringing left holding the entry without its row is finished: the row is added in a second commit', async () => {
    const hive = new Hive().tile(JOURNAL)
    const { row, post, maker } = await postRow({ words: { text: 'Cocoa, late in the second third.' }, salt: 'ab'.repeat(16) })
    // As a build before the one-commit making left it: the entry kept and named in its tile, no row beside it, and the
    // post's own bytes never kept, so the post is not home.
    const named = entryName({ cigar: null, when: post.journal.when, sig: post.sig })
    if (!named.ok) throw new Error('name')
    const tile = [...JOURNAL, named.name]
    for (const atom of post.closure) hive.resources.set(atom.sig, atom.bytes)
    hive.resources.set(post.sig, post.bytes)
    hive.tile(JOURNAL, { children: [named.name] }).tile(tile, { [JOURNAL_SLOT]: [await hive.envelope(post.sig, JOURNAL_SLOT)] })
    expect(await entriesNotHome([row], hive.held)).toBe(1)

    // The making answers `taken`; the tile is found to be this entry's own (journal-keep.ts `ownTile`), and
    // `rowBeside` commits the row beside the entry: the one commit is the row's alone.
    const done = await bringJournalPosts([row], SOURCE, depsFor(hive))
    expect(done).toMatchObject({ brought: 1, kept: [{ segments: tile, entry: post.sig, row: maker.sig, rowed: true, home: true }] })
    expect(done.reason).toBeUndefined()
    expect(hive.commits).toHaveLength(1)
    expect(hive.commits[0]!.layer[JOURNAL_SLOT]).toBeUndefined()
    expect(hive.commits[0]!.layer[JOURNAL_ENTRY_SLOT]).toEqual([maker.sig])
    expect(hive.reaches(hive.layers.get(pathOf(tile))![JOURNAL_SLOT])).toBe(post.sig)
    expect(hive.reaches(hive.layers.get(pathOf(tile))![JOURNAL_ENTRY_SLOT])).toBe(maker.sig)
    expect([...hive.layers.keys()].filter(key => key.startsWith('cigar-journal/'))).toEqual([pathOf(tile)])
    expect(await entriesNotHome([row], hive.held)).toBe(0)
  })

  it('a post whose own bytes the store would not keep is not home and says so; the next press finishes it', async () => {
    const hive = new Hive().tile(JOURNAL)
    const { row, post } = await postRow({ cigar: PADRON, words: { text: 'A slow, even draw.' }, salt: '2'.repeat(32) })
    const content = await sha(encoder.encode(post.content))
    // The post's own text is not the held entry: losing one is not losing the other.
    expect(content).not.toBe(post.sig)
    hive.refuse.add(content)
    const failing = await bringJournalPosts([row], SOURCE, depsFor(hive))
    expect(failing).toMatchObject({ brought: 0, reason: keepWord('journal.keep.unfinished'), kept: [{ rowed: true, home: false }] })
    expect(await entriesNotHome([row], hive.held)).toBe(1)
    hive.refuse.delete(content)
    const commits = hive.commits.length
    expect(await bringJournalPosts([row], SOURCE, depsFor(hive))).toMatchObject({ brought: 1, kept: [{ home: true }] })
    // The row was there already: finishing wrote nothing more to the tile.
    expect(hive.commits).toHaveLength(commits)
    expect(await entriesNotHome([row], hive.held)).toBe(0)
  })

  it('a bringing that made no tile is tried again by the next press', async () => {
    const hive = new Hive().tile(JOURNAL)
    const { row } = await postRow({ salt: '9'.repeat(32) })
    const failing = await bringJournalPosts([row], SOURCE, depsFor(hive, {}, { readonly: () => true }))
    expect(failing).toMatchObject({ brought: 0, reason: keepRefusalWords('visitor') })
    expect(await entriesNotHome([row], hive.held)).toBe(1)
    expect((await bringJournalPosts([row], SOURCE, depsFor(hive))).brought).toBe(1)
  })
})

describe('what is not brought', () => {
  it('a member that is not a journal post stays in the pool, and is said', async () => {
    const hive = new Hive().tile(JOURNAL)
    const { row } = await postRow({ salt: '8'.repeat(32) })
    const recipe: EntryRow = { ...row, content: '{"recipe":1,"values":{}}', page: '6'.repeat(64) }
    const done = await bringJournalPosts([row, recipe], SOURCE, depsFor(hive))
    expect(done).toMatchObject({ brought: 1, strangers: 1 })
    expect(done.reason).toBe('Some posts are not journal entries, so they were left in the pool.')
  })

  it('nothing at the hive root: there is no journal there', async () => {
    const hive = new Hive()
    const { row } = await postRow({ salt: '7'.repeat(32) })
    const done = await bringJournalPosts([row], SOURCE, depsFor(hive, { standing: () => [] }))
    expect(done).toMatchObject({ brought: 0, reason: 'Step into your journal first: posts are kept in the journal you are standing in.' })
    expect(hive.commits).toEqual([])
  })

  it('nothing on a hive that is not ready, and nothing at all for an empty pool', async () => {
    const { row } = await postRow({ salt: '6'.repeat(32) })
    expect(await bringJournalPosts([row], SOURCE, { held: async () => false, hive: null })).toMatchObject({ brought: 0, reason: keepRefusalWords('hive') })
    expect(await bringJournalPosts([], SOURCE, { hive: null })).toEqual({ brought: 0, kept: [], home: 0, strangers: 0 })
  })
})

// ── words ───────────────────────────────────────────────────────────────────

describe('the keep\'s words', () => {
  const fragment = JSON.parse(readFileSync(join(HERE, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>
  const locales = readdirSync(join(HERE, '../../../../../hypercomb-shared/i18n'))
    .filter(name => /^[a-z]{2}\.json$/.test(name)).map(name => name.slice(0, 2)).sort()
  const holes = (text: string): string[] => [...text.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(match => match[1]!).sort()

  it('give every refusal the making can answer a sentence', () => {
    for (const code of ENTRY_CREATE_REFUSALS) {
      expect(fragment['en']![`journal.keep.refusal.${code}`], code).toBeTruthy()
      expect(keepRefusalWords(code)).toBe(fragment['en']![`journal.keep.refusal.${code}`])
    }
  })

  it('are in every locale the shell ships, each with exactly the English keys and holes, never English copied', () => {
    expect(locales).toHaveLength(14)
    expect(Object.keys(fragment).sort()).toEqual(locales)
    const english = fragment['en']!
    for (const locale of locales) {
      const words = fragment[locale]!
      expect(Object.keys(words).sort(), locale).toEqual(Object.keys(english).sort())
      for (const [key, text] of Object.entries(words)) {
        expect(key.startsWith('journal.keep.'), key).toBe(true)
        expect(text.trim().length, `${locale} ${key}`).toBeGreaterThan(0)
        expect(holes(text), `${locale} ${key}`).toEqual(holes(english[key]!))
        if (locale !== 'en') expect(text, `${locale} ${key}`).not.toBe(english[key])
      }
    }
  })
})
