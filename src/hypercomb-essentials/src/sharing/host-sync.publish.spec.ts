// host-sync.publish.spec.ts — PUBLISH THESE FILES NOW. A commit uploads every
// new file to a host and reads it back before the install pointer moves: a
// file already served is not sent again, every upload is signed, and the
// first file the host will not serve stops the publish and is named.

import { beforeAll, describe, expect, it, vi } from 'vitest'
import { SignatureService } from '@hypercomb/core'

const registry = new Map<string, unknown>()
;(window as unknown as { ioc: unknown }).ioc = {
  register: (key: string, value: unknown) => { registry.set(key, value) },
  get: (key: string) => registry.get(key),
  whenReady: () => undefined,
}

type Publish = (host: string, sigs: readonly string[], bytesOf: (sig: string) => Promise<Uint8Array | null>, options?: { lanes?: number }) =>
  Promise<{ ok: true; sent: number; held: number } | { ok: false; error: string; sig?: string }>
let publishAtoms: Publish

beforeAll(async () => {
  registry.set('@diamondcoreprocessor.com/NostrSigner', {
    signEvent: async (event: Record<string, unknown>) => ({ ...event, id: 'e', pubkey: 'p'.repeat(64), sig: 's' }),
  })
  // The sharing boot bee registers the host sync (atomic-modules-plan.md); the
  // spec takes the instance the module exports.
  const { hostSyncService } = await import('./host-sync.service.js')
  publishAtoms = (hostSyncService as unknown as { publishAtoms: Publish }).publishAtoms
})

const file = async (text: string) => {
  const bytes = new TextEncoder().encode(text)
  return { bytes, sig: await SignatureService.sign(bytes.slice().buffer as ArrayBuffer) }
}

/** A host that serves what it holds and takes a signed PUT whose body hashes to its URL. */
const host = (held: Map<string, Uint8Array>, refuse = new Set<string>()) => vi.fn(async (url: string, init?: RequestInit) => {
  const sig = url.split('?')[0].split('/').pop()! // a host reads the path; a query (`?held`) does not change it
  if (init?.method === 'PUT') {
    if (!String((init.headers as Record<string, string>)['Authorization']).startsWith('Nostr ')) return new Response(null, { status: 401 })
    if (refuse.has(sig)) return new Response(null, { status: 403 })
    held.set(sig, new Uint8Array(init.body as ArrayBuffer))
    return new Response(null, { status: 201 })
  }
  const bytes = held.get(sig)
  // A miss answers like an SPA fallback: 200 with a page — never a held file.
  if (init?.method === 'HEAD') return bytes ? new Response(null, { status: 200, headers: { 'content-type': 'application/octet-stream' } }) : new Response(null, { status: 200, headers: { 'content-type': 'text/html' } })
  return bytes ? new Response(bytes.slice()) : new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html' } })
})

