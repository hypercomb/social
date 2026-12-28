// revolucionstyle.com/journal/kin/stats/journal-numbers.spec.ts
//
// YOUR OWN NUMBERS, HELD TO THE OPTIMIZE PHASE'S CONTRACT (W3-06;
// documentation/optimize-phase.md). The numbers are a pure function of a set
// of entries; their record is keyed by that set's signature, written only by
// the bee's optimize pass, complete or absent, and never needed: A COLD
// REBUILD GIVES THE SAME RESULT, byte for byte, and a store with no pools at
// all answers the same numbers.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignatureService, isMetaEnvelope, metaPayloadOf, mintMetaEnvelope, poolKindOfMeaning } from '@hypercomb/core'
import { JOURNAL_SLOT, makeJournalDocument, type Journal, type JournalDocument } from '../../entry/journal-document.js'
import { fragmentProblems, paths, shippedLocales } from '../../words/assemble-words.mjs'
import {
  JOURNAL_DERIVED_MEANING,
  JOURNAL_NUMBERS_DERIVATION,
  JOURNAL_NUMBERS_KEY,
  JOURNAL_NUMBERS_LIMITS,
  cigarsByMark,
  favouritesOf,
  journalNumbersBytes,
  meanMark,
  noNumbers,
  numbersHeads,
  numbersMaterial,
  numbersSource,
  parseJournalNumbers,
  tallyJournals,
} from './journal-numbers.js'
import { NUMBERS_COUNTED_KEYS, NUMBERS_KEYS, favouriteSections, numbersLines } from './journal-numbers-said.js'
import {
  JOURNAL_NUMBERS_SERVICE_KEY,
  JournalNumbersService,
  journalHeads,
  journalNumbersReader,
  type JournalNumbersReader,
  type NumbersAsked,
  type NumbersHive,
} from './journal-numbers.service.js'
import fragment from './words/words.json'

// ── the world ───────────────────────────────────────────────────────────────

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const exact = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const sha = (bytes: Uint8Array): Promise<string> => SignatureService.sign(exact(bytes))
/** A signature that stands for something this spec never reads: a cigar's record, a picture, a sheet's words. */
const sigOf = (what: string): Promise<string> => sha(encoder.encode(what))
/** Bytes as the text they spell, so two records are compared byte for byte whichever realm made each array. */
const spelled = (bytes: Uint8Array | undefined): string | undefined => (bytes ? Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('') : undefined)

/** A Blob that keeps its bytes; jsdom's reads neither way everywhere. */
class BytesBlob {
  readonly bytes: Uint8Array
  constructor(bytes: Uint8Array) { this.bytes = bytes }
  get size(): number { return this.bytes.byteLength }
  async arrayBuffer(): Promise<ArrayBuffer> { return exact(this.bytes) }
  async text(): Promise<string> { return decoder.decode(this.bytes) }
}

type Layer = { name?: string; [slot: string]: unknown }
type Pool = FileSystemDirectoryHandle & { readonly meaning: string }

/** A hive: layers by page and by signature, content by signature, and pool documents by meaning and sub-key. Everything asked of it is written down. */
class World {
  readonly pages = new Map<string, Layer>()
  readonly layers = new Map<string, Layer>()
  readonly resources = new Map<string, Uint8Array>()
  readonly pools = new Map<string, Map<string, Uint8Array>>()
  /** Pages the history cannot read yet: it answers null for them and sets `stats.cold`, as HistoryService does. */
  readonly coldPages = new Set<string>()
  /** Content asked of the LOCAL resolved read, by signature, in order. */
  readonly reads: string[] = []
  /** Content asked of the read that may go on to a host. Nothing may land here while the local read exists. */
  readonly hostReads: string[] = []
  /** Pool documents written: meaning, sub-key, how it was kept. */
  readonly writes: { meaning: string; subKey: string | undefined; keep: string | undefined }[] = []
  /** Pools made (`getPool`), by meaning. */
  readonly made: string[] = []
  /** Anything that would be truth: a resource put, a layer committed. Must stay empty. */
  readonly truth: string[] = []

  readonly history: NonNullable<NumbersHive['history']> = {
    sign: async lineage => `page:${lineage.explorerSegments().join('/')}`,
    currentLayerAt: async (location, stats) => {
      const page = location.slice('page:'.length)
      if (this.coldPages.has(page)) {
        if (stats) stats.cold = true
        return null
      }
      return this.pages.get(page) ?? null
    },
    getLayerBySig: async sig => this.layers.get(sig) ?? null,
  }

  /** A resolved read that writes down what it was asked: an envelope is followed to the resource it names, as the runtime Store's does. */
  readonly #resolved = (asked: string[]) => async (sig: string): Promise<Blob | null> => {
    asked.push(sig)
    let bytes = this.resources.get(sig)
    if (bytes) {
      try {
        const parsed: unknown = JSON.parse(decoder.decode(bytes))
        if (isMetaEnvelope(parsed)) bytes = this.resources.get(metaPayloadOf(parsed)!.sig)
      } catch { /* not an envelope */ }
    }
    return bytes ? new BytesBlob(bytes) as unknown as Blob : null
  }

  readonly store = {
    // Two readers, as the runtime Store has: the one that may fetch from a host, and the local one.
    getResource: this.#resolved(this.hostReads),
    getResourceResolvedLocal: this.#resolved(this.reads),
    putResource: async (): Promise<string> => { this.truth.push('putResource'); return '' },
    openPool: async (meaning: string): Promise<FileSystemDirectoryHandle | null> =>
      this.pools.has(meaning) ? ({ name: meaning, meaning } as unknown as Pool) : null,
    getPool: async (meaning: string): Promise<FileSystemDirectoryHandle | null> => {
      this.made.push(meaning)
      if (!this.pools.has(meaning)) this.pools.set(meaning, new Map())
      return { name: meaning, meaning } as unknown as Pool
    },
    getPoolDoc: async (pool: FileSystemDirectoryHandle | undefined, subKey?: string): Promise<ArrayBuffer | null> => {
      const bytes = this.pools.get((pool as Pool | undefined)?.meaning ?? '')?.get(subKey ?? '')
      return bytes ? exact(bytes) : null
    },
    putPoolDoc: async (pool: FileSystemDirectoryHandle, bytes: ArrayBuffer, subKey?: string, options?: { keep?: string }): Promise<string | null> => {
      const meaning = (pool as Pool).meaning
      this.writes.push({ meaning, subKey, keep: options?.keep })
      const held = new Uint8Array(bytes.slice(0))
      this.pools.get(meaning)!.set(subKey ?? '', held)
      return sha(held)
    },
  }

  readonly hive: NumbersHive = { history: this.history, store: this.store }

  /** Hold bytes as content, under their own signature. */
  async hold(bytes: Uint8Array): Promise<string> {
    const sig = await sha(bytes)
    this.resources.set(sig, bytes)
    return sig
  }

  /** The record the pool holds for a source, as bytes. */
  record(source: string): Uint8Array | undefined {
    return this.pools.get(JOURNAL_DERIVED_MEANING)?.get(source)
  }

  /**
   * A journal's tile with entry tiles under it: each child's layer is carried
   * by signature, and has its own page when it has `slots`. `away` declares a
   * child whose layer (and page) this device does not hold. With `pointer`
   * the journal's layer names its list of children as a resource, not inline.
   */
  async journal(
    home: readonly string[],
    entries: readonly { name: string; slots?: Layer; carried?: Layer; away?: boolean }[],
    pointer = false,
  ): Promise<void> {
    const children: string[] = []
    for (const entry of entries) {
      const carried: Layer = { name: entry.name, ...(entry.carried ?? entry.slots) }
      const sig = await sha(encoder.encode(JSON.stringify(carried)))
      children.push(sig)
      if (entry.away) continue
      this.layers.set(sig, carried)
      if (entry.slots) this.pages.set([...home, entry.name].join('/'), { name: entry.name, ...entry.slots })
    }
    const listed = pointer ? await this.hold(encoder.encode(JSON.stringify(children))) : children
    this.pages.set(home.join('/'), { name: home.at(-1) ?? '', children: listed })
  }
}

