// games/bubble/shell/honey-jar.spec.ts

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

type HoneyJar = typeof import('./honey-jar.js')

/** No charm of any colour. */
const NONE = { coral: 0, saffron: 0, jade: 0, azure: 0, violet: 0 }

/** A store holding pool documents in memory, keyed by meaning and sub-key. */
class FakeStore {
  readonly pools = new Map<string, FileSystemDirectoryHandle>()
  readonly docs = new Map<string, ArrayBuffer>()
  readonly writes: { meaning: string; subKey?: string; keep?: string; json: unknown }[] = []
  readonly created: string[] = []
  failing = false

  #meaningOf(pool: FileSystemDirectoryHandle | undefined): string {
    for (const [meaning, handle] of this.pools) if (handle === pool) return meaning
    throw new Error('not a pool of this store')
  }

  getPool = async (meaning: string): Promise<FileSystemDirectoryHandle | null> => {
    if (this.failing) throw new Error('the store is down')
    if (!this.pools.has(meaning)) {
      this.created.push(meaning)
      this.pools.set(meaning, { name: meaning } as unknown as FileSystemDirectoryHandle)
    }
    return this.pools.get(meaning) ?? null
  }

  openPool = async (meaning: string): Promise<FileSystemDirectoryHandle | null> => {
    if (this.failing) throw new Error('the store is down')
    return this.pools.get(meaning) ?? null
  }

  getPoolDoc = async (pool: FileSystemDirectoryHandle | undefined, subKey?: string): Promise<ArrayBuffer | null> => {
    if (this.failing) throw new Error('the store is down')
    return this.docs.get(`${this.#meaningOf(pool)}/${subKey ?? ''}`) ?? null
  }

  putPoolDoc = async (pool: FileSystemDirectoryHandle, bytes: ArrayBuffer, subKey?: string, options?: { keep?: 'versions' | 'current' }): Promise<string | null> => {
    if (this.failing) throw new Error('the store is down')
    const meaning = this.#meaningOf(pool)
    this.docs.set(`${meaning}/${subKey ?? ''}`, bytes)
    this.writes.push({ meaning, subKey, keep: options?.keep, json: JSON.parse(new TextDecoder().decode(bytes)) })
    return 'a'.repeat(8)
  }

  seed(honey: unknown, charms?: unknown): void {
    this.pools.set('bubblebee:honey', { name: 'bubblebee:honey' } as unknown as FileSystemDirectoryHandle)
    const record = charms === undefined ? { honey } : { honey, charms }
    this.docs.set('bubblebee:honey/honey', new TextEncoder().encode(JSON.stringify(record)).buffer as ArrayBuffer)
  }
}

async function fresh(): Promise<HoneyJar> {
  vi.resetModules()
  return await import('./honey-jar.js')
}

function provide(store: unknown): void {
  vi.stubGlobal('ioc', { get: (key: string) => (key === '@hypercomb.social/Store' ? store : undefined) })
}

describe('the honey jar in the store', () => {
  let store: FakeStore

  // The first import transforms the core; warm it once so each case is quick.
  beforeAll(async () => {
    vi.stubGlobal('ioc', { get: () => undefined })
    await import('./honey-jar.js')
    vi.unstubAllGlobals()
  }, 120_000)

  beforeEach(() => {
    store = new FakeStore()
    provide(store)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reads an empty jar from a hive that never kept one, without creating the pool', async () => {
    const { loadHoney } = await fresh()
    expect(await loadHoney()).toBe(0)
    expect(store.created).toEqual([])
  })

  it('reads the jar a hive kept', async () => {
    store.seed(37)
    const { loadHoney } = await fresh()
    expect(await loadHoney()).toBe(37)
  })

  it('writes the value it is given, lower ones included, as one current document', async () => {
    store.seed(40)
    const { loadHoney, saveHoney } = await fresh()
    await saveHoney(12)
    // The charm counts ride in the same document (§1.191); none taken here.
    expect(store.writes).toEqual([{ meaning: 'bubblebee:honey', subKey: 'honey', keep: 'current', json: { honey: 12, charms: NONE } }])
    expect(await loadHoney()).toBe(12)
  })

  it('lands queued saves in the order they were made', async () => {
    const { loadHoney, saveHoney } = await fresh()
    await Promise.all([saveHoney(30), saveHoney(5), saveHoney(18)])
    expect(store.writes.map(write => (write.json as { honey: number }).honey)).toEqual([30, 5, 18])
    expect(await loadHoney()).toBe(18)
  })

  it('reads a count it cannot hold as an empty jar', async () => {
    const { loadHoney } = await fresh()
    for (const honey of ['lots', -3, 2.5, 100000, null]) {
      store.seed(honey)
      expect(await loadHoney()).toBe(0)
    }
    store.docs.set('bubblebee:honey/honey', new TextEncoder().encode('{ not json').buffer as ArrayBuffer)
    expect(await loadHoney()).toBe(0)
  })

  it('stays silent and keeps the jar in memory when the store fails', async () => {
    const { loadHoney, saveHoney } = await fresh()
    store.failing = true
    const warn = vi.spyOn(console, 'warn')
    const error = vi.spyOn(console, 'error')
    await expect(saveHoney(9)).resolves.toBeUndefined()
    expect(await loadHoney()).toBe(9)
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  })

  it('never touches the best score\'s pool', async () => {
    const { saveHoney } = await fresh()
    await saveHoney(3)
    expect([...store.pools.keys()]).toEqual(['bubblebee:honey'])
  })
})

