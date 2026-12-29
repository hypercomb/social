// @vitest-environment node
// revolucionstyle.com/journal/clips/visitor-clips.spec.ts
//
// A visitor's clips and the entries that name them, on their own device
// (visitor-clips.ts, ../entry/visitor-entries.ts). The browser's database is
// a stand-in written here: two databases, every write and delete in the
// order it happened.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeJournalDocument } from '../entry/journal-document.js'
import type { ClipStore } from './clip-store.js'

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const utf8 = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text)
const mp4 = (fill: number, size = 64): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(size).fill(fill)
  bytes.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])
  return bytes
}
const jpeg = (fill: number): Uint8Array<ArrayBuffer> => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, fill, fill, 0xff, 0xd9])
const SALT = '0123456789abcdef0123456789abcdef'
const WHEN = 1_765_152_000
const HOME = ['journal']

// ── the browser's database, standing in ─────────────────────────────────────

type Row = Record<string, unknown>
interface Table { readonly keyPath: string; readonly rows: Map<unknown, Row> }

function standInDatabase() {
  const databases = new Map<string, Map<string, Table>>()
  const log: string[] = []
  let broken = false
  const indexedDB = {
    open(name: string) {
      const asked: { result?: unknown; onupgradeneeded?: () => void; onsuccess?: () => void; onerror?: () => void; onblocked?: () => void } = {}
      queueMicrotask(() => {
        if (broken) { asked.onerror?.(); return }
        let tables = databases.get(name)
        const fresh = !tables
        if (!tables) databases.set(name, tables = new Map())
        const held = tables
        asked.result = {
          createObjectStore: (table: string, options: { keyPath: string }) => { held.set(table, { keyPath: options.keyPath, rows: new Map() }) },
          transaction: (table: string) => {
            if (broken) throw new Error('the database is gone')
            const at = held.get(table)!
            const work: { oncomplete?: () => void; onerror?: () => void; onabort?: () => void; objectStore?: unknown } = {}
            let pending = 0
            let done = false
            const settle = (): void => queueMicrotask(() => { if (!pending && !done) { done = true; work.oncomplete?.() } })
            const ask = (act: () => unknown) => {
              const request: { result?: unknown; onsuccess?: () => void } = {}
              pending++
              queueMicrotask(() => { request.result = act(); request.onsuccess?.(); pending--; settle() })
              return request
            }
            work.objectStore = () => ({
              put: (row: Row) => ask(() => { log.push(`${name} put ${String(row[at.keyPath])}`); at.rows.set(row[at.keyPath], structuredClone(row)); return row[at.keyPath] }),
              get: (key: unknown) => ask(() => structuredClone(at.rows.get(key))),
              getAll: () => ask(() => [...at.rows.values()].map(row => structuredClone(row))),
              getAllKeys: () => ask(() => [...at.rows.keys()]),
              delete: (key: unknown) => ask(() => { log.push(`${name} delete ${String(key)}`); at.rows.delete(key) }),
              count: (key: unknown) => ask(() => (at.rows.has(key) ? 1 : 0)),
            })
            settle()
            return work
          },
        }
        if (fresh) asked.onupgradeneeded?.()
        asked.onsuccess?.()
      })
      return asked
    },
  }
  return {
    indexedDB, log,
    rows: (name: string, table: string): Row[] => [...(databases.get(name)?.get(table)?.rows.values() ?? [])],
    seed: (name: string, table: string, keyPath: string, row: Row): void => {
      const tables = databases.get(name) ?? new Map<string, Table>()
      databases.set(name, tables)
      const at = tables.get(table) ?? { keyPath, rows: new Map() }
      tables.set(table, at)
      at.rows.set(row[keyPath], row)
    },
    breakIt: (): void => { broken = true },
  }
}

// ── the visitor's desk ──────────────────────────────────────────────────────

const world = vi.hoisted(() => ({
  hive: null as unknown,
  brought: [] as { readonly journal: readonly string[]; readonly entries: readonly { readonly sig: string }[] }[],
}))

vi.mock('../entry/entry-create.js', async original => ({
  ...(await original<typeof import('../entry/entry-create.js')>()),
  liveEntryHive: () => world.hive,
  keepBrought: async (request: { journal: readonly string[]; entries: readonly { sig: string }[] }) => {
    world.brought.push(request)
    return request.entries.map((_, index) => ({ ok: true, segments: [...request.journal, `brought-${index}`] }))
  },
}))