let salted = 0
/** A fresh 32-hex salt, different for every document made. */
const salt = (): string => (++salted).toString(16).padStart(32, '0')

/** An entry's document, made as the store makes one. */
async function smoke(fields: Omit<JournalDocument, 'salt'> & { salt?: string }): Promise<{ journal: Journal; sig: string; bytes: Uint8Array }> {
  const made = await makeJournalDocument({ salt: salt(), ...fields })
  if (!made.ok) throw new Error(`the fixture is not an entry: ${made.refusal.code}`)
  return { journal: made.journal, sig: made.sig, bytes: made.bytes }
}

/** Five smokes that exercise every figure. Given a world, their documents are held there, and each is its own head. */
async function fiveSmokes(world?: World) {
  const [A, B, C, W1, W3, P1, P2, P3] = await Promise.all(
    ['cigar a', 'cigar b', 'cigar c', 'words 1', 'words 3', 'photo 1', 'photo 2', 'photo 3'].map(sigOf),
  ) as [string, string, string, string, string, string, string, string]
  const made = [
    await smoke({ when: 1000, cigar: A, minutes: 60, ratings: { overall: 4, draw: 3 }, aspects: { flavour: ['cedar', 'black-pepper'], pairing: ['Dark Rum'] }, setting: 'daylight-desk', words: W1, photos: [P1, P2] }),
    await smoke({ when: 2000, cigar: A, minutes: 45, ratings: { overall: 5 }, aspects: { flavour: ['cedar'], pairing: ['dark rum'] }, setting: 'daylight-desk' }),
    await smoke({ when: 3000, cigar: B, ratings: { overall: 5, draw: 5 }, aspects: { flavour: ['leather'] }, setting: 'evening-lounge', words: W3 }),
    await smoke({ when: 4000, minutes: 90, photos: [P3] }),
    await smoke({ when: 5000, cigar: C, ratings: { overall: 2 }, aspects: { flavour: ['Cedar'] } }),
  ]
  const heads: string[] = []
  if (world) for (const one of made) heads.push(await world.hold(one.bytes))
  return { A, B, C, made, journals: made.map(one => one.journal), heads }
}

/** The same five in another order. */
const shuffled = <T,>(list: readonly T[]): T[] => [list[3]!, list[0]!, list[4]!, list[2]!, list[1]!]

// ── the source ──────────────────────────────────────────────────────────────

describe('the source of a journal\'s numbers', () => {
  it('is the set of its entries\' heads: order, repeats and case change nothing, and what is not a signature is not a head', async () => {
    const [a, b, c] = await Promise.all(['a', 'b', 'c'].map(sigOf)) as [string, string, string]
    const source = await numbersSource([a, b, c])
    expect(source).toMatch(/^[0-9a-f]{64}$/)
    expect(await numbersSource([c, a, b, a])).toBe(source)
    expect(await numbersSource([a.toUpperCase(), ` ${b} `, c])).toBe(source)
    expect(await numbersSource([a, b, c, 'padron-2026-12-08-a1b2', 7, null, undefined, a.slice(1)])).toBe(source)
    expect(numbersHeads([c, 'no', a])).toEqual([a, c].sort())
  })

  it('is another signature for another set, so a changed, added or removed entry is a miss', async () => {
    const [a, b, c, d] = await Promise.all(['a', 'b', 'c', 'd'].map(sigOf)) as [string, string, string, string]
    const source = await numbersSource([a, b, c])
    expect(await numbersSource([a, b])).not.toBe(source)
    expect(await numbersSource([a, b, c, d])).not.toBe(source)
    expect(await numbersSource([a, b, d])).not.toBe(source)
  })

  it('is the hash of the record\'s name and the heads, so another record derived from the same entries has another key', async () => {
    const [a, b] = await Promise.all(['a', 'b'].map(sigOf)) as [string, string]
    const heads = [a, b].sort()
    expect(numbersMaterial([b, a])).toBe([JOURNAL_NUMBERS_KEY, ...heads].join('\n'))
    expect(await numbersSource([a, b])).toBe(await sha(encoder.encode(numbersMaterial([a, b]))))
    expect(await numbersSource([a, b])).not.toBe(await sha(encoder.encode(heads.join('\n'))))
  })

  it('is nothing for a journal with no entries', async () => {
    expect(await numbersSource([])).toBeNull()
    expect(await numbersSource(['not a signature'])).toBeNull()
  })

  it('lives in the pool core seeded for the journal\'s caches: an index, never sent', () => {
    expect(JOURNAL_DERIVED_MEANING).toBe('journal:derived')
    expect(poolKindOfMeaning(JOURNAL_DERIVED_MEANING)).toMatchObject({ kind: 'index', wipeSafe: true, replicates: false })
  })
})

// ── the rule ────────────────────────────────────────────────────────────────

