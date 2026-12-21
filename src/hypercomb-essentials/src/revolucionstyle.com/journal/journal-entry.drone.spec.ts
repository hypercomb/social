// revolucionstyle.com/journal/journal-entry.drone.spec.ts
//
// THE BEE WIRES (documentation/atomic-modules-plan.md). The journal service is
// a dependency that registers nothing; the bee that drives it makes the one
// instance and registers it, BEFORE the bee itself is made, because the bee
// starts listening the moment it is constructed and an action replayed to it
// then must find the service it opens. Its other reader's catalog
// (cigar/cigar-catalog.drone.ts) is asked for only at save, and may be absent.
//
// The bee is imported by its own path: nothing here leans on a generated
// barrel.

import { describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import type { Cigar } from './journal-entry.js'

const SERVICE_KEY = '@revolucionstyle.com/JournalService'
const BEE_KEY = '@revolucionstyle.com/JournalEntryDrone'
const CATALOG_KEY = '@revolucionstyle.com/CigarCatalogService'
const STORE_KEY = '@hypercomb.social/Store'

const pools = new Map<string, ArrayBuffer>()
const resources = new Map<string, string>()
// The test DOM's Blob has no text(): read it the way a browser could, and hand
// back a record that answers text().
const textOf = (blob: Blob): Promise<string> => new Promise(resolve => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.readAsText(blob)
})
const fakeStore = {
  getPool: async (meaning: string) => ({ name: meaning }),
  openPool: async (meaning: string) => (pools.has(meaning) ? { name: meaning } : null),
  getPoolDoc: async (pool: { name: string } | undefined) => (pool ? pools.get(pool.name) ?? null : null),
  putPoolDoc: async (pool: { name: string }, bytes: ArrayBuffer) => { pools.set(pool.name, bytes); return 'sig' },
  putResource: async (blob: Blob) => { const sig = String(resources.size + 1).padStart(64, 'b'); resources.set(sig, await textOf(blob)); return sig },
  getResource: async (sig: string) => (resources.has(sig) ? { text: async () => resources.get(sig)! } as unknown as Blob : null),
}

/** The registry as core keeps it: the first registration of a key wins. */
const registered = new Map<string, unknown>()
/** The keys this domain put in it. Core registers a few of its own on load. */
const ours = (): string[] => [...registered.keys()].filter(key => key.startsWith('@revolucionstyle.com/'))
Object.defineProperty(window, 'ioc', {
  configurable: true,
  value: {
    register: (key: string, value: unknown) => { if (!registered.has(key)) registered.set(key, value) },
    get: (key: string) => (key === STORE_KEY ? fakeStore : registered.get(key)),
    whenReady: (key: string, callback: (value: unknown) => void) => { if (key === STORE_KEY) callback(fakeStore) },
  },
})

const saved: { sig: string; cigar: Cigar }[] = []
EffectBus.on<{ sig: string; cigar: Cigar }>('journal:saved', payload => { saved.push(payload) })

const service = await import('./journal.service.js')
const afterTheService = ours()

// The word was said before the bee existed: the bus holds it and replays it
// to the bee's constructor.
EffectBus.emit('journal:action', { action: 'new' })
const bee = await import('./journal-entry.drone.js')

type Journal = InstanceType<typeof service.JournalService>
const journal = (): Journal => window.ioc.get<Journal>(SERVICE_KEY)!
const heading = (): string | null => document.body.querySelector('h2')?.textContent ?? null
const button = (label: string): HTMLButtonElement =>
  [...document.body.querySelectorAll('button')].find(candidate => candidate.textContent === label) as HTMLButtonElement

describe('the journal entry bee', () => {
  it('is what registers the journal service: the service file alone registers nothing', () => {
    expect(afterTheService).toEqual([])
    expect(registered.get(SERVICE_KEY)).toBeInstanceOf(service.JournalService)
  })

  it('registers one service and one instance of the class it exports, and nothing else', () => {
    expect(ours().sort()).toEqual([BEE_KEY, SERVICE_KEY].sort())
    expect(registered.get(BEE_KEY)).toBeInstanceOf(bee.JournalEntryDrone)
    expect([...registered.values()].filter(value => value instanceof service.JournalService)).toHaveLength(1)
  })

  it('has its service before it starts listening: an action replayed at construction opens the journal', () => {
    expect(journal().mode).toBe('editing')
    expect(journal().isNew).toBe(true)
    expect(heading()).toBe('New Journal Entry')
  })

  it('closes through the same service', () => {
    button('Cancel').click()
    expect(journal().mode).toBe('idle')
    expect(heading()).toBeNull()
  })

  it('saves with no catalog registered: the catalog is asked for at save and may be absent', async () => {
    EffectBus.emit('journal:action', { action: 'new' })
    journal().setCigar({ brand: 'Padron', name: 'Anniversary' })
    button('Save Entry').click()
    await vi.waitFor(() => expect(saved).toHaveLength(1))

    expect(saved[0].cigar).toMatchObject({ brand: 'Padron', name: 'Anniversary' })
    expect(journal().mode).toBe('idle')
    expect(heading()).toBeNull()
    expect((await journal().listEntries()).map(row => row.sig)).toEqual([saved[0].sig])
  })

  it('hands the cigar to the catalog its bee registered, then saves', async () => {
    const kept: Cigar[] = []
    registered.set(CATALOG_KEY, { add: async (cigar: Cigar) => { kept.push(structuredClone(cigar)); return 'kept' } })

    EffectBus.emit('journal:action', { action: 'new' })
    journal().setCigar({ brand: 'Oliva', name: 'Serie V' })
    button('Save Entry').click()
    await vi.waitFor(() => expect(saved).toHaveLength(2))

    expect(kept).toEqual([expect.objectContaining({ brand: 'Oliva', name: 'Serie V' })])
    expect(saved[1].cigar).toMatchObject({ brand: 'Oliva', name: 'Serie V' })
  })

  it('opens a saved entry for editing through the service', async () => {
    EffectBus.emit('journal:action', { action: 'edit', sig: saved[0].sig })
    await vi.waitFor(() => expect(heading()).toBe('Edit Journal Entry'))

    expect(journal().entrySig).toBe(saved[0].sig)
    expect(journal().entry.cigar.brand).toBe('Padron')
    button('Cancel').click()
  })
})
