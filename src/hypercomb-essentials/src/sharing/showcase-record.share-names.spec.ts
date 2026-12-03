// sharing/showcase-record.share-names.spec.ts — readSignedAt under either name: the new name, the old one where the
// new is absent, and the OLD one where the two differ (a device still on an older version moved it since). Its `sig`
// is always what the new name holds, so a compare-and-swap on the new name is never refused forever.
import { afterEach, describe, expect, it, vi } from 'vitest'

let roots: Record<string, string> = {}
vi.mock('./key-list.client.js', () => ({ publisherKeyHex: async () => '' }))
vi.mock('./hive-pointer.js', () => ({
  fetchHiveIndex: async () => ({ ok: false, reason: 'http', status: 404 }),
  ownHiveRoot: async (_host: string, key: string) => roots[key] ?? null,
  setHiveRoot: async () => ({ ok: true }),
}))

import { readSignedAt, sharedKey } from './showcase-record.js'

const ZONE = 'jwize.com'
const OLD = '1'.repeat(64)
const NEW = '2'.repeat(64)
const record = (lineage: string) => ({ kind: 'host:showcase', zone: ZONE, items: [{ pubkey: 'a'.repeat(64), lineage }], domains: [] })

const serve = (byName: Record<string, string>) => {
  roots = byName
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === `https://${ZONE}/${OLD}`) return new Response(JSON.stringify(record('old')))
    if (url === `https://${ZONE}/${NEW}`) return new Response(JSON.stringify(record('new')))
    return new Response('', { status: 404 })
  }))
}

const lineageOf = (read: Awaited<ReturnType<typeof readSignedAt>>) => read.record?.items.map(item => item.lineage)

describe('readSignedAt reads the shared list under either name', () => {
  afterEach(() => { vi.unstubAllGlobals(); roots = {} })

  it('the new name alone', async () => {
    serve({ [`shared:${ZONE}`]: NEW })
    const read = await readSignedAt(ZONE, sharedKey(ZONE))
    expect(read.sig).toBe(NEW)
    expect(lineageOf(read)).toEqual(['new'])
  })

  it('the old name alone: read from there, and the compare-and-swap expects the new name free', async () => {
    serve({ [`staged:${ZONE}`]: OLD })
    const read = await readSignedAt(ZONE, sharedKey(ZONE))
    expect(read.sig).toBeNull()
    expect(lineageOf(read)).toEqual(['old'])
  })

  it('both names, in step', async () => {
    serve({ [`staged:${ZONE}`]: NEW, [`shared:${ZONE}`]: NEW })
    const read = await readSignedAt(ZONE, sharedKey(ZONE))
    expect(read.sig).toBe(NEW)
    expect(lineageOf(read)).toEqual(['new'])
  })

  it('both names, differing: an older device moved the old one, so its record is read; the swap expects the new name as it is', async () => {
    serve({ [`staged:${ZONE}`]: OLD, [`shared:${ZONE}`]: NEW })
    const read = await readSignedAt(ZONE, sharedKey(ZONE))
    expect(read.sig).toBe(NEW)
    expect(lineageOf(read)).toEqual(['old'])
  })

  it('a key never renamed reads only itself', async () => {
    serve({ [`showcase:${ZONE}`]: NEW, [`staged:${ZONE}`]: OLD })
    const read = await readSignedAt(ZONE, `showcase:${ZONE}`)
    expect(read.sig).toBe(NEW)
    expect(lineageOf(read)).toEqual(['new'])
  })
})