let db: ReturnType<typeof standInDatabase>
let held: Map<string, Blob>
let layers: Map<string, Record<string, unknown>>
let store: ClipStore & { getResource(sig: string): Promise<Blob | null> }
let clips: typeof import('./clip-store.js')
let visitorClips: typeof import('./visitor-clips.js')['visitorClips']
let visitorEntries: typeof import('../entry/visitor-entries.js')['visitorEntries']

/** A page opened: what the page held in memory is gone, what the device holds is not. */
async function open(): Promise<void> {
  vi.resetModules()
  held = new Map()
  layers = new Map()
  store = {
    putResource: async blob => {
      const sig = sha256(new Uint8Array(await blob.arrayBuffer()))
      held.set(sig, blob)
      return sig
    },
    getResource: async sig => held.get(sig) ?? null,
    getResourceLocal: async sig => held.get(sig) ?? null,
  }
  world.hive = {
    history: {
      sign: async (lineage: { explorerSegments: () => readonly string[] }) => lineage.explorerSegments().join('/'),
      currentLayerAt: async (location: string) => layers.get(location) ?? null,
    },
    store,
    committer: { importTree: async () => undefined },
  }
  world.brought.length = 0
  clips = await import('./clip-store.js')
  visitorClips = (await import('./visitor-clips.js')).visitorClips
  visitorEntries = (await import('../entry/visitor-entries.js')).visitorEntries
}

beforeEach(async () => {
  db = standInDatabase()
  vi.stubGlobal('indexedDB', db.indexedDB)
  await open()
})

afterEach(() => { vi.unstubAllGlobals() })

/** Record a clip on the visitor's desk, as the sheet does. */
const record = async (fill: number): Promise<string> => {
  const kept = await clips.holdClip(
    { type: 'video/mp4', seconds: 9, still: new Blob([jpeg(fill)]) }, new Blob([mp4(fill)]),
    { store, visitor: () => true },
  )
  if (!kept.ok) throw new Error(kept.why)
  expect(kept.stays).toBe('device')
  return kept.sig
}

/** Write an entry on the desk: its document kept, its tile naming it. */
const write = async (name: string, said: string, clipsAt?: Record<string, readonly string[]>): Promise<{ route: string[]; sig: string }> => {
  const words = await store.putResource(new Blob([utf8(said)]))
  const made = await makeJournalDocument({ when: WHEN, words, ...(clipsAt ? { clips: clipsAt } : {}), salt: SALT })
  if (!made.ok) throw new Error(made.refusal.code)
  await store.putResource(new Blob([new Uint8Array(made.bytes)]))
  const route = [...HOME, name]
  layers.set(route.join('/'), { journal: [made.sig] })
  return { route, sig: made.sig }
}

/** Hold an entry and wait until its row says the document it names now. */
const hold = async (entry: { route: string[]; sig: string }): Promise<void> => {
  visitorEntries.hold(entry.route)
  await vi.waitFor(() => { expect(db.rows('hc-journal-desk', 'entries').some(row => row['sig'] === entry.sig)).toBe(true) }, { timeout: 4000, interval: 20 })
}

const entryPuts = (): string[] => db.log.filter(line => line.startsWith('hc-journal-desk put'))
const clipPuts = (): string[] => db.log.filter(line => line.startsWith('hc-journal-clips put'))

// ── the clips' own database ─────────────────────────────────────────────────

