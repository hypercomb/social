// root-history.spec.ts — removing an install from the root screen's history (jwize,
// 2026-12-01: "remove installs from the install history as well"). A root that ran here
// before is forgotten in the activation record; a package saved in this hive is put away
// and can be put back; neither moves what runs, and nothing is deleted. The list of what
// was put away is a document in a pool of meaning, written through the Store.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetPreviousRoot, previousRoots } from './acquire'
import { ROOT_PUT_AWAY_POOL, putAwayRoots, putBackRoot, putBackTaken, removeFromHistory } from './root-history'

const RECORD_KEY = 'core-adapter.installed-manifest'
const A = 'a'.repeat(64)
const B = 'b'.repeat(64)
const C = 'c'.repeat(64)
const record = () => JSON.parse(localStorage.getItem(RECORD_KEY) ?? 'null')

/** The Store as the screen meets it: pools opened by meaning, one current document each. */
const fakeStore = () => {
  const pools = new Map<string, { name: string; doc: ArrayBuffer | null }>()
  const minted: string[] = []
  const writes: { meaning: string; keep: string }[] = []
  const store = {
    initialize: vi.fn(async () => {}),
    openPool: vi.fn(async (meaning: string) => pools.get(meaning) ?? null),
    getPool: vi.fn(async (meaning: string) => {
      if (!pools.has(meaning)) { pools.set(meaning, { name: meaning, doc: null }); minted.push(meaning) }
      return pools.get(meaning)!
    }),
    getPoolDoc: vi.fn(async (pool: { doc: ArrayBuffer | null } | undefined) => pool?.doc ?? null),
    putPoolDoc: vi.fn(async (pool: { name: string; doc: ArrayBuffer | null }, bytes: ArrayBuffer, _subKey?: string, options?: { keep?: string }) => {
      pool.doc = bytes
      writes.push({ meaning: pool.name, keep: options?.keep ?? 'versions' })
      return 'written'
    }),
  }
  ;(globalThis as { ioc?: unknown }).ioc = { get: (key: string) => key === '@hypercomb.social/Store' ? store : undefined }
  const damage = (text: string): void => { pools.set(ROOT_PUT_AWAY_POOL, { name: ROOT_PUT_AWAY_POOL, doc: new TextEncoder().encode(text).buffer as ArrayBuffer }) }
  return { store, minted, writes, damage }
}

afterEach(() => { delete (globalThis as { ioc?: unknown }).ioc })

describe('a root that ran here before', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem(RECORD_KEY, JSON.stringify({ version: 2, layers: ['l'], bees: ['x'], dependencies: ['d'], beeDeps: { x: ['d'] }, previous: [A, B], source: 'sentinel' }))
  })

  it('is forgotten in the activation record, and nothing else in the record moves', () => {
    expect(forgetPreviousRoot(A)).toBe(true)
    expect(previousRoots(record())).toEqual([B])
    expect(record()).toEqual({ version: 2, layers: ['l'], bees: ['x'], dependencies: ['d'], beeDeps: { x: ['d'] }, previous: [B], source: 'sentinel' })
  })

  it('writes nothing when the record does not name it, or there is no record to read', () => {
    const before = localStorage.getItem(RECORD_KEY)
    expect(forgetPreviousRoot(C)).toBe(false)
    expect(localStorage.getItem(RECORD_KEY)).toBe(before)
    for (const damaged of ['{not json', 'null', '"text"', JSON.stringify({ version: 2 })]) {
      localStorage.setItem(RECORD_KEY, damaged)
      expect(forgetPreviousRoot(A)).toBe(false)
      expect(localStorage.getItem(RECORD_KEY)).toBe(damaged)
    }
    localStorage.removeItem(RECORD_KEY)
    expect(forgetPreviousRoot(A)).toBe(false)
    expect(localStorage.getItem(RECORD_KEY)).toBeNull()
  })

  it('removed from the history is forgotten there and put nowhere — it was only ever a line', async () => {
    const w = fakeStore()
    await removeFromHistory(A, false)
    expect(previousRoots(record())).toEqual([B])
    expect(await putAwayRoots()).toEqual([])
    // Not even the pool is made for it.
    expect(w.minted).toEqual([])
    expect(w.writes).toEqual([])
  })
})

