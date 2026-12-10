// revolucionstyle.com/journal/entry/entry-create.spec.ts
//
// THE PRESS THAT STARTS A NEW SMOKE (W1-28). A tile is made only by the
// participant's own press: never without one, never by a press replayed after
// it went stale, never twice for one press, and never by loading the code or
// by the queen's ask with nothing wired to it. The tile is born holding its
// first document in the `journal` slot, under a name from that document's
// signature, in the journal the participant stands in; it wears the journal's
// mark and a human title; the scene is opened on it. Two writers in the same
// minute get different tiles. Nothing is written over a tile already there,
// over bytes the store did not keep, or reported made when the commit did not
// land. In the live hive's shape, where the history wraps every slot
// reference in a meta envelope, a tile that landed is read back by the bytes
// its slot reaches and answered made; a brought entry's maker's row lands in
// the tile's own commit.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus, SignatureService, healLegacyLayer, isMetaEnvelope, metaPayloadOf, type MetaEnvelope } from '@hypercomb/core'
import { makeCigarRecord } from '../../cigar/cigar-record.js'
import { sceneEntry } from '../../decor/scene/seams/entry.js'
import {
  ENTRY_CREATE_REFUSALS,
  ENTRY_PRESS_FRESH_MS,
  createEntry,
  entryHome,
  keepBrought,
  entryTitle,
  readPress,
  type EntryCreateDeps,
  type EntryPress,
} from './entry-create.js'
import { entrySuffix } from './entry-name.js'
import { JOURNAL_SLOT, makeJournalPost, parseJournalDocument } from './journal-document.js'
import { JOURNAL_ENTRY_SLOT, journalRowOfPost } from './journal-row.js'

// ── the world ───────────────────────────────────────────────────────────────

const encoder = new TextEncoder()
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

/** A Blob that keeps its bytes, whatever it is made of; jsdom's reads neither way everywhere. */
class BytesBlob {
  readonly bytes: Uint8Array
  readonly type: string
  constructor(parts: readonly unknown[] = [], options: { type?: string } = {}) {
    const chunks = parts.map(part => typeof part === 'string' ? encoder.encode(part)
      : Object.prototype.toString.call(part) === '[object ArrayBuffer]' ? new Uint8Array(part as ArrayBuffer)
        : ArrayBuffer.isView(part) ? new Uint8Array(part.buffer, part.byteOffset, part.byteLength)
          : encoder.encode(String(part)))
    const size = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0)
    this.bytes = new Uint8Array(size)
    let at = 0
    for (const chunk of chunks) { this.bytes.set(chunk, at); at += chunk.byteLength }
    this.type = options.type ?? ''
  }
  get size(): number { return this.bytes.byteLength }
  async arrayBuffer(): Promise<ArrayBuffer> { return this.bytes.slice().buffer }
}

const pathOf = (segments: readonly string[]): string => segments.join('/')

/**
 * One writer's hive: history, store and committer over one table of layers by
 * path. `wrapping` is the LIVE hive's shape: the commit wraps every slot
 * reference in a meta envelope with core's own healer, as
 * HistoryService.commitLayer does, so a slot names the envelope's signature,
 * and the store's resolved read follows an envelope to the resource it names.
 */
class Hive {
  readonly layers = new Map<string, Record<string, unknown>>()
  readonly resources = new Map<string, Uint8Array>()
  readonly puts: string[] = []
  readonly commits: { segments: string[]; layer: Record<string, unknown> }[] = []
  readonly reads: string[] = []
  /** The next put answers this signature instead of its own. */
  lie: string | undefined
  /** The next commit throws. */
  failing: Error | undefined
  /** Commits resolve without writing, as the real committer does while a preview shows. */
  skipping = false
  /** The resolved read reaches nothing: the bytes are not held on this device. */
  unheld = false

  constructor(readonly wrapping = false) {}

