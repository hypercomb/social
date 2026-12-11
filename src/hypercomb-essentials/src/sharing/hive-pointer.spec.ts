// hive-pointer.spec.ts — setHiveRoot's safety rules (the extracted
// fetch-verify-merge-PUT step of publishBranch). Collaborators injected;
// no network, no IoC.

import { describe, expect, it, vi } from 'vitest'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { finalizeEvent, getPublicKey } from 'nostr-tools/pure'
import { ROOT_MOVED, changeHiveRoots, clearHiveRoot, setHostListing, fetchHiveIndex, ownHiveRoot, putHiveManifest, setHiveRoot, type HiveIndexResult, type PutHiveOptions, type PutHiveResult } from './hive-pointer.js'
import { HIVE_LINK_VERSION } from './hive-link.js'

const PUB = 'a'.repeat(64)
const SIG = 'b'.repeat(64)
const OTHER = 'c'.repeat(64)
const HOST = 'content.example.com'

describe('fetchHiveIndex optional declarations', () => {
  it('returns the optional offerings map and preserves other signed fields', async () => {
    const secret = new Uint8Array(32).fill(7)
    const pubkey = getPublicKey(secret)
    const content = { v: 1, roots: { arkanoid: OTHER },
      offerings: { theme: { location: SIG } }, future: { nested: [1, 2] } }
    const event = finalizeEvent({ kind: 30564, created_at: 1700000000, tags: [],
      content: JSON.stringify(content) }, secret)
    const fetchBefore = globalThis.fetch
    globalThis.fetch = vi.fn(async () => Response.json(event)) as typeof fetch
    try {
      const read = await fetchHiveIndex(HOST, pubkey)
      expect(read.ok).toBe(true)
      if (read.ok) {
        expect(read.manifest.offerings).toEqual(content.offerings)
        expect(read.manifest.signedContent).toEqual(content)
      }
    } finally { globalThis.fetch = fetchBefore }
  })

  it.each([
    null,
    [],
    { v: 1, roots: { arkanoid: OTHER }, offerings: null },
    { v: 1, roots: { arkanoid: OTHER }, offerings: [] },
  ])('rejects malformed signed content %j', async content => {
    const secret = new Uint8Array(32).fill(8)
    const event = finalizeEvent({ kind: 30564, created_at: 1700000000, tags: [],
      content: JSON.stringify(content) }, secret)
    const fetchBefore = globalThis.fetch
    globalThis.fetch = vi.fn(async () => Response.json(event)) as typeof fetch
    try {
      expect(await fetchHiveIndex(HOST, getPublicKey(secret))).toEqual({ ok: false, reason: 'malformed' })
    } finally { globalThis.fetch = fetchBefore }
  })
})

type PutCall = { host: string; roots: Record<string, string>; replaces?: number; previousContent?: Record<string, unknown> }

const harness = (read: HiveIndexResult) => {
  const puts: PutCall[] = []
  const deps = {
    publicKey: async () => PUB,
    fetchIndex: async (): Promise<HiveIndexResult> => read,
    putManifest: async (host: string, roots: Record<string, string>, _doors?: unknown,
      replaces?: number, previousContent?: Record<string, unknown>, _options?: PutHiveOptions): Promise<PutHiveResult> => {
      puts.push({ host, roots, ...(replaces ? { replaces } : {}), ...(previousContent ? { previousContent } : {}) })
      return { ok: true, pubkey: PUB, createdAt: 1700000000 }
    },
  }
  return { deps, puts }
}

const verified = (roots: Record<string, string>): HiveIndexResult =>
  ({ ok: true, manifest: { roots, createdAt: 1600000000, pubkey: PUB } })

