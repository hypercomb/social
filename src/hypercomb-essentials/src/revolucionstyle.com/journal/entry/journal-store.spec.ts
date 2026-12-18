// revolucionstyle.com/journal/entry/journal-store.spec.ts
//
// WHERE AN ENTRY IS KEPT. The store reads the `journal` slot first and the old
// page as a fallback, writes forward only through one commit that names only
// its own slot, never writes an unchanged entry again, never commits an empty
// slot, refuses what the format refuses before anything is written, and never
// lets the old page stand in for an entry that exists. It reads the first note
// last, reads a page's lines as answers only for words it is told are aspects,
// answers unread (never none) when a read fails, writes over nothing it could
// not read, and answers kept only when the head names what it committed.
//
// THE COVER BESIDE IT (W3-R08). A picture is named as the cover of the
// document the tile holds now, in a slot of its own and by one commit naming
// only that slot; it is answered only while it is of that document and its
// picture is held; and no read or keep of the entry asks for it.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignatureService, healLegacyLayer, isMetaEnvelope, metaPayloadOf, type MetaEnvelope } from '@hypercomb/core'
import type { StarterList } from '../choices/choice-list.js'
import { JOURNAL_COVER_SLOT, makeJournalCover, parseJournalCover } from './journal-cover.js'
import { JOURNAL_SLOT, journalDocumentBytes, parseJournalDocument } from './journal-document.js'
import { JournalStore, LEGACY_PAGE_SLOT, coverOfLayer, keptText, readPage, type EntryHive } from './journal-store.js'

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
      // An ArrayBuffer from any realm: jsdom's and Node's are not one class.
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
  async text(): Promise<string> { return new TextDecoder().decode(this.bytes) }
}

type Layer = { name: string; [slot: string]: unknown }
const pathOf = (segments: readonly string[]): string => segments.join('/')

interface Commit { segments: string[]; layer: Record<string, unknown>; nameSlots: ReadonlySet<string> | undefined }

/** History, store and committer over one table of layers by path; the committer drops an empty slot array, as the real one does. */
class Hive {
  readonly layers = new Map<string, Layer>()
  readonly resources = new Map<string, Uint8Array>()
  readonly locations = new Map<string, string>()
  readonly puts: string[] = []
  readonly commits: Commit[] = []
  /** The next put answers this signature instead of its own. */
  lie: string | undefined
  /** The next commit throws. */
  failing: Error | undefined
  /** Commits wait for this. */
  gate: Promise<void> = Promise.resolve()
  /** Commits resolve without writing, as the real committer does while the history is rewound or a preview shows. */
  skipping = false
  /** Reading these resources throws, as a store failing for a moment does. */
  readonly broken = new Set<string>()
  /** Reading a layer throws. */
  layersBroken = false
  /** First notes by path, as NotesService answers them. */
  readonly notes = new Map<string, string>()
  /**
   * The LIVE hive's shape: the commit wraps every slot reference in a meta
   * envelope with core's own healer (HistoryService.commitLayer), so the slot
   * names the envelope, and the store's read follows an envelope to the
   * resource it names, as the runtime Store's `getResource` does.
   */
  wrapping = false

  #envelope(sig: string): MetaEnvelope | null {
    const bytes = this.resources.get(sig)
    if (!bytes) return null
    try { const parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown; return isMetaEnvelope(parsed) ? parsed : null } catch { return null }
  }

  /** A slot's value as the history writes it: each reference wrapped, when the hive wraps. */
  async #written(slot: string, value: unknown): Promise<unknown> {
    if (!this.wrapping || !Array.isArray(value)) return value
    const healed = await healLegacyLayer({ name: '', [slot]: value }, {
      sign: sha,
      readMeta: async sig => this.#envelope(sig),
      materialize: async record => { if (record.kind === 'meta') this.resources.set(record.sig, record.bytes) },
    })
    return healed.layer[slot]
  }

  /** The signature a slot reaches last: through its envelope when it names one. */
  reaches(held: unknown): string | undefined {
    const last = Array.isArray(held) ? held.at(-1) : held
    if (typeof last !== 'string') return undefined
    const envelope = this.#envelope(last)
    return envelope ? metaPayloadOf(envelope)?.sig : last
  }

  tile(segments: readonly string[], slots: Record<string, unknown> = {}): this {
    const path = pathOf(segments)
    this.layers.set(path, { name: segments.at(-1) ?? '', ...this.layers.get(path), ...slots })
    return this
  }

  async hold(text: string): Promise<string> {
    const bytes = encoder.encode(text)
    const sig = await sha(bytes)
    this.resources.set(sig, bytes)
    return sig
  }

  async page(segments: readonly string[], words: string): Promise<string> {
    const sig = await this.hold(words)
    this.tile(segments, { [LEGACY_PAGE_SLOT]: [sig] })
    return sig
  }

  layer(segments: readonly string[]): Layer | undefined {
    const layer = this.layers.get(pathOf(segments))
    return layer ? { ...layer } : undefined
  }

  readonly services: EntryHive = {
    history: {
      sign: async lineage => {
        const path = pathOf(lineage.explorerSegments())
        const sig = await sha(encoder.encode(`location:${path}`))
        this.locations.set(sig, path)
        return sig
      },
      currentLayerAt: async location => {
        if (this.layersBroken) throw new Error('the layer could not be read')
        const path = this.locations.get(location)
        const layer = path === undefined ? undefined : this.layers.get(path)
        return layer ? { ...layer } : null
      },
    },
    store: {
      putResource: async blob => {
        const bytes = (blob as unknown as BytesBlob).bytes
        const sig = this.lie ?? await sha(bytes)
        this.lie = undefined
        this.resources.set(sig, bytes)
        this.puts.push(sig)
        return sig
      },
      getResource: async sig => {
        if (this.broken.has(sig)) throw new Error('the store could not answer')
        const envelope = this.wrapping ? this.#envelope(sig) : null
        const bytes = this.resources.get(envelope ? metaPayloadOf(envelope)?.sig ?? sig : sig)
        return bytes ? new BytesBlob([bytes]) as unknown as Blob : null
      },
    },
    committer: {
      update: async (segments, layer, nameSlots) => {
        await this.gate
        if (this.failing) { const error = this.failing; this.failing = undefined; throw error }
        if (this.skipping) return 'f'.repeat(64)
        this.commits.push({ segments: [...segments], layer: { ...layer }, nameSlots })
        const path = pathOf(segments)
        const target: Layer = { ...(this.layers.get(path) ?? { name: String(layer.name ?? '') }) }
        for (const [slot, given] of Object.entries(layer)) {
          if (slot === 'name' || given === undefined) continue
          const value = await this.#written(slot, given)
          if (value === null || (Array.isArray(value) && value.length === 0)) delete target[slot]
          else target[slot] = Array.isArray(value) ? [...value] : value
        }
        this.layers.set(path, target)
        return 'f'.repeat(64)
      },
    },
    notes: {
      getNotesAtSegments: async segments => {
        const text = this.notes.get(pathOf(segments))
        return text === undefined ? [] : [{ id: 'n1', text }, { id: 'n2', text: 'A later note.' }]
      },
    },
  }
}