  #envelope(sig: string): MetaEnvelope | null {
    const bytes = this.resources.get(sig)
    if (!bytes) return null
    try { const parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown; return isMetaEnvelope(parsed) ? parsed : null } catch { return null }
  }

  /** The signature a slot reaches last: through its envelope when it names one. */
  reaches(held: unknown): string | undefined {
    const last = Array.isArray(held) ? held.at(-1) : held
    if (typeof last !== 'string') return undefined
    const envelope = this.#envelope(last)
    return envelope ? metaPayloadOf(envelope)?.sig : last
  }

  /** A layer as the history writes it: every slot reference wrapped, when the hive wraps. */
  async #written(layer: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!this.wrapping) return layer
    const healed = await healLegacyLayer({ ...layer }, {
      sign: sha,
      readMeta: async sig => this.#envelope(sig),
      materialize: async record => { if (record.kind === 'meta') this.resources.set(record.sig, record.bytes) },
    })
    return healed.layer
  }

  tile(segments: readonly string[], slots: Record<string, unknown> = {}): this {
    const path = pathOf(segments)
    this.layers.set(path, { name: segments.at(-1) ?? '', ...this.layers.get(path), ...slots })
    return this
  }

  readonly history = {
    sign: async (lineage: { explorerSegments: () => readonly string[] }): Promise<string> => `at:${pathOf(lineage.explorerSegments())}`,
    currentLayerAt: async (location: string): Promise<Record<string, unknown> | null> => {
      this.reads.push(location)
      return this.layers.get(location.slice(3)) ?? null
    },
  }

  readonly store = {
    putResource: async (blob: Blob): Promise<string> => {
      const bytes = (blob as unknown as BytesBlob).bytes
      const sig = await sha(bytes)
      this.resources.set(sig, bytes)
      this.puts.push(sig)
      const lie = this.lie
      this.lie = undefined
      return lie ?? sig
    },
    /** The runtime Store's resolved read, local only: an envelope is followed to the resource it names. */
    getResourceResolvedLocal: async (sig: string): Promise<Blob | null> => {
      if (this.unheld) return null
      const envelope = this.#envelope(sig)
      const target = envelope ? metaPayloadOf(envelope)?.sig ?? sig : sig
      const bytes = this.resources.get(target)
      return bytes ? new BytesBlob([bytes]) as unknown as Blob : null
    },
  }

  readonly committer = {
    importTree: async (updates: { segments: readonly string[]; layer: { name?: string; [slot: string]: unknown } }[]): Promise<void> => {
      const failing = this.failing
      this.failing = undefined
      if (failing) throw failing
      for (const update of updates) this.commits.push({ segments: [...update.segments], layer: { ...update.layer } })
      if (this.skipping) return
      for (const update of updates) {
        this.tile(update.segments, await this.#written(update.layer))
        const parent = update.segments.slice(0, -1)
        const listed = (this.layers.get(pathOf(parent))?.['children'] as string[] | undefined) ?? []
        this.tile(parent, { children: [...listed, String(update.layer.name)] })
      }
    },
  }

  /** A name answers on a page when the page lists it or a layer is kept there. */
  readonly takenAt = async (route: readonly string[]): Promise<boolean> => {
    const listed = (this.layers.get(pathOf(route.slice(0, -1)))?.['children'] as string[] | undefined) ?? []
    return listed.includes(route.at(-1) ?? '') || this.layers.has(pathOf(route))
  }
}

/** What the hive's decorations were asked for. */
interface Dressing { marks: string[][]; titles: { route: string[]; text: string; locale: string }[] }

const NOW = new Date(2026, 11, 9, 21, 30, 0).getTime()
let ticks = 0
/** A fresh press, never pressed before: a millisecond after the last. */
const press = (): EntryPress => ({ at: NOW + ++ticks })

function depsFor(hive: Hive, more: Partial<EntryCreateDeps> = {}): EntryCreateDeps & { dressing: Dressing; announced: string[][] } {
  const dressing: Dressing = { marks: [], titles: [] }
  const announced: string[][] = []
  return {
    hive,
    takenAt: hive.takenAt,
    traits: () => ['cigar', 'scroll', 'flavour'],
    mark: async route => { dressing.marks.push([...route]) },
    title: async (route, text, locale) => { dressing.titles.push({ route: [...route], text, locale }); return 'set' },
    locale: () => 'en',
    now: () => NOW + ticks,
    readonly: () => false,
    announce: (journal, name) => { announced.push([...journal, name]) },
    dressing,
    announced,
    ...more,
  }
}

