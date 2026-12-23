// games/bubble/shell/chosen-difficulty.spec.ts
//
// The kept level against a fake store, reached the way the record reaches
// the real one: through the registry's whenReady, fired by the case.

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

type Chosen = typeof import('./chosen-difficulty.js')

const bytes = (value: unknown): ArrayBuffer => new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value)).buffer as ArrayBuffer
const settle = async (): Promise<void> => { for (let i = 0; i < 10; i++) await new Promise(resolve => setTimeout(resolve, 0)) }

/** Pools exist only once written; documents keyed by meaning and sub-key. */
class FakeStore {
  readonly pools = new Set<string>()
  readonly docs = new Map<string, ArrayBuffer>()
  readonly writes: { meaning: string; subKey: string | undefined; keep: string | undefined; json: unknown }[] = []
  readonly created: string[] = []
  failRead = false
  failWrite = false
  /** Holds every read until released, so a case can act before the disk answers. */
  hold: Promise<void> | null = null

  openPool = async (meaning: string): Promise<FileSystemDirectoryHandle | null> => {
    if (this.hold) await this.hold
    if (this.failRead) throw new Error('the disk is down')
    return this.pools.has(meaning) ? ({ name: meaning } as unknown as FileSystemDirectoryHandle) : null
  }
  getPool = async (meaning: string): Promise<FileSystemDirectoryHandle | null> => {
    if (!this.pools.has(meaning)) this.created.push(meaning)
    this.pools.add(meaning)
    return { name: meaning } as unknown as FileSystemDirectoryHandle
  }
  getPoolDoc = async (pool: FileSystemDirectoryHandle | undefined, subKey?: string): Promise<ArrayBuffer | null> =>
    this.docs.get(`${pool?.name}|${subKey ?? ''}`) ?? null
  putPoolDoc = async (pool: FileSystemDirectoryHandle, data: ArrayBuffer, subKey?: string, options?: { keep?: 'versions' | 'current' }): Promise<string | null> => {
    if (this.failWrite) throw new Error('the disk is full')
    // Writes take a moment, so a queue would show.
    await new Promise(resolve => setTimeout(resolve, 0))
    this.docs.set(`${pool.name}|${subKey ?? ''}`, data)
    this.writes.push({ meaning: pool.name, subKey, keep: options?.keep, json: JSON.parse(new TextDecoder().decode(data)) })
    return 'w'
  }
  keep(value: unknown): void {
    this.pools.add('bubblebee:difficulty')
    this.docs.set('bubblebee:difficulty|', bytes(value))
  }
}

/** The registry, with the store handed over when the case says; as the real
 *  one, a wait asked for after that is answered at once. */
function registry(): { ready: (store: FakeStore) => void } {
  const waiting: ((store: unknown) => void)[] = []
  let registered: FakeStore | null = null
  vi.stubGlobal('ioc', {
    whenReady: (key: string, callback: (value: unknown) => void) => {
      if (key !== '@hypercomb.social/Store') return
      if (registered) callback(registered)
      else waiting.push(callback)
    },
    get: () => undefined,
  })
  return {
    ready: store => {
      registered = store
      for (const callback of waiting.splice(0)) callback(store)
    },
  }
}

async function fresh(): Promise<Chosen> {
  vi.resetModules()
  return await import('./chosen-difficulty.js')
}

