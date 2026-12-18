// revolucionstyle.com/journal/entry/entry-slot.drone.spec.ts
//
// THE ENTRY'S BEE. It declares the `journal` slot with no trigger, whichever
// of it and the slot registry loads first; it registers the one store, bound
// to services it asks for when they are used; the store reads the retired
// key's list for the old records and writes no storage; it registers itself,
// does nothing when pulsed, and stays awake (no `renders`, no `wakesOn`).
//
// THE COVER (W3-R08). It declares the cover's slot beside the entry's, and a
// keep that changed an entry tells the one that takes an entry's still, which
// is brought only then. A keep never waits for it and never fails for it.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { JOURNAL_COVER_SLOT } from './journal-cover.js'
import { JOURNAL_SLOT } from './journal-document.js'
import { JOURNAL_STORE_KEY, JournalStore } from './journal-store.js'
import { LEGACY_INDEX_STORAGE_KEY } from './legacy-entries.js'

// The one that takes an entry's still, stood in for: the bee brings it only
// when an entry was kept, and what it brings here is counted.
const still = vi.hoisted(() => ({ brought: 0, kept: [] as string[][], fails: false }))
vi.mock('../../decor/scene/seams/still.js', () => {
  still.brought++
  return {
    sceneStill: {
      kept(at: readonly string[]): void {
        if (still.fails) throw new Error('the still-taker failed')
        still.kept.push([...at])
      },
    },
  }
})

/** Long enough for a module asked for in passing to have been brought. */
const brought = async (): Promise<void> => { for (let turn = 0; turn < 20; turn++) await Promise.resolve(); await new Promise(done => setTimeout(done, 0)) }

const BEE_KEY = '@revolucionstyle.com/EntrySlotDrone'
const SLOT_REGISTRY_KEY = '@diamondcoreprocessor.com/LayerSlotRegistry'
const HISTORY_KEY = '@diamondcoreprocessor.com/HistoryService'
const STORE_KEY = '@hypercomb.social/Store'
const COMMITTER_KEY = '@diamondcoreprocessor.com/LayerCommitter'
const NOTES_KEY = '@diamondcoreprocessor.com/NotesService'

/** The hive's IoC as far as a bee asks of it: the first registration of a key wins, and `whenReady` waits. */
function standInIoc() {
  const services = new Map<string, unknown>()
  const waiting = new Map<string, ((value: unknown) => void)[]>()
  return {
    services,
    register(key: string, value: unknown): void {
      if (services.has(key)) return
      services.set(key, value)
      const ready = waiting.get(key) ?? []
      waiting.delete(key)
      for (const then of ready) then(value)
    },
    get: (key: string): unknown => services.get(key),
    has: (key: string): boolean => services.has(key),
    whenReady(key: string, then: (value: unknown) => void): void {
      if (services.has(key)) { then(services.get(key)); return }
      waiting.set(key, [...(waiting.get(key) ?? []), then])
    },
  }
}

const slotsStandIn = () => {
  const slots: { slot: string; triggers: readonly string[] }[] = []
  return { slots, register: (slot: { slot: string; triggers: readonly string[] }) => { slots.push(slot) } }
}

/** A Blob that keeps its bytes. */
class BytesBlob {
  readonly bytes: Uint8Array
  constructor(parts: readonly unknown[] = []) {
    const part = parts[0]
    this.bytes = typeof part === 'string' ? new TextEncoder().encode(part) : new Uint8Array(part as ArrayBuffer)
  }
  async arrayBuffer(): Promise<ArrayBuffer> { return this.bytes.slice().buffer }
  async text(): Promise<string> { return new TextDecoder().decode(this.bytes) }
}

const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

/** History, store and committer, enough for one keep and one read. */
function hiveStandIn() {
  const layers = new Map<string, Record<string, unknown>>()
  const resources = new Map<string, Uint8Array>()
  const updates: { segments: readonly string[]; layer: Record<string, unknown> }[] = []
  return {
    layers, resources, updates,
    history: {
      sign: async (lineage: { explorerSegments: () => readonly string[] }) => `at:${lineage.explorerSegments().join('/')}`,
      currentLayerAt: async (location: string) => layers.get(location.slice(3)) ?? null,
    },
    store: {
      putResource: async (blob: Blob) => {
        const bytes = (blob as unknown as BytesBlob).bytes
        const sig = await sha(bytes)
        resources.set(sig, bytes)
        return sig
      },
      getResource: async (sig: string) => {
        const bytes = resources.get(sig)
        return bytes ? new BytesBlob([bytes.slice().buffer]) as unknown as Blob : null
      },
      openPool: async () => null,
      getPoolDoc: async () => null,
    },
    committer: {
      update: async (segments: readonly string[], layer: Record<string, unknown>) => {
        updates.push({ segments, layer })
        layers.set(segments.join('/'), { ...layers.get(segments.join('/')), ...layer })
        return ''
      },
    },
  }
}

