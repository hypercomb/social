// revolucionstyle.com/cigar/cigar-catalog.drone.spec.ts
//
// THE BEE WIRES (documentation/atomic-modules-plan.md). The catalog is a
// dependency that registers nothing; its bee makes the one instance and
// registers it under the key its readers already ask for. The two readers,
// the journal form on save and the journal scene's humidor seal, both resolve
// it at the moment of use, so what one adds the other lists.
//
// The bee is imported by its own path: nothing here leans on a generated
// barrel.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Cigar } from '../journal/journal-entry.js'

const CATALOG_KEY = '@revolucionstyle.com/CigarCatalogService'
const BEE_KEY = '@revolucionstyle.com/CigarCatalogDrone'
const STORE_KEY = '@hypercomb.social/Store'

const pools = new Map<string, ArrayBuffer>()
const resources = new Map<string, string>()
// The test DOM's Blob has no text(): read it the way a browser could.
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
  putResource: async (blob: Blob) => { const sig = String(resources.size).padStart(64, 'a'); resources.set(sig, await textOf(blob)); return sig },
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

const service = await import('./cigar-catalog.service.js')
const afterTheService = ours()
const bee = await import('./cigar-catalog.drone.js')

/** What each reader holds: the slice of the catalog it asks the registry for. */
type Catalog = { add(cigar: Cigar): Promise<string>; load(): Promise<void>; search(query: string): Cigar[] }
const asked = (): Catalog | undefined => window.ioc.get<Catalog>(CATALOG_KEY)

const robusto: Cigar = {
  brand: 'Padron', line: '1964', name: 'Anniversary', vitola: 'Robusto',
  wrapper: 'Maduro', origin: 'Nicaragua', strength: 'full' as Cigar['strength'],
}

describe('the cigar catalog bee', () => {
  it('is what registers the catalog: the service file alone registers nothing', () => {
    expect(afterTheService).toEqual([])
    expect(registered.get(CATALOG_KEY)).toBeInstanceOf(service.CigarCatalogService)
  })

  it('registers one catalog and one instance of the class it exports, and nothing else', () => {
    expect(ours().sort()).toEqual([BEE_KEY, CATALOG_KEY].sort())
    expect(registered.get(BEE_KEY)).toBeInstanceOf(bee.CigarCatalogDrone)
    expect([...registered.values()].filter(value => value instanceof service.CigarCatalogService)).toHaveLength(1)
  })

  it('names its own key the way every bee does', () => {
    const drone = registered.get(BEE_KEY) as { iocKey: string; namespace: string; genotype?: string }
    expect(drone.iocKey).toBe(BEE_KEY)
    expect(drone.namespace).toBe('revolucionstyle.com')
    expect(drone.genotype).toBe('revolucionstyle')
  })

  it('pulses without doing anything: registering was the whole of its work', async () => {
    const drone = registered.get(BEE_KEY) as { pulse(grammar: string): Promise<void> }
    const before = [...registered.keys()]
    await drone.pulse('')
    await drone.pulse('cigar journal')
    expect([...registered.keys()]).toEqual(before)
  })

  it('gives both readers the same catalog: what the journal form saves, the humidor seal lists', async () => {
    // journal/journal-entry.drone.ts, on save.
    const sig = await asked()!.add(robusto)
    expect(sig).toMatch(/^[0-9a-f]{64}$/)

    // decor/artifacts/seal/seals/humidor.ts keptCigars(), when the seal's choices are offered.
    const catalog = asked()!
    await catalog.load()
    expect(catalog.search('').map(cigar => cigar.name)).toEqual(['Anniversary'])
    expect(catalog).toBe(registered.get(CATALOG_KEY))
  })

  it('is left awake by the build, so a view that loads later finds the catalog already there', async () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const classifier = pathToFileURL(join(here, '..', '..', '..', 'scripts', 'passive-queen.ts')).href
    type Verdict = { sleeps: boolean; why?: string }
    type Judge = (file: string, source: string, others: ReadonlyMap<string, string>) => Verdict
    // Loaded at run time: the build's own classifier lives outside this package's rootDir.
    const { effectSleeper, viewSleeper } = await import(/* @vite-ignore */ classifier) as { effectSleeper: Judge; viewSleeper: Judge }
    const file = 'revolucionstyle.com/cigar/cigar-catalog.drone.ts'
    const source = readFileSync(join(here, 'cigar-catalog.drone.ts'), 'utf8')
    expect(effectSleeper(file, source, new Map())).toMatchObject({ sleeps: false })
    expect(viewSleeper(file, source, new Map())).toMatchObject({ sleeps: false })
  }, 60_000)   // the classifier is loaded inside the test, slow on a busy machine
})
