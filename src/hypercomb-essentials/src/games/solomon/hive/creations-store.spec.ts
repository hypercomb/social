// Saved designer levels are the participant's own record: a version that
// cannot read a row (a newer kind word, a newer theme, a field it does not
// know) must never drop it or write it back changed. Writes go by id, and
// nothing is written before the record has been read from the pool.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LevelDef } from '../rooms/room-format.js'

type Levels = typeof import('./creations-store.js')

const TILES = [1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1]
const base = { cols: 6, rows: 4, tiles: TILES, player: { col: 1, row: 2 }, door: { col: 4, row: 2 }, mirrors: [] }
const ID_A = 'a'.repeat(64)

const A = { ...base, name: 'A', enemies: [], items: [{ col: 2, row: 2, kind: 'key' }], id: ID_A, savedAt: 1 }
const B = { ...base, name: 'B', enemies: [], items: [{ col: 2, row: 2, kind: 'lantern' }], id: 'b'.repeat(64), savedAt: 2 }
const C = { ...base, name: 'C', enemies: [{ col: 3, row: 2, kind: 'moth', dir: 1 }], items: [], id: 'c'.repeat(64), savedAt: 3 }
const D = { ...base, name: 'D', enemies: [], items: [{ col: 3, row: 1, kind: 'bell' }] }

const encode = (value: unknown): ArrayBuffer => new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer
const decode = (bytes: ArrayBuffer): unknown[] => JSON.parse(new TextDecoder().decode(bytes)) as unknown[]

/** A pool holding the creations document, and the hand that lets the Store become ready. */
function pool(rows: unknown[]): { stored: () => unknown[]; ready: () => Promise<void> } {
  let bytes = encode(rows)
  let ready: (() => void) | null = null
  const store = {
    openPool: async () => ({}) as FileSystemDirectoryHandle,
    getPool: async () => ({}) as FileSystemDirectoryHandle,
    getPoolDoc: async () => bytes,
    putPoolDoc: async (_pool: FileSystemDirectoryHandle, next: ArrayBuffer) => { bytes = next; return 'written' },
  }
  ;(window as unknown as { ioc: unknown }).ioc = {
    whenReady: (_key: string, cb: (store: unknown) => void) => { ready = () => cb(store) },
  }
  return {
    stored: () => decode(bytes),
    ready: async () => { ready?.(); await settle() },
  }
}

/** Lets the document's hydration and its write land. */
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await new Promise(resolve => setTimeout(resolve, 0))
}

/** A fresh copy of the module, its document opened (and so waiting on the Store). */
async function fresh(): Promise<Levels> {
  vi.resetModules()
  const levels = await import('./creations-store.js')
  levels.loadCreations()
  return levels
}

const level = (name: string): LevelDef => ({ ...structuredClone(base), name, enemies: [], items: [{ col: 2, row: 2, kind: 'key' }] }) as LevelDef
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