describe('setHiveRoot', () => {

  it('carries signed offering declarations and unknown fields through a root rewrite', async () => {
    const signedContent = { v: 1, roots: { arkanoid: OTHER }, offerings: { theme: { location: SIG } }, future: { nested: [1, 2] } }
    const { deps, puts } = harness({ ok: true, manifest: {
      roots: { arkanoid: OTHER }, createdAt: 1600000000, pubkey: PUB,
      offerings: signedContent.offerings, signedContent,
    } })
    expect((await setHiveRoot(HOST, 'install:essentials', SIG, deps)).ok).toBe(true)
    expect(puts[0].previousContent).toEqual(signedContent)
  })

  it('with expect, writes only over the root the caller read, and says ROOT_MOVED otherwise (jwize 2026-11-16: "check the current head hasn\'t changed")', async () => {
    const moved = harness(verified({ 'staged:jwize.com': OTHER }))
    expect(await setHiveRoot(HOST, 'staged:jwize.com', SIG, moved.deps, { expect: null })).toMatchObject({ ok: false, reason: ROOT_MOVED })
    expect(moved.puts).toHaveLength(0)
    const options: unknown[] = []
    const held = harness(verified({ 'staged:jwize.com': OTHER }))
    const put = held.deps.putManifest
    held.deps.putManifest = (async (...args: Parameters<typeof put>) => { options.push(args[5]); return put(...args) }) as typeof put
    expect((await setHiveRoot(HOST, 'staged:jwize.com', SIG, held.deps, { expect: OTHER })).ok).toBe(true)
    // The fresh read inside the write lane checks it once more, right before signing.
    expect(options).toEqual([{ expectRoots: { 'staged:jwize.com': OTHER } }])
  })

  it('merges exactly one key into the verified roots — others untouched', async () => {
    const { deps, puts } = harness(verified({ arkanoid: OTHER }))
    const result = await setHiveRoot(HOST, 'install:essentials', SIG, deps)
    expect(result.ok).toBe(true)
    expect(puts).toHaveLength(1)
    expect(puts[0].roots).toEqual({ arkanoid: OTHER, 'install:essentials': SIG })
  })

  it('treats a 404 as the sanctioned empty baseline', async () => {
    const { deps, puts } = harness({ ok: false, reason: 'http', status: 404 })
    const result = await setHiveRoot(HOST, 'install:essentials', SIG, deps)
    expect(result.ok).toBe(true)
    expect(puts[0].roots).toEqual({ 'install:essentials': SIG })
  })

  it('REFUSES to write over an index it cannot see — unreachable, malformed, forged', async () => {
    for (const reason of ['unreachable', 'malformed', 'forged'] as const) {
      const { deps, puts } = harness({ ok: false, reason })
      const result = await setHiveRoot(HOST, 'install:essentials', SIG, deps)
      expect(result.ok).toBe(false)
      expect(result.reason).toBe(`index-unsafe: ${reason}`)
      expect(puts).toHaveLength(0)
    }
  })

  it('no-ops without re-signing when the root already holds the sig', async () => {
    const { deps, puts } = harness(verified({ 'install:essentials': SIG }))
    const result = await setHiveRoot(HOST, 'install:essentials', SIG, deps)
    expect(result.ok).toBe(true)
    expect(result.reason).toBe('unchanged')
    expect(puts).toHaveLength(0)
  })

  it('refuses a malformed sig and a missing signer before touching the network', async () => {
    const { deps } = harness(verified({}))
    expect((await setHiveRoot(HOST, 'install:essentials', 'nope', deps)).reason).toBe('sig is not a 64-hex signature')
    expect((await setHiveRoot(HOST, 'install:essentials', SIG, { ...deps, publicKey: async () => null })).reason).toBe('no signer')
  })
})