const JOURNAL = ['cigar-journal']
const PADRON = { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' }

beforeEach(() => {
  vi.stubGlobal('Blob', BytesBlob)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

// ── the press ───────────────────────────────────────────────────────────────

describe('a tile is made only by the participant\'s own press', () => {
  it('makes nothing without a press', async () => {
    const hive = new Hive().tile(JOURNAL)
    const deps = depsFor(hive)
    for (const missing of [undefined, null, {}, { at: 'now' }, { at: Number.NaN }]) {
      const made = await createEntry({ press: missing as unknown as EntryPress, journal: JOURNAL }, deps)
      expect(made).toEqual({ ok: false, refusal: 'press' })
    }
    expect(hive.commits).toEqual([])
    expect(hive.puts).toEqual([])
  })

  it('makes nothing for a press the bus replays after it went stale', async () => {
    const hive = new Hive().tile(JOURNAL)
    const deps = depsFor(hive)
    const stale = { at: NOW + ticks - ENTRY_PRESS_FRESH_MS - 1 }
    expect(readPress(stale, NOW + ticks)).toBe('stale')
    expect(await createEntry({ press: stale, journal: JOURNAL }, deps)).toEqual({ ok: false, refusal: 'press' })
    expect(hive.commits).toEqual([])
  })

  it('makes one tile for one press, however many times it is heard', async () => {
    const hive = new Hive().tile(JOURNAL)
    const deps = depsFor(hive)
    const once = press()
    const [first, second] = await Promise.all([
      createEntry({ press: once, journal: JOURNAL }, deps),
      createEntry({ press: once, journal: JOURNAL }, deps),
    ])
    expect(first.ok).toBe(true)
    expect(second).toEqual({ ok: false, refusal: 'press' })
    expect(await createEntry({ press: once, journal: JOURNAL }, deps)).toEqual({ ok: false, refusal: 'press' })
    expect(readPress(once, NOW + ticks)).toBe('spent')
    expect(hive.commits).toHaveLength(1)
  })

  it('makes nothing when the code loads, the scene binds, or the queen asks with nothing wired', async () => {
    // The live hive is there to be used, so anything that did answer would write.
    const hive = new Hive().tile(JOURNAL)
    const commit = vi.spyOn(hive.committer, 'importTree')
    const put = vi.spyOn(hive.store, 'putResource')
    const services: Record<string, unknown> = {
      '@diamondcoreprocessor.com/HistoryService': hive.history,
      '@hypercomb.social/Store': hive.store,
      '@diamondcoreprocessor.com/LayerCommitter': hive.committer,
    }
    vi.stubGlobal('ioc', { get: (key: string) => services[key] })
    await import('../../decor/scene/seams/entry.js')
    const stop = sceneEntry.watch(() => undefined)
    sceneEntry.at()
    EffectBus.emit('journal:new', { word: 'new', segments: JOURNAL, rest: '', at: Date.now() })
    await new Promise(resolve => setTimeout(resolve, 20))
    stop()
    expect(commit).not.toHaveBeenCalled()
    expect(put).not.toHaveBeenCalled()
  })

  it('reads nothing for a press the scene will not answer', async () => {
    const hive = new Hive().tile(JOURNAL)
    const made = await sceneEntry.begin({ at: NOW - 60_000, segments: JOURNAL }, depsFor(hive))
    expect(made).toEqual({ ok: false, refusal: 'press' })
    expect(hive.reads).toEqual([])
    expect(hive.commits).toEqual([])
  })

  it('makes nothing in a visitor hive, which only reads', async () => {
    const hive = new Hive().tile(JOURNAL)
    const made = await createEntry({ press: press(), journal: JOURNAL }, depsFor(hive, { readonly: () => true }))
    expect(made).toEqual({ ok: false, refusal: 'visitor' })
    expect(hive.commits).toEqual([])
  })

  it('makes nothing on a published door, which stamps itself a visitor, with nothing else saying so', async () => {
    const hive = new Hive().tile(JOURNAL)
    const root = document.documentElement
    root.dataset['hypercombMode'] = 'visitor'
    try {
      const made = await createEntry({ press: press(), journal: JOURNAL }, depsFor(hive, { readonly: undefined }))
      expect(made).toEqual({ ok: false, refusal: 'visitor' })
      const post = await makeJournalPost({ when: Math.floor(NOW / 1000), salt: 'f'.repeat(32) })
      if (!post.ok) throw new Error('post')
      const brought = await keepBrought({ press: press(), journal: JOURNAL, entries: [{ sig: post.sig, bytes: post.bytes }] },
        depsFor(hive, { readonly: undefined }))
      expect(brought).toEqual([{ ok: false, refusal: 'visitor' }])
    } finally {
      delete root.dataset['hypercombMode']
    }
    expect(hive.puts).toEqual([])
    expect(hive.commits).toEqual([])
    // The same door, once it is a hive again, makes on a press.
    expect((await createEntry({ press: press(), journal: JOURNAL }, depsFor(hive, { readonly: undefined }))).ok).toBe(true)
  })
})

// ── the making ──────────────────────────────────────────────────────────────

describe('a new entry', () => {
  it('is a tile holding its first document, named from that document\'s signature', async () => {
    const hive = new Hive().tile(JOURNAL)
    const deps = depsFor(hive)
    const pressed = press()
    const made = await createEntry({ press: pressed, journal: JOURNAL, cigar: PADRON }, deps)
    expect(made.ok).toBe(true)
    if (!made.ok) return
    expect(made.segments).toEqual([...JOURNAL, made.name])
    expect(made.name).toBe(`padrón-1964-anniversary-torpedo-2026-12-09-${entrySuffix(made.sig)}`)

    // One commit: the tile, named, its slot naming the document.
    expect(hive.commits).toEqual([{ segments: [...JOURNAL, made.name], layer: { name: made.name, [JOURNAL_SLOT]: [made.sig] } }])
    // The cigar's record first, then the document that names it.
    const cigar = await makeCigarRecord(PADRON)
    expect(cigar.ok).toBe(true)
    if (!cigar.ok) return
    expect(hive.puts).toEqual([cigar.sig, made.sig])
    const read = await parseJournalDocument(hive.resources.get(made.sig)!, made.sig)
    expect(read.ok).toBe(true)
    if (!read.ok) return
    expect(read.journal.when).toBe(Math.floor(pressed.at / 1000))
    expect(read.journal.cigar).toBe(cigar.sig)
    expect(read.journal.salt).toMatch(/^[0-9a-f]{32}$/)
  })

  it('wears the journal\'s mark and a human title in the writer\'s language, and is announced', async () => {
    const hive = new Hive().tile(JOURNAL)
    const deps = depsFor(hive, { locale: () => 'de' })
    const made = await createEntry({ press: press(), journal: JOURNAL, cigar: PADRON }, deps)
    expect(made.ok && made.marked && made.titled).toBe(true)
    if (!made.ok) return
    expect(deps.dressing.marks).toEqual([made.segments])
    const when = made.journal.when
    expect(deps.dressing.titles).toEqual([{
      route: made.segments,
      text: entryTitle('Padrón 1964 Anniversary Torpedo', when, 'de'),
      locale: 'de',
    }])
    expect(deps.dressing.titles[0]!.text).toContain('Padrón 1964 Anniversary Torpedo')
    expect(deps.announced).toEqual([made.segments])
  })

  it('is titled by its day alone while no cigar is chosen, and by the time too when a sibling has that title', async () => {
    const hive = new Hive().tile(JOURNAL)
    const answers = ['duplicate', 'set']
    const deps = depsFor(hive)
    const titles: string[] = []
    const made = await createEntry({ press: press(), journal: JOURNAL }, {
      ...deps,
      title: async (_route, text) => { titles.push(text); return answers.shift() },
    })
    expect(made.ok && made.titled).toBe(true)
    if (!made.ok) return
    expect(made.name).toBe(`2026-12-09-${entrySuffix(made.sig)}`)
    expect(titles).toEqual([entryTitle('', made.journal.when, 'en'), entryTitle('', made.journal.when, 'en', true)])
    expect(titles[0]).not.toBe(titles[1])
  })

  it('stands without its mark or its title when either write fails, and says so', async () => {
    const hive = new Hive().tile(JOURNAL)
    const made = await createEntry({ press: press(), journal: JOURNAL }, depsFor(hive, {
      mark: async () => { throw new Error('mark') },
      title: async () => { throw new Error('title') },
    }))
    expect(made.ok).toBe(true)
    if (made.ok) expect([made.marked, made.titled]).toEqual([false, false])
    expect(hive.commits).toHaveLength(1)
  })

  it('draws a new first document when its name answers on the page already, and never writes over that tile', async () => {
    const hive = new Hive().tile(JOURNAL)
    const tries: string[][] = []
    const made = await createEntry({ press: press(), journal: JOURNAL }, depsFor(hive, {
      takenAt: async route => { tries.push([...route]); return tries.length === 1 },
    }))
    expect(made.ok).toBe(true)
    if (!made.ok) return
    expect(tries).toHaveLength(2)
    expect(tries[0]).not.toEqual(tries[1])
    expect(made.segments).toEqual(tries[1])
    expect(hive.commits.map(commit => commit.segments)).toEqual([tries[1]])
  })

  it('makes nothing when the page cannot be read to see which names are free', async () => {
    const hive = new Hive().tile(JOURNAL)
    const made = await createEntry({ press: press(), journal: JOURNAL }, depsFor(hive, {
      takenAt: async () => { throw new Error('cold') },
    }))
    expect(made.ok).toBe(false)
    if (!made.ok) expect(made.refusal).toBe('unread')
    expect(hive.commits).toEqual([])
  })

  it('commits nothing when the store keeps the bytes under another signature', async () => {
    const hive = new Hive().tile(JOURNAL)
    hive.lie = 'f'.repeat(64)
    expect(await createEntry({ press: press(), journal: JOURNAL }, depsFor(hive))).toEqual({ ok: false, refusal: 'store' })
    expect(hive.commits).toEqual([])
  })

  it('is not reported made when the commit throws or does not land', async () => {
    const throwing = new Hive().tile(JOURNAL)
    throwing.failing = new Error('rewound')
    const thrown = await createEntry({ press: press(), journal: JOURNAL }, depsFor(throwing))
    expect(thrown.ok).toBe(false)
    if (!thrown.ok) expect(thrown.refusal).toBe('commit')

    const skipping = new Hive().tile(JOURNAL)
    skipping.skipping = true
    const deps = depsFor(skipping)
    expect(await createEntry({ press: press(), journal: JOURNAL }, deps)).toEqual({ ok: false, refusal: 'unlanded' })
    expect(deps.dressing.marks).toEqual([])
    expect(deps.announced).toEqual([])
  })

  it('is refused for a cigar the record does not admit, and for a journal that is not a place', async () => {
    const hive = new Hive().tile(JOURNAL)
    const cigar = await createEntry({ press: press(), journal: JOURNAL, cigar: { brand: '' } }, depsFor(hive))
    expect(cigar.ok).toBe(false)
    if (!cigar.ok) expect([cigar.refusal, cigar.cigar?.code]).toEqual(['cigar', 'notLine'])
    expect(await createEntry({ press: press(), journal: ['', 'x'] }, depsFor(hive))).toEqual({ ok: false, refusal: 'place' })
    expect(await createEntry({ press: press(), journal: JOURNAL }, depsFor(hive, { hive: null }))).toEqual({ ok: false, refusal: 'hive' })
    expect(hive.commits).toEqual([])
  })

  it('lists every code it refuses with', () => {
    expect([...ENTRY_CREATE_REFUSALS].sort()).toEqual(
      ['cigar', 'commit', 'entry', 'hive', 'name', 'place', 'press', 'store', 'taken', 'unlanded', 'unread', 'visitor'])
  })
})

describe('two writers in the same minute', () => {
  it('make different tiles for the same cigar, on their own hives and on one', async () => {
    const mine = new Hive().tile(JOURNAL)
    const theirs = new Hive().tile(JOURNAL)
    const minute = press()
    const [a, b] = await Promise.all([
      createEntry({ press: minute, journal: JOURNAL, cigar: PADRON }, depsFor(mine)),
      createEntry({ press: { at: minute.at + 1 }, journal: JOURNAL, cigar: PADRON }, depsFor(theirs)),
    ])
    ticks++
    expect(a.ok && b.ok).toBe(true)
    if (!a.ok || !b.ok) return
    expect(a.name).not.toBe(b.name)

    // Two presses on one hive in the same minute: two tiles side by side.
    const one = new Hive().tile(JOURNAL)
    const deps = depsFor(one)
    const first = await createEntry({ press: press(), journal: JOURNAL, cigar: PADRON }, deps)
    const second = await createEntry({ press: press(), journal: JOURNAL, cigar: PADRON }, deps)
    expect(first.ok && second.ok).toBe(true)
    if (!first.ok || !second.ok) return
    expect(first.name).not.toBe(second.name)
    expect(one.layers.get(pathOf(JOURNAL))?.['children']).toEqual([first.name, second.name])
  })
})

describe('an entry brought from elsewhere', () => {
  it('is kept under its maker\'s signature, its closure first, and named from that signature', async () => {
    const hive = new Hive().tile(JOURNAL)
    const when = Math.floor(NOW / 1000) - 3600
    const post = await makeJournalPost({ when, cigar: PADRON, words: { text: 'cedar, then cocoa' }, salt: 'a'.repeat(32) })
    expect(post.ok).toBe(true)
    if (!post.ok) return
    const [made] = await keepBrought({
      press: press(),
      journal: JOURNAL,
      entries: [{ sig: post.sig, bytes: post.bytes, closure: post.closure }],
    }, depsFor(hive))
    expect(made?.ok).toBe(true)
    if (!made) return
    if (!made.ok) return
    expect(made.sig).toBe(post.sig)
    expect(made.name).toBe(`padrón-1964-anniversary-torpedo-${new Date(when * 1000).getFullYear()}-12-09-${entrySuffix(post.sig)}`)
    expect(hive.puts).toEqual([...post.closure.map(atom => atom.sig), post.sig])
    expect(hive.commits[0]!.layer[JOURNAL_SLOT]).toEqual([post.sig])
  })

  it('is refused as taken, never drawn again, when its name answers already', async () => {
    const hive = new Hive().tile(JOURNAL)
    const post = await makeJournalPost({ when: Math.floor(NOW / 1000), salt: 'b'.repeat(32) })
    expect(post.ok).toBe(true)
    if (!post.ok) return
    const bring = async () => (await keepBrought({ press: press(), journal: JOURNAL, entries: [{ sig: post.sig, bytes: post.bytes }] }, depsFor(hive)))[0]
    expect((await bring())?.ok).toBe(true)
    expect(await bring()).toEqual({ ok: false, refusal: 'taken' })
    expect(hive.commits).toHaveLength(1)
  })

  it('is refused when its bytes are not the signature it came under', async () => {
    const hive = new Hive().tile(JOURNAL)
    const post = await makeJournalPost({ when: Math.floor(NOW / 1000), salt: 'c'.repeat(32) })
    if (!post.ok) throw new Error('post')
    const [made] = await keepBrought({ press: press(), journal: JOURNAL, entries: [{ sig: 'd'.repeat(64), bytes: post.bytes }] }, depsFor(hive))
    expect(made?.ok).toBe(false)
    if (made && !made.ok) expect([made.refusal, made.journal?.code]).toEqual(['entry', 'sigMismatch'])
    expect(hive.commits).toEqual([])
  })

  it('come in together on one press of the leader, and the same press heard again brings nothing more', async () => {
    const hive = new Hive().tile(JOURNAL)
    const when = Math.floor(NOW / 1000) - 600
    const rows = []
    for (const salt of ['1', '2', '3']) {
      const post = await makeJournalPost({ when, cigar: PADRON, words: { text: `row ${salt}` }, salt: salt.repeat(32) })
      if (!post.ok) throw new Error('post')
      rows.push({ sig: post.sig, bytes: post.bytes, closure: post.closure })
    }
    // The clock runs on past the press's freshness while the rows are kept: the press was read once, at the start.
    let clock = NOW + ticks
    const once = press()
    const deps = depsFor(hive, { now: () => (clock += ENTRY_PRESS_FRESH_MS) - ENTRY_PRESS_FRESH_MS })
    const first = await keepBrought({ press: once, journal: JOURNAL, entries: [rows[0]!, rows[1]!, rows[0]!] }, deps)
    expect(first.map(answer => answer.ok)).toEqual([true, true, false])
    expect(first[2]).toEqual({ ok: false, refusal: 'taken' })
    expect(first.flatMap(answer => answer.ok ? [answer.sig] : [])).toEqual([rows[0]!.sig, rows[1]!.sig])
    expect(hive.commits).toHaveLength(2)

    // The same press, heard again (the bus replaying it, or the leader's tap counted twice), brings nothing.
    expect(await keepBrought({ press: once, journal: JOURNAL, entries: [rows[2]!] }, depsFor(hive))).toEqual([{ ok: false, refusal: 'press' }])
    expect(readPress(once, NOW + ticks)).toBe('spent')
    expect(hive.commits).toHaveLength(2)
    // Nothing to bring spends nothing; no press brings nothing.
    const spare = press()
    expect(await keepBrought({ press: spare, journal: JOURNAL, entries: [] }, depsFor(hive))).toEqual([])
    expect(readPress(spare, NOW + ticks)).toBe('fresh')
    expect(await keepBrought({ press: undefined as unknown as EntryPress, journal: JOURNAL, entries: [rows[2]!] }, depsFor(hive)))
      .toEqual([{ ok: false, refusal: 'press' }])
    expect(hive.commits).toHaveLength(2)
  })
})

// ── the live hive's shape ───────────────────────────────────────────────────

/** A phone's post of a smoke, and the maker's row it is: what `bring` hands the making. */
async function posted(salt: string, title = 'Patio smoke') {
  const post = await makeJournalPost({ when: Math.floor(NOW / 1000) - 900, cigar: PADRON, words: { text: `cedar, then cocoa ${salt}` }, salt: salt.repeat(32) })
  if (!post.ok) throw new Error('post')
  const row = await journalRowOfPost({ title, content: post.content })
  if (!row.ok) throw new Error('row')
  return { post, row: { sig: row.sig, bytes: row.bytes } }
}

describe('in the live hive\'s shape, where the history wraps every slot reference in an envelope', () => {
  it('a new smoke is answered made, marked, titled and announced: the head is read by the bytes its slot reaches', async () => {
    const hive = new Hive(true).tile(JOURNAL)
    const deps = depsFor(hive)
    const made = await createEntry({ press: press(), journal: JOURNAL, cigar: PADRON }, deps)
    expect(made.ok).toBe(true)
    if (!made.ok) return
    expect([made.marked, made.titled]).toEqual([true, true])
    expect(deps.announced).toEqual([made.segments])
    // The slot names the history's envelope, never the document; the envelope reaches the document.
    const slot = hive.layers.get(pathOf(made.segments))?.[JOURNAL_SLOT] as string[]
    expect(slot.at(-1)).not.toBe(made.sig)
    expect(hive.reaches(slot)).toBe(made.sig)
    expect(hive.commits).toEqual([{ segments: made.segments, layer: { name: made.name, [JOURNAL_SLOT]: [made.sig] } }])
  })

  it('is still never answered made when the commit did not land, or its bytes cannot be read back here', async () => {
    const skipping = new Hive(true).tile(JOURNAL)
    skipping.skipping = true
    const deps = depsFor(skipping)
    expect(await createEntry({ press: press(), journal: JOURNAL }, deps)).toEqual({ ok: false, refusal: 'unlanded' })
    expect(deps.dressing.marks).toEqual([])
    expect(deps.announced).toEqual([])

    // Landed, but the envelope reaches nothing on this device: not known to name the entry, so not answered made.
    const unheld = new Hive(true).tile(JOURNAL)
    unheld.unheld = true
    expect(await createEntry({ press: press(), journal: JOURNAL }, depsFor(unheld))).toEqual({ ok: false, refusal: 'unlanded' })
  })

  it('a brought entry and its maker\'s row land in ONE commit, each slot reaching its own by its bytes', async () => {
    const hive = new Hive(true).tile(JOURNAL)
    const { post, row } = await posted('7')
    const [made] = await keepBrought({
      press: press(), journal: JOURNAL,
      entries: [{ sig: post.sig, bytes: post.bytes, closure: post.closure, row }],
    }, depsFor(hive))
    expect(made?.ok).toBe(true)
    if (!made?.ok) return
    expect([made.sig, made.row]).toEqual([post.sig, row.sig])
    // The parts, the document, the row that names it; then one commit naming both.
    expect(hive.puts).toEqual([...post.closure.map(atom => atom.sig), post.sig, row.sig])
    expect(hive.commits).toEqual([{
      segments: made.segments,
      layer: { name: made.name, [JOURNAL_SLOT]: [post.sig], [JOURNAL_ENTRY_SLOT]: [row.sig] },
    }])
    const layer = hive.layers.get(pathOf(made.segments))!
    expect(hive.reaches(layer[JOURNAL_SLOT])).toBe(post.sig)
    expect(hive.reaches(layer[JOURNAL_ENTRY_SLOT])).toBe(row.sig)
    expect((layer[JOURNAL_ENTRY_SLOT] as string[]).at(-1)).not.toBe(row.sig)
  })

  it('keeps the row in the same commit in a hive that does not wrap, too', async () => {
    const hive = new Hive().tile(JOURNAL)
    const { post, row } = await posted('8')
    const [made] = await keepBrought({ press: press(), journal: JOURNAL, entries: [{ sig: post.sig, bytes: post.bytes, closure: post.closure, row }] }, depsFor(hive))
    expect(made).toMatchObject({ ok: true, sig: post.sig, row: row.sig })
    expect(hive.commits).toHaveLength(1)
    expect(hive.layers.get(pathOf(hive.commits[0]!.segments))?.[JOURNAL_ENTRY_SLOT]).toEqual([row.sig])
  })

  it('refuses a row that is not this entry\'s, or is not a row, before anything is written', async () => {
    const hive = new Hive(true).tile(JOURNAL)
    const mine = await posted('a')
    const theirs = await posted('b')
    const bring = async (row: { sig: string; bytes: Uint8Array }) =>
      (await keepBrought({ press: press(), journal: JOURNAL, entries: [{ sig: mine.post.sig, bytes: mine.post.bytes, closure: mine.post.closure, row }] }, depsFor(hive)))[0]

    // Another entry's row.
    const other = await bring(theirs.row)
    expect(other?.ok).toBe(false)
    if (other && !other.ok) expect([other.refusal, other.journal?.code]).toEqual(['entry', 'sigMismatch'])
    // Bytes that are not the signature they came under.
    const lying = await bring({ sig: 'd'.repeat(64), bytes: mine.row.bytes })
    if (lying && !lying.ok) expect([lying.refusal, lying.journal?.code]).toEqual(['entry', 'sigMismatch'])
    else throw new Error('a lying row was kept')
    // Bytes that are not a row at all.
    const entryBytes = await bring({ sig: mine.post.sig, bytes: mine.post.bytes })
    expect(entryBytes).toMatchObject({ ok: false, refusal: 'entry' })
    // Not a signature, not bytes.
    expect(await bring({ sig: 'row', bytes: mine.row.bytes })).toEqual({ ok: false, refusal: 'entry' })
    expect(await bring({ sig: mine.row.sig, bytes: 'row' as unknown as Uint8Array })).toEqual({ ok: false, refusal: 'entry' })

    expect(hive.puts).toEqual([])
    expect(hive.commits).toEqual([])
  })

  it('commits nothing when the store keeps the row under another signature', async () => {
    const hive = new Hive(true).tile(JOURNAL)
    const { post, row } = await posted('c')
    const put = hive.store.putResource
    hive.store.putResource = async blob => {
      const sig = await put(blob)
      return sig === row.sig ? 'f'.repeat(64) : sig
    }
    const [made] = await keepBrought({ press: press(), journal: JOURNAL, entries: [{ sig: post.sig, bytes: post.bytes, closure: post.closure, row }] }, depsFor(hive))
    expect(made).toEqual({ ok: false, refusal: 'store' })
    expect(hive.commits).toEqual([])
  })
})

// ── where, and opening the scene ────────────────────────────────────────────

describe('the journal a new smoke is made in', () => {
  it('is where the participant stands, or the journal of the entry they stand in', async () => {
    const hive = new Hive().tile(JOURNAL).tile([...JOURNAL, 'old-smoke'], { [JOURNAL_SLOT]: ['e'.repeat(64)] }).tile([...JOURNAL, 'old-smoke', 'cigar'])
    expect(await entryHome(JOURNAL, hive)).toEqual(JOURNAL)
    expect(await entryHome([...JOURNAL, 'old-smoke'], hive)).toEqual(JOURNAL)
    expect(await entryHome([...JOURNAL, 'old-smoke', 'cigar'], hive)).toEqual(JOURNAL)
    expect(await entryHome([], hive)).toEqual([])
  })

  it('the scene makes it there on a press and opens on the new tile', async () => {
    const hive = new Hive().tile(JOURNAL).tile([...JOURNAL, 'old-smoke'], { [JOURNAL_SLOT]: ['e'.repeat(64)] })
    const asked: { view?: string; segments?: string[]; at?: number }[] = []
    const off = EffectBus.on<{ view?: string; segments?: string[]; at?: number }>('view:open-for-tile', ask => { asked.push(ask) })
    asked.length = 0
    const pressed = press()
    const made = await sceneEntry.begin({ ...pressed, segments: [...JOURNAL, 'old-smoke'], cigar: PADRON }, depsFor(hive))
    off()
    expect(made.ok).toBe(true)
    if (!made.ok) return
    expect(made.segments.slice(0, -1)).toEqual(JOURNAL)
    expect(asked).toHaveLength(1)
    expect(asked[0]!.view).toBe('journal')
    expect(asked[0]!.segments).toEqual(made.segments)
    expect(typeof asked[0]!.at).toBe('number')
  })

  it('the scene opens nothing when the press is refused', async () => {
    const hive = new Hive().tile(JOURNAL)
    const asked: unknown[] = []
    const off = EffectBus.on('view:open-for-tile', ask => { asked.push(ask) })
    asked.length = 0
    const made = await sceneEntry.begin({ ...press(), segments: JOURNAL }, depsFor(hive, { readonly: () => true }))
    off()
    expect(made).toEqual({ ok: false, refusal: 'visitor' })
    expect(asked).toEqual([])
  })
})