describe('a package saved in this hive', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem(RECORD_KEY, JSON.stringify({ version: 2, previous: [A, B] }))
  })

  it('is put away, newest first, each once — and stops being a root that ran before', async () => {
    fakeStore()
    await removeFromHistory(A, true)
    await removeFromHistory(C, true)
    await removeFromHistory(A, true)
    expect(await putAwayRoots()).toEqual([A, C])
    expect(previousRoots(record())).toEqual([B])
  })

  it('is kept as a document in its pool of meaning, through the Store, and reading never makes the pool', async () => {
    const w = fakeStore()
    expect(await putAwayRoots()).toEqual([])
    expect(w.minted).toEqual([])
    await removeFromHistory(A, true)
    expect(w.minted).toEqual([ROOT_PUT_AWAY_POOL])
    // A press of the participant's: the versions before it are kept.
    expect(w.writes).toEqual([{ meaning: 'root:put-away', keep: 'versions' }])
    // Nothing of it is a browser key.
    expect(Object.keys(localStorage)).toEqual([RECORD_KEY])
  })

  it('is put back by its signature, and putting back invents no past', async () => {
    const w = fakeStore()
    await removeFromHistory(A, true)
    await removeFromHistory(C, true)
    await putBackRoot(A)
    expect(await putAwayRoots()).toEqual([C])
    await putBackRoot(C)
    expect(await putAwayRoots()).toEqual([])
    // It ran before only if the record says so.
    expect(previousRoots(record())).toEqual([B])
    // Putting back what was never put away writes nothing.
    const writes = w.writes.length
    await putBackRoot(B)
    expect(w.writes).toHaveLength(writes)
  })

  it('goes back in the list by itself once it is taken again — it runs, or ran here since', async () => {
    const w = fakeStore()
    await removeFromHistory(A, true)
    await removeFromHistory(C, true)
    // Nothing was taken: what runs and what ran before are other roots.
    await putBackTaken([B, null, undefined])
    expect(await putAwayRoots()).toEqual([C, A])
    // C was taken by its signature and runs now; A ran here since and was left again.
    await putBackTaken([C, A])
    expect(await putAwayRoots()).toEqual([])
    // The software's own tidying keeps one current record, not a version.
    expect(w.writes.at(-1)).toEqual({ meaning: 'root:put-away', keep: 'current' })
  })

  it('takes only signatures, reads a damaged document as an empty list, and does nothing with no store', async () => {
    const w = fakeStore()
    await removeFromHistory('not a signature', true)
    await removeFromHistory('', true)
    expect(await putAwayRoots()).toEqual([])
    expect(w.writes).toEqual([])
    for (const damaged of ['{not json', '"text"', '{}', JSON.stringify({ v: 1, roots: [A, 7, 'x', A] })]) {
      w.damage(damaged)
      expect(await putAwayRoots()).toEqual(damaged.includes(A) ? [A] : [])
    }
    delete (globalThis as { ioc?: unknown }).ioc
    await removeFromHistory(A, true)
    expect(await putAwayRoots()).toEqual([])
  })
})

describe('what removing is made of', () => {
  const SOURCE = readFileSync(join(__dirname, 'root-history.ts'), 'utf8')
  const ACQUIRE = readFileSync(join(__dirname, 'acquire.ts'), 'utf8')
  const code = SOURCE.split('\n').filter(line => !line.trimStart().startsWith('//')).join('\n')

  it('deletes nothing: no pool member, no file, no held byte', () => {
    // The saved packages pool is append-only (host-pool.ts): a member is never removed.
    expect(code).not.toMatch(/removeEntry\(|createWritable\(|getDirectoryHandle\(|getFileHandle\(/)
  })

  it('moves nothing that runs: no take, no stamp, no selection', () => {
    expect(code).not.toMatch(/acquire\(|applySelection\(|stampInstalledPackage|takeRoot/)
    expect(code).toMatch(/forgetPreviousRoot\(asked\)/)
  })

  it('keeps no browser key of its own: its list goes through the Store', () => {
    expect(code).not.toMatch(/localStorage|sessionStorage/)
    expect(code).toMatch(/held\.putPoolDoc\(pool,/)
    // The pool is in the census, so a walk of the root never takes it for a lineage bag.
    const REGISTRY = readFileSync(join(__dirname, '..', '..', 'hypercomb-core', 'src', 'core', 'pool-registry.ts'), 'utf8')
    expect(REGISTRY).toMatch(/'root:put-away',/)
  })

  it('edits the activation record only through that record\'s one writer', () => {
    expect([...ACQUIRE.matchAll(/localStorage\.setItem\(INSTALL_MANIFEST_KEY/g)]).toHaveLength(1)
    const forget = ACQUIRE.slice(ACQUIRE.indexOf('export const forgetPreviousRoot'), ACQUIRE.indexOf('const activate = async ('))
    expect(forget).toMatch(/writeActivationRecord\(\{ \.\.\.record, previous: kept \}\)/)
    expect(forget).not.toMatch(/localStorage\.setItem\(/)
  })
})