describe('clearHiveRoot — a sandbox withdrawn is unreachable, never deleted', () => {
  it('carries signed offering declarations through a root removal', async () => {
    const signedContent = { v: 1, roots: { 'install:try-fresh': SIG }, offerings: { text: { location: OTHER } } }
    const { deps, puts } = harness({ ok: true, manifest: {
      roots: signedContent.roots, createdAt: 1600000000, pubkey: PUB,
      offerings: signedContent.offerings, signedContent,
    } })
    expect((await clearHiveRoot(HOST, 'install:try-fresh', deps)).ok).toBe(true)
    expect(puts[0].previousContent).toEqual(signedContent)
  })
  it('takes exactly one key out of the verified roots, and leaves the rest', async () => {
    const { deps, puts } = harness(verified({ 'install:try-fresh': SIG, 'install:essentials': OTHER, arkanoid: OTHER }))
    const result = await clearHiveRoot(HOST, 'install:try-fresh', deps)
    expect(result).toMatchObject({ ok: true, sig: SIG })
    expect(puts).toEqual([{ host: HOST, roots: { 'install:essentials': OTHER, arkanoid: OTHER }, replaces: 1600000000 }])
  })
  it('no-ops on an absent key, and refuses an index it cannot trust', async () => {
    const absent = harness(verified({ arkanoid: OTHER }))
    expect((await clearHiveRoot(HOST, 'install:try-fresh', absent.deps)).reason).toBe('unchanged')
    expect(absent.puts).toEqual([])
    const forged = harness({ ok: false, reason: 'forged' } as HiveIndexResult)
    expect((await clearHiveRoot(HOST, 'install:try-fresh', forged.deps)).ok).toBe(false)
    expect(forged.puts).toEqual([])
  })
  it('ownHiveRoot reads one verified root, or null', async () => {
    const { deps } = harness(verified({ 'install:try-fresh': SIG }))
    expect(await ownHiveRoot(HOST, 'install:try-fresh', deps)).toBe(SIG)
    expect(await ownHiveRoot(HOST, 'install:try-other', deps)).toBeNull()
  })
})

describe('two writes in one second', () => {
  it('every write names the index it replaces, so the next one is stamped newer', async () => {
    const { deps, puts } = harness(verified({ 'install:try-fresh': SIG }))
    await setHiveRoot(HOST, 'install:essentials', SIG, deps)
    await clearHiveRoot(HOST, 'install:try-fresh', deps)
    expect(puts.map(put => put.replaces)).toEqual([1600000000, 1600000000])
  })
})

describe('fetchHiveIndex signed content', () => {
  it('reads offerings and keeps the whole signed content, but surfaces no landing picture', async () => {
    const secret = new Uint8Array(32).fill(9)
    const pubkey = getPublicKey(secret)
    const content = { v: 1, roots: { arkanoid: OTHER }, offerings: { theme: { location: SIG } },
      landing: { arkanoid: SIG + '/landing.html' } }
    const event = finalizeEvent({ kind: 30564, created_at: 1700000000, tags: [],
      content: JSON.stringify(content) }, secret)
    const fetchBefore = globalThis.fetch
    globalThis.fetch = vi.fn(async () => Response.json(event)) as typeof fetch
    try {
      const read = await fetchHiveIndex(HOST, pubkey)
      expect(read.ok).toBe(true)
      if (!read.ok) return
      expect(read.manifest.offerings).toEqual(content.offerings)
      expect(read.manifest.signedContent).toEqual(content)
      expect('landing' in read.manifest).toBe(false)
    } finally { globalThis.fetch = fetchBefore }
  })
})

