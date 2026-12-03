// hypercomb-shim/src/bootstrap/share-names.spec.ts
//
// THE WORD IS SHARE (2026-12-01): the shim reads an index under the new names (`listed:<word>`, `shared:<zone>`) and,
// where they are absent, under the old ones; it writes only the new names; and it asks a hive with the word that hive
// knows. MIRRORED: essentials sharing/share-names.spec.ts.
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { describe, expect, it, vi } from 'vitest'
import { ownerBridge, SHOWCASE_CHANNEL } from './owner-bridge'
import { carryRenamedRootsForward, readZoneOwners, rootUnderEitherName, sharedKey } from './showcase-record'

const A = 'a'.repeat(64)
const B = 'b'.repeat(64)

describe('the share names in the shim', () => {
  it('names what is shared with a community shared:<zone>', () => {
    expect(sharedKey('jwize.com')).toBe('shared:jwize.com')
  })

  it('reads the new name, the old where the new is absent, and the old where the two differ (an older device moved it)', () => {
    expect(rootUnderEitherName({ 'listed:live': A, 'stage:live': A }, 'listed:live')).toBe(A)
    expect(rootUnderEitherName({ 'listed:live': A }, 'listed:live')).toBe(A)
    expect(rootUnderEitherName({ 'listed:live': A, 'stage:live': B }, 'listed:live')).toBe(B)
    expect(rootUnderEitherName({ 'stage:live': B }, 'listed:live')).toBe(B)
    expect(rootUnderEitherName({ 'staged:jwize.com': B }, 'shared:jwize.com')).toBe(B)
    expect(rootUnderEitherName({ 'staged:jwize.com': B }, 'showcase:jwize.com')).toBeUndefined()
  })

  it('copies an old root forward, and the old name moves with the new one (the dual pointer)', () => {
    const old = { 'stage:live': A, 'staged:jwize.com': B, x: A }
    expect(carryRenamedRootsForward(old, old)).toEqual({ ...old, 'listed:live': A, 'shared:jwize.com': B })
    const before = { 'shared:jwize.com': A, 'staged:jwize.com': A }
    expect(carryRenamedRootsForward({ 'shared:jwize.com': B, 'staged:jwize.com': A }, before)).toEqual({ 'shared:jwize.com': B, 'staged:jwize.com': B })
    expect(carryRenamedRootsForward({ 'shared:jwize.com': A, 'staged:jwize.com': B }, before)).toEqual({ 'shared:jwize.com': B, 'staged:jwize.com': B })
    // A fresh index gets no old name.
    expect(carryRenamedRootsForward({ 'listed:live': A }, {})).toEqual({ 'listed:live': A })
  })
})

describe('readZoneOwners reads what is shared under either name', () => {
  const secret = generateSecretKey()
  const owner = getPublicKey(secret)
  const zone = 'hypercomb.com'
  const hash = async (data: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', data as BufferSource))].map(b => b.toString(16).padStart(2, '0')).join('')
  const record = (lineage: string) => new TextEncoder().encode(JSON.stringify({ kind: 'host:showcase', zone, items: [{ pubkey: owner, lineage }], domains: [] }))
  const serve = async (roots: (sigs: { old: string; current: string }) => Record<string, string>) => {
    const old = record('old')
    const current = record('current')
    const sigs = { old: await hash(old), current: await hash(current) }
    const index = finalizeEvent({ kind: 30564, created_at: 1, tags: [], content: JSON.stringify({ v: 1, roots: roots(sigs) }) }, secret)
    const indexes = await hash(new TextEncoder().encode('hive:indexes'))
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === `https://${zone}/${indexes}/${owner}`) return new Response(JSON.stringify(index), { status: 200 })
      if (url === `https://${zone}/${sigs.old}`) return new Response(old, { status: 200 })
      if (url === `https://${zone}/${sigs.current}`) return new Response(current, { status: 200 })
      return new Response('', { status: 404 })
    }))
  }

  it('an index written before the rename: staged:<zone> is read', async () => {
    await serve(({ old }) => ({ [`staged:${zone}`]: old }))
    try { expect((await readZoneOwners(zone, [owner])).staged?.items).toEqual([{ pubkey: owner, lineage: 'old' }]) } finally { vi.unstubAllGlobals() }
  })

  it('an index carried forward, both names in step: the list they name is read', async () => {
    await serve(({ current }) => ({ [`staged:${zone}`]: current, [`shared:${zone}`]: current }))
    try { expect((await readZoneOwners(zone, [owner])).staged?.items).toEqual([{ pubkey: owner, lineage: 'current' }]) } finally { vi.unstubAllGlobals() }
  })

  it('an older device moved the old name since: what it shared is read, not the stale new name', async () => {
    await serve(({ old, current }) => ({ [`staged:${zone}`]: old, [`shared:${zone}`]: current }))
    try { expect((await readZoneOwners(zone, [owner])).staged?.items).toEqual([{ pubkey: owner, lineage: 'old' }]) } finally { vi.unstubAllGlobals() }
  })
})

describe('the page asks a hive with the word it knows', () => {
  const hive = (answersShare: boolean) => {
    const asked: string[] = []
    const channel = new BroadcastChannel(SHOWCASE_CHANNEL)
    channel.onmessage = (event: MessageEvent) => {
      const data = event.data as { t: string; id: string }
      if (data.t === 'hello') channel.postMessage({ t: 'here', id: data.id, pubkey: A, ...(answersShare ? { share: true } : {}) })
      else { asked.push(data.t); channel.postMessage({ t: 'done', id: data.id, ok: true, changed: true }) }
    }
    return { asked, close: () => channel.close() }
  }

  it('a hive that says share is asked with share; an older one with stage', async () => {
    for (const [answersShare, word] of [[true, 'share'], [false, 'stage']] as const) {
      const other = hive(answersShare)
      const bridge = ownerBridge(1_000, 1_000, 1_000)!
      try {
        expect(await bridge.hello()).toBe(A)
        expect(await bridge.stage!({ zone: 'jwize.com', on: [], off: [] })).toEqual({ ok: true, changed: true })
        expect(other.asked).toEqual([word])
      } finally { other.close() }
    }
  })
})