describe('the rule', () => {
  it('counts an answer once whatever stop it stands at', async () => {
    const numbers = tallyJournals([
      (await smoke({ when: 1, aspects: { burn: ['canoed', 'a-long-run'] } })).journal,
      (await smoke({ when: 2, aspects: { burn: ['canoed'] } })).journal,
      // A stop written by itself is its answer; one written before its answer is counted with it.
      (await smoke({ when: 3, aspects: { burn: ['Ran right down one side'] } })).journal,
      (await smoke({ when: 4, aspects: { burn: ['caught-early', 'canoed'] } })).journal,
    ])
    expect(numbers.aspects.map(one => one.answers.map(({ stored, said }) => [stored, said]))).toEqual([[['canoed', 4]]])
  })

  it('counts what the entries say and nothing else', async () => {
    const { A, B, C, journals } = await fiveSmokes()
    expect(tallyJournals(journals)).toEqual({
      entries: 5,
      refused: 0,
      first: 1000,
      last: 5000,
      written: 2,
      pictured: 2,
      photos: 3,
      minutes: { timed: 3, total: 195, longest: 90 },
      ratings: [
        { word: 'draw', marked: 2, total: 8, spread: [0, 0, 1, 0, 1] },
        { word: 'overall', marked: 4, total: 16, spread: [0, 1, 0, 1, 2] },
      ],
      cigars: [
        { cigar: A, smoked: 2, first: 1000, last: 2000, timed: 2, minutes: 105, ratings: [{ word: 'draw', marked: 1, total: 3 }, { word: 'overall', marked: 2, total: 9 }] },
        { cigar: B, smoked: 1, first: 3000, last: 3000, timed: 0, minutes: 0, ratings: [{ word: 'draw', marked: 1, total: 5 }, { word: 'overall', marked: 1, total: 5 }] },
        { cigar: C, smoked: 1, first: 5000, last: 5000, timed: 0, minutes: 0, ratings: [{ word: 'overall', marked: 1, total: 2 }] },
      ],
      aspects: [
        {
          word: 'flavour',
          entries: 4,
          answers: [
            { key: 'cedar', stored: 'cedar', said: 3, last: 5000 },
            { key: 'leather', stored: 'leather', said: 1, last: 3000 },
            { key: 'black-pepper', stored: 'black-pepper', said: 1, last: 1000 },
          ],
        },
        { word: 'pairing', entries: 2, answers: [{ key: 'dark-rum', stored: 'dark rum', said: 2, last: 2000 }] },
      ],
      settings: [
        { setting: 'daylight-desk', entries: 2, last: 2000 },
        { setting: 'evening-lounge', entries: 1, last: 3000 },
      ],
    })
  })

  it('does not depend on the order it is handed the entries in, and the same document twice is one smoke', async () => {
    const { journals } = await fiveSmokes()
    const bytes = journalNumbersBytes(tallyJournals(journals))
    expect(journalNumbersBytes(tallyJournals(shuffled(journals)))).toEqual(bytes)
    expect(journalNumbersBytes(tallyJournals([...journals].reverse()))).toEqual(bytes)
    expect(journalNumbersBytes(tallyJournals([...journals, journals[1]!, journals[4]!]))).toEqual(bytes)
  })

  it('keeps cigars in favourite order: smoked most, then marked highest, then most recent, then by signature', async () => {
    const [often, high, low, unmarked, recent] = await Promise.all(['often', 'high', 'low', 'unmarked', 'recent'].map(sigOf)) as [string, string, string, string, string]
    const journals = (await Promise.all([
      smoke({ when: 10, cigar: often, ratings: { overall: 1 } }),
      smoke({ when: 20, cigar: often, ratings: { overall: 1 } }),
      smoke({ when: 30, cigar: high, ratings: { overall: 5, draw: 4 } }),
      smoke({ when: 40, cigar: low, ratings: { overall: 2 } }),
      smoke({ when: 50, cigar: unmarked }),
      // The same mean as `high` (9 over 2 marks), and later.
      smoke({ when: 60, cigar: recent, ratings: { overall: 4, draw: 5 } }),
    ])).map(one => one.journal)
    const numbers = tallyJournals(journals)
    expect(numbers.cigars.map(cigar => cigar.cigar)).toEqual([often, recent, high, low, unmarked])
    expect(favouritesOf(numbers, 2).cigars.map(cigar => cigar.cigar)).toEqual([often, recent])
    // Another order a reader may want is in the same figures: highest for one word.
    expect(cigarsByMark(numbers, 'overall').map(cigar => cigar.cigar)).toEqual([high, recent, low, often])
    expect(cigarsByMark(numbers, 'burn')).toEqual([])
    expect(meanMark({ marked: 0, total: 0 })).toBeNull()
    expect(meanMark(numbers.ratings.find(rating => rating.word === 'overall')!)).toBeCloseTo(13 / 5)
  })

  it('breaks a last tie by signature, never by chance', async () => {
    const [x, y] = (await Promise.all(['x', 'y'].map(sigOf)) as [string, string]).sort() as [string, string]
    const a = await smoke({ when: 10, cigar: y })
    const b = await smoke({ when: 10, cigar: x })
    expect(tallyJournals([a.journal, b.journal]).cigars.map(cigar => cigar.cigar)).toEqual([x, y])
    expect(tallyJournals([b.journal, a.journal]).cigars.map(cigar => cigar.cigar)).toEqual([x, y])
  })

  it('joins an answer by its fold, names it by a starter id once one is seen, else by its latest spelling', async () => {
    const journals = (await Promise.all([
      smoke({ when: 10, aspects: { pairing: ['Dark Rum', 'Espresso'] } }),
      smoke({ when: 20, aspects: { pairing: ['dark-rum'] } }),
      smoke({ when: 30, aspects: { pairing: ['DARK RUM', 'espresso!'] } }),
    ])).map(one => one.journal)
    const [pairing] = tallyJournals(journals).aspects
    expect(pairing).toEqual({
      word: 'pairing',
      entries: 3,
      answers: [
        { key: 'dark-rum', stored: 'dark-rum', said: 3, last: 30 },
        { key: 'espresso', stored: 'espresso!', said: 2, last: 30 },
      ],
    })
  })

  it('answers the numbers of nothing for no entries, and counts what was refused without making a figure of it', async () => {
    expect(tallyJournals([])).toBe(noNumbers())
    expect(noNumbers()).toEqual({ entries: 0, refused: 0, written: 0, pictured: 0, photos: 0, minutes: { timed: 0, total: 0, longest: 0 }, ratings: [], cigars: [], aspects: [], settings: [] })
    expect(tallyJournals([], 2)).toEqual({ ...noNumbers(), refused: 2 })
    const { journals } = await fiveSmokes()
    expect(tallyJournals(journals, 1)).toEqual({ ...tallyJournals(journals), refused: 1 })
    expect(favouritesOf(noNumbers())).toEqual({ cigars: [], aspects: [], settings: [] })
  })
})

// ── the record ──────────────────────────────────────────────────────────────

describe('the record', () => {
  it('is read back as the numbers it was written from, and spelled one way', async () => {
    const { journals } = await fiveSmokes()
    const numbers = tallyJournals(journals)
    const bytes = journalNumbersBytes(numbers)
    const read = parseJournalNumbers(bytes)
    expect(read).toEqual(numbers)
    expect(journalNumbersBytes(read!)).toEqual(bytes)
    expect(parseJournalNumbers(exact(bytes))).toEqual(numbers)
    expect(parseJournalNumbers(journalNumbersBytes(noNumbers()))).toEqual(noNumbers())
    expect((JSON.parse(decoder.decode(bytes)) as Record<string, unknown>)[JOURNAL_NUMBERS_KEY]).toBe(JOURNAL_NUMBERS_DERIVATION)
  })

  it('is a miss, never a throw and never mended, when it is not exactly what this build writes', async () => {
    const { journals } = await fiveSmokes()
    const good = JSON.parse(decoder.decode(journalNumbersBytes(tallyJournals(journals)))) as Record<string, unknown>
    const bytesOf = (doc: unknown, space?: number): Uint8Array => encoder.encode(JSON.stringify(doc, null, space))
    expect(parseJournalNumbers(bytesOf(good))).not.toBeNull()
    const misses: Uint8Array[] = [
      new Uint8Array(0),
      encoder.encode('not json'),
      encoder.encode('[]'),
      bytesOf(good, 2),
      bytesOf({ ...good, [JOURNAL_NUMBERS_KEY]: JOURNAL_NUMBERS_DERIVATION + 1 }),
      bytesOf({ ...good, [JOURNAL_NUMBERS_KEY]: undefined }),
      bytesOf({ ...good, entries: '5' }),
      bytesOf({ ...good, entries: -1 }),
      // A record never carries a refusal: a source with one is never written, so a claim of one is not ours.
      bytesOf({ ...good, refused: 1 }),
      bytesOf({ ...good, last: undefined }),
      bytesOf({ ...good, minutes: { timed: 1 } }),
      bytesOf({ ...good, ratings: [{ word: 'overall', marked: 1, total: 4, spread: [0, 0, 0, 1] }] }),
      bytesOf({ ...good, cigars: [{ cigar: 'padron', smoked: 1, first: 1, last: 1, timed: 0, minutes: 0, ratings: [] }] }),
      bytesOf({ ...good, aspects: [{ word: 'pairing', entries: 1, answers: [{ key: 'rum', stored: 'Dark Rum', said: 1, last: 1 }] }] }),
      bytesOf({ ...good, settings: [{ setting: 'Not A Word', entries: 1, last: 1 }] }),
      bytesOf({ ...good, extra: true }),
      new Uint8Array(JOURNAL_NUMBERS_LIMITS.bytes + 1).fill(0x20),
      new Uint8Array([0xff, 0xfe, 0xfd]),
    ]
    for (const miss of misses) expect(parseJournalNumbers(miss), decoder.decode(miss.slice(0, 60))).toBeNull()
  })
})