/** The words a caller says are aspects: the seals' parts, folded. */
const ASPECTS = new Set(['flavour', 'strength', 'draw', 'burn', 'vitola'])
const known = (word: string): boolean => ASPECTS.has(word)

const JOURNAL = ['cigar-journal']
const ENTRY = ['cigar-journal', 'padron-1964-2026-12-08-a1b2']
const SCROLL = [...ENTRY, 'scroll']
const WHEN = 1_765_152_000

/** Salts in order, each 32 hex, so a test can say which document is which. */
const salts = () => {
  let n = 0
  return () => (++n).toString(16).padStart(32, '0')
}

let hive: Hive
let store: JournalStore

beforeEach(() => {
  vi.stubGlobal('Blob', BytesBlob)
  hive = new Hive()
  store = new JournalStore(hive.services, { salt: salts() })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

// ── reading ─────────────────────────────────────────────────────────────────

describe('reading an entry', () => {
  it('reads none where nothing is kept, and none where there is no hive', async () => {
    hive.tile(ENTRY)
    expect(await store.read(ENTRY)).toEqual({ from: 'none' })
    expect(await new JournalStore(() => undefined).read(ENTRY)).toEqual({ from: 'none' })
  })

  it('reads the entry its slot names, with its words', async () => {
    const kept = await store.keep(ENTRY, { fields: { when: WHEN, aspects: { flavour: ['cedar'] } }, text: 'A long, even burn.' })
    expect(kept.ok).toBe(true)
    const read = await store.read(ENTRY)
    expect(read.from).toBe('journal')
    if (read.from !== 'journal' || !kept.ok) return
    expect(read.sig).toBe(kept.sig)
    expect(read.text).toBe('A long, even burn.')
    expect(read.wordsHeld).toBe(true)
    expect(read.journal.aspects).toEqual({ flavour: ['cedar'] })
    expect(read.journal.when).toBe(WHEN)
  })

  it('reads the slot\'s LAST signature: newest last', async () => {
    const first = await store.keep(ENTRY, { fields: { when: WHEN } })
    const second = await store.keep(ENTRY, { fields: { when: WHEN, minutes: 50 } })
    if (!first.ok || !second.ok) throw new Error('not kept')
    hive.tile(ENTRY, { [JOURNAL_SLOT]: [first.sig, second.sig] })
    const read = await store.read(ENTRY)
    expect(read.from === 'journal' && read.sig).toBe(second.sig)
  })

  it('says when the entry\'s words are not held, and reads the rest', async () => {
    const kept = await store.keep(ENTRY, { fields: { when: WHEN }, text: 'Cedar.' })
    if (!kept.ok) throw new Error('not kept')
    hive.resources.delete(kept.journal.words!)
    const read = await store.read(ENTRY)
    expect(read).toMatchObject({ from: 'journal', text: '', wordsHeld: false })
  })

  it('answers unread, never the old page, when the slot names a document it cannot read', async () => {
    await hive.page(ENTRY, 'The old words')
    const missing = 'e'.repeat(64)
    hive.tile(ENTRY, { [JOURNAL_SLOT]: [missing] })
    expect(await store.read(ENTRY)).toMatchObject({ from: 'unread', sig: missing, refusal: { code: 'unread' } })

    const garbage = await hive.hold('{"journal":1}')
    hive.tile(ENTRY, { [JOURNAL_SLOT]: [garbage] })
    expect(await store.read(ENTRY)).toMatchObject({ from: 'unread', sig: garbage, refusal: { code: 'when' } })
  })

  it('answers unread, never none, when reading fails: a caller must not start afresh over an entry it only failed to read', async () => {
    const kept = await store.keep(ENTRY, { fields: { when: WHEN }, text: 'Cedar.' })
    if (!kept.ok) throw new Error('not kept')
    hive.broken.add(kept.sig)
    expect(await store.read(ENTRY)).toMatchObject({ from: 'unread', sig: kept.sig, refusal: { code: 'unread' } })
    hive.broken.clear()
    hive.layersBroken = true
    const read = await store.read(ENTRY)
    expect(read).toMatchObject({ from: 'unread', refusal: { code: 'unread' } })
    expect(read.from === 'unread' && read.sig).toBeUndefined()
  })
})

describe('reading the old place', () => {
  it('reads the page slot when there is no journal slot: its words, its aspect lines, its first line', async () => {
    const pageSig = await hive.page(ENTRY, 'Padron 1964 Anniversary\nFlavour: cedar, leather\nStrength: medium\n\nA slow draw.  \n')
    const read = await store.read(ENTRY, { known })
    expect(read).toEqual({
      from: 'page',
      at: ENTRY,
      pageSig,
      text: 'Padron 1964 Anniversary\nFlavour: cedar, leather\nStrength: medium\n\nA slow draw.',
      held: true,
      named: 'Padron 1964 Anniversary',
      aspects: { flavour: ['cedar', 'leather'], strength: ['medium'] },
    })
  })

  it('looks in the places it is told, in order, the first with a page winning', async () => {
    hive.tile(ENTRY)
    await hive.page(JOURNAL, 'Burn: even')
    await hive.page(SCROLL, 'Draw: open')
    expect(await store.read(ENTRY, { pages: [SCROLL, JOURNAL], known })).toMatchObject({ from: 'page', at: SCROLL, aspects: { draw: ['open'] } })
    expect(await store.read(ENTRY, { pages: [ENTRY, JOURNAL], known })).toMatchObject({ from: 'page', at: JOURNAL, aspects: { burn: ['even'] } })
  })

  it('reads an old page\'s lines as prose when not told which words are aspects', async () => {
    await hive.page(ENTRY, 'Notes: lovely, slow\nFlavour: cedar')
    expect(await store.read(ENTRY)).toMatchObject({ from: 'page', text: 'Notes: lovely, slow\nFlavour: cedar', aspects: {} })
  })

  it('reads an emptied page as empty, not missing: the next place is not asked', async () => {
    hive.tile(ENTRY)
    await hive.page(SCROLL, '')
    await hive.page(JOURNAL, 'Words that are not this entry\'s')
    expect(await store.read(ENTRY, { pages: [SCROLL, JOURNAL] })).toMatchObject({ from: 'page', at: SCROLL, text: '', held: true, aspects: {} })
  })

  it('reads a page whose words are not held as an empty page that is not held', async () => {
    hive.tile(ENTRY, { [LEGACY_PAGE_SLOT]: ['d'.repeat(64)] })
    expect(await store.read(ENTRY)).toMatchObject({ from: 'page', text: '', held: false })
  })

  it('reads English display text as a starter value\'s id, through the list handed in', async () => {
    await hive.page(ENTRY, 'Strength: Mild to medium\nVitola: Petit Corona')
    const strength: StarterList = { kind: 'choice-list', word: 'strength', values: [{ id: 'mild-medium', was: ['Mild to medium'] } as never] }
    const vitola: StarterList = { kind: 'choice-list', word: 'vitola', values: [{ id: 'petit-corona' } as never] }
    const lists: Record<string, StarterList> = { strength, vitola }
    const read = await store.read(ENTRY, { known, listOf: word => lists[word] })
    expect(read).toMatchObject({ from: 'page', aspects: { strength: ['mild-medium'], vitola: ['petit-corona'] } })
  })

  it('never writes while it reads', async () => {
    await hive.page(ENTRY, 'Flavour: cedar')
    await store.read(ENTRY)
    hive.notes.set(pathOf(SCROLL), 'Flavour: pepper')
    await store.read(ENTRY, { pages: [SCROLL], known })
    expect(hive.puts).toEqual([])
    expect(hive.commits).toEqual([])
  })
})

describe('reading the oldest place: a tile\'s first note', () => {
  it('reads the first note of the first place listed when no place has a page', async () => {
    hive.tile(ENTRY)
    hive.notes.set(pathOf(SCROLL), 'Cohiba Siglo VI\nFlavour: cedar, cocoa\n\nWritten before pages.  ')
    hive.notes.set(pathOf(JOURNAL), 'Burn: even')
    const read = await store.read(ENTRY, { pages: [SCROLL, JOURNAL], known })
    expect(read).toEqual({
      from: 'note',
      at: SCROLL,
      text: 'Cohiba Siglo VI\nFlavour: cedar, cocoa\n\nWritten before pages.',
      named: 'Cohiba Siglo VI',
      aspects: { flavour: ['cedar', 'cocoa'] },
    })
  })

  it('reads the tile it is told, and none when that tile has no note', async () => {
    hive.tile(ENTRY)
    hive.notes.set(pathOf(JOURNAL), 'Burn: even')
    expect(await store.read(ENTRY, { pages: [SCROLL, JOURNAL], note: JOURNAL, known })).toMatchObject({ from: 'note', at: JOURNAL, aspects: { burn: ['even'] } })
    expect(await store.read(ENTRY, { pages: [SCROLL, JOURNAL] })).toEqual({ from: 'none' })
  })

  it('is asked last: a page, and the entry itself, come before it', async () => {
    hive.notes.set(pathOf(ENTRY), 'The oldest words')
    await hive.page(ENTRY, 'The old words')
    expect(await store.read(ENTRY)).toMatchObject({ from: 'page', text: 'The old words' })
    await store.keep(ENTRY, { fields: { when: WHEN }, text: 'New words' })
    expect(await store.read(ENTRY)).toMatchObject({ from: 'journal', text: 'New words' })
  })

  it('reads none when the hive has no notes to ask', async () => {
    hive.tile(ENTRY)
    hive.notes.set(pathOf(ENTRY), 'The oldest words')
    const { notes: _notes, ...rest } = hive.services
    expect(await new JournalStore(rest).read(ENTRY)).toEqual({ from: 'none' })
  })
})

describe('readPage', () => {
  it('answers each part\'s word, as a tile of that name folds, and its answers once each however spelled', () => {
    const read = readPage('Flavour: Dark Rum, dark rum, cedar\nFLAVOUR: Cedar , pepper', { known })
    expect(read).toEqual({ aspects: { flavour: ['Dark Rum', 'cedar', 'pepper'] } })
    expect('named' in read).toBe(false)
  })

  it('reads a full-width colon as writeAspect does', () => {
    expect(readPage('Flavour：cedar', { known }).aspects).toEqual({ flavour: ['cedar'] })
  })

  it('a first line that is a part names nothing; a blank first line names nothing', () => {
    expect(readPage('Flavour: cedar').named).toBeUndefined()
    expect(readPage('\nFlavour: cedar').named).toBeUndefined()
    expect(readPage('  Montecristo   No. 2 ').named).toBe('Montecristo No. 2')
  })

  it('reads only the words it is told are aspects', () => {
    expect(readPage('Note: lovely\nFlavour: cedar', { known }).aspects).toEqual({ flavour: ['cedar'] })
  })

  it('reads no line as an answer when not told which words are aspects: prose stays prose', () => {
    expect(readPage('Notes: lovely, slow').aspects).toEqual({})
    expect(readPage('Flavour: cedar\nDraw: open').aspects).toEqual({})
  })

  it('never reads prose shaped like a part as an answer: a time, a note to self, a link', () => {
    const prose = 'Padron\nLit at 10:30 after dinner\nNote to self: buy more\nSee https://example.test/a'
    expect(readPage(prose, { known }).aspects).toEqual({})
    // Prose shaped like parts never pushes a real aspect out of the format's count.
    const many = Array.from({ length: 40 }, (_, n) => `Thought ${n}: yes`).join('\n')
    expect(readPage(`${many}\nFlavour: cedar`, { known }).aspects).toEqual({ flavour: ['cedar'] })
  })

  it('leaves out what the format could not keep, and an opened part with no answer', () => {
    const long = 'x'.repeat(121)
    const nul = String.fromCharCode(0)
    // Even a caller that calls every word an aspect does not get past the format.
    expect(readPage(`Flavour: ${long}, cedar, a${nul}b\nBurn: \nprototype: yes`, { known: () => true }).aspects).toEqual({ flavour: ['cedar'] })
  })

  it('is pure: the same words read the same, and the answer is frozen', () => {
    const words = 'Cohiba\nDraw: open'
    expect(readPage(words, { known })).toEqual(readPage(words, { known }))
    expect(readPage(words, { known })).toEqual({ named: 'Cohiba', aspects: { draw: ['open'] } })
    expect(Object.isFrozen(readPage(words, { known }).aspects)).toBe(true)
  })
})

// ── keeping ─────────────────────────────────────────────────────────────────

describe('keeping an entry', () => {
  it('writes the words, then the document, then ONE commit naming only the journal slot, by signature', async () => {
    hive.tile(ENTRY, { children: ['c'.repeat(64)], decor: ['b'.repeat(64)] })
    const kept = await store.keep(ENTRY, { fields: { when: WHEN }, text: 'Cedar and leather.' })
    if (!kept.ok) throw new Error('not kept')
    expect(kept.changed).toBe(true)
    const words = await sha(encoder.encode('Cedar and leather.'))
    expect(hive.puts).toEqual([words, kept.sig])
    expect(hive.commits).toHaveLength(1)
    const [commit] = hive.commits
    expect(commit.segments).toEqual(ENTRY)
    expect(commit.layer).toEqual({ name: ENTRY.at(-1), [JOURNAL_SLOT]: [kept.sig] })
    expect([...(commit.nameSlots ?? new Set(['children']))]).toEqual([])
    // Nothing else on the tile was touched.
    expect(hive.layer(ENTRY)).toMatchObject({ children: ['c'.repeat(64)], decor: ['b'.repeat(64)], [JOURNAL_SLOT]: [kept.sig] })
  })

  it('keeps the document under its own signature, spelled as the format spells it', async () => {
    const kept = await store.keep(ENTRY, { fields: { when: WHEN, ratings: { draw: 4 } } })
    if (!kept.ok) throw new Error('not kept')
    const bytes = hive.resources.get(kept.sig)!
    expect(await sha(bytes)).toBe(kept.sig)
    expect([...bytes]).toEqual([...journalDocumentBytes(kept.journal)])
    expect((await parseJournalDocument(bytes, kept.sig)).ok).toBe(true)
  })

  it('writes forward only: the old page stays as it was, and the entry reads from the new place after', async () => {
    const pageSig = await hive.page(ENTRY, 'Flavour: cedar\nOld words.')
    const kept = await store.keep(ENTRY, { fields: { when: WHEN, aspects: { flavour: ['cedar'] } }, text: 'Old words.' })
    if (!kept.ok) throw new Error('not kept')
    expect(hive.layer(ENTRY)?.[LEGACY_PAGE_SLOT]).toEqual([pageSig])
    expect(hive.commits.every(commit => !(LEGACY_PAGE_SLOT in commit.layer))).toBe(true)
    expect(await store.read(ENTRY)).toMatchObject({ from: 'journal', text: 'Old words.' })
  })

  it('an emptied sheet is an entry with no words: the old page never comes back', async () => {
    await hive.page(ENTRY, 'The old words')
    await store.keep(ENTRY, { fields: { when: WHEN }, text: 'New words' })
    const emptied = await store.keep(ENTRY, { fields: { when: WHEN, words: 'a'.repeat(64) }, text: ' \n\t ' })
    if (!emptied.ok) throw new Error('not kept')
    expect(emptied.journal.words).toBeUndefined()
    expect(await store.read(ENTRY)).toMatchObject({ from: 'journal', text: '', wordsHeld: true })
  })

  it('never commits an empty slot: every commit names exactly one document', async () => {
    await store.keep(ENTRY, { fields: { when: WHEN }, text: 'one' })
    await store.keep(ENTRY, { fields: { when: WHEN }, text: '' })
    await store.keep(ENTRY, { fields: { when: WHEN, minutes: 30 } })
    expect(hive.commits.length).toBeGreaterThan(0)
    for (const commit of hive.commits) expect(commit.layer[JOURNAL_SLOT]).toHaveLength(1)
  })

  it('keeps the sheet\'s words as a page is kept: line feeds only, no trailing whitespace', async () => {
    const kept = await store.keep(ENTRY, { fields: { when: WHEN }, text: 'one\r\ntwo  \r\n\r\n' })
    if (!kept.ok) throw new Error('not kept')
    expect(new TextDecoder().decode(hive.resources.get(kept.journal.words!)!)).toBe('one\ntwo')
    expect(keptText('a\rb \n')).toBe('a\nb')
  })

  it('does not write an unchanged entry again under a new salt', async () => {
    const first = await store.keep(ENTRY, { fields: { when: WHEN, aspects: { draw: ['open'] } }, text: 'Same.' })
    if (!first.ok) throw new Error('not kept')
    const puts = hive.puts.length
    const again = await store.keep(ENTRY, { fields: { ...first.journal }, text: 'Same.' })
    expect(again).toEqual({ ok: true, changed: false, sig: first.sig, journal: first.journal })
    expect(hive.puts).toHaveLength(puts)
    expect(hive.commits).toHaveLength(1)
  })

  it('draws a new salt for every changed document, whatever salt it was handed', async () => {
    const first = await store.keep(ENTRY, { fields: { when: WHEN } })
    const second = await store.keep(ENTRY, { fields: { when: WHEN, minutes: 40, salt: 'f'.repeat(32) } })
    if (!first.ok || !second.ok) throw new Error('not kept')
    expect(first.journal.salt).toBe('1'.padStart(32, '0'))
    expect(second.journal.salt).not.toBe(first.journal.salt)
    expect(second.journal.salt).not.toBe('f'.repeat(32))
  })

  it('refuses what the format refuses, before anything is written', async () => {
    const refused = await store.keep(ENTRY, { fields: { when: WHEN, ratings: { draw: 9 } }, text: 'Fine words.' })
    expect(refused).toMatchObject({ ok: false, refusal: { code: 'rating', key: 'journal.refusal.rating' } })
    const badWords = await store.keep(ENTRY, { fields: { when: WHEN }, text: `bad${String.fromCharCode(0x202e)}words` })
    expect(badWords).toMatchObject({ ok: false, refusal: { code: 'notProse' } })
    expect(hive.puts).toEqual([])
    expect(hive.commits).toEqual([])
  })

  it('refuses the root: an entry is always a tile', async () => {
    expect(await store.keep([], { fields: { when: WHEN } })).toEqual({ ok: false, unkept: 'root' })
    expect(hive.commits).toEqual([])
  })

  it('commits nothing when the store answers another signature', async () => {
    hive.lie = '9'.repeat(64)
    expect(await store.keep(ENTRY, { fields: { when: WHEN }, text: 'words' })).toEqual({ ok: false, unkept: 'words' })
    hive.lie = undefined
    const second = new JournalStore(hive.services, { salt: salts() })
    const before = hive.puts.length
    hive.lie = '8'.repeat(64)
    expect(await second.keep(ENTRY, { fields: { when: WHEN } })).toEqual({ ok: false, unkept: 'document' })
    expect(hive.puts.length).toBe(before + 1)
    expect(hive.commits).toEqual([])
  })

  it('answers a failed commit, and the next keep still runs', async () => {
    hive.failing = new Error('the commit failed')
    expect(await store.keep(ENTRY, { fields: { when: WHEN } })).toMatchObject({ ok: false, unkept: 'commit' })
    expect(await store.keep(ENTRY, { fields: { when: WHEN } })).toMatchObject({ ok: true, changed: true })
  })

  it('answers hive when the hive is not there yet, and finds it once it is', async () => {
    let services: EntryHive | undefined
    const late = new JournalStore(() => services, { salt: salts() })
    expect(await late.keep(ENTRY, { fields: { when: WHEN } })).toEqual({ ok: false, unkept: 'hive' })
    services = hive.services
    expect(await late.keep(ENTRY, { fields: { when: WHEN } })).toMatchObject({ ok: true })
  })

  it('does not write over an entry it cannot read, unless told which one', async () => {
    const missing = 'e'.repeat(64)
    hive.tile(ENTRY, { [JOURNAL_SLOT]: [missing] })
    expect(await store.keep(ENTRY, { fields: { when: WHEN } })).toEqual({ ok: false, unkept: 'unread' })
    expect(hive.commits).toEqual([])
    expect(await store.keep(ENTRY, { fields: { when: WHEN }, over: 'd'.repeat(64) })).toEqual({ ok: false, unkept: 'unread' })
    expect(await store.keep(ENTRY, { fields: { when: WHEN }, over: missing })).toMatchObject({ ok: true, changed: true })
  })

  it('never answers kept for a commit the committer did not write: the history rewound, a preview showing', async () => {
    const first = await store.keep(ENTRY, { fields: { when: WHEN, ratings: { draw: 3 } }, text: 'First.' })
    if (!first.ok) throw new Error('not kept')
    hive.skipping = true
    expect(await store.keep(ENTRY, { fields: { when: WHEN, ratings: { draw: 5 } }, text: 'First.' })).toEqual({ ok: false, unkept: 'unlanded' })
    // The head still names the first entry, and says so.
    expect(await store.read(ENTRY)).toMatchObject({ from: 'journal', sig: first.sig, journal: { ratings: { draw: 3 } } })
    hive.skipping = false
    expect(await store.keep(ENTRY, { fields: { when: WHEN, ratings: { draw: 5 } }, text: 'First.' })).toMatchObject({ ok: true, changed: true })
  })

  it('does not write over words it never held: the sheet handed back blank is not the entry\'s words', async () => {
    const first = await store.keep(ENTRY, { fields: { when: WHEN }, text: 'Words still on their way.' })
    if (!first.ok) throw new Error('not kept')
    const wordsSig = first.journal.words!
    hive.resources.delete(wordsSig)
    expect(await store.read(ENTRY)).toMatchObject({ from: 'journal', wordsHeld: false, text: '' })
    const commits = hive.commits.length
    const puts = hive.puts.length
    expect(await store.keep(ENTRY, { fields: { when: WHEN, ratings: { draw: 4 } }, text: '' })).toEqual({ ok: false, unkept: 'unread' })
    expect(await store.keep(ENTRY, { fields: { when: WHEN, ratings: { draw: 4 } }, text: 'Other words.' })).toEqual({ ok: false, unkept: 'unread' })
    expect(hive.commits).toHaveLength(commits)
    expect(hive.puts).toHaveLength(puts)
    // A change that keeps the words it was handed by signature still lands, and keeps them.
    const rated = await store.keep(ENTRY, { fields: { when: WHEN, words: wordsSig, ratings: { draw: 4 } } })
    expect(rated).toMatchObject({ ok: true, changed: true, journal: { words: wordsSig } })
    // And a writer who says so writes over them.
    if (!rated.ok) throw new Error('not kept')
    expect(await store.keep(ENTRY, { fields: { when: WHEN }, text: '', over: rated.sig })).toMatchObject({ ok: true, changed: true })
  })

  it('does not take a head it failed to read for no entry: nothing is put, nothing committed', async () => {
    const first = await store.keep(ENTRY, { fields: { when: WHEN }, text: 'Cedar.' })
    if (!first.ok) throw new Error('not kept')
    const commits = hive.commits.length
    const puts = hive.puts.length
    hive.broken.add(first.sig)
    expect(await store.keep(ENTRY, { fields: { when: WHEN, minutes: 40 } })).toMatchObject({ ok: false, unkept: 'head' })
    hive.broken.clear()
    hive.broken.add(first.journal.words!)
    expect(await store.keep(ENTRY, { fields: { when: WHEN, minutes: 40 } })).toMatchObject({ ok: false, unkept: 'head' })
    hive.broken.clear()
    hive.layersBroken = true
    expect(await store.keep(ENTRY, { fields: { when: WHEN, minutes: 40 } })).toMatchObject({ ok: false, unkept: 'head' })
    expect(hive.commits).toHaveLength(commits)
    expect(hive.puts).toHaveLength(puts)
    hive.layersBroken = false
    expect(await store.read(ENTRY)).toMatchObject({ from: 'journal', sig: first.sig, text: 'Cedar.' })
  })

  it('keeps in the order asked, the second comparing against what the first left; a read waits for both', async () => {
    let open!: () => void
    hive.gate = new Promise<void>(done => { open = done })
    const one = store.keep(ENTRY, { fields: { when: WHEN }, text: 'first' })
    const two = store.keep(ENTRY, { fields: { when: WHEN }, text: 'first' })
    const read = store.read(ENTRY)
    expect(hive.commits).toEqual([])
    open()
    const [a, b, r] = await Promise.all([one, two, read])
    expect(a).toMatchObject({ ok: true, changed: true })
    expect(b).toMatchObject({ ok: true, changed: false })
    expect(hive.commits).toHaveLength(1)
    expect(r).toMatchObject({ from: 'journal', text: 'first' })
    await store.settled()
  })
})

// ── the live hive's shape ───────────────────────────────────────────────────

describe('in the live hive\'s shape, where the history wraps every slot reference in an envelope', () => {
  beforeEach(() => { hive.wrapping = true })

  it('a keep lands and is answered kept: the head is read by the bytes its slot reaches', async () => {
    const kept = await store.keep(ENTRY, { fields: { when: WHEN, aspects: { flavour: ['cedar'] } }, text: 'A long, even burn.' })
    expect(kept).toMatchObject({ ok: true, changed: true })
    if (!kept.ok) return
    // The commit named the document; the head's slot names the history's envelope around it.
    expect(hive.commits.map(commit => commit.layer[JOURNAL_SLOT])).toEqual([[kept.sig]])
    const slot = hive.layer(ENTRY)?.[JOURNAL_SLOT] as string[]
    expect(slot.at(-1)).not.toBe(kept.sig)
    expect(hive.reaches(slot)).toBe(kept.sig)
  })

  it('reads the entry back under the document\'s own signature, with its words', async () => {
    const kept = await store.keep(ENTRY, { fields: { when: WHEN, ratings: { draw: 4 } }, text: 'Cedar.' })
    if (!kept.ok) throw new Error('not kept')
    expect(await store.read(ENTRY)).toMatchObject({ from: 'journal', sig: kept.sig, text: 'Cedar.', wordsHeld: true, journal: { ratings: { draw: 4 } } })
  })

  it('writes an unchanged entry no second time, and a changed one once more', async () => {
    const first = await store.keep(ENTRY, { fields: { when: WHEN }, text: 'Same.' })
    if (!first.ok) throw new Error('not kept')
    expect(await store.keep(ENTRY, { fields: { ...first.journal }, text: 'Same.' })).toEqual({ ok: true, changed: false, sig: first.sig, journal: first.journal })
    expect(hive.commits).toHaveLength(1)
    const second = await store.keep(ENTRY, { fields: { when: WHEN, minutes: 45 }, text: 'Same.' })
    expect(second).toMatchObject({ ok: true, changed: true })
    if (!second.ok) return
    expect(hive.commits).toHaveLength(2)
    expect(await store.read(ENTRY)).toMatchObject({ from: 'journal', sig: second.sig, journal: { minutes: 45 } })
  })

  it('still answers unlanded for a commit the committer did not write', async () => {
    const first = await store.keep(ENTRY, { fields: { when: WHEN, ratings: { draw: 3 } } })
    if (!first.ok) throw new Error('not kept')
    hive.skipping = true
    expect(await store.keep(ENTRY, { fields: { when: WHEN, ratings: { draw: 5 } } })).toEqual({ ok: false, unkept: 'unlanded' })
    expect(await store.read(ENTRY)).toMatchObject({ from: 'journal', sig: first.sig })
  })

  it('reads unread, under what the slot holds, when the document its envelope names is not held; and writes over it only when told', async () => {
    const kept = await store.keep(ENTRY, { fields: { when: WHEN } })
    if (!kept.ok) throw new Error('not kept')
    const held = (hive.layer(ENTRY)?.[JOURNAL_SLOT] as string[]).at(-1)!
    hive.resources.delete(kept.sig)
    expect(await store.read(ENTRY)).toMatchObject({ from: 'unread', sig: held, refusal: { code: 'unread' } })
    expect(await store.keep(ENTRY, { fields: { when: WHEN, minutes: 10 } })).toEqual({ ok: false, unkept: 'unread' })
    expect(await store.keep(ENTRY, { fields: { when: WHEN, minutes: 10 }, over: held })).toMatchObject({ ok: true, changed: true })
  })
})

// ── the cover ───────────────────────────────────────────────────────────────

describe('the cover an entry carries', () => {
  /** A picture this hive holds: its bytes, kept under their signature. */
  const picture = (note = 'a picture'): Promise<string> => hive.hold(`\u0089PNG ${note}`)
  const read = (sig: string): Promise<Blob | null | undefined> => hive.services.store.getResource(sig)
  const entry = async (fields: Record<string, unknown> = {}): Promise<string> => {
    const kept = await store.keep(ENTRY, { fields: { when: WHEN, ...fields }, text: 'Cedar, and a long finish.' })
    if (!kept.ok) throw new Error('not kept')
    return kept.sig
  }

  for (const wrapping of [false, true]) {
    describe(wrapping ? 'where the history wraps every slot reference in an envelope' : 'where a slot holds the signature itself', () => {
      beforeEach(() => { hive.wrapping = wrapping })

      it('is named by one commit that names only its own slot, and read back by signature', async () => {
        const journal = await entry()
        const png = await picture()
        const before = hive.layer(ENTRY)
        const kept = await store.keepCover(ENTRY, { journal, picture: png })
        expect(kept).toMatchObject({ ok: true, changed: true, cover: { journal, picture: png } })
        if (!kept.ok) return

        const commit = hive.commits.at(-1)!
        expect(commit.segments).toEqual(ENTRY)
        expect(Object.keys(commit.layer).sort()).toEqual([JOURNAL_COVER_SLOT, 'name'])
        expect(commit.layer[JOURNAL_COVER_SLOT]).toEqual([kept.sig])
        expect(commit.nameSlots).toEqual(new Set())
        // The entry's own slot is as it was.
        expect(hive.layer(ENTRY)?.[JOURNAL_SLOT]).toEqual(before?.[JOURNAL_SLOT])

        // The slot reaches a record, and the record names the picture by signature.
        const record = hive.resources.get(hive.reaches(hive.layer(ENTRY)?.[JOURNAL_COVER_SLOT]) ?? '')
        const parsed = await parseJournalCover(record!, kept.sig)
        expect(parsed).toMatchObject({ ok: true, cover: { journal, picture: png } })
        expect(hive.resources.has(png)).toBe(true)

        expect(await store.cover(ENTRY)).toEqual(kept.cover)
        expect(await coverOfLayer(hive.layer(ENTRY), read)).toEqual(kept.cover)
        expect(await coverOfLayer(hive.layer(ENTRY), read, journal)).toEqual(kept.cover)
      })

      it('is no cover once the entry says something else, until its picture is taken again', async () => {
        const first = await entry()
        const old = await picture('of the first')
        expect(await store.keepCover(ENTRY, { journal: first, picture: old })).toMatchObject({ ok: true })
        const second = await entry({ minutes: 50 })
        expect(second).not.toBe(first)
        // The keep named only the journal slot: the old record is still in its slot, and is not shown.
        expect(hive.layer(ENTRY)?.[JOURNAL_COVER_SLOT]).toBeDefined()
        expect(await store.cover(ENTRY)).toBeNull()
        expect(await coverOfLayer(hive.layer(ENTRY), read, second)).toBeNull()

        const now = await picture('of the second')
        expect(await store.keepCover(ENTRY, { journal: second, picture: now })).toMatchObject({ ok: true, changed: true })
        expect(await store.cover(ENTRY)).toMatchObject({ journal: second, picture: now })
      })

      it('is not named for a document the tile does not hold', async () => {
        const first = await entry()
        const png = await picture()
        await entry({ minutes: 50 })
        const commits = hive.commits.length
        expect(await store.keepCover(ENTRY, { journal: first, picture: png })).toEqual({ ok: false, unkept: 'stale' })
        expect(await store.keepCover(JOURNAL, { journal: first, picture: png })).toEqual({ ok: false, unkept: 'stale' })
        expect(hive.commits).toHaveLength(commits)
        expect(await store.cover(ENTRY)).toBeNull()
      })

      it('is not written twice: the same picture of the same entry is one record', async () => {
        const journal = await entry()
        const png = await picture()
        const first = await store.keepCover(ENTRY, { journal, picture: png })
        const commits = hive.commits.length, puts = hive.puts.length
        const again = await store.keepCover(ENTRY, { journal, picture: png })
        expect(again).toMatchObject({ ok: true, changed: false })
        expect(again.ok && first.ok && again.sig).toBe(first.ok && first.sig)
        expect(hive.commits).toHaveLength(commits)
        expect(hive.puts).toHaveLength(puts)
      })
    })
  }

  it('is not named when this hive does not hold the picture', async () => {
    const journal = await entry()
    const absent = await sha(encoder.encode('a picture nobody kept'))
    const commits = hive.commits.length
    expect(await store.keepCover(ENTRY, { journal, picture: absent })).toEqual({ ok: false, unkept: 'picture' })
    expect(hive.commits).toHaveLength(commits)
  })

  it('is no cover when its picture is no longer held, or its record is not', async () => {
    const journal = await entry()
    const png = await picture()
    const kept = await store.keepCover(ENTRY, { journal, picture: png })
    if (!kept.ok) throw new Error('not kept')
    hive.resources.delete(png)
    expect(await store.cover(ENTRY)).toBeNull()
    hive.resources.set(png, encoder.encode('\u0089PNG a picture'))
    expect(await store.cover(ENTRY)).toEqual(kept.cover)
    hive.resources.delete(kept.sig)
    expect(await store.cover(ENTRY)).toBeNull()
  })

  it('is no cover when the slot names something that is not a cover record', async () => {
    const journal = await entry()
    const png = await picture()
    hive.tile(ENTRY, { [JOURNAL_COVER_SLOT]: [png] })
    expect(await store.cover(ENTRY)).toBeNull()
    // A record of another entry, set there by hand, is not this one's cover either.
    const other = await makeJournalCover({ journal: await sha(encoder.encode('another entry')), picture: png })
    if (!other.ok) throw new Error('not made')
    hive.resources.set(other.sig, other.bytes)
    hive.tile(ENTRY, { [JOURNAL_COVER_SLOT]: [other.sig] })
    expect(await store.cover(ENTRY)).toBeNull()
    expect(await coverOfLayer(hive.layer(ENTRY), read, journal)).toBeNull()
  })

  it('refuses what is not a cover before anything is written', async () => {
    const journal = await entry()
    const puts = hive.puts.length
    expect(await store.keepCover(ENTRY, { journal, picture: 'a picture' })).toMatchObject({ ok: false, refusal: { code: 'notSignature', params: { field: 'picture' } } })
    expect(await store.keepCover(ENTRY, { journal: 'the entry', picture: await picture() })).toMatchObject({ ok: false, refusal: { code: 'notSignature', params: { field: 'journal' } } })
    expect(hive.puts).toHaveLength(puts)
  })

  it('says why the hive did not name it, and names nothing', async () => {
    const journal = await entry()
    const png = await picture()
    expect(await store.keepCover([], { journal, picture: png })).toEqual({ ok: false, unkept: 'root' })
    expect(await new JournalStore(() => undefined).keepCover(ENTRY, { journal, picture: png })).toEqual({ ok: false, unkept: 'hive' })

    hive.layersBroken = true
    expect(await store.keepCover(ENTRY, { journal, picture: png })).toMatchObject({ ok: false, unkept: 'head' })
    hive.layersBroken = false

    hive.lie = 'e'.repeat(64)
    expect(await store.keepCover(ENTRY, { journal, picture: png })).toEqual({ ok: false, unkept: 'document' })

    hive.skipping = true
    expect(await store.keepCover(ENTRY, { journal, picture: png })).toEqual({ ok: false, unkept: 'unlanded' })
    hive.skipping = false

    hive.failing = new Error('the commit failed')
    expect(await store.keepCover(ENTRY, { journal, picture: png })).toMatchObject({ ok: false, unkept: 'commit' })
    expect(await store.cover(ENTRY)).toBeNull()

    expect(await store.keepCover(ENTRY, { journal, picture: png })).toMatchObject({ ok: true, changed: true })
  })

  it('is kept in turn with the keeps: a cover asked after a keep is of what that keep left', async () => {
    const first = await entry()
    const png = await picture()
    let open!: () => void
    hive.gate = new Promise<void>(done => { open = done })
    const keeping = store.keep(ENTRY, { fields: { when: WHEN, minutes: 50 } })
    const covering = store.keepCover(ENTRY, { journal: first, picture: png })
    const reading = store.cover(ENTRY)
    open()
    expect(await keeping).toMatchObject({ ok: true, changed: true })
    // The entry had already moved on when the cover's turn came.
    expect(await covering).toEqual({ ok: false, unkept: 'stale' })
    expect(await reading).toBeNull()
  })

  it('is never asked for by a read or a keep of the entry: an entry without one is whole', async () => {
    const journal = await entry()
    const png = await picture()
    await store.keepCover(ENTRY, { journal, picture: png })
    const withCover = await store.read(ENTRY)
    delete hive.layers.get(ENTRY.join('/'))![JOURNAL_COVER_SLOT]
    expect(await store.read(ENTRY)).toEqual(withCover)
    expect(await store.cover(ENTRY)).toBeNull()
    expect(await store.cover(JOURNAL)).toBeNull()
    expect(await new JournalStore(() => undefined).cover(ENTRY)).toBeNull()
    hive.layersBroken = true
    expect(await store.cover(ENTRY)).toBeNull()
  })
})

// ── the binding rules ───────────────────────────────────────────────────────

describe('what the entry\'s files never do', () => {
  const here = dirname(fileURLToPath(import.meta.url))
  const sources = ['journal-store.ts', 'journal-cover.ts', 'entry-slot.drone.ts', 'legacy-entries.ts']
    .map(name => ({ name, code: readFileSync(join(here, name), 'utf8') }))

  it('no raw storage write: durable state goes through the store and the committer', () => {
    for (const { name, code } of sources) {
      expect(code, name).not.toMatch(/removeEntry\s*\(|createWritable\s*\(|localStorage\s*\.\s*setItem|\.setItem\s*\(|removeItem\s*\(|\.clear\s*\(\s*\)/)
    }
  })

  it('never writes the old page slot, and never edits a pool', () => {
    for (const { name, code } of sources) {
      expect(code, name).not.toMatch(/\[\s*LEGACY_PAGE_SLOT\s*\]\s*:|putPoolDoc|getPool\s*\(/)
    }
  })

  it('imports nothing from shared, web or dev', () => {
    for (const { name, code } of sources) expect(code, name).not.toMatch(/hypercomb-(shared|web|dev)|@hypercomb\/shared/)
  })
})
