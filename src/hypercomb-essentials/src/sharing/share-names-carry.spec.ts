// sharing/share-names-carry.spec.ts — THE SHARE NAMES, CARRIED AT BOOT: only an index that still needs it is written,
// and it is written as it is (the write funnel names the old roots under the new names).
import { describe, expect, it, vi } from 'vitest'
import type { HiveIndexResult, PutHiveResult } from './hive-pointer.js'
import { carryShareNamesForward, holdsUncarriedShareNames } from './share-names-carry.js'

const A = 'a'.repeat(64)
const B = 'b'.repeat(64)
const ME = 'c'.repeat(64)

const index = (roots: Record<string, string>): HiveIndexResult => ({
  ok: true,
  manifest: { roots, createdAt: 100, pubkey: ME, doors: { 'site/blog': ['jwize.com'] }, signedContent: { v: 1, roots, extra: 'kept' } },
})

const okPut = async (): Promise<PutHiveResult> => ({ ok: true, pubkey: ME, createdAt: 101 })

describe('the share names, carried at boot', () => {
  it('asks for a write only while an old name is not yet named under its new one, or is behind it', () => {
    expect(holdsUncarriedShareNames({ 'stage:live': A })).toBe(true)
    expect(holdsUncarriedShareNames({ 'staged:jwize.com': A })).toBe(true)
    expect(holdsUncarriedShareNames({ 'stage:live': A, 'listed:live': B })).toBe(true)
    expect(holdsUncarriedShareNames({ 'stage:live': A, 'listed:live': A })).toBe(false)
    expect(holdsUncarriedShareNames({ 'listed:live': A, 'shared:jwize.com': B, 'site/blog': A })).toBe(false)
    expect(holdsUncarriedShareNames({})).toBe(false)
  })

  it('writes back an index that still holds an old name, as it was read, on each host', async () => {
    const roots = { 'stage:published': A, 'site/blog': B }
    const putIndex = vi.fn(okPut)
    const result = await carryShareNamesForward({
      hosts: async () => ['jwize.com', 'jwize.com', 'other.com'],
      publisher: async () => ME,
      fetchIndex: async () => index(roots),
      putIndex,
    })
    expect(result).toEqual({ carried: ['jwize.com', 'other.com'], unchanged: [], failed: [] })
    expect(putIndex).toHaveBeenCalledTimes(2)
    expect(putIndex).toHaveBeenCalledWith('jwize.com', roots, { 'site/blog': ['jwize.com'] }, 100, { v: 1, roots, extra: 'kept' })
  })

  it('never writes an index with no old name, nor one it could not read', async () => {
    const putIndex = vi.fn(okPut)
    const reads: Record<string, HiveIndexResult> = {
      'new.com': index({ 'listed:live': A }),
      'none.com': { ok: false, reason: 'http', status: 404 },
      'down.com': { ok: false, reason: 'unreachable' },
    }
    const result = await carryShareNamesForward({
      hosts: async () => Object.keys(reads),
      publisher: async () => ME,
      fetchIndex: async host => reads[host]!,
      putIndex,
    })
    expect(putIndex).not.toHaveBeenCalled()
    expect(result.carried).toEqual([])
    expect(result.unchanged).toEqual(['new.com', 'none.com'])
    expect(result.failed.map(f => f.host)).toEqual(['down.com'])
  })

  it('does nothing without a key, and says why a host refused', async () => {
    const putIndex = vi.fn(okPut)
    expect(await carryShareNamesForward({ hosts: async () => ['jwize.com'], publisher: async () => '', fetchIndex: async () => index({ 'stage:live': A }), putIndex }))
      .toEqual({ carried: [], unchanged: [], failed: [] })
    expect(putIndex).not.toHaveBeenCalled()
    const refused = await carryShareNamesForward({
      hosts: async () => ['jwize.com'],
      publisher: async () => ME,
      fetchIndex: async () => index({ 'stage:live': A }),
      putIndex: async () => ({ ok: false, pubkey: '', createdAt: 0, reason: 'host said 403' }),
    })
    expect(refused.failed).toEqual([{ host: 'jwize.com', reason: 'host said 403' }])
  })
})