describe('a visitor\'s clips, held on their device', () => {
  it('holds a clip whole, answers it back, and lets go of it only by name', async () => {
    const clip = { sig: sha256(utf8('record')), record: utf8('record'), media: mp4(1), still: jpeg(1) }
    expect(await visitorClips.has(clip.sig)).toBe(false)
    expect(await visitorClips.hold(clip)).toBe(true)
    expect(visitorClips.failed).toBe(false)
    expect(await visitorClips.has(clip.sig)).toBe(true)
    expect(await visitorClips.held()).toEqual([clip.sig])
    const read = await visitorClips.read(clip.sig)
    expect(read && sha256(read.media)).toBe(sha256(clip.media))
    expect(read && sha256(read.still!)).toBe(sha256(clip.still))
    await visitorClips.drop('f'.repeat(64))
    expect(await visitorClips.has(clip.sig)).toBe(true)
    await visitorClips.drop(clip.sig)
    expect(await visitorClips.held()).toEqual([])
    expect(await visitorClips.read(clip.sig)).toBeNull()
  })

  it('where the browser keeps no database it says so, and never says "none"', async () => {
    db.breakIt()
    await open()
    expect(await visitorClips.hold({ sig: 'a'.repeat(64), record: utf8('r'), media: mp4(1) })).toBe(false)
    expect(visitorClips.failed).toBe(true)
    expect(await visitorClips.has('a'.repeat(64))).toBe(false)
    expect(await visitorClips.held()).toBeNull()
  })

  it('nothing in it runs by a clock', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const source = readFileSync(join(here, 'visitor-clips.ts'), 'utf8').replace(/\/\/.*$/gm, '')
    expect(source).not.toMatch(/setTimeout|setInterval|requestIdleCallback/)
  })
})

// ── the entry that names a clip ─────────────────────────────────────────────

describe('a visitor\'s entry that names a clip', () => {
  it('the clip\'s row is written before the entry\'s row, and the entry\'s row holds none of the clip', async () => {
    const clip = await record(1)
    const entry = await write('one', 'A slow one.', { final: [clip] })
    await hold(entry)

    const first = db.log.findIndex(line => line === `hc-journal-clips put ${clip}`)
    const then = db.log.findIndex(line => line.startsWith('hc-journal-desk put'))
    expect(first).toBeGreaterThanOrEqual(0)
    expect(then).toBeGreaterThan(first)

    const row = db.rows('hc-journal-desk', 'entries')[0]!
    const atoms = (row['atoms'] as { sig: string; bytes: Uint8Array<ArrayBuffer> }[])
    expect(atoms).toHaveLength(1)                         // the words, and nothing of the clip
    expect(atoms.some(atom => atom.sig === clip)).toBe(false)
    expect(atoms.reduce((size, atom) => size + atom.bytes.byteLength, 0)).toBeLessThan(64)
  })

  it('`landed` writes the hold that waits at once, answers when its row is written, and lets go of nothing', async () => {
    const clip = await record(7)
    const entry = await write('one', 'A slow one.', { 'min-25': [clip] })
    visitorEntries.hold(entry.route)
    expect(entryPuts()).toHaveLength(0)
    await visitorEntries.landed()
    expect(db.rows('hc-journal-desk', 'entries').some(row => row['sig'] === entry.sig)).toBe(true)
    expect(visitorEntries.failed).toBe(false)
    expect(await visitorClips.has(clip)).toBe(true)
    // With nothing waiting it answers at once, and writes nothing again.
    await visitorEntries.landed()
    expect(entryPuts()).toHaveLength(1)
  })

  it('an edit writes no media again', async () => {
    const clip = await record(2)
    await hold(await write('one', 'A slow one.', { final: [clip] }))
    await hold(await write('one', 'A slow one, and a long finish.', { final: [clip] }))
    await hold(await write('one', 'A slow one, and a long finish. Cedar.', { final: [clip] }))

    expect(entryPuts()).toHaveLength(3)
    expect(clipPuts()).toEqual([`hc-journal-clips put ${clip}`])
    expect(db.rows('hc-journal-clips', 'clips')).toHaveLength(1)
  })

  it('an entry brought here with a clip that has no row yet: the clip is written first, from what the page holds', async () => {
    // Kept as a hive keeps it: in the page's store only, with no row of its own.
    const kept = await clips.holdClip({ type: 'video/mp4', seconds: 4, still: new Blob([jpeg(3)]) }, new Blob([mp4(3)]), { store, visitor: () => false })
    if (!kept.ok) throw new Error(kept.why)
    expect(await visitorClips.has(kept.sig)).toBe(false)
    await hold(await write('brought', 'From the phone.', { whole: [kept.sig] }))
    expect(db.log.findIndex(line => line === `hc-journal-clips put ${kept.sig}`)).toBeLessThan(db.log.findIndex(line => line.startsWith('hc-journal-desk put')))
    const row = await visitorClips.read(kept.sig)
    expect(row && sha256(row.media)).toBe(kept.record.media)
    expect(row && sha256(row.still!)).toBe(kept.record.still)
  })

  it('after a refresh the clip is read from the device, by the name the entry holds', async () => {
    const clip = await record(4)
    await hold(await write('one', 'A slow one.', { final: [clip] }))
    await open()
    const read = await clips.readClip(clip, [], { store, visitor: () => true })
    expect(read?.type).toBe('video/mp4')
    const media = await clips.clipMedia(read!, { hosts: [], deps: { store, visitor: () => true } })
    expect(media && sha256(new Uint8Array(await media.arrayBuffer()))).toBe(read!.media)
  })
})