describe('putHiveManifest signed content', () => {
  it('drops a landing picture an older index still carries', async () => {
    const shell = globalThis as unknown as { ioc?: { get: (key: string) => unknown } }
    const original = shell.ioc
    const signEvent = vi.fn(async (event: { kind: number; created_at: number; tags: string[][]; content: string }) =>
      ({ ...event, pubkey: PUB }))
    const fetchBefore = globalThis.fetch
    shell.ioc = { get: key => key === '@diamondcoreprocessor.com/NostrSigner'
      ? { signEvent }
      : original?.get(key) }
    globalThis.fetch = vi.fn(async () => new Response('', { status: 200 })) as typeof fetch
    try {
      const previous = { v: 2, roots: { arkanoid: OTHER }, landing: { arkanoid: SIG + '/landing.webp' } }
      const result = await putHiveManifest(HOST, { arkanoid: OTHER }, {}, 1600000000, previous)
      expect(result.ok).toBe(true)
      const signed = signEvent.mock.calls.find(([event]) => event.kind === 30564)?.[0]
      expect(JSON.parse(signed!.content)).toEqual({ v: HIVE_LINK_VERSION, roots: { arkanoid: OTHER } })
    } finally {
      shell.ioc = original
      globalThis.fetch = fetchBefore
    }
  })

  it('signs preserved declarations and unknown fields while replacing only roots and doors', async () => {
    const shell = globalThis as unknown as { ioc?: { get: (key: string) => unknown } }
    const original = shell.ioc
    const signEvent = vi.fn(async (event: { kind: number; created_at: number; tags: string[][]; content: string }) =>
      ({ ...event, pubkey: PUB }))
    const fetchBefore = globalThis.fetch
    shell.ioc = { get: key => key === '@diamondcoreprocessor.com/NostrSigner'
      ? { signEvent }
      : original?.get(key) }
    globalThis.fetch = vi.fn(async () => new Response('', { status: 200 })) as typeof fetch
    try {
      const previous = {
        v: 2, roots: { arkanoid: OTHER }, doors: { arkanoid: ['old.example.com'] },
        offerings: { theme: { location: SIG } }, future: { nested: [1, 2] },
      }
      const result = await putHiveManifest(HOST, { arkanoid: OTHER, notes: SIG },
        { notes: ['new.example.com'] }, 1600000000, previous)
      expect(result.ok).toBe(true)
      const signed = signEvent.mock.calls.find(([event]) => event.kind === 30564)?.[0]
      expect(signed).toBeDefined()
      expect(JSON.parse(signed!.content)).toEqual({
        v: HIVE_LINK_VERSION, roots: { arkanoid: OTHER, notes: SIG }, doors: { notes: ['new.example.com'] },
        offerings: previous.offerings, future: previous.future,
      })
    } finally {
      shell.ioc = original
      globalThis.fetch = fetchBefore
    }
  })
})

// THE SHARE NAMES (hive-link.ts): every write names an old-named root under its new name too, and the old name
// moves with the new one; nothing is deleted, and an index with no old names is signed as given.
describe('putHiveManifest carries the share names forward', () => {
  it('names stage:<word> and staged:<zone> under listed:<word> and shared:<zone>, and deletes nothing', async () => {
    const shell = globalThis as unknown as { ioc?: { get: (key: string) => unknown } }
    const original = shell.ioc
    const signEvent = vi.fn(async (event: { kind: number; created_at: number; tags: string[][]; content: string }) =>
      ({ ...event, pubkey: PUB }))
    const fetchBefore = globalThis.fetch
    shell.ioc = { get: key => key === '@diamondcoreprocessor.com/NostrSigner' ? { signEvent } : original?.get(key) }
    globalThis.fetch = vi.fn(async () => new Response('', { status: 200 })) as typeof fetch
    try {
      const NEWER = '3'.repeat(64)
      const roots = { arkanoid: OTHER, 'stage:published': SIG, 'stage:live': OTHER, 'listed:live': NEWER, 'staged:example.com': SIG }
      expect((await putHiveManifest(HOST, roots, {}, 1600000000)).ok).toBe(true)
      const signed = signEvent.mock.calls.find(([event]) => event.kind === 30564)?.[0]
      // `listed:live` is this write's word (nothing could be read to compare), so `stage:live` follows it.
      expect(JSON.parse(signed!.content).roots).toEqual({
        ...roots, 'listed:published': SIG, 'shared:example.com': SIG, 'stage:live': NEWER,
      })
      // A fresh index has nothing to carry: signed exactly as given.
      signEvent.mockClear()
      expect((await putHiveManifest(HOST, { arkanoid: OTHER, 'listed:published': SIG }, {}, 1600000001)).ok).toBe(true)
      expect(JSON.parse(signEvent.mock.calls.find(([event]) => event.kind === 30564)![0].content).roots)
        .toEqual({ arkanoid: OTHER, 'listed:published': SIG })
    } finally {
      shell.ioc = original
      globalThis.fetch = fetchBefore
    }
  })
})

