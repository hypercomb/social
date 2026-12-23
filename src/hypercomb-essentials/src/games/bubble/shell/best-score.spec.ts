// games/bubble/shell/best-score.spec.ts

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

type BestScore = typeof import('./best-score.js')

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

  seed(best: unknown): void {
    this.pools.set('bubblebee:best', { name: 'bubblebee:best' } as unknown as FileSystemDirectoryHandle)
    this.docs.set('bubblebee:best/best', new TextEncoder().encode(JSON.stringify({ best })).buffer as ArrayBuffer)
  }
}

async function fresh(): Promise<BestScore> {
  vi.resetModules()
  return await import('./best-score.js')
}

function provide(store: unknown): void {
  vi.stubGlobal('ioc', { get: (key: string) => (key === '@hypercomb.social/Store' ? store : undefined) })
}

describe('the best score in the store', () => {
  let store: FakeStore

  // The file declares its pool through @hypercomb/core at module scope; the
  // first import transforms the core, which can outlast a case's 5 s alone.
  // Warm it once, so each case's fresh import is quick.
  beforeAll(async () => {
    vi.stubGlobal('ioc', { get: () => undefined })
    await import('./best-score.js')
    vi.unstubAllGlobals()
  }, 120_000)

  beforeEach(() => {
    store = new FakeStore()
    provide(store)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reads 0 from a hive that never kept one, without creating the pool', async () => {
    const { loadBestScore } = await fresh()
    expect(await loadBestScore()).toBe(0)
    expect(store.created).toEqual([])
  })

  it('reads the best a hive kept', async () => {
    store.seed(41230)
    const { loadBestScore } = await fresh()
    expect(await loadBestScore()).toBe(41230)
  })

  it('keeps a rising best as one current document under bubblebee:best', async () => {
    const { loadBestScore, saveBestScore } = await fresh()
    await saveBestScore(12000)
    expect(store.writes).toEqual([{ meaning: 'bubblebee:best', subKey: 'best', keep: 'current', json: { best: 12000 } }])
    expect(await loadBestScore()).toBe(12000)
  })

  it('never writes a score that does not beat the best kept', async () => {
    store.seed(50000)
    const { saveBestScore } = await fresh()
    await saveBestScore(20000)
    await saveBestScore(50000)
    expect(store.writes).toEqual([])
    await saveBestScore(50010.7)
    expect(store.writes.map(write => write.json)).toEqual([{ best: 50010 }])
  })

  it('never lowers the best, even when saves race', async () => {
    const { loadBestScore, saveBestScore } = await fresh()
    await Promise.all([saveBestScore(3000), saveBestScore(9000), saveBestScore(5000)])
    expect(store.writes.map(write => write.json)).toEqual([{ best: 3000 }, { best: 9000 }])
    expect(await loadBestScore()).toBe(9000)
  })

  it('ignores scores that are not scores', async () => {
    const { saveBestScore } = await fresh()
    for (const score of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) await saveBestScore(score)
    expect(store.writes).toEqual([])
  })

  it('reads a damaged document as no best at all', async () => {
    store.seed('lots')
    const { loadBestScore } = await fresh()
    expect(await loadBestScore()).toBe(0)
    store.docs.set('bubblebee:best/best', new TextEncoder().encode('{ not json').buffer as ArrayBuffer)
    expect(await loadBestScore()).toBe(0)
  })

  it('stays silent and keeps the best in memory when the store fails', async () => {
    const { loadBestScore, saveBestScore } = await fresh()
    store.failing = true
    const warn = vi.spyOn(console, 'warn')
    const error = vi.spyOn(console, 'error')
    await expect(saveBestScore(7000)).resolves.toBeUndefined()
    expect(await loadBestScore()).toBe(7000)
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
    warn.mockRestore()
    error.mockRestore()
  })
})

describe('a best for each difficulty', () => {
  let store: FakeStore

  beforeEach(() => {
    store = new FakeStore()
    provide(store)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reads an old { best: 9000 } as Normal\'s, and 0 at Easy, Hard and Extreme', async () => {
    store.seed(9000)
    const { loadBestScore } = await fresh()
    expect(await loadBestScore('easy')).toBe(0)
    expect(await loadBestScore('normal')).toBe(9000)
    expect(await loadBestScore()).toBe(9000)
    expect(await loadBestScore('hard')).toBe(0)
    expect(await loadBestScore('extreme')).toBe(0)
  })

  it('writes a Hard save of 5000 under best-hard only, leaving best alone', async () => {
    store.seed(12000)
    const { loadBestScore, saveBestScore } = await fresh()
    await saveBestScore(5000, 'hard')
    expect(store.writes).toEqual([{ meaning: 'bubblebee:best', subKey: 'best-hard', keep: 'current', json: { best: 5000 } }])
    expect(await loadBestScore('hard')).toBe(5000)
    expect(await loadBestScore('normal')).toBe(12000)
  })

  it('writes an Extreme save under best-extreme only', async () => {
    const { saveBestScore } = await fresh()
    await saveBestScore(70000, 'extreme')
    expect(store.writes.map(write => write.subKey)).toEqual(['best-extreme'])
    expect([...store.docs.keys()]).toEqual(['bubblebee:best/best-extreme'])
  })

  it('leaves best-hard intact through a Normal save made the way today\'s code makes it', async () => {
    const { loadBestScore, saveBestScore } = await fresh()
    await saveBestScore(4000, 'hard')
    await saveBestScore(12000)
    expect(store.writes.map(write => [write.subKey, write.json])).toEqual([['best-hard', { best: 4000 }], ['best', { best: 12000 }]])
    expect(await loadBestScore('hard')).toBe(4000)
  })

  it('never touches the Easy document when a Hard read fails', async () => {
    const { loadBestScore, saveBestScore } = await fresh()
    await saveBestScore(3000, 'easy')
    store.failing = true
    expect(await loadBestScore('hard')).toBe(0)
    store.failing = false
    expect(await loadBestScore('easy')).toBe(3000)
    expect(store.writes.map(write => write.subKey)).toEqual(['best-easy'])
  })

  it('keeps each level\'s best apart in memory with no store', async () => {
    provide(undefined)
    const { loadBestScore, saveBestScore } = await fresh()
    await saveBestScore(800, 'extreme')
    expect(await loadBestScore('extreme')).toBe(800)
    expect(await loadBestScore('normal')).toBe(0)
  })
})

describe('the best score with no store', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('is kept in memory for as long as the page lives', async () => {
    const { loadBestScore, saveBestScore } = await fresh()
    expect(await loadBestScore()).toBe(0)
    await saveBestScore(8800)
    expect(await loadBestScore()).toBe(8800)
    await saveBestScore(100)
    expect(await loadBestScore()).toBe(8800)
  })

  it('does the same when the registry has no store, or a store without pools', async () => {
    provide(undefined)
    const first = await fresh()
    await first.saveBestScore(450)
    expect(await first.loadBestScore()).toBe(450)

    provide({})
    const second = await fresh()
    await second.saveBestScore(900)
    expect(await second.loadBestScore()).toBe(900)
  })
})