describe('the entry\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    still.brought = 0
    still.kept.length = 0
    still.fails = false
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.stubGlobal('Blob', BytesBlob)
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('declares the journal slot and the cover\'s, with no trigger, when the slot registry is already there', async () => {
    const slots = slotsStandIn()
    ioc.register(SLOT_REGISTRY_KEY, slots)
    await import('./entry-slot.drone.js')
    expect(slots.slots).toEqual([{ slot: JOURNAL_SLOT, triggers: [] }, { slot: JOURNAL_COVER_SLOT, triggers: [] }])
    expect(JOURNAL_SLOT).toBe('journal')
    expect(JOURNAL_COVER_SLOT).toBe('journal-cover')
  })

  it('declares the journal slot and the cover\'s, with no trigger, when the slot registry comes later', async () => {
    await import('./entry-slot.drone.js')
    const slots = slotsStandIn()
    ioc.register(SLOT_REGISTRY_KEY, slots)
    expect(slots.slots).toEqual([{ slot: JOURNAL_SLOT, triggers: [] }, { slot: JOURNAL_COVER_SLOT, triggers: [] }])
  })

  it('owes a kept entry its cover: a keep that changed it tells the still-taker, brought only then', async () => {
    await import('./entry-slot.drone.js')
    const store = ioc.get(JOURNAL_STORE_KEY) as JournalStore
    const hive = hiveStandIn()
    ioc.register(HISTORY_KEY, hive.history)
    ioc.register(STORE_KEY, hive.store)
    ioc.register(COMMITTER_KEY, hive.committer)
    await brought()
    // Loading the bee, and binding it to the hive, brought nothing.
    expect(still.brought).toBe(0)

    const at = ['cigar-journal', 'entry']
    expect(await store.keep(at, { fields: { when: 1_765_152_000 }, text: 'Cedar.' })).toMatchObject({ ok: true, changed: true })
    await brought()
    expect(still.brought).toBe(1)
    expect(still.kept).toEqual([at])

    // The same entry kept again changed nothing: nothing more is owed.
    expect(await store.keep(at, { fields: { when: 1_765_152_000 }, text: 'Cedar.' })).toMatchObject({ ok: true, changed: false })
    await brought()
    expect(still.kept).toEqual([at])

    expect(await store.keep(at, { fields: { when: 1_765_152_000 }, text: 'Cedar, then pepper.' })).toMatchObject({ ok: true, changed: true })
    await brought()
    expect(still.kept).toEqual([at, at])
  })

  it('owes nothing for a keep that was not made, and a keep never fails for its cover', async () => {
    await import('./entry-slot.drone.js')
    const store = ioc.get(JOURNAL_STORE_KEY) as JournalStore
    // No hive yet: nothing was kept, so nothing is owed.
    expect(await store.keep(['cigar-journal', 'entry'], { fields: { when: 1_765_152_000 } })).toEqual({ ok: false, unkept: 'hive' })
    const hive = hiveStandIn()
    ioc.register(HISTORY_KEY, hive.history)
    ioc.register(STORE_KEY, hive.store)
    ioc.register(COMMITTER_KEY, hive.committer)
    // Refused by the format: nothing was kept either.
    expect(await store.keep(['cigar-journal', 'entry'], { fields: { when: -1 } })).toMatchObject({ ok: false })
    await brought()
    expect(still.kept).toEqual([])

    still.fails = true
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    try {
      expect(await store.keep(['cigar-journal', 'entry'], { fields: { when: 1_765_152_000 } })).toMatchObject({ ok: true, changed: true })
      await brought()
    } finally {
      process.off('unhandledRejection', unhandled)
    }
    expect(unhandled).not.toHaveBeenCalled()
    expect(await store.read(['cigar-journal', 'entry'])).toMatchObject({ from: 'journal' })
  })

  it('registers one store under the store\'s key', async () => {
    await import('./entry-slot.drone.js')
    const store = ioc.get(JOURNAL_STORE_KEY)
    expect(store).toBeInstanceOf((await import('./journal-store.js')).JournalStore)
    expect((store as JournalStore).slot).toBe(JOURNAL_SLOT)
  })

  it('binds the store to the hive\'s services when they are used, so services that come later are found', async () => {
    await import('./entry-slot.drone.js')
    const store = ioc.get(JOURNAL_STORE_KEY) as JournalStore
    expect(await store.keep(['cigar-journal', 'entry'], { fields: { when: 1_765_152_000 } })).toEqual({ ok: false, unkept: 'hive' })

    const hive = hiveStandIn()
    ioc.register(HISTORY_KEY, hive.history)
    ioc.register(STORE_KEY, hive.store)
    ioc.register(COMMITTER_KEY, hive.committer)
    const kept = await store.keep(['cigar-journal', 'entry'], { fields: { when: 1_765_152_000 }, text: 'Cedar.' })
    expect(kept).toMatchObject({ ok: true, changed: true })
    expect(hive.updates).toHaveLength(1)
    expect(Object.keys(hive.updates[0].layer).sort()).toEqual(['journal', 'name'])
    expect(await store.read(['cigar-journal', 'entry'])).toMatchObject({ from: 'journal', text: 'Cedar.' })
  })

  it('binds the notes when they are there, for the oldest place an entry\'s words were kept, and binds no aspect words', async () => {
    await import('./entry-slot.drone.js')
    const store = ioc.get(JOURNAL_STORE_KEY) as JournalStore
    const hive = hiveStandIn()
    ioc.register(HISTORY_KEY, hive.history)
    ioc.register(STORE_KEY, hive.store)
    ioc.register(COMMITTER_KEY, hive.committer)
    const at = ['cigar-journal', 'entry']
    expect(await store.read(at)).toEqual({ from: 'none' })
    ioc.register(NOTES_KEY, { getNotesAtSegments: async (segments: readonly string[]) => segments.join('/') === at.join('/') ? [{ id: 'n', text: 'Flavour: cedar' }] : [] })
    expect(await store.read(at)).toMatchObject({ from: 'note', at, text: 'Flavour: cedar', aspects: {} })
    expect(await store.read(at, { known: word => word === 'flavour' })).toMatchObject({ from: 'note', aspects: { flavour: ['cedar'] } })
  })

  it('reads the retired key\'s list for the old records, and writes no storage', async () => {
    const hive = hiveStandIn()
    ioc.register(HISTORY_KEY, hive.history)
    ioc.register(STORE_KEY, hive.store)
    ioc.register(COMMITTER_KEY, hive.committer)
    const bytes = new TextEncoder().encode(JSON.stringify({ cigar: { brand: 'Padron' }, smokedAt: 5 }))
    const sig = await sha(bytes)
    hive.resources.set(sig, bytes)
    const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(key => key === LEGACY_INDEX_STORAGE_KEY ? JSON.stringify([sig]) : null)
    const write = vi.spyOn(Storage.prototype, 'setItem')
    const remove = vi.spyOn(Storage.prototype, 'removeItem')
    await import('./entry-slot.drone.js')
    const store = ioc.get(JOURNAL_STORE_KEY) as JournalStore
    const legacy = await store.legacy()
    expect(legacy.entries.map(record => record.sig)).toEqual([sig])
    expect(read).toHaveBeenCalledWith(LEGACY_INDEX_STORAGE_KEY)
    expect(write).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })

  it('reads the old records only when asked: loading the bee reads none', async () => {
    const read = vi.spyOn(Storage.prototype, 'getItem')
    const hive = hiveStandIn()
    const opened = vi.spyOn(hive.store, 'openPool')
    ioc.register(STORE_KEY, hive.store)
    await import('./entry-slot.drone.js')
    // Core reads keys of its own as it loads; the old list's key is not one of them.
    expect(read).not.toHaveBeenCalledWith(LEGACY_INDEX_STORAGE_KEY)
    expect(opened).not.toHaveBeenCalled()
  })

  it('registers itself, does nothing when pulsed, and stays awake', async () => {
    const bee = await import('./entry-slot.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string; renders?: unknown; wakesOn?: unknown }
    expect(drone).toBeInstanceOf(bee.EntrySlotDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    expect(drone.renders).toBeUndefined()
    expect(drone.wakesOn).toBeUndefined()
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})
