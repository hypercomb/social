import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const carried = new Set<string>()
vi.mock('../sharing/community-hosts.js', async original => ({
  ...await original<typeof import('../sharing/community-hosts.js')>(),
  addCommunityHost: async (host: string) => { carried.add(host); return host },
  removeCommunityHost: async (host: string) => carried.delete(host),
  listCommunityHosts: async () => [...carried].sort(),
}))

import { readFollowing, unfollowHost, welcomeHost } from './following.js'

const key = 'e'.repeat(64)
let kept: ArrayBuffer | null, storing: boolean

beforeEach(() => {
  carried.clear(); kept = null; storing = true
  const store = {
    getPool: async () => ({}), getPoolDoc: async () => kept,
    putPoolDoc: async (_pool: unknown, bytes: ArrayBuffer) => { if (!storing) return null; kept = bytes; return 'f'.repeat(64) },
  }
  const sync = { publicHostDomain: () => 'mine.example' }
  vi.stubGlobal('ioc', { get: (name: string) => name.endsWith('/Store') ? store : name.endsWith('/HostSyncService') ? sync : undefined })
})
afterEach(() => { vi.unstubAllGlobals() })

const theirs = async (): Promise<'theirs'> => 'theirs'

describe('a host that answered the link', () => {
  it('is followed without a word once its domain says it is theirs', async () => {
    expect(await welcomeHost({ host: 'ines.example', key }, theirs)).toBe(true)
    expect(await readFollowing()).toEqual([{ host: 'ines.example', follows: true, followsBack: true }])
  })

  it('is not followed where the domain names somebody else, and is asked again where it said nothing', async () => {
    expect(await welcomeHost({ host: 'ines.example', key }, async () => 'not')).toBe(true)
    expect(await welcomeHost({ host: 'ines.example', key }, async () => 'unreached')).toBe(false)
    expect(await readFollowing()).toEqual([])
  })

  it('stays left once it is left, however often it answers', async () => {
    await welcomeHost({ host: 'ines.example', key }, theirs)
    expect(await unfollowHost('ines.example')).toBe(true)
    const asks = vi.fn(theirs)
    expect(await welcomeHost({ host: 'ines.example', key }, asks)).toBe(true)
    expect(asks).not.toHaveBeenCalled()
    expect(await readFollowing()).toEqual([{ host: 'ines.example', follows: false, followsBack: true }])
  })

  it('is never followed where that cannot be written down', async () => {
    storing = false
    expect(await welcomeHost({ host: 'ines.example', key }, theirs)).toBe(false)
    expect(carried.size).toBe(0)
  })

  it('is never an address on this computer or its network, nor the participant\'s own', async () => {
    const asks = vi.fn(theirs)
    for (const host of ['localhost:4250', '127.0.0.1', '192.168.1.1', '10.0.0.5', 'router.local', 'nas.lan', 'ines.example:8080', 'mine.example']) expect(await welcomeHost({ host, key }, asks)).toBe(true)
    expect(asks).not.toHaveBeenCalled()
    expect(carried.size).toBe(0)
  })
})