// ── one rule, two paths ─────────────────────────────────────────────────────

describe('one rule, two paths', () => {
  it('derives cold and writes nothing by asking; the optimize pass keeps the record; then the pool answers without opening an entry', async () => {
    const world = new World()
    const { heads, journals } = await fiveSmokes(world)
    const cold: string[][] = []
    const reader = new JournalNumbersService(world.hive, list => { cold.push([...list]) })
    const source = (await numbersSource(heads))!

    const first = await reader.of(heads)
    expect(first).toEqual({ source, numbers: tallyJournals(journals), minted: false, complete: true, unheld: 0 })
    // Asking is not minting: no pool made, no document written, the source handed to the queue.
    expect(world.writes).toEqual([])
    expect(world.made).toEqual([])
    expect(cold).toEqual([numbersHeads(heads)])

    const minter = new JournalNumbersService(world.hive)
    expect(await minter.mint(heads)).toBe('minted')
    expect(world.writes).toEqual([{ meaning: JOURNAL_DERIVED_MEANING, subKey: source, keep: 'current' }])
    expect(spelled(world.record(source))).toBe(spelled(journalNumbersBytes(tallyJournals(journals))))

    // A reader that has never seen these entries: one pool read, no entry opened.
    world.reads.length = 0
    cold.length = 0
    const warm = await new JournalNumbersService(world.hive, list => { cold.push([...list]) }).of(shuffled(heads))
    expect(warm).toEqual({ source, numbers: tallyJournals(journals), minted: true, complete: true, unheld: 0 })
    expect(world.reads).toEqual([])
    expect(cold).toEqual([])
    // A source already recorded is skipped, never refreshed.
    expect(await new JournalNumbersService(world.hive).mint(heads)).toBe('held')
    expect(world.writes).toHaveLength(1)
  })

  it('A COLD REBUILD GIVES THE SAME RESULT: wipe the pool and the same numbers are answered, and minted again as the same bytes', async () => {
    const world = new World()
    const { heads } = await fiveSmokes(world)
    const source = (await numbersSource(heads))!
    expect(await new JournalNumbersService(world.hive).mint(heads)).toBe('minted')
    const warm = await new JournalNumbersService(world.hive).of(heads)
    const minted = world.record(source)!.slice()
    expect(warm.minted).toBe(true)

    // The whole pool is dropped, as a wipe-safe pool may be at any time.
    world.pools.clear()
    const cold = await new JournalNumbersService(world.hive).of(heads)
    expect(cold.minted).toBe(false)
    expect(cold.numbers).toEqual(warm.numbers)
    expect(spelled(journalNumbersBytes(cold.numbers))).toBe(spelled(minted))
    expect(cold.source).toBe(warm.source)

    // The next pass rebuilds the record from the entries alone, in any order: the same bytes.
    expect(await new JournalNumbersService(world.hive).mint(shuffled(heads))).toBe('minted')
    expect(spelled(world.record(source))).toBe(spelled(minted))
  })

  it('is never load-bearing: a store with no pools at all answers the same numbers', async () => {
    const world = new World()
    const { heads, journals } = await fiveSmokes(world)
    const bare: NumbersHive = { history: world.history, store: { getResource: world.store.getResource } }
    const service = new JournalNumbersService(bare)
    expect((await service.of(heads)).numbers).toEqual(tallyJournals(journals))
    expect(await service.read((await numbersSource(heads))!)).toBeNull()
    expect(await service.mint(heads)).toBe('unwritten')
    // No store at all: nothing can be reached, and nothing is claimed.
    const none = await new JournalNumbersService({}).of(heads)
    expect(none).toMatchObject({ numbers: noNumbers(), minted: false, complete: false, unheld: 5 })
  })

  it('is complete or absent: an entry this device does not hold is left out of the answer, said so, and nothing is recorded', async () => {
    const world = new World()
    const { heads, made } = await fiveSmokes(world)
    const away = heads[2]!
    const bytes = world.resources.get(away)!
    world.resources.delete(away)
    const cold: string[][] = []
    const service = new JournalNumbersService(world.hive, list => { cold.push([...list]) })

    const partial = await service.of(heads)
    expect(partial.complete).toBe(false)
    expect(partial.unheld).toBe(1)
    expect(partial.numbers).toEqual(tallyJournals(made.filter((_, at) => at !== 2).map(one => one.journal)))
    expect(cold).toEqual([])
    expect(await new JournalNumbersService(world.hive).mint(heads)).toBe('incomplete')
    expect(world.writes).toEqual([])

    // The bytes arrive: the same source now answers whole, and may be kept.
    world.resources.set(away, bytes)
    const whole = await service.of(heads)
    expect(whole).toMatchObject({ complete: true, unheld: 0, minted: false })
    expect(whole.numbers.entries).toBe(5)
    expect(await new JournalNumbersService(world.hive).mint(heads)).toBe('minted')
  })

  it('counts held bytes that are not an entry as refused, answers, and never keeps or queues that source', async () => {
    const world = new World()
    const { heads, journals } = await fiveSmokes(world)
    const junk = await world.hold(encoder.encode('{"journal":1,"when":"yesterday"}'))
    const all = [...heads, junk]
    const cold: string[][] = []
    const service = new JournalNumbersService(world.hive, list => { cold.push([...list]) })
    const answer = await service.of(all)
    expect(answer).toMatchObject({ minted: false, complete: true, unheld: 0 })
    expect(answer.numbers).toEqual(tallyJournals(journals, 1))
    // Refused by THIS build's reader. A later build may read the same bytes under the same source
    // signature, so a record holding the count would disagree with a cold derive: none is kept.
    expect(cold).toEqual([])
    expect(await new JournalNumbersService(world.hive).mint(all)).toBe('incomplete')
    expect(world.writes).toEqual([])
    expect(world.made).toEqual([])

    // And a record that claims a refusal (as an older build of this rule might have left) is a miss.
    const source = (await numbersSource(all))!
    const stale = journalNumbersBytes(tallyJournals(journals.slice(0, 4), 1))
    expect(parseJournalNumbers(stale)).toBeNull()
    world.pools.set(JOURNAL_DERIVED_MEANING, new Map([[source, stale]]))
    const again = await service.of(all)
    expect(again.minted).toBe(false)
    expect(again.numbers).toEqual(tallyJournals(journals, 1))
  })

  it('follows the history\'s envelope to the document, and counts a document reached twice as one smoke', async () => {
    const world = new World()
    const { heads, journals } = await fiveSmokes(world)
    const wrapped = await world.hold(encoder.encode(JSON.stringify(mintMetaEnvelope({ resource: heads[0]!, relation: JOURNAL_SLOT }))))
    const through = [wrapped, ...heads.slice(1)]
    expect((await new JournalNumbersService(world.hive).of(through)).numbers).toEqual(tallyJournals(journals))
    // The same document under its envelope AND under its own signature is still one smoke.
    expect((await new JournalNumbersService(world.hive).of([wrapped, ...heads])).numbers).toEqual(tallyJournals(journals))
    // The two sets are two sources; neither record is wrong, and each is its own miss.
    expect(await numbersSource(through)).not.toBe(await numbersSource(heads))
  })

  it('never updates: a changed entry is a new source with no record yet, and the old record still answers its own entries', async () => {
    const world = new World()
    const { heads, journals, A } = await fiveSmokes(world)
    await new JournalNumbersService(world.hive).mint(heads)
    const before = world.record((await numbersSource(heads))!)!.slice()

    const again = await smoke({ when: 6000, cigar: A, minutes: 30 })
    const next = [...heads.slice(0, 4), await world.hold(again.bytes)]
    const service = new JournalNumbersService(world.hive)
    const changed = await service.of(next)
    expect(changed.minted).toBe(false)
    expect(changed.numbers).toEqual(tallyJournals([...journals.slice(0, 4), again.journal]))
    // History for free: the earlier set still reads its own record, untouched.
    expect(spelled(world.record((await numbersSource(heads))!))).toBe(spelled(before))
    expect((await service.of(heads)).minted).toBe(true)
  })

  it('treats a record of another derivation as a miss, and the next pass replaces it', async () => {
    const world = new World()
    const { heads, journals } = await fiveSmokes(world)
    const source = (await numbersSource(heads))!
    const old = JSON.parse(decoder.decode(journalNumbersBytes(tallyJournals(journals)))) as Record<string, unknown>
    world.pools.set(JOURNAL_DERIVED_MEANING, new Map([[source, encoder.encode(JSON.stringify({ ...old, [JOURNAL_NUMBERS_KEY]: 0, entries: 99 }))]]))
    const answer = await new JournalNumbersService(world.hive).of(heads)
    expect(answer.minted).toBe(false)
    expect(answer.numbers.entries).toBe(5)
    expect(await new JournalNumbersService(world.hive).mint(heads)).toBe('minted')
    expect(spelled(world.record(source))).toBe(spelled(journalNumbersBytes(tallyJournals(journals))))
  })

  it('mints no truth: one pool document in journal:derived, and no resource, layer or marker', async () => {
    const world = new World()
    const { heads } = await fiveSmokes(world)
    const pagesBefore = JSON.stringify([...world.pages])
    const resourcesBefore = [...world.resources.keys()]
    await new JournalNumbersService(world.hive).of(heads)
    await new JournalNumbersService(world.hive).mint(heads)
    expect(world.truth).toEqual([])
    expect(world.made).toEqual([JOURNAL_DERIVED_MEANING])
    expect([...world.pools.keys()]).toEqual([JOURNAL_DERIVED_MEANING])
    expect([...world.resources.keys()]).toEqual(resourcesBefore)
    expect(JSON.stringify([...world.pages])).toBe(pagesBefore)
  })

  it('shares one derivation between two askers of one source, and has nothing to mint for no entries', async () => {
    const world = new World()
    const { heads } = await fiveSmokes(world)
    const service = new JournalNumbersService(world.hive)
    const [a, b] = await Promise.all([service.of(heads), service.of(heads)])
    expect(a.numbers).toBe(b.numbers)
    expect(world.reads).toHaveLength(heads.length)
    expect(await service.of([])).toEqual({ source: null, numbers: noNumbers(), minted: false, complete: true, unheld: 0 })
    expect(await service.mint([])).toBe('empty')
  })

  it('asks the pool itself, never a memory of it: wiped mid-session, the same service reads nothing and mints again', async () => {
    const world = new World()
    const { heads } = await fiveSmokes(world)
    const source = (await numbersSource(heads))!
    const service = new JournalNumbersService(world.hive)
    expect(await service.mint(heads)).toBe('minted')
    expect(await service.read(source)).not.toBeNull()
    expect((await service.of(heads)).minted).toBe(true)
    expect(await service.mint(heads)).toBe('held')
    const minted = world.record(source)!.slice()

    world.pools.clear()
    expect(await service.read(source)).toBeNull()
    expect((await service.of(heads)).minted).toBe(false)
    expect(await service.mint(heads)).toBe('minted')
    expect(world.writes).toHaveLength(2)
    expect(spelled(world.record(source))).toBe(spelled(minted))
  })

  it('reads content only locally: no ask, no listing and no mint goes to the read that may reach a host', async () => {
    const world = new World()
    const { heads } = await fiveSmokes(world)
    const entries = heads.map((head, at) => ({ name: `entry-${at}`, slots: { [JOURNAL_SLOT]: [head] } }))
    // The list of children is a resource the journal's layer names, so the listing reads content too.
    await world.journal(['cigar-journal'], entries, true)
    const service = new JournalNumbersService(world.hive)
    expect((await service.at(['cigar-journal']))?.numbers.entries).toBe(5)
    expect((await service.of(heads)).numbers.entries).toBe(5)
    expect((await service.derive(heads)).unheld).toBe(0)
    expect(await service.mint(heads)).toBe('minted')
    expect(world.reads.length).toBeGreaterThan(heads.length)

    // A miss stays local as well: an entry that is not held, and a list of children that is not held.
    world.resources.delete(heads[0]!)
    expect((await service.of(heads.slice(0, 2))).unheld).toBe(1)
    expect(await service.mint(heads.slice(0, 2))).toBe('incomplete')
    world.resources.delete(world.pages.get('cigar-journal')!['children'] as string)
    expect(await service.at(['cigar-journal'])).toBeNull()
    expect(world.hostReads).toEqual([])

    // A store with one read only is still read: the choice is "local where there is one", not "local or nothing".
    const single = new World()
    const five = await fiveSmokes(single)
    const one: NumbersHive = { history: single.history, store: { getResource: single.store.getResource } }
    expect((await new JournalNumbersService(one).of(five.heads)).numbers.entries).toBe(5)
    expect(single.hostReads).toHaveLength(5)
  })
})