describe('a renamed root is taken out under both its names', () => {
  it('clearHiveRoot takes the old name too, so the next write cannot carry it back', async () => {
    const both = harness(verified({ 'shared:example.com': SIG, 'staged:example.com': OTHER, arkanoid: OTHER }))
    expect(await clearHiveRoot(HOST, 'shared:example.com', both.deps)).toMatchObject({ ok: true, sig: SIG })
    expect(both.puts[0]!.roots).toEqual({ arkanoid: OTHER })
    const onlyOld = harness(verified({ 'staged:example.com': OTHER, arkanoid: OTHER }))
    expect(await clearHiveRoot(HOST, 'shared:example.com', onlyOld.deps)).toMatchObject({ ok: true, sig: OTHER })
    expect(onlyOld.puts[0]!.roots).toEqual({ arkanoid: OTHER })
  })
  it('changeHiveRoots drops the old name with the new', async () => {
    const { deps, puts } = harness(verified({ 'staged:example.com': OTHER, arkanoid: OTHER }))
    const result = await changeHiveRoots(HOST, { drop: ['shared:example.com'] }, deps)
    expect(result).toMatchObject({ ok: true, dropped: { 'shared:example.com': OTHER } })
    expect(puts[0]!.roots).toEqual({ arkanoid: OTHER })
  })
})

describe('setHostListing — a host lists a pool past the floor only by its operator\'s signed word', () => {
  const withContent = (signedContent: Record<string, unknown>): HiveIndexResult => ({ ok: true, manifest: {
    roots: { arkanoid: OTHER }, createdAt: 1600000000, pubkey: PUB, signedContent,
  } })

  it('adds the meaning and carries every other signed field through', async () => {
    const signedContent = { v: 1, roots: { arkanoid: OTHER }, offerings: { theme: { location: SIG } } }
    const { deps, puts } = harness(withContent(signedContent))
    const result = await setHostListing(HOST, 'hypercomb:windows', true, deps)
    expect(result).toEqual({ ok: true, listed: ['hypercomb:windows'] })
    expect(puts[0].roots).toEqual({ arkanoid: OTHER })
    expect(puts[0].previousContent).toEqual({ ...signedContent, listed: ['hypercomb:windows'] })
  })

  it('withdraws the meaning and drops an empty list entirely', async () => {
    const { deps, puts } = harness(withContent({ v: 1, roots: { arkanoid: OTHER }, listed: ['hypercomb:windows'] }))
    expect((await setHostListing(HOST, 'hypercomb:windows', false, deps)).ok).toBe(true)
    expect(puts[0].previousContent).not.toHaveProperty('listed')
  })

  it('no-ops without re-signing when nothing would change', async () => {
    const { deps, puts } = harness(withContent({ v: 1, roots: {}, listed: ['hypercomb:windows'] }))
    expect(await setHostListing(HOST, 'hypercomb:windows', true, deps)).toEqual({ ok: true, listed: ['hypercomb:windows'], reason: 'unchanged' })
    expect(puts).toHaveLength(0)
  })

  it('refuses a bare word, a derived cache, and an index it cannot see', async () => {
    const { deps, puts } = harness(withContent({ v: 1, roots: {} }))
    expect((await setHostListing(HOST, 'windows', true, deps)).ok).toBe(false)
    expect((await setHostListing(HOST, 'molecule:index', true, deps)).ok).toBe(false)
    expect((await setHostListing(HOST, 'hypercomb:windows', true, harness({ ok: false, reason: 'forged' }).deps)).ok).toBe(false)
    expect(puts).toHaveLength(0)
  })
})