// ── letting go ──────────────────────────────────────────────────────────────

describe('a clip is let go only when it was taken off', () => {
  it('one an entry still names stays; one no entry names goes', async () => {
    const kept = await record(5), off = await record(6)
    await hold(await write('one', 'Two clips.', { final: [kept, off] }))
    expect(await visitorEntries.dropClips([kept, off])).toEqual([])

    // The second is taken off the entry, and the undo has passed.
    await hold(await write('one', 'One clip.', { final: [kept] }))
    expect(await visitorEntries.dropClips([kept, off])).toEqual([off])
    expect(await visitorClips.held()).toEqual([kept])
    expect(db.log.filter(line => line.includes('delete'))).toEqual([`hc-journal-clips delete ${off}`])
  })

  it('an entry on the desk names its clip before its row is written: the clip stays', async () => {
    const clip = await record(7)
    const entry = await write('one', 'Just written.', { final: [clip] })
    await hold(entry)
    const moved = await record(8)
    // The entry now names another clip; its row is a moment behind.
    await write('one', 'Just changed.', { final: [moved] })
    expect(await visitorEntries.dropClips([moved])).toEqual([])
    expect(await visitorEntries.dropClips([clip, moved])).toEqual([])   // the row still names the first
  })

  it('recorded again: asked at once, the entry\'s row is written first, and only then does the old take go', async () => {
    const first = await record(20)
    const entry = await write('one', 'The first take.', { final: [first] })
    await hold(entry)
    db.log.length = 0
    // The second take is kept in its place, and the entry is held as every keep holds it: soon, not yet.
    const second = await record(21)
    const now = await write('one', 'The first take.', { final: [second] })
    visitorEntries.hold(now.route)
    // Asked in the same breath, as the sheet asks once the entry names the new take.
    expect(await visitorEntries.dropClips([first])).toEqual([first])
    expect(await visitorClips.held()).toEqual([second])
    // The row that named the old take was written again before the take's own row went.
    const rowAt = db.log.findIndex(line => line.startsWith('hc-journal-desk put'))
    const goneAt = db.log.findIndex(line => line === `hc-journal-clips delete ${first}`)
    expect(rowAt).toBeGreaterThanOrEqual(0)
    expect(goneAt).toBeGreaterThan(rowAt)
    expect(db.rows('hc-journal-desk', 'entries').map(row => row['sig'])).toEqual([now.sig])
    // The hold that waited is not written a second time.
    await new Promise(done => setTimeout(done, 400))
    expect(entryPuts()).toHaveLength(1)
  })

  it('taken off, and its undo passed: it goes, and the take beside it stays', async () => {
    const kept = await record(22), off = await record(23)
    await hold(await write('one', 'Two takes.', { first: [kept], final: [off] }))
    const now = await write('one', 'Two takes.', { first: [kept] })
    visitorEntries.hold(now.route)
    expect(await visitorEntries.dropClips([off])).toEqual([off])
    expect(await visitorClips.held()).toEqual([kept])
  })

  it('where the entry\'s row could not be written, the old take stays: no row ever names a clip that is gone', async () => {
    const first = await record(24)
    await hold(await write('one', 'The first take.', { final: [first] }))
    const second = await record(25)
    const now = await write('one', 'The first take.', { final: [second] })
    // The entry cannot be read back just now (its tile's layer is cold): the hold writes nothing.
    const layer = layers.get(now.route.join('/'))!
    layers.delete(now.route.join('/'))
    visitorEntries.hold(now.route)
    expect(await visitorEntries.dropClips([first])).toEqual([])
    expect(await visitorClips.has(first)).toBe(true)
    layers.set(now.route.join('/'), layer)
  })

  it('a clip named by an entry in another journal on this device stays', async () => {
    const clip = await record(9)
    const elsewhere = await makeJournalDocument({ when: WHEN, clips: { whole: [clip] }, salt: SALT })
    if (!elsewhere.ok) throw new Error(elsewhere.refusal.code)
    db.seed('hc-journal-desk', 'entries', 'id', { id: 'other', home: 'another/journal', sig: elsewhere.sig, bytes: elsewhere.bytes, atoms: [], at: 1 })
    expect(await visitorEntries.dropClips([clip])).toEqual([])
  })

  it('a clip named by an entry this build cannot read stays', async () => {
    const clip = await record(10)
    const newer = utf8(`{"journal":1,"when":${WHEN},"clips":{"whole":["${clip}"]},"later":{"n":1},"salt":"${SALT}"}`)
    db.seed('hc-journal-desk', 'entries', 'id', { id: 'newer', home: HOME.join('/'), sig: sha256(newer), bytes: newer, atoms: [], at: 1 })
    expect(await visitorEntries.dropClips([clip])).toEqual([])
    expect(await visitorClips.has(clip)).toBe(true)
  })

  it('where an entry held here cannot be read at all, nothing goes', async () => {
    const clip = await record(11)
    db.seed('hc-journal-desk', 'entries', 'id', { id: 'torn', home: HOME.join('/'), sig: 'a'.repeat(64), bytes: utf8('{"journal":1,'), atoms: [], at: 1 })
    expect(await visitorEntries.dropClips([clip])).toEqual([])
    expect(await visitorClips.has(clip)).toBe(true)
  })

  it('where the entries cannot be listed, nothing goes', async () => {
    const clip = await record(12)
    db.breakIt()
    expect(await visitorEntries.dropClips([clip])).toEqual([])
  })

  it('taking an entry off lets go of none of its clips', async () => {
    const clip = await record(13)
    const entry = await write('one', 'Gone soon.', { final: [clip] })
    await hold(entry)
    await visitorEntries.drop(entry.route)
    expect(db.rows('hc-journal-desk', 'entries')).toHaveLength(0)
    expect(await visitorClips.has(clip)).toBe(true)
    // Removed for good: now it is asked for, and nothing names it.
    layers.delete(entry.route.join('/'))
    expect(await visitorEntries.dropClips([clip])).toEqual([clip])
  })
})