// ── a journal's entries ─────────────────────────────────────────────────────

describe('a journal\'s entries', () => {
  const none = { heads: [], unlisted: 0 }

  it('are the tiles under it that name a document, each by its own page and not by the layer the journal carries', async () => {
    const world = new World()
    const { heads } = await fiveSmokes(world)
    const [first, edited, old, never, twin] = heads as [string, string, string, string, string]
    await world.journal(['cigar-journal'], [
      { name: 'padron-2026-12-01-a1b2c3', slots: { [JOURNAL_SLOT]: [first] } },
      // Edited since the journal's list last changed: the carried layer still names the old document.
      { name: 'oliva-2026-12-02-d4e5f6', slots: { [JOURNAL_SLOT]: [old, edited] }, carried: { [JOURNAL_SLOT]: [old] } },
      // Its own page was never written: the carried layer is all there is.
      { name: 'davidoff-2026-12-03-0a0b0c', carried: { [JOURNAL_SLOT]: [never] } },
      // A second signature under a name already listed is the same tile (the roster's rule), not a tile left out.
      { name: 'davidoff-2026-12-03-0a0b0c', carried: { [JOURNAL_SLOT]: [twin] } },
      // A tile that is not an entry.
      { name: 'notes', slots: { notes: ['x'] } },
    ])
    expect(await journalHeads(['cigar-journal'], world.hive)).toEqual({ heads: numbersHeads([first, edited, never]), unlisted: 0 })
    const answer = await new JournalNumbersService(world.hive).at(['cigar-journal'])
    expect(answer?.source).toBe(await numbersSource([first, edited, never]))
    expect(answer?.numbers.entries).toBe(3)
    expect(answer).toMatchObject({ complete: true, unheld: 0 })
  })

  it('are none for a tile with nothing under it, and unknown (never none) where the hive cannot list them', async () => {
    const world = new World()
    world.pages.set('empty', { name: 'empty' })
    expect(await journalHeads(['empty'], world.hive)).toEqual(none)
    expect(await journalHeads(['nowhere'], world.hive)).toEqual(none)
    expect(await journalHeads(['empty'], {})).toBeNull()
    expect(await journalHeads(['empty'], { history: world.history })).toBeNull()
    const broken: NumbersHive = { ...world.hive, history: { ...world.history, currentLayerAt: async () => { throw new Error('gone') } } }
    expect(await journalHeads(['empty'], broken)).toBeNull()
    expect(await new JournalNumbersService(broken).at(['empty'])).toBeNull()
  })

  it('are unknown, never none, while the journal\'s page is cold, or the root the walk to it starts from', async () => {
    const world = new World()
    const { heads } = await fiveSmokes(world)
    await world.journal(['cigar-journal'], heads.map((head, at) => ({ name: `entry-${at}`, slots: { [JOURNAL_SLOT]: [head] } })))
    const cold: string[][] = []
    const service = new JournalNumbersService(world.hive, list => { cold.push([...list]) })

    // The history's root is not ready, or the page's head has not landed: null with `stats.cold`, which is not "no marker".
    world.coldPages.add('cigar-journal')
    expect(await journalHeads(['cigar-journal'], world.hive)).toBeNull()
    expect(await service.at(['cigar-journal'])).toBeNull()

    // A tile with no page of its own is found by walking down from the root; a cold root says nothing either way.
    world.coldPages.clear()
    expect(await journalHeads(['never-opened'], world.hive)).toEqual(none)
    world.coldPages.add('')
    expect(await journalHeads(['never-opened'], world.hive)).toBeNull()
    expect(cold).toEqual([])
    expect(world.reads).toEqual([])

    // Asked again once the page can be read: the whole journal.
    world.coldPages.clear()
    expect(await service.at(['cigar-journal'])).toMatchObject({ complete: true, unheld: 0, numbers: { entries: 5 } })
    expect(cold).toHaveLength(1)
  })

  it('never take the layer the journal carries in a cold entry page\'s place: that is the stale version', async () => {
    const world = new World()
    const { heads } = await fiveSmokes(world)
    const [first, edited, old] = heads as [string, string, string, string, string]
    await world.journal(['cigar-journal'], [
      { name: 'padron-2026-12-01-a1b2c3', slots: { [JOURNAL_SLOT]: [first] } },
      { name: 'oliva-2026-12-02-d4e5f6', slots: { [JOURNAL_SLOT]: [old, edited] }, carried: { [JOURNAL_SLOT]: [old] } },
    ])
    const cold: string[][] = []
    const service = new JournalNumbersService(world.hive, list => { cold.push([...list]) })

    world.coldPages.add('cigar-journal/oliva-2026-12-02-d4e5f6')
    expect(await journalHeads(['cigar-journal'], world.hive)).toBeNull()
    expect(await service.at(['cigar-journal'])).toBeNull()
    // Nothing was tallied from the old document, and nothing queued under the stale set's signature.
    expect(cold).toEqual([])
    expect(world.reads).toEqual([])

    world.coldPages.clear()
    expect(await journalHeads(['cigar-journal'], world.hive)).toEqual({ heads: numbersHeads([first, edited]), unlisted: 0 })
    expect((await service.at(['cigar-journal']))?.source).toBe(await numbersSource([first, edited]))
  })

  it('say so when a declared tile\'s layer is not held: left out, counted as not reached, and the rest neither queued nor called whole', async () => {
    const world = new World()
    const { heads, journals } = await fiveSmokes(world)
    await world.journal(['cigar-journal'], [
      { name: 'padron-2026-12-01-a1b2c3', slots: { [JOURNAL_SLOT]: [heads[0]!] } },
      { name: 'oliva-2026-12-02-d4e5f6', slots: { [JOURNAL_SLOT]: [heads[1]!] }, away: true },
      { name: 'davidoff-2026-12-03-0a0b0c', slots: { [JOURNAL_SLOT]: [heads[2]!] } },
    ])
    const held = [heads[0]!, heads[2]!]
    expect(await journalHeads(['cigar-journal'], world.hive)).toEqual({ heads: numbersHeads(held), unlisted: 1 })
    const cold: string[][] = []
    const service = new JournalNumbersService(world.hive, list => { cold.push([...list]) })
    const answer = await service.at(['cigar-journal'])
    expect(answer).toMatchObject({ source: await numbersSource(held), minted: false, complete: false, unheld: 1 })
    expect(answer?.numbers).toEqual(tallyJournals([journals[0]!, journals[2]!]))
    expect(cold).toEqual([])

    // The same two entries asked for by themselves are a whole set, and may be kept; the journal is still not whole.
    expect(await new JournalNumbersService(world.hive).mint(held)).toBe('minted')
    expect(await service.at(['cigar-journal'])).toMatchObject({ minted: true, complete: false, unheld: 1 })

    // A journal adopted without any of its entries has entries: it is never answered as an empty journal.
    const adopted = new World()
    await adopted.journal(['cigar-journal'], [{ name: 'padron-2026-12-01-a1b2c3', slots: { [JOURNAL_SLOT]: [heads[0]!] }, away: true }])
    const bare: NumbersAsked | null = await new JournalNumbersService(adopted.hive).at(['cigar-journal'])
    expect(bare).toEqual({ source: null, numbers: noNumbers(), minted: false, complete: false, unheld: 1 })
    expect(numbersLines(bare!.numbers, {}, bare!.unheld).map(line => line.key)).toEqual([NUMBERS_KEYS.unread])
  })

  it('are unknown when the journal\'s list of children is not held, or the walk down to its tile meets a layer that is not', async () => {
    const world = new World()
    const { heads } = await fiveSmokes(world)
    await world.journal(['cigar-journal'], [{ name: 'padron-2026-12-01-a1b2c3', slots: { [JOURNAL_SLOT]: [heads[0]!] } }], true)
    expect(await journalHeads(['cigar-journal'], world.hive)).toEqual({ heads: [heads[0]], unlisted: 0 })
    world.resources.delete(world.pages.get('cigar-journal')!['children'] as string)
    expect(await journalHeads(['cigar-journal'], world.hive)).toBeNull()
    expect(await new JournalNumbersService(world.hive).at(['cigar-journal'])).toBeNull()

    // No page of its own, and the one tile under the root is a layer this device does not hold: it may be the journal.
    const walk = new World()
    await walk.journal([], [{ name: 'cigar-journal', carried: { [JOURNAL_SLOT]: [heads[0]!] }, away: true }])
    expect(await journalHeads(['cigar-journal'], walk.hive)).toBeNull()
    // Every tile under the root is held and none is the journal: there is no such tile.
    const plain = new World()
    await plain.journal([], [{ name: 'something-else', carried: {} }])
    expect(await journalHeads(['cigar-journal'], plain.hive)).toEqual(none)
  })
})