describe('the charms counted in the jar', () => {
  let store: FakeStore

  beforeEach(() => {
    store = new FakeStore()
    provide(store)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('round-trips the counts with the honey, in the one document', async () => {
    const { loadJar, saveHoney } = await fresh()
    await saveHoney(14, { ...NONE, coral: 3, violet: 1 })
    expect(store.writes).toEqual([{
      meaning: 'bubblebee:honey', subKey: 'honey', keep: 'current', json: { honey: 14, charms: { ...NONE, coral: 3, violet: 1 } },
    }])
    const reloaded = await fresh()
    expect(await reloaded.loadJar()).toEqual({ honey: 14, charms: { ...NONE, coral: 3, violet: 1 } })
    expect(await loadJar()).toEqual({ honey: 14, charms: { ...NONE, coral: 3, violet: 1 } })
  })

  it('reads a document from before the counts as no charm taken', async () => {
    store.seed(37)
    const { loadJar, loadHoney } = await fresh()
    expect(await loadJar()).toEqual({ honey: 37, charms: NONE })
    expect(await loadHoney()).toBe(37)
  })

  it('reads a count it cannot hold as none of that colour', async () => {
    store.seed(5, { coral: 4, saffron: -1, jade: 2.5, azure: 'lots', violet: null, ruby: 9 })
    const { loadJar } = await fresh()
    expect(await loadJar()).toEqual({ honey: 5, charms: { ...NONE, coral: 4 } })
    store.seed(5, [1, 2, 3])
    expect((await loadJar()).charms).toEqual(NONE)
  })

  it('keeps the counts when only the honey is saved, and never lowers one', async () => {
    store.seed(20, { ...NONE, jade: 6 })
    const { loadJar, saveHoney } = await fresh()
    await saveHoney(8)
    expect(store.writes.at(-1)?.json).toEqual({ honey: 8, charms: { ...NONE, jade: 6 } })
    await saveHoney(8, { ...NONE, jade: 2, azure: 1 })
    expect(store.writes.at(-1)?.json).toEqual({ honey: 8, charms: { ...NONE, jade: 6, azure: 1 } })
    expect((await loadJar()).charms).toEqual({ ...NONE, jade: 6, azure: 1 })
  })

  it('unlocks the fourth shelf at 10 corals, and the unlock survives a reload', async () => {
    const { charmUnlocksReached, nextCharmUnlock, saveHoney } = await fresh()
    expect(charmUnlocksReached({ ...NONE, coral: 9 })).toEqual([])
    expect(nextCharmUnlock({ ...NONE, coral: 9 })).toEqual({ colour: 'coral', count: 10, unlock: 'shop-slot' })
    await saveHoney(0, { ...NONE, coral: 10 })
    const reloaded = await fresh()
    const { charms } = await reloaded.loadJar()
    expect(reloaded.charmUnlocksReached(charms)).toEqual(['shop-slot'])
    expect(reloaded.nextCharmUnlock(charms)?.unlock).toBe('second-look')
  })

  it('says the next unlock and how far there is to go', async () => {
    const { charmNextText } = await fresh()
    expect(charmNextText({ ...NONE, coral: 3 })).toBe('Next: a fourth shop shelf (3/10 coral)')
    expect(charmNextText({ coral: 10, saffron: 10, jade: 10, azure: 5, violet: 4 })).toBe('Next: Extreme\'s bonus keepsake (4/5 violet)')
    expect(charmNextText({ coral: 10, saffron: 10, jade: 10, azure: 5, violet: 5 })).toBe('Every charm unlock kept')
  })
})

describe('the honey jar with no store', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('is kept in memory for as long as the page lives', async () => {
    provide(undefined)
    const { loadHoney, saveHoney } = await fresh()
    expect(await loadHoney()).toBe(0)
    await saveHoney(21)
    expect(await loadHoney()).toBe(21)
  })
})