// ── two writes, one index (2026-10-15) ──────────────────────────────────────
//
// Every writer reads the index, edits its copy, and hands the whole copy to
// putHiveManifest. Two of them from one read (a page's switch and a group)
// each wrote back the list they read plus only their own entry, so the later
// write dropped the earlier one's branch. A host here keeps ONE signed index
// and refuses an older-or-same stamp, exactly as the worker does.
describe('putHiveManifest: two writes from one read both land', () => {
  const secret = new Uint8Array(32).fill(9)
  const pubkey = getPublicKey(secret)
  const S1 = '1'.repeat(64)
  const S2 = '2'.repeat(64)

  const withHost = async (initial: Record<string, unknown>, body: (stored: () => Record<string, unknown>) => Promise<void>) => {
    const shell = globalThis as unknown as { ioc?: { get: (key: string) => unknown } }
    const original = shell.ioc
    const fetchBefore = globalThis.fetch
    let held = finalizeEvent({ kind: 30564, created_at: 1700000000, tags: [], content: JSON.stringify(initial) }, secret) as unknown as Record<string, unknown>
    shell.ioc = { get: key => key === '@diamondcoreprocessor.com/NostrSigner'
      ? {
          getPublicKeyHex: async () => pubkey,
          signEvent: async (event: { kind: number; created_at: number; tags: string[][]; content: string }) => finalizeEvent(event, secret),
        }
      : original?.get(key) }
    globalThis.fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      if (init?.method !== 'PUT') return Response.json(held)
      const event = JSON.parse(String(init.body)) as Record<string, unknown>
      if (Number(event['created_at']) <= Number(held['created_at'])) return new Response('rollback', { status: 409 })
      held = event
      return new Response('', { status: 200 })
    }) as typeof fetch
    try { await body(() => JSON.parse(String(held['content'])) as Record<string, unknown>) }
    finally { shell.ioc = original; globalThis.fetch = fetchBefore }
  }

  it('the second write is moved onto the first — both branches are in the index', async () => {
    await withHost({ v: 1, roots: { site: OTHER } }, async stored => {
      const read = await fetchHiveIndex(HOST, pubkey)
      expect(read.ok).toBe(true)
      if (!read.ok) return
      const { roots, createdAt, signedContent } = read.manifest
      const [a, b] = await Promise.all([
        putHiveManifest(HOST, { ...roots, 'site/one': S1 }, {}, createdAt, signedContent),
        putHiveManifest(HOST, { ...roots, 'site/two': S2 }, {}, createdAt, signedContent),
      ])
      expect(a.ok && b.ok).toBe(true)
      expect(stored()['roots']).toEqual({ site: OTHER, 'site/one': S1, 'site/two': S2 })
    })
  })

  it('a removal survives the move — the other write does not bring it back', async () => {
    await withHost({ v: 1, roots: { site: OTHER, old: SIG } }, async stored => {
      const read = await fetchHiveIndex(HOST, pubkey)
      if (!read.ok) throw new Error('read failed')
      const { roots, createdAt, signedContent } = read.manifest
      const { old: _gone, ...without } = roots
      await Promise.all([
        putHiveManifest(HOST, { ...roots, 'site/one': S1 }, {}, createdAt, signedContent),
        putHiveManifest(HOST, without, {}, createdAt, signedContent),
      ])
      expect(stored()['roots']).toEqual({ site: OTHER, 'site/one': S1 })
    })
  })

  it('doors move per branch, like the roots', async () => {
    await withHost({ v: 1, roots: { site: OTHER } }, async stored => {
      const read = await fetchHiveIndex(HOST, pubkey)
      if (!read.ok) throw new Error('read failed')
      const { roots, createdAt, signedContent } = read.manifest
      await Promise.all([
        putHiveManifest(HOST, { ...roots, 'site/one': S1 }, { 'site/one': ['localhost:4291'] }, createdAt, signedContent),
        putHiveManifest(HOST, { ...roots, 'site/two': S2 }, { 'site/two': ['example.com'] }, createdAt, signedContent),
      ])
      expect(stored()['doors']).toEqual({ 'site/one': ['localhost:4291'], 'site/two': ['example.com'] })
    })
  })

  it('a field edited inside previousContent survives; a field only carried takes the newer value', async () => {
    await withHost({ v: 1, roots: { site: OTHER }, offerings: { theme: { a: 1 } } }, async stored => {
      const read = await fetchHiveIndex(HOST, pubkey)
      if (!read.ok) throw new Error('read failed')
      const { roots, doors, createdAt, signedContent } = read.manifest
      await Promise.all([
        // An offering write: roots as read, the edit inside previousContent.
        putHiveManifest(HOST, roots, doors ?? {}, createdAt, { ...signedContent, offerings: { theme: { a: 1 }, card: { b: 2 } } }),
        // A publish from the same read: carries the old offerings untouched.
        putHiveManifest(HOST, { ...roots, 'site/one': S1 }, {}, createdAt, signedContent),
      ])
      expect(stored()['roots']).toEqual({ site: OTHER, 'site/one': S1 })
      expect(stored()['offerings']).toEqual({ theme: { a: 1 }, card: { b: 2 } })
    })
  })
})