// ── the bee ─────────────────────────────────────────────────────────────────

/** The hive's IoC as far as a bee asks of it: the first registration of a key wins. */
function standInIoc() {
  const services = new Map<string, unknown>()
  return {
    services,
    register(key: string, value: unknown): void { if (!services.has(key)) services.set(key, value) },
    get: (key: string): unknown => services.get(key),
    has: (key: string): boolean => services.has(key),
    whenReady(key: string, then: (value: unknown) => void): void { if (services.has(key)) then(services.get(key)) },
  }
}

describe('the numbers\' bee', () => {
  const BEE_KEY = '@revolucionstyle.com/JournalNumbersDrone'
  let ioc: ReturnType<typeof standInIoc>
  let world: World
  const before = (globalThis as { ioc?: unknown }).ioc

  beforeEach(async () => {
    vi.resetModules()
    ioc = standInIoc()
    world = new World()
    ioc.register('@diamondcoreprocessor.com/HistoryService', world.history)
    ioc.register('@hypercomb.social/Store', world.store)
    ;(globalThis as { ioc?: unknown }).ioc = ioc
    await import('./journal-numbers.drone.js')
  })
  afterEach(() => { (globalThis as { ioc?: unknown }).ioc = before })

  type Bee = {
    optimize(): Promise<void>
    pulse(grammar: string): Promise<void>
    enqueue(heads: unknown): void
    readonly pendingCount: number
    readonly lastPass: readonly string[]
    renders?: unknown
    wakesOn?: unknown
  }
  const bee = (): Bee => ioc.get(BEE_KEY) as Bee
  const reader = (): JournalNumbersReader => ioc.get(JOURNAL_NUMBERS_SERVICE_KEY) as JournalNumbersReader

  it('registers itself and the reading half only: nothing reachable through IoC can write the pool', () => {
    expect(bee()).toBeDefined()
    expect(Object.keys(reader()).sort()).toEqual(['at', 'of', 'read'])
    expect((reader() as unknown as { mint?: unknown }).mint).toBeUndefined()
    expect(Object.isFrozen(reader())).toBe(true)
    expect(journalNumbersReader(new JournalNumbersService({}))).not.toHaveProperty('mint')
    // Awake from startup, so a surface that loads later finds the reader here.
    expect(bee().renders).toBeUndefined()
    expect(bee().wakesOn).toBeUndefined()
  })

  it('costs nothing with nothing pending, and does nothing when pulsed', async () => {
    await bee().optimize()
    await bee().pulse('journal')
    expect(world.reads).toEqual([])
    expect(world.writes).toEqual([])
    expect(world.made).toEqual([])
  })

  it('keeps what a reader had to derive cold, in the optimize pass and nowhere else', async () => {
    const { heads, journals } = await fiveSmokes(world)
    const source = (await numbersSource(heads))!
    const cold = await reader().of(heads)
    expect(cold.minted).toBe(false)
    expect(bee().pendingCount).toBe(1)
    expect(world.writes).toEqual([])

    await bee().optimize()
    expect(bee().lastPass).toEqual(['minted'])
    expect(bee().pendingCount).toBe(0)
    expect(world.writes).toEqual([{ meaning: JOURNAL_DERIVED_MEANING, subKey: source, keep: 'current' }])
    expect(world.truth).toEqual([])

    world.reads.length = 0
    const warm = await reader().of(heads)
    expect(warm).toEqual({ ...cold, minted: true })
    expect(warm.numbers).toEqual(tallyJournals(journals))
    expect(world.reads).toEqual([])
    expect(bee().pendingCount).toBe(0)
  })

  it('takes only sets of signatures at its door, one entry a source, a few a pass, and lets the oldest go past its cap', async () => {
    const { SOURCES_PER_PASS, SOURCES_WAITING_MOST } = await import('./journal-numbers.drone.js')
    for (const not of [undefined, null, 'x', 7, {}, [], ['padron'], [7]]) bee().enqueue(not)
    expect(bee().pendingCount).toBe(0)

    const { heads } = await fiveSmokes(world)
    bee().enqueue(heads)
    bee().enqueue([...heads].reverse())
    expect(bee().pendingCount).toBe(1)

    // An entry not held: the pass leaves it unrecorded and drops it from the queue.
    bee().enqueue([await sigOf('an entry that is elsewhere')])
    bee().enqueue([heads[0]!])
    expect(bee().pendingCount).toBe(3)
    await bee().optimize()
    expect(bee().lastPass).toHaveLength(SOURCES_PER_PASS)
    expect(bee().lastPass).toEqual(['minted', 'incomplete'])
    expect(bee().pendingCount).toBe(1)
    await bee().optimize()
    expect(bee().lastPass).toEqual(['minted'])
    expect(world.writes).toHaveLength(2)

    for (let n = 0; n < SOURCES_WAITING_MOST + 5; n++) bee().enqueue([await sigOf(`source ${n}`)])
    expect(bee().pendingCount).toBe(SOURCES_WAITING_MOST)
  })

  it('writes the record again after the pool is wiped mid-session: the same bee, the same bytes', async () => {
    const { heads } = await fiveSmokes(world)
    const source = (await numbersSource(heads))!
    bee().enqueue(heads)
    await bee().optimize()
    expect(bee().lastPass).toEqual(['minted'])
    const minted = world.record(source)!.slice()
    expect((await reader().of(heads)).minted).toBe(true)

    // The whole pool is dropped while the bee lives on, as a wipe-safe pool may be at any time.
    world.pools.clear()
    expect(await reader().read(source)).toBeNull()
    const cold = await reader().of(heads)
    expect(cold.minted).toBe(false)
    expect(bee().pendingCount).toBe(1)
    await bee().optimize()
    expect(bee().lastPass).toEqual(['minted'])
    expect(world.writes).toHaveLength(2)
    expect(spelled(world.record(source))).toBe(spelled(minted))
    expect(await reader().of(heads)).toEqual({ ...cold, minted: true })
  })

  it('is not handed a source it could not keep: an entry refused or not reached is answered and never queued', async () => {
    const { heads } = await fiveSmokes(world)
    const junk = await world.hold(encoder.encode('not an entry'))
    expect((await reader().of([...heads, junk])).numbers.refused).toBe(1)
    expect((await reader().of([...heads, await sigOf('an entry that is elsewhere')])).complete).toBe(false)
    expect(bee().pendingCount).toBe(0)
    // Put at the door all the same, it is left absent.
    bee().enqueue([...heads, junk])
    await bee().optimize()
    expect(bee().lastPass).toEqual(['incomplete'])
    expect(world.writes).toEqual([])
  })
})