beforeAll(async () => {
  // Warm the core and the record's module once, so each case's fresh import is quick.
  vi.stubGlobal('ioc', { get: () => undefined })
  await import('./chosen-difficulty.js')
  vi.unstubAllGlobals()
}, 120_000)

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the kept difficulty', () => {
  it('on a fresh hive is Normal, settles Normal, and creates nothing', async () => {
    const hive = registry()
    const store = new FakeStore()
    const chosen = await fresh()
    expect(chosen.chosenDifficulty()).toBe('normal')
    hive.ready(store)
    await expect(chosen.difficultySettled()).resolves.toBe('normal')
    expect(store.created).toEqual([])
    expect(store.writes).toEqual([])
  })

  it('settles as the level a hive kept', async () => {
    const hive = registry()
    const store = new FakeStore()
    store.keep({ difficulty: 'extreme' })
    const chosen = await fresh()
    const settled = chosen.difficultySettled()
    hive.ready(store)
    await expect(settled).resolves.toBe('extreme')
    expect(chosen.chosenDifficulty()).toBe('extreme')
  })

  it('writes a kept level once, as one current document with no sub-key, and leaves the bests alone', async () => {
    const hive = registry()
    const store = new FakeStore()
    const chosen = await fresh()
    hive.ready(store)
    await chosen.difficultySettled()
    chosen.keepDifficulty('hard')
    await settle()
    expect(store.writes).toEqual([{ meaning: 'bubblebee:difficulty', subKey: undefined, keep: 'current', json: { difficulty: 'hard' } }])
    expect(store.created).toEqual(['bubblebee:difficulty'])
  })

  it('writes nothing for the level already kept, once the store has answered', async () => {
    const hive = registry()
    const store = new FakeStore()
    store.keep({ difficulty: 'hard' })
    const chosen = await fresh()
    hive.ready(store)
    await chosen.difficultySettled()
    chosen.keepDifficulty('hard')
    await settle()
    expect(store.writes).toEqual([])
  })

  it('lets a choice made before the disk answers win, even a choice of Normal over a kept Extreme', async () => {
    const hive = registry()
    const store = new FakeStore()
    store.keep({ difficulty: 'extreme' })
    let release = (): void => undefined
    store.hold = new Promise(resolve => { release = resolve })
    const chosen = await fresh()
    hive.ready(store)
    chosen.keepDifficulty('normal')
    store.hold = null
    release()
    await expect(chosen.difficultySettled()).resolves.toBe('normal')
    await settle()
    expect(chosen.chosenDifficulty()).toBe('normal')
    expect(store.writes.map(write => write.json)).toEqual([{ difficulty: 'normal' }])
  })

  it('keeps a choice made before a failed read', async () => {
    const hive = registry()
    const store = new FakeStore()
    store.failRead = true
    const chosen = await fresh()
    chosen.keepDifficulty('normal')
    hive.ready(store)
    await expect(chosen.difficultySettled()).resolves.toBe('normal')
    await settle()
    expect(store.writes.map(write => write.json)).toEqual([{ difficulty: 'normal' }])
  })

  it('lands the last of three keeps in a row, one write at a time', async () => {
    const hive = registry()
    const store = new FakeStore()
    const chosen = await fresh()
    hive.ready(store)
    await chosen.difficultySettled()
    chosen.keepDifficulty('easy')
    chosen.keepDifficulty('hard')
    chosen.keepDifficulty('extreme')
    await settle()
    expect(store.writes.at(-1)?.json).toEqual({ difficulty: 'extreme' })
    expect(store.writes.length).toBeLessThanOrEqual(2)
    expect(chosen.chosenDifficulty()).toBe('extreme')
  })

  it('reads an unknown word, a number, damaged bytes, an empty document or a failed read as Normal, and writes nothing', async () => {
    const kept: unknown[] = [{ difficulty: 'nightmare' }, { difficulty: 3 }, '{ not json', '']
    for (const value of kept) {
      const hive = registry()
      const store = new FakeStore()
      store.keep(value)
      const chosen = await fresh()
      hive.ready(store)
      await expect(chosen.difficultySettled()).resolves.toBe('normal')
      expect(store.writes).toEqual([])
    }
    const hive = registry()
    const store = new FakeStore()
    store.failRead = true
    const chosen = await fresh()
    hive.ready(store)
    await expect(chosen.difficultySettled()).resolves.toBe('normal')
    expect(store.writes).toEqual([])
  })

  it('with no store, keeps the level in memory for the page, writes nothing and never settles', async () => {
    vi.stubGlobal('ioc', { get: () => undefined })
    const chosen = await fresh()
    chosen.keepDifficulty('hard')
    expect(chosen.chosenDifficulty()).toBe('hard')
    let settled = false
    void chosen.difficultySettled().then(() => { settled = true })
    await settle()
    expect(settled).toBe(false)
  })

  it('never throws on a failing write, and the page keeps the level', async () => {
    const hive = registry()
    const store = new FakeStore()
    store.failWrite = true
    const chosen = await fresh()
    hive.ready(store)
    await chosen.difficultySettled()
    expect(() => chosen.keepDifficulty('extreme')).not.toThrow()
    await settle()
    expect(chosen.chosenDifficulty()).toBe('extreme')
  })

  it('parses only the four words', async () => {
    const { parseChosenDifficulty } = await fresh()
    expect(parseChosenDifficulty({ difficulty: 'easy' })).toEqual({ difficulty: 'easy' })
    expect(parseChosenDifficulty({ difficulty: 'Easy' })).toBeNull()
    expect(parseChosenDifficulty(null)).toBeNull()
    expect(parseChosenDifficulty('hard')).toBeNull()
  })
})

describe('the kept flourish choice (§1.195)', () => {
  const motion = (reduced: boolean): void => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('prefers-reduced-motion') }))
  }

  it('starts at Full, or at No flash when the screen asks for reduced motion', async () => {
    vi.stubGlobal('ioc', { get: () => undefined })
    motion(false)
    expect((await fresh()).chosenFlourishes()).toBe('full')
    motion(true)
    expect((await fresh()).chosenFlourishes()).toBe('no-flash')
  })

  it('keeps a choice as its own current document beside the level, and reads it back on a reload', async () => {
    motion(true)
    const hive = registry()
    const store = new FakeStore()
    const chosen = await fresh()
    hive.ready(store)
    await chosen.difficultySettled()
    chosen.keepFlourishes('off')
    await settle()
    expect(store.writes).toEqual([{ meaning: 'bubblebee:difficulty', subKey: 'flourishes', keep: 'current', json: { flourishes: 'off' } }])
    expect(chosen.chosenFlourishes()).toBe('off')
    const again = registry()
    const reloaded = await fresh()
    again.ready(store)
    // Before the disk answers the page has only the default; then the kept choice.
    expect(reloaded.chosenFlourishes()).toBe('no-flash')
    await settle()
    expect(reloaded.chosenFlourishes()).toBe('off')
    // The level's own document is untouched.
    expect(reloaded.chosenDifficulty()).toBe('normal')
  })

  it('reads an unknown word as never chosen', async () => {
    motion(false)
    const { parseFlourishChoice } = await fresh()
    expect(parseFlourishChoice({ flourishes: 'no-flash' })).toEqual({ flourishes: 'no-flash' })
    expect(parseFlourishChoice({ flourishes: 'sparkly' })).toBeNull()
    expect(parseFlourishChoice(null)).toBeNull()
  })
})