// ── what a relay accepts ────────────────────────────────────────────

describe('putHiveManifest: an index write a relay accepts', () => {
  it('signs the body it sends — the relay\'s own check (http-auth.js, payload: body) admits it', async () => {
    const relay = await import(/* @vite-ignore */ pathToFileURL(join(__dirname, '..', '..', '..', 'hypercomb-relay', 'http-auth.js')).href) as {
      verifyNip98: (req: unknown, writers: Set<string>, options: { payload: Uint8Array }) => { ok: boolean; reason?: string }
    }
    const secret = new Uint8Array(32).fill(5)
    const pubkey = getPublicKey(secret)
    const shell = globalThis as unknown as { ioc?: { get: (key: string) => unknown } }
    const original = shell.ioc
    const fetchBefore = globalThis.fetch
    const verdicts: { ok: boolean; reason?: string }[] = []
    shell.ioc = { get: key => key === '@diamondcoreprocessor.com/NostrSigner'
      ? {
          getPublicKeyHex: async () => pubkey,
          signEvent: async (event: { kind: number; created_at: number; tags: string[][]; content: string }) => finalizeEvent(event, secret),
        }
      : original?.get(key) }
    globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      if (init?.method !== 'PUT') return new Response('no index for this publisher', { status: 404 })
      // The request as relay.js sees it behind a tunnel: TLS ended in front,
      // the public name in Host, the scheme in X-Forwarded-Proto.
      const url = new URL(String(input))
      const headers = new Headers(init.headers)
      verdicts.push(relay.verifyNip98({
        method: 'PUT',
        url: url.pathname,
        headers: { authorization: headers.get('Authorization'), host: url.host, 'x-forwarded-proto': 'https' },
        socket: {},
      }, new Set([pubkey]), { payload: new TextEncoder().encode(String(init.body)) }))
      return new Response('', { status: verdicts.at(-1)?.ok ? 200 : 401 })
    }) as typeof fetch
    try {
      const put = await putHiveManifest('relay.example.com', { site: SIG }, {}, 0)
      expect(verdicts).toEqual([{ ok: true, pubkey, role: 'writer' }])
      expect(put.ok).toBe(true)
    } finally { shell.ioc = original; globalThis.fetch = fetchBefore }
  })
})