// ── how the numbers are said ────────────────────────────────────────────────

describe('how the numbers are said', () => {
  const english = (fragment as Record<string, Record<string, string>>)['en']!

  /** A line in English, as the language service would say it: the counted form, holes filled. */
  const said = (line: { key: string; params: Readonly<Record<string, string | number>> }): string => {
    const count = line.params['count']
    const counted = `${line.key}.${count === 1 ? 'one' : 'other'}`
    const key = typeof count === 'number' && english[counted] !== undefined ? counted : line.key
    const text = english[key]
    if (text === undefined) throw new Error(`no word for ${key}`)
    return text.replace(/\{([A-Za-z0-9_]+)\}/g, (hole, name: string) => String(line.params[name] ?? hole))
  }

  it('says a journal\'s numbers in the order a person reads them, and a figure of nothing is not a line', async () => {
    const { journals } = await fiveSmokes()
    const lines = numbersLines(tallyJournals(journals), {
      locale: 'en-GB',
      timeZone: 'UTC',
      rating: word => ({ overall: 'Overall', draw: 'Draw' } as Record<string, string>)[word] ?? '',
    })
    expect(lines.map(said)).toEqual([
      '5 entries',
      'Since 1 Jan 1970',
      '3 different cigars',
      '3 h 15 min of burn time',
      '65 min a smoke, on average',
      'Longest burn: 90 min',
      'Draw: 4 of 5, on average',
      'Overall: 4 of 5, on average',
      '2 sheets with words',
      '3 pictures',
    ])
    const one = await smoke({ when: 86_400, minutes: 40, ratings: { 'after-taste': 3 } })
    expect(numbersLines(tallyJournals([one.journal]), { locale: 'en-GB', timeZone: 'UTC' }).map(said)).toEqual([
      '1 entry',
      'Since 2 Jan 1970',
      '40 min of burn time',
      '40 min a smoke, on average',
      // A rating nobody named is said by its own word, never by a key.
      'after-taste: 3 of 5, on average',
    ])
  })

  it('says a mean in the reader\'s own number format, and survives a locale the platform does not know', async () => {
    const a = await smoke({ when: 10, ratings: { overall: 4 } })
    const b = await smoke({ when: 20, ratings: { overall: 5 } })
    const numbers = tallyJournals([a.journal, b.journal])
    const mean = (locale: string): string | number | undefined =>
      numbersLines(numbers, { locale, timeZone: 'UTC' }).find(line => line.key === NUMBERS_KEYS.rating)?.params['mean']
    expect(mean('en')).toBe('4.5')
    expect(mean('de')).toBe('4,5')
    expect(typeof mean('not a locale')).toBe('string')
  })

  it('says there is nothing yet, and what could not be read', async () => {
    expect(numbersLines(noNumbers()).map(said)).toEqual(['Your numbers begin with your first entry.'])
    // An entry that could not be read is still an entry: "nothing yet" is never said over one.
    expect(numbersLines({ ...noNumbers(), refused: 1 }, {}, 2).map(said)).toEqual([
      '3 entries could not be read on this device and are left out.',
    ])
    const one = await smoke({ when: 10 })
    expect(numbersLines(tallyJournals([one.journal]), { locale: 'en', timeZone: 'UTC' }, 1).map(said).at(-1))
      .toBe('1 entry could not be read on this device and is left out.')
  })

  it('says the favourites under their headings, by the names the caller knows, and never a signature', async () => {
    const { A, B, journals } = await fiveSmokes()
    const numbers = tallyJournals(journals)
    const names = (table: Record<string, string>) => (key: string): string => table[key] ?? ''
    const sections = favouriteSections(numbers, {
      top: 2,
      cigar: sig => (sig === A ? 'Padrón 1964 Torpedo' : sig === B ? '  ' : ''),
      aspect: names({ flavour: 'Flavour', pairing: 'Pairing' }),
      answer: (_word, stored) => names({ cedar: 'Cedar', 'dark rum': 'Dark rum' })(stored),
      setting: names({ 'daylight-desk': 'The daylight desk' }),
    })
    expect(sections.map(section => [section.of, section.word, said(section.heading), section.lines.map(said)])).toEqual([
      // B is second by rank, but the caller has no name for it: left out, never printed as hex.
      ['cigars', undefined, 'Cigars you return to', ['Padrón 1964 Torpedo, 2 times']],
      ['aspect', 'flavour', 'Flavour, most often', ['Cedar, 3 times', 'leather, once']],
      ['aspect', 'pairing', 'Pairing, most often', ['Dark rum, 2 times']],
      ['settings', undefined, 'Rooms you write in', ['The daylight desk, 2 times', 'evening-lounge, once']],
    ])
    // With no names at all: words are said as they are, and no list of cigars is shown.
    const bare = favouriteSections(numbers)
    expect(bare.map(section => section.of)).toEqual(['aspect', 'aspect', 'settings'])
    for (const section of bare) for (const line of [section.heading, ...section.lines]) expect(said(line)).not.toMatch(/[0-9a-f]{64}/)
    // A kept room is a record's signature: said only when the caller names it.
    const kept = await sigOf('a kept room')
    const there = await smoke({ when: 10, setting: kept })
    expect(favouriteSections(tallyJournals([there.journal]))).toEqual([])
    expect(favouriteSections(tallyJournals([there.journal]), { setting: () => 'My terrace' })[0]!.lines.map(said)).toEqual(['My terrace, once'])
    expect(favouriteSections(noNumbers())).toEqual([])
  })

  it('owes no word it does not have: every key it can say is in the fragment, and every key in the fragment can be said', () => {
    const counted = new Set(NUMBERS_COUNTED_KEYS)
    const sayable = Object.values(NUMBERS_KEYS).flatMap(key => (counted.has(key) ? [`${key}.one`, `${key}.other`] : [key]))
    expect([...sayable].sort()).toEqual(Object.keys(english).sort())
    for (const key of Object.keys(english)) expect(key.startsWith('journal.stats.'), key).toBe(true)
  })

  it('has its fragment whole in every locale the shell ships', () => {
    expect(fragmentProblems(fragment, shippedLocales(paths.catalogs))).toEqual([])
  })
})

