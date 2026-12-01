// root-history.spec.ts — removing an install from the root screen's history (jwize,
// 2026-12-01: "remove installs from the install history as well"). A root that ran here
// before is forgotten in the activation record; a package saved in this hive is put away
// and can be put back; neither moves what runs, and nothing is deleted.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { forgetPreviousRoot, previousRoots } from './acquire'
import { ROOT_PUT_AWAY_KEY, putAwayRoots, putBackRoot, putBackTaken, removeFromHistory } from './root-history'

const RECORD_KEY = 'core-adapter.installed-manifest'
const A = 'a'.repeat(64)
const B = 'b'.repeat(64)
const C = 'c'.repeat(64)
const record = () => JSON.parse(localStorage.getItem(RECORD_KEY) ?? 'null')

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

  it('removed from the history is forgotten there and put nowhere — it was only ever a line', () => {
    removeFromHistory(A, false)
    expect(previousRoots(record())).toEqual([B])
    expect(putAwayRoots()).toEqual([])
    expect(localStorage.getItem(ROOT_PUT_AWAY_KEY)).toBeNull()
  })
})

describe('a package saved in this hive', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem(RECORD_KEY, JSON.stringify({ version: 2, previous: [A, B] }))
  })

  it('is put away, newest first, each once — and stops being a root that ran before', () => {
    removeFromHistory(A, true)
    removeFromHistory(C, true)
    removeFromHistory(A, true)
    expect(putAwayRoots()).toEqual([A, C])
    expect(previousRoots(record())).toEqual([B])
  })

  it('is put back by its signature, and the record goes when nothing is put away', () => {
    removeFromHistory(A, true)
    removeFromHistory(C, true)
    putBackRoot(A)
    expect(putAwayRoots()).toEqual([C])
    putBackRoot(C)
    expect(putAwayRoots()).toEqual([])
    expect(localStorage.getItem(ROOT_PUT_AWAY_KEY)).toBeNull()
    // Putting back does not invent a past: it ran before only if the record says so.
    expect(previousRoots(record())).toEqual([B])
  })

  it('goes back in the list by itself once it is taken again — it runs, or ran here since', () => {
    removeFromHistory(A, true)
    removeFromHistory(C, true)
    // Nothing was taken: what runs and what ran before are other roots.
    putBackTaken([B, null, undefined])
    expect(putAwayRoots()).toEqual([C, A])
    // C was taken by its signature and runs now; A ran here since and was left again.
    putBackTaken([C, A])
    expect(putAwayRoots()).toEqual([])
    expect(localStorage.getItem(ROOT_PUT_AWAY_KEY)).toBeNull()
  })

  it('takes only signatures, and reads a damaged list as an empty one', () => {
    removeFromHistory('not a signature', true)
    removeFromHistory('', true)
    expect(putAwayRoots()).toEqual([])
    for (const damaged of ['{not json', '"text"', '{}', JSON.stringify([A, 7, 'x', A])]) {
      localStorage.setItem(ROOT_PUT_AWAY_KEY, damaged)
      expect(putAwayRoots()).toEqual(damaged.includes(A) ? [A] : [])
    }
  })
})

describe('what removing is made of', () => {
  const SOURCE = readFileSync(join(__dirname, 'root-history.ts'), 'utf8')
  const code = SOURCE.split('\n').filter(line => !line.trimStart().startsWith('//')).join('\n')

  it('deletes nothing: no pool member, no file, no held byte', () => {
    // The saved packages pool is append-only (host-pool.ts): a member is never removed.
    expect(code).not.toMatch(/removeEntry\(|createWritable\(|getDirectoryHandle\(|getFileHandle\(/)
  })

  it('moves nothing that runs: no take, no stamp, no selection', () => {
    expect(code).not.toMatch(/acquire\(|applySelection\(|stampInstalledPackage|takeRoot/)
    // Its one record is its own list; the activation record is rewritten by its owner.
    expect([...code.matchAll(/localStorage\.setItem\(/g)]).toHaveLength(1)
    expect([...code.matchAll(/localStorage\.removeItem\(/g)]).toHaveLength(1)
    expect(code).toMatch(/localStorage\.setItem\(ROOT_PUT_AWAY_KEY,/)
    expect(code).toMatch(/forgetPreviousRoot\(asked\)/)
  })
})