// ── an entry a newer version wrote ──────────────────────────────────────────

describe('an entry held here that this build cannot read', () => {
  it('is listed, left exactly as it is held, and never put back half read', async () => {
    const readable = await makeJournalDocument({ when: WHEN, salt: SALT })
    if (!readable.ok) throw new Error(readable.refusal.code)
    const field = utf8(`{"journal":1,"when":${WHEN},"later":{"n":1},"salt":"${SALT}"}`)
    const version = utf8(`{"journal":2,"when":${WHEN},"salt":"${SALT}"}`)
    const home = HOME.join('/')
    db.seed('hc-journal-desk', 'entries', 'id', { id: 'a', home, sig: readable.sig, bytes: readable.bytes, atoms: [], at: 10 })
    db.seed('hc-journal-desk', 'entries', 'id', { id: 'b', home, sig: sha256(field), bytes: field, atoms: [], at: 20 })
    db.seed('hc-journal-desk', 'entries', 'id', { id: 'c', home, sig: sha256(version), bytes: version, atoms: [], at: 30 })
    const before = structuredClone(db.rows('hc-journal-desk', 'entries'))

    expect(visitorEntries.newer(HOME)).toEqual([])
    await visitorEntries.restore(HOME)
    expect(visitorEntries.newer(HOME)).toEqual([{ sig: sha256(field), at: 20 }, { sig: sha256(version), at: 30 }])
    expect(world.brought).toHaveLength(1)
    expect(world.brought[0]!.entries.map(entry => entry.sig)).toEqual([readable.sig])
    expect(db.rows('hc-journal-desk', 'entries')).toEqual(before)
    expect(db.log).toEqual([])
  })

  it('a journal with only such entries still lists them', async () => {
    const field = utf8(`{"journal":1,"when":${WHEN},"later":1,"salt":"${SALT}"}`)
    db.seed('hc-journal-desk', 'entries', 'id', { id: 'b', home: HOME.join('/'), sig: sha256(field), bytes: field, atoms: [], at: 20 })
    expect(await visitorEntries.restore(HOME)).toBeNull()
    expect(visitorEntries.newer(HOME)).toEqual([{ sig: sha256(field), at: 20 }])
    expect(world.brought).toHaveLength(0)
  })
})