// ── the folder's barrel ─────────────────────────────────────────────────────

describe('the folder\'s barrel', () => {
  // The generator re-exports every loose file of a folder flat (`export * from`), so two files that
  // declare one exported name break the barrel, and with it the essentials typecheck and build.
  it('can re-export every file flat: no exported name is declared by two of the folder\'s files', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const declared = /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|var|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm
    const listed = /^export\s+(?:type\s+)?\{([^}]*)\}/gm
    const files = readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts') && name !== 'index.ts')
    expect(files.length).toBeGreaterThanOrEqual(4)
    const owners = new Map<string, string[]>()
    for (const file of files) {
      const source = readFileSync(join(here, file), 'utf8')
      const names = new Set<string>()
      for (const match of source.matchAll(declared)) names.add(match[1]!)
      for (const match of source.matchAll(listed)) {
        for (const part of match[1]!.split(',')) {
          const name = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/).pop()
          if (name) names.add(name)
        }
      }
      for (const name of names) owners.set(name, [...(owners.get(name) ?? []), file])
    }
    // The pattern does find the exports (a pattern that matched nothing would pass for the wrong reason).
    expect(owners.get('JournalNumbersService')).toEqual(['journal-numbers.service.ts'])
    expect(owners.get('NumbersAnswer')).toEqual(['journal-numbers.ts'])
    expect(owners.get('NumbersAsked')).toEqual(['journal-numbers.service.ts'])
    expect(owners.size).toBeGreaterThan(30)
    expect([...owners].filter(([, at]) => at.length > 1)).toEqual([])
  })
})