describe('saved designer levels keep what this version cannot read', () => {
  const before = (window as unknown as { ioc?: unknown }).ioc
  // The first import transforms the whole module graph, which can take longer
  // than one test's time under the folder's parallel load. Pay it here; the
  // transform cache outlives vi.resetModules, so each fresh() only re-evaluates.
  beforeAll(async () => { await import('./creations-store.js') }, 60_000)
  beforeEach(() => { vi.useRealTimers() })
  afterEach(() => { (window as unknown as { ioc?: unknown }).ioc = before })

  it('shows only the rows it can read in full', async () => {
    const hive = pool([A, B, C, D])
    const levels = await fresh()
    await hive.ready()
    expect(levels.loadCreations().map(c => c.level.name)).toEqual(['A', 'D'])
  })

  it('gives an id to a row saved before ids, and leaves the unreadable rows exactly as they were', async () => {
    const hive = pool([A, B, C, D])
    const levels = await fresh()
    await hive.ready()
    const shown = levels.loadCreations()
    await settle()
    const rows = hive.stored()
    expect(rows).toHaveLength(4)
    expect(rows[1]).toStrictEqual(B)
    expect(rows[2]).toStrictEqual(C)
    expect(same(rows[1], B) && same(rows[2], C)).toBe(true)
    expect(rows[3]).toStrictEqual({ ...D, id: shown[1]!.id })
  })

  it('saves a new level beside the unreadable rows, in their slots', async () => {
    const hive = pool([A, B, C, D])
    const levels = await fresh()
    await hive.ready()
    levels.saveCreation(level('E'), null)
    await settle()
    const rows = hive.stored()
    expect(rows).toHaveLength(5)
    expect(same(rows[1], B) && same(rows[2], C)).toBe(true)
    expect((rows[4] as { name: string }).name).toBe('E')
  })

  it('saves over a level by its id, in its own slot', async () => {
    const hive = pool([A, B, C, D])
    const levels = await fresh()
    await hive.ready()
    levels.saveCreation(level('A again'), ID_A)
    await settle()
    const rows = hive.stored()
    expect(rows).toHaveLength(4)
    expect(rows[0]).toMatchObject({ name: 'A again', id: ID_A })
    expect(same(rows[1], B) && same(rows[2], C)).toBe(true)
  })

  it('forgets only the ids it is given', async () => {
    const hive = pool([A, B, C, D])
    const levels = await fresh()
    await hive.ready()
    expect(levels.forgetCreations(new Set([ID_A]))).toBe(1)
    await settle()
    const rows = hive.stored()
    expect(rows).toHaveLength(3)
    expect(same(rows[0], B) && same(rows[1], C)).toBe(true)
    expect((rows[2] as { name: string }).name).toBe('D')
  })

  it('keeps a row with an unknown theme or an unknown tile untouched', async () => {
    const ember = { ...A, name: 'Ember', theme: 'ember', id: 'e'.repeat(64) }
    const seven = { ...A, name: 'Seven', tiles: TILES.map((t, i) => (i === 7 ? 7 : t)), id: 'f'.repeat(64) }
    const hive = pool([ember, seven, A])
    const levels = await fresh()
    await hive.ready()
    expect(levels.loadCreations().map(c => c.level.name)).toEqual(['A'])
    levels.saveCreation(level('New'), null)
    await settle()
    const rows = hive.stored()
    expect(same(rows[0], ember) && same(rows[1], seven)).toBe(true)
    expect(rows).toHaveLength(4)
  })

  it('keeps an untouched row exactly: a field it does not know, a long name, the oldest key and gems shape', async () => {
    const extra = { ...A, name: 'Extra', danger: 'x', id: '1'.repeat(64) }
    const long = { ...A, name: 'L'.repeat(120), id: '2'.repeat(64) }
    const old = { ...base, name: 'Old', key: { col: 3, row: 2 }, gems: [{ col: 2, row: 1 }], enemies: [{ col: 4, row: 1 }] }
    const hive = pool([extra, long, old])
    const levels = await fresh()
    await hive.ready()
    const shown = levels.loadCreations()
    expect(shown.map(c => c.level.name)).toEqual(['Extra', 'L'.repeat(80), 'Old'])
    levels.saveCreation(level('New'), null)
    await settle()
    const rows = hive.stored()
    expect(same(rows[0], extra) && same(rows[1], long)).toBe(true)
    expect(rows[2]).toStrictEqual({ ...old, id: shown[2]!.id })
    expect(rows).toHaveLength(4)
  })

  it('does not shrink the pool when a level is saved before the pool has been read', async () => {
    const hive = pool([A, B, C, D])
    const levels = await fresh()
    levels.saveCreation(level('Early'), null)
    await settle()
    expect(hive.stored()).toHaveLength(4)
    await hive.ready()
    const rows = hive.stored()
    expect(rows.map(row => (row as { name: string }).name)).toEqual(['A', 'B', 'C', 'D', 'Early'])
    expect(same(rows[1], B) && same(rows[2], C)).toBe(true)
  })
})
