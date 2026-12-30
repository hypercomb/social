import { SignatureService } from '@hypercomb/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { offeredRootKey, type OfferedPublishDeps } from '../../../pools/offered-pool.js'
import { PatchExchange, PATCH_POOL, readContributions, type Contribution } from './patch-pool.js'
import type { Stamp } from '../rooms/stamp-format.js'

const alice = { host: 'example.org', pubkey: 'a'.repeat(64) }
const bob = { ...alice, pubkey: 'b'.repeat(64) }
const patch = (tool: 'brick' | 'wall' | 'jewel'): Stamp =>
  ({ format: 'solomon:stamp:1', width: 1, height: 1, cells: [{ col: 0, row: 0, tool }] })

function hive() {
  const roots = new Map<string, Record<string, string>>()
  const remote = new Map<string, Uint8Array>()
  const local = new Map<string, Uint8Array>()
  const state = { owner: alice, online: true, during: () => {} }
  const publisher: OfferedPublishDeps = {
    async put(bytes) {
      const sig = await SignatureService.sign(bytes.slice().buffer as ArrayBuffer)
      local.set(sig, bytes)
      return sig
    },
    bytesOf: async sig => local.get(sig) ?? null,
    async publish(_, sigs, read) {
      if (!state.online) return { ok: false, error: 'Offline' }
      for (const sig of sigs) remote.set(sig, (await read(sig))!)
      state.during()
      return { ok: true }
    },
    async stamp(_, key, sig) { roots.set(state.owner.pubkey, { [key]: sig }); return { ok: true } },
    async clear() { roots.delete(state.owner.pubkey); return { ok: true } },
  }
  const create = (value: Contribution[] = []) => new PatchExchange({
    hydrated: true, get value() { return value }, write(rows) { value = rows },
  }, {
    publisher: () => publisher, zones: async () => [alice.host],
    head: async (_, key, meaning) => roots.get(key)?.[offeredRootKey(meaning)] ?? null,
    io: {
      keysOf: async () => [alice.pubkey], offerersOf: async () => [bob.pubkey],
      own: async () => state.owner, atom: async (_, sig) => remote.get(sig) ?? null,
      indexOf: async (_, key) => roots.get(key) ?? null,
    },
  })
  return { create, remote, local, state, roots }
}

describe('public areas', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers() })

  it('discovers two authors, preserves another device’s work and rejects corrupt bytes', async () => {
    const { create, state, remote, local } = hive()
    const a = create()
    const id = a.queue(alice, patch('brick'))
    await a.flush()
    expect(a.status).toContain('Published')
    local.clear()
    const second = create()
    second.queue(alice, patch('wall'))
    await second.flush()
    state.owner = bob
    second.queue(bob, patch('jewel'))
    await second.flush()
    const reader = create()
    expect(await reader.browse()).toHaveLength(3)
    state.owner = alice
    a.queue(alice, null, id)
    await a.flush()
    const offers = await reader.browse()
    expect(offers.map(o => o.stamp.cells[0]!.tool).sort()).toEqual(['jewel', 'wall'])
    remote.set(offers[0]!.sig, new TextEncoder().encode(JSON.stringify(patch('brick'))))
    expect(await reader.browse()).toHaveLength(1)
  })

  it('coalesces, survives an offline restart, and will only retry as the original owner', async () => {
    const { create, state, roots } = hive()
    const a = create()
    state.online = false
    const id = a.queue(alice, patch('brick'))
    a.queue(alice, patch('wall'), id)
    await vi.advanceTimersByTimeAsync(701)
    await a.flush()
    expect(a.mine(alice)[0]?.pending).toBe(true)
    const b = create(readContributions(JSON.parse(JSON.stringify(a.mine(alice))))!)
    state.online = true
    state.owner = bob
    await b.flush()
    expect(roots.size).toBe(0)
    state.owner = alice
    await b.flush()
    expect((await b.browse()).map(o => o.stamp)).toEqual([patch('wall')])
    b.queue(alice, null, id)
    await b.flush()
    expect(roots.size).toBe(0)
  })

  it('keeps edits made during upload, including duplicate contributions', async () => {
    const { create, state } = hive()
    const a = create()
    const id = a.queue(alice, patch('brick'))
    state.during = () => { a.queue(alice, patch('wall'), id) }
    await a.flush()
    expect(a.mine(alice)[0]?.pending).toBe(true)
    state.during = () => {}
    a.queue(alice, patch('wall'))
    await a.flush()
    a.queue(alice, null, id)
    await a.flush()
    expect((await a.browse()).map(o => o.stamp)).toEqual([patch('wall')])
  })

  it('keeps an unlisted upload pending and out of the world even for its creator', async () => {
    const { create, state, roots } = hive()
    const guest = state.owner = { ...alice, pubkey: 'e'.repeat(64) }
    const a = create()
    const id = a.queue(guest, patch('brick'))
    await a.flush()
    expect(roots.has(guest.pubkey)).toBe(true)
    expect(a.status).toContain('Check publishing access')
    expect(a.mine(guest)[0]?.pending).toBe(true)
    expect(await a.browse()).toEqual([])
    a.queue(guest, null, id)
    await a.flush()
    expect(roots.has(guest.pubkey)).toBe(false)
  })

  it('does not replace a changed or unreadable list', async () => {
    const { create, state, roots } = hive()
    const a = create()
    const key = offeredRootKey(PATCH_POOL)
    const conflict = { [key]: 'c'.repeat(64) }
    state.during = () => { roots.set(alice.pubkey, conflict) }
    a.queue(alice, patch('brick'))
    await a.flush()
    expect(a.status).toContain('changed')
    await a.flush()
    expect(a.status).toContain('verify')
    expect(roots.get(alice.pubkey)).toEqual(conflict)
  })
})