describe('publishAtoms', () => {
  it('sends what the host lacks, skips what it serves, and reads every upload back', async () => {
    const [a, b] = [await file('{"name":"root"}'), await file('export {}')]
    const held = new Map([[a.sig, a.bytes]])
    const fetch = host(held)
    vi.stubGlobal('fetch', fetch)
    const local = new Map([[a.sig, a.bytes], [b.sig, b.bytes]])
    const outcome = await publishAtoms('content.example.com', [a.sig, b.sig], async sig => local.get(sig) ?? null)
    expect(outcome).toEqual({ ok: true, sent: 1, held: 1 })
    expect(new TextDecoder().decode(held.get(b.sig))).toBe('export {}')
    // A write goes to the zone ROOT — the retired content face folds away.
    expect(fetch.mock.calls.filter(([, init]) => init?.method === 'PUT').map(([url]) => url)).toEqual([`https://example.com/${b.sig}`])
    vi.unstubAllGlobals()
  })

  it('stops at the first file the host will not take, and names it', async () => {
    const b = await file('export const x = 1')
    vi.stubGlobal('fetch', host(new Map(), new Set([b.sig])))
    const outcome = await publishAtoms('http://localhost:4270/', [b.sig], async () => b.bytes)
    expect(outcome).toMatchObject({ ok: false, sig: b.sig, error: 'localhost:4270 does not accept uploads from this key' })
    vi.unstubAllGlobals()
  })

  it('runs files in lanes at once, and still sends and reads back every one', async () => {
    const files = await Promise.all(Array.from({ length: 24 }, (_, i) => file(`atom ${i}`)))
    const held = new Map<string, Uint8Array>()
    const serve = host(held)
    let inFlight = 0
    let most = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      inFlight++; most = Math.max(most, inFlight)
      await new Promise(resolve => setTimeout(resolve, 2))
      try { return await serve(url, init) } finally { inFlight-- }
    }))
    const local = new Map(files.map(f => [f.sig, f.bytes]))
    const outcome = await publishAtoms('example.com', files.map(f => f.sig), async sig => local.get(sig) ?? null, { lanes: 8 })
    expect(outcome).toEqual({ ok: true, sent: 24, held: 0 })
    expect(held.size).toBe(24)
    expect(most).toBeGreaterThan(1)
    expect(most).toBeLessThanOrEqual(8)
    vi.unstubAllGlobals()
  })

  it('stops taking files in every lane after one is refused', async () => {
    const files = await Promise.all(Array.from({ length: 40 }, (_, i) => file(`lane ${i}`)))
    const held = new Map<string, Uint8Array>()
    vi.stubGlobal('fetch', host(held, new Set([files[0]!.sig])))
    const local = new Map(files.map(f => [f.sig, f.bytes]))
    const outcome = await publishAtoms('example.com', files.map(f => f.sig), async sig => local.get(sig) ?? null, { lanes: 4 })
    expect(outcome).toMatchObject({ ok: false, sig: files[0]!.sig })
    // The lanes already running finish their file; none takes another.
    expect(held.size).toBeLessThan(8)
    vi.unstubAllGlobals()
  })

  it('tries a dropped upload again, and a refusal never', async () => {
    const a = await file('dropped once')
    const held = new Map<string, Uint8Array>()
    const serve = host(held)
    let puts = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'PUT' && ++puts === 1) throw new TypeError('Failed to fetch')
      return serve(url, init)
    }))
    expect(await publishAtoms('example.com', [a.sig], async () => a.bytes)).toEqual({ ok: true, sent: 1, held: 0 })
    expect(puts).toBe(2)
    vi.unstubAllGlobals()

    const b = await file('refused')
    const refusing = host(new Map(), new Set([b.sig]))
    vi.stubGlobal('fetch', refusing)
    expect(await publishAtoms('example.com', [b.sig], async () => b.bytes)).toMatchObject({ ok: false, error: 'example.com does not accept uploads from this key' })
    expect(refusing.mock.calls.filter(([, init]) => init?.method === 'PUT')).toHaveLength(1)
    vi.unstubAllGlobals()
  })

  it('refuses a file this store does not hold, or holds under the wrong name', async () => {
    const b = await file('export const y = 2')
    vi.stubGlobal('fetch', host(new Map()))
    expect(await publishAtoms('example.com', [b.sig], async () => null)).toMatchObject({ ok: false, sig: b.sig })
    expect(await publishAtoms('example.com', [b.sig], async () => new TextEncoder().encode('other'))).toMatchObject({ ok: false, error: `${b.sig.slice(0, 12)}… held here does not hash to its name` })
    vi.unstubAllGlobals()
  })

  it('on a device that publishes for an anchor, asks the host for the anchor\'s key list before its first upload there', async () => {
    // Without the list there the upload goes out under the device's own key and
    // the host refuses it: seen live on a device added with `keys allow`.
    const anchor = 'a'.repeat(64), own = 'd'.repeat(64)
    const signer = registry.get('@diamondcoreprocessor.com/NostrSigner')
    registry.set('@diamondcoreprocessor.com/NostrSigner', { ...(signer as object), getPublicKeyHex: async () => own, knownPublicKeyHex: async () => own })
    registry.set('@hypercomb.social/AnchorBinding', { ready: async () => undefined, anchor: () => anchor, sources: () => [] })
    try {
      const c = await file('export const anchored = 1')
      const order: string[] = []
      const serve = host(new Map())
      vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
        order.push(`${init?.method ?? 'GET'} ${url}`)
        // The anchor's key list: none held here yet.
        if (url.endsWith(`/${anchor}`)) return new Response(null, { status: 404 })
        return serve(url, init)
      }))
      expect(await publishAtoms('anchored.example', [c.sig], async () => c.bytes)).toMatchObject({ ok: true, sent: 1 })
      const asked = order.findIndex(line => line.startsWith('GET https://anchored.example/') && line.endsWith(`/${anchor}`))
      expect(asked).toBeGreaterThanOrEqual(0)
      expect(asked).toBeLessThan(order.findIndex(line => line.startsWith('PUT ')))
    } finally {
      registry.delete('@hypercomb.social/AnchorBinding')
      registry.set('@diamondcoreprocessor.com/NostrSigner', signer)
      vi.unstubAllGlobals()
    }
  })
})
