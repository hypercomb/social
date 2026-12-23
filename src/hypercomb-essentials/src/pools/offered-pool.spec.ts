// pools/offered-pool.spec.ts : leaving a pool on a host and gathering it back,
// against a fake host that serves atoms by signature and one signed index per
// key. No network and no IoC: every collaborator is injected. Every bound is
// read from the exported constants, never written as a number (W2-25 moved
// them once already).

import { afterEach, describe, expect, it, vi } from 'vitest'
import { finalizeEvent, getPublicKey } from 'nostr-tools/pure'
import { SignatureService, registerPoolMeaning } from '@hypercomb/core'
import {
  OFFERED_CLOSURE_MAX,
  OFFERED_HOST_MAX_MEMBERS,
  OFFERED_KEY_MAX_MEMBERS,
  OFFERED_KEYS_MAX,
  OFFERED_MAX_MEMBERS,
  OFFERED_PAGES_MAX,
  liveOfferedPublishDeps,
  offeredListBytes,
  offeredListPages,
  offeredMembersOf,
  offeredPageBytes,
  offeredPageOf,
  offeredRootKey,
  publishOfferedPool,
  readOfferedPool,
  readOfferedPools,
  type OfferedListPage,
  type OfferedPublishDeps,
  type OfferedReadIo,
} from './offered-pool.js'

const meaning = 'recipe:template'
const enc = new TextEncoder()
const dec = new TextDecoder()
const sign = (bytes: Uint8Array): Promise<string> => SignatureService.sign(bytes.slice().buffer as ArrayBuffer)
const atomOf = async (text: string): Promise<{ sig: string; bytes: Uint8Array }> => {
  const bytes = enc.encode(text)
  return { sig: await sign(bytes), bytes }
}
const keyOf = (ch: string): string => ch.repeat(64)
/** `count` signatures that name nothing, the n-th spelled from `from + n`. */
const sigsFrom = (count: number, from = 0): string[] =>
  Array.from({ length: count }, (_, at) => (from + at).toString(16).padStart(64, '0'))
/** A list's pages read back from bytes held, from the page `head` names, the first first. */
const chainOf = (head: string | null, held: ReadonlyMap<string, Uint8Array>): (OfferedListPage & { sig: string })[] => {
  const pages: (OfferedListPage & { sig: string })[] = []
  for (let at = head; at; ) {
    const page = offeredPageOf(held.get(at)!, meaning)!
    pages.unshift({ ...page, sig: at })
    at = page.older
  }
  return pages
}

/** A hive's side of a publish: a store, and a log of what was asked of the host in order. */
const publishWorld = (held: Map<string, Uint8Array> = new Map()) => {
  const log: string[] = []
  const deps: OfferedPublishDeps = {
    put: async bytes => { const sig = await sign(bytes); held.set(sig, bytes); log.push(`put ${sig}`); return sig },
    bytesOf: async sig => held.get(sig) ?? null,
    publish: async (host, sigs, bytesOf) => {
      for (const sig of sigs) {
        if (!await bytesOf(sig)) return { ok: false, error: `${sig.slice(0, 12)} is not held here` }
        log.push(`send ${host} ${sig}`)
      }
      return { ok: true }
    },
    stamp: async (host, key, sig) => { log.push(`stamp ${host} ${key} ${sig}`); return { ok: true } },
    clear: async (host, key) => { log.push(`clear ${host} ${key}`); return { ok: true } },
  }
  return { deps, log, held }
}

/** Hosts as a reader sees them: per host its ledger keys, per key its roots, and the atoms it serves. */
const readWorld = () => {
  const keys = new Map<string, string[]>()
  const offerers = new Map<string, string[]>()
  const roots = new Map<string, Record<string, string>>()
  const atoms = new Map<string, Uint8Array>()
  const asked: string[] = []
  const io: OfferedReadIo = {
    keysOf: async host => keys.get(host) ?? [],
    offerersOf: async host => offerers.get(host) ?? [],
    indexOf: async (host, pubkey) => roots.get(`${host}|${pubkey}`) ?? null,
    atom: async (host, sig) => { asked.push(`${host} ${sig}`); return atoms.get(`${host}|${sig}`) ?? null },
    own: async () => null,
  }
  /** Offer members on a host under a key: the atoms, the list, the root. */
  const offer = async (host: string, pubkey: string, texts: readonly string[], listed = meaning): Promise<string[]> => {
    const sigs: string[] = []
    for (const text of texts) {
      const atom = await atomOf(text)
      atoms.set(`${host}|${atom.sig}`, atom.bytes)
      sigs.push(atom.sig)
    }
    const list = offeredListBytes(listed, sigs)
    const listSig = await sign(list)
    atoms.set(`${host}|${listSig}`, list)
    roots.set(`${host}|${pubkey}`, { [offeredRootKey(meaning)]: listSig })
    return sigs
  }
  /** Offer members on a host under a key as a publish leaves them: the atoms, every page, the root naming the newest. */
  const offerPages = async (host: string, pubkey: string, texts: readonly string[]): Promise<{ sigs: string[]; pages: string[] }> => {
    const sigs: string[] = []
    for (const text of texts) {
      const atom = await atomOf(text)
      atoms.set(`${host}|${atom.sig}`, atom.bytes)
      sigs.push(atom.sig)
    }
    const pages = await offeredListPages(meaning, sigs)
    for (const page of pages) atoms.set(`${host}|${page.sig}`, page.bytes)
    roots.set(`${host}|${pubkey}`, { [offeredRootKey(meaning)]: pages.at(-1)!.sig })
    return { sigs, pages: pages.map(page => page.sig) }
  }
  return { io, keys, offerers, roots, atoms, asked, offer, offerPages }
}

type World = { __HC_READONLY__?: boolean; ioc?: { get(key: string): unknown } }

afterEach(() => {
  delete (globalThis as World).__HC_READONLY__
  delete (globalThis as World).ioc
  vi.unstubAllGlobals()
})

describe('the list document', () => {
  it('names its root key by the meaning', () => {
    expect(offeredRootKey(meaning)).toBe('pool:recipe:template')
  })

  it('is canonical: the meaning, then the members once each in the order given', () => {
    const a = keyOf('a')
    const b = keyOf('b')
    expect(new TextDecoder().decode(offeredListBytes(meaning, [b, a, b]))).toBe(JSON.stringify({ meaning, members: [b, a] }))
    expect(offeredMembersOf(offeredListBytes(meaning, [b, a, b]), meaning)).toEqual([b, a])
  })

  it('reads only a list of its own meaning, of signatures, within the caps', () => {
    const a = keyOf('a')
    expect(offeredMembersOf(offeredListBytes('mail:template', [a]), meaning)).toBeNull()
    expect(offeredMembersOf(enc.encode(JSON.stringify({ meaning, members: [a.toUpperCase()] })), meaning)).toBeNull()
    expect(offeredMembersOf(enc.encode(JSON.stringify({ meaning, members: 'none' })), meaning)).toBeNull()
    expect(offeredMembersOf(enc.encode(JSON.stringify([a])), meaning)).toBeNull()
    expect(offeredMembersOf(enc.encode('not json'), meaning)).toBeNull()
    const many = Array.from({ length: OFFERED_MAX_MEMBERS + 1 }, (_, at) => at.toString(16).padStart(64, '0'))
    expect(offeredMembersOf(enc.encode(JSON.stringify({ meaning, members: many })), meaning)).toBeNull()
    expect(offeredMembersOf(enc.encode(JSON.stringify({ meaning, members: [], pad: 'x'.repeat(70_000) })), meaning)).toBeNull()
  })
})

describe('a list past one page', () => {
  it('a page is the list document, naming the page before it when there is one', () => {
    const [a, b] = sigsFrom(2)
    expect(dec.decode(offeredPageBytes(meaning, [a!]))).toBe(dec.decode(offeredListBytes(meaning, [a!])))
    expect(dec.decode(offeredPageBytes(meaning, [a!], null))).toBe(dec.decode(offeredListBytes(meaning, [a!])))
    expect(dec.decode(offeredPageBytes(meaning, [a!, a!], b))).toBe(JSON.stringify({ meaning, members: [a], older: b }))
    expect(offeredPageOf(offeredPageBytes(meaning, [a!], b), meaning)).toEqual({ members: [a], older: b })
    expect(offeredPageOf(offeredListBytes(meaning, [a!]), meaning)).toEqual({ members: [a], older: null })
    // An older that is no signature names no page; the page stands as an older reader reads it.
    expect(offeredPageOf(enc.encode(JSON.stringify({ meaning, members: [a], older: 'the one before' })), meaning)).toEqual({ members: [a], older: null })
    // A page of another meaning, or one page past the bound, is no page.
    expect(offeredPageOf(offeredPageBytes('mail:template', [a!], b), meaning)).toBeNull()
    expect(offeredPageOf(offeredPageBytes(meaning, sigsFrom(OFFERED_MAX_MEMBERS + 1), b), meaning)).toBeNull()
    // An older reader reads a page as the list it always read.
    expect(offeredMembersOf(offeredPageBytes(meaning, [a!], b), meaning)).toEqual([a])
  })

  it('up to one page of members is one page, the list document itself', async () => {
    const members = sigsFrom(OFFERED_MAX_MEMBERS)
    const pages = await offeredListPages(meaning, members)
    expect(pages).toHaveLength(1)
    expect(dec.decode(pages[0]!.bytes)).toBe(dec.decode(offeredListBytes(meaning, members)))
    expect(pages[0]!.sig).toBe(await sign(offeredListBytes(meaning, members)))
  })

  it('past one page, the key names the newest members, and each page names the one before it, back to the first', async () => {
    const members = sigsFrom(2 * OFFERED_MAX_MEMBERS + 5)
    const pages = await offeredListPages(meaning, [...members, members[0]!])
    const read = pages.map(page => offeredPageOf(page.bytes, meaning)!)

    expect(pages).toHaveLength(1 + Math.ceil((members.length - OFFERED_MAX_MEMBERS) / OFFERED_MAX_MEMBERS))
    for (const [at, page] of pages.entries()) {
      expect(page.sig).toBe(await sign(page.bytes))
      expect(read[at]!.members.length).toBeLessThanOrEqual(OFFERED_MAX_MEMBERS)
      expect(read[at]!.older).toBe(at ? pages[at - 1]!.sig : null)
    }
    // Together, the first first, they are the members once each in the order given.
    expect(read.flatMap(page => page.members)).toEqual(members)
    // The page the key names holds the newest: what an older reader and a carrying host read.
    expect(offeredMembersOf(pages.at(-1)!.bytes, meaning)).toEqual(members.slice(-OFFERED_MAX_MEMBERS))
  })

  it('adding members leaves every full older page as it was', async () => {
    const members = sigsFrom(3 * OFFERED_MAX_MEMBERS + 1)
    const was = await offeredListPages(meaning, members)
    const full = Math.floor((members.length - OFFERED_MAX_MEMBERS) / OFFERED_MAX_MEMBERS)
    for (const more of [1, OFFERED_MAX_MEMBERS + 3]) {
      const now = await offeredListPages(meaning, [...members, ...sigsFrom(more, 100_000)])
      expect(full).toBeGreaterThan(0)
      expect(now.slice(0, full).map(page => page.sig)).toEqual(was.slice(0, full).map(page => page.sig))
      expect(now.at(-1)!.sig).not.toBe(was.at(-1)!.sig)
    }
  })

  it('as many members as one key offers fit in the pages one key\'s list runs to', async () => {
    expect(OFFERED_KEY_MAX_MEMBERS).toBe(OFFERED_PAGES_MAX * OFFERED_MAX_MEMBERS)
    expect(await offeredListPages(meaning, sigsFrom(OFFERED_KEY_MAX_MEMBERS))).toHaveLength(OFFERED_PAGES_MAX)
  })
})

describe('publishOfferedPool', () => {
  it('sends the closure, the members and the list, then stamps the root key', async () => {
    const one = await atomOf('one')
    const two = await atomOf('two')
    const picture = await atomOf('a picture one names')
    const world = publishWorld(new Map([[one.sig, one.bytes], [two.sig, two.bytes], [picture.sig, picture.bytes]]))

    const done = await publishOfferedPool('content.example.com', meaning, [one.sig, two.sig, one.sig], { closure: [picture.sig], deps: world.deps })

    const listSig = await sign(offeredListBytes(meaning, [one.sig, two.sig]))
    expect(done).toEqual({ ok: true, host: 'example.com', meaning, count: 2 })
    expect(world.log).toEqual([
      `put ${listSig}`,
      `send example.com ${picture.sig}`,
      `send example.com ${one.sig}`,
      `send example.com ${two.sig}`,
      `send example.com ${listSig}`,
      `stamp example.com pool:recipe:template ${listSig}`,
    ])
  })

  it('stamps nothing when an atom could not be sent', async () => {
    const one = await atomOf('one')
    const world = publishWorld()
    const done = await publishOfferedPool('example.com', meaning, [one.sig], { deps: world.deps })
    expect(done.ok).toBe(false)
    expect(world.log.some(line => line.startsWith('stamp'))).toBe(false)
  })

  it('says why when the index refuses the stamp', async () => {
    const one = await atomOf('one')
    const world = publishWorld(new Map([[one.sig, one.bytes]]))
    world.deps.stamp = async () => ({ ok: false, reason: 'no signer' })
    expect(await publishOfferedPool('example.com', meaning, [one.sig], { deps: world.deps })).toEqual({ ok: false, reason: 'no signer' })
  })

  it('withdraws on no members: clears the root key and sends nothing', async () => {
    const world = publishWorld()
    const done = await publishOfferedPool('example.com', meaning, [], { deps: world.deps })
    expect(done).toEqual({ ok: true, host: 'example.com', meaning, count: 0 })
    expect(world.log).toEqual(['clear example.com pool:recipe:template'])
  })

  it('refuses a meaning without a colon, too many members, too many pieces, a member that is no signature, and a missing host', async () => {
    const world = publishWorld()
    const one = keyOf('a')
    const many = sigsFrom(OFFERED_KEY_MAX_MEMBERS + 1)
    for (const done of [
      await publishOfferedPool('example.com', 'recipes', [one], { deps: world.deps }),
      await publishOfferedPool('example.com', meaning, many, { deps: world.deps }),
      await publishOfferedPool('example.com', meaning, [one], { closure: sigsFrom(OFFERED_CLOSURE_MAX + 1, 1), deps: world.deps }),
      await publishOfferedPool('example.com', meaning, ['not a signature'], { deps: world.deps }),
      await publishOfferedPool('', meaning, [one], { deps: world.deps }),
      await publishOfferedPool('192.168.1.4:8080', meaning, [one], { deps: world.deps }),
    ]) {
      expect(done.ok).toBe(false)
      expect(done.ok ? '' : done.reason).not.toBe('')
    }
    expect(world.log).toEqual([])
  })

  it('leaves a list past one page as pages, the first first, and stamps the page holding the newest', async () => {
    const members = sigsFrom(OFFERED_MAX_MEMBERS + 10, 1)
    const picture = await atomOf('a picture one names')
    const held = new Map<string, Uint8Array>(members.map(sig => [sig, enc.encode(sig)]))
    held.set(picture.sig, picture.bytes)
    const world = publishWorld(held)

    const done = await publishOfferedPool('example.com', meaning, members, { closure: [picture.sig], deps: world.deps })

    const pages = await offeredListPages(meaning, members)
    expect(pages).toHaveLength(2)
    expect(done).toEqual({ ok: true, host: 'example.com', meaning, count: members.length })
    expect(world.log).toEqual([
      ...pages.map(page => `put ${page.sig}`),
      `send example.com ${picture.sig}`,
      ...members.map(sig => `send example.com ${sig}`),
      ...pages.map(page => `send example.com ${page.sig}`),
      `stamp example.com pool:recipe:template ${pages.at(-1)!.sig}`,
    ])
    // The bytes kept here read back as the list, the first first.
    expect(chainOf(pages.at(-1)!.sig, world.held).flatMap(page => page.members)).toEqual(members)
  })

  it('offers as many members as one key may', async () => {
    const members = sigsFrom(OFFERED_KEY_MAX_MEMBERS, 1)
    const world = publishWorld(new Map<string, Uint8Array>(members.map(sig => [sig, enc.encode(sig)])))
    const done = await publishOfferedPool('example.com', meaning, members, { deps: world.deps })
    expect(done).toEqual({ ok: true, host: 'example.com', meaning, count: OFFERED_KEY_MAX_MEMBERS })
    expect(world.log.filter(line => line.startsWith('put '))).toHaveLength(OFFERED_PAGES_MAX)
  }, 20_000)

  /** A hive that publishes again and again to one host, its own index answering what it stamped last. */
  const republishing = (members: readonly string[]) => {
    const world = publishWorld(new Map<string, Uint8Array>(members.map(sig => [sig, enc.encode(sig)])))
    let stamped: string | null = null
    world.deps.stamp = async (host, key, sig) => { stamped = sig; world.log.push(`stamp ${host} ${key} ${sig}`); return { ok: true } }
    world.deps.current = async () => stamped
    const hold = (sigs: readonly string[]) => { for (const sig of sigs) world.held.set(sig, enc.encode(sig)) }
    return { world, hold, pages: () => chainOf(stamped, world.held) }
  }

  it('keeps the order its list was left in, so a Publish that adds members changes only the newest pages', async () => {
    const first = sigsFrom(3 * OFFERED_MAX_MEMBERS + 1, 1)
    const { world, hold, pages } = republishing(first)
    await publishOfferedPool('example.com', meaning, first, { deps: world.deps })
    const was = pages()

    // The lit tiles read in another order, and two more of them.
    const added = sigsFrom(2, 100_000)
    hold(added)
    const again = [added[0]!, ...[...first].reverse(), added[1]!]
    world.log.length = 0
    expect(await publishOfferedPool('example.com', meaning, again, { deps: world.deps })).toEqual({ ok: true, host: 'example.com', meaning, count: first.length + 2 })

    const now = pages()
    const full = Math.floor((first.length - OFFERED_MAX_MEMBERS) / OFFERED_MAX_MEMBERS)
    expect(full).toBeGreaterThan(0)
    expect(now.slice(0, full).map(page => page.sig)).toEqual(was.slice(0, full).map(page => page.sig))
    expect(now.flatMap(page => page.members)).toEqual([...first, ...added])
    // Without the list read back, the same Publish would have moved every member to another page.
    expect((await offeredListPages(meaning, again))[0]!.sig).not.toBe(was[0]!.sig)
  })

  it('a member taken out changes its own page and the pages after it, never one before', async () => {
    const first = sigsFrom(3 * OFFERED_MAX_MEMBERS + 1, 1)
    const { world, pages } = republishing(first)
    await publishOfferedPool('example.com', meaning, first, { deps: world.deps })
    const was = pages()

    const gone = was[1]!.members[3]!
    await publishOfferedPool('example.com', meaning, first.filter(sig => sig !== gone), { deps: world.deps })

    const now = pages()
    expect(now[0]!.sig).toBe(was[0]!.sig)
    expect(now[1]!.sig).not.toBe(was[1]!.sig)
    expect(now.flatMap(page => page.members)).toEqual(first.filter(sig => sig !== gone))
  })

  it('cuts the list in the order given when its own pages cannot be read back, and leaves no member out', async () => {
    const members = sigsFrom(2 * OFFERED_MAX_MEMBERS + 1, 1)
    const { world, pages } = republishing(members)
    world.deps.current = async () => keyOf('e')
    const given = [...members].reverse()
    expect(await publishOfferedPool('example.com', meaning, given, { deps: world.deps })).toMatchObject({ ok: true, count: members.length })
    expect(pages().map(page => page.sig)).toEqual((await offeredListPages(meaning, given)).map(page => page.sig))

    // An index that cannot be read is the same: the order given, every member offered.
    world.deps.current = async () => { throw new Error('unreachable') }
    expect(await publishOfferedPool('example.com', meaning, members, { deps: world.deps })).toMatchObject({ ok: true, count: members.length })
    expect(pages().flatMap(page => page.members)).toEqual(members)
  })

  it('reads nothing back for a list of one page', async () => {
    const members = sigsFrom(OFFERED_MAX_MEMBERS, 1)
    const { world } = republishing(members)
    const current = vi.fn(async () => null)
    world.deps.current = current
    await publishOfferedPool('example.com', meaning, members, { deps: world.deps })
    expect(current).not.toHaveBeenCalled()
  })

  it('refuses a visitor hive, which cannot publish', async () => {
    (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    const world = publishWorld()
    const done = await publishOfferedPool('example.com', meaning, [keyOf('a')], { deps: world.deps })
    expect(done).toEqual({ ok: false, reason: 'This visitor hive cannot publish.' })
    expect(world.log).toEqual([])
  })

  it('answers with words where no host service is loaded', async () => {
    expect(await publishOfferedPool('example.com', meaning, [keyOf('a')])).toEqual({ ok: false, reason: 'Host sync is unavailable.' })
  })

  it('publishes through the store and the host service of the hive when no deps are handed in', async () => {
    const one = await atomOf('one')
    const kept = new Map<string, Uint8Array>([[one.sig, one.bytes]])
    const sent: { host: string; sig: string; held: boolean }[] = []
    const services: Record<string, unknown> = {
      '@hypercomb.social/Store': {
        // jsdom's Blob has no arrayBuffer(); a FileReader reads it, as mail/template-pool.spec.ts does.
        putResource: (blob: Blob) => new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onerror = () => reject(reader.error)
          reader.onload = async () => {
            const bytes = new Uint8Array(reader.result as ArrayBuffer)
            const sig = await sign(bytes)
            kept.set(sig, bytes)
            resolve(sig)
          }
          reader.readAsArrayBuffer(blob)
        }),
        getResourceLocal: async (sig: string) => kept.has(sig) ? { arrayBuffer: async () => kept.get(sig)!.slice().buffer } : null,
      },
      '@diamondcoreprocessor.com/HostSyncService': {
        publishAtoms: async (host: string, sigs: readonly string[], bytesOf: (sig: string) => Promise<Uint8Array | null>) => {
          for (const sig of sigs) sent.push({ host, sig, held: !!await bytesOf(sig) })
          return { ok: false, error: `${host} could not be reached` }
        },
      },
    }
    ;(globalThis as World).ioc = { get: key => services[key] }

    const done = await publishOfferedPool('example.com', meaning, [one.sig])

    const listSig = await sign(offeredListBytes(meaning, [one.sig]))
    expect(done).toEqual({ ok: false, reason: 'example.com could not be reached' })
    expect(sent).toEqual([{ host: 'example.com', sig: one.sig, held: true }, { host: 'example.com', sig: listSig, held: true }])
    expect(kept.has(listSig)).toBe(true)
  })

  it('on a device that publishes for an anchor, asks the host for the anchor\'s key list before the first upload', async () => {
    // Without the list there, the host meets this device's own key and refuses
    // the upload ("does not accept uploads from this key"): seen live on a
    // device added with `keys allow`, opening its first pool for posts.
    const anchor = keyOf('a'), own = keyOf('d')
    const order: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      order.push(`fetch ${String(input)}`)
      return new Response('', { status: 404 })
    }))
    const services: Record<string, unknown> = {
      '@hypercomb.social/Store': { putResource: async () => keyOf('0'), getResourceLocal: async () => null },
      '@diamondcoreprocessor.com/HostSyncService': {
        publishAtoms: async (host: string) => { order.push(`upload ${host}`); return { ok: true } },
      },
      '@hypercomb.social/AnchorBinding': { ready: async () => undefined, anchor: () => anchor, sources: () => [] },
      '@diamondcoreprocessor.com/NostrSigner': { knownPublicKeyHex: async () => own, getPublicKeyHex: async () => own },
    }
    ;(globalThis as World).ioc = { get: key => services[key] }

    const sent = await liveOfferedPublishDeps()!.publish('carry.example', [keyOf('1')], async () => null)

    expect(sent).toEqual({ ok: true })
    const asked = order.findIndex(line => line.startsWith('fetch ') && line.includes('carry.example') && line.endsWith(`/${anchor}`))
    expect(asked).toBeGreaterThanOrEqual(0)
    expect(asked).toBeLessThan(order.indexOf('upload carry.example'))
  })

  it('on a device that is its own anchor, uploads without asking for any key list', async () => {
    const fetcher = vi.fn(async () => new Response('', { status: 404 }))
    vi.stubGlobal('fetch', fetcher)
    const uploads: string[] = []
    const services: Record<string, unknown> = {
      '@hypercomb.social/Store': { putResource: async () => keyOf('0'), getResourceLocal: async () => null },
      '@diamondcoreprocessor.com/HostSyncService': { publishAtoms: async (host: string) => { uploads.push(host); return { ok: true } } },
      '@diamondcoreprocessor.com/NostrSigner': { knownPublicKeyHex: async () => keyOf('d'), getPublicKeyHex: async () => keyOf('d') },
    }
    ;(globalThis as World).ioc = { get: key => services[key] }

    expect(await liveOfferedPublishDeps()!.publish('own.example', [keyOf('1')], async () => null)).toEqual({ ok: true })
    expect(uploads).toEqual(['own.example'])
    expect(fetcher).not.toHaveBeenCalled()
  })
})

describe('readOfferedPool', () => {
  it('reads the list a ledger key names and every member that hashes to its name', async () => {
    const world = readWorld()
    world.keys.set('example.com', [keyOf('1')])
    const [one, two] = await world.offer('example.com', keyOf('1'), ['one', 'two'])

    const members = await readOfferedPool('example.com', meaning, { io: world.io })

    expect(members.map(member => [member.host, member.pubkey, member.sig])).toEqual([
      ['example.com', keyOf('1'), one],
      ['example.com', keyOf('1'), two],
    ])
    expect(new TextDecoder().decode(members[0]!.bytes)).toBe('one')
  })

  it('drops a forged member and a member that is too large, and keeps the rest', async () => {
    const world = readWorld()
    world.keys.set('example.com', [keyOf('1')])
    const [forged, large, good] = await world.offer('example.com', keyOf('1'), ['forged', 'x'.repeat(400), 'good'])
    world.atoms.set(`example.com|${forged}`, enc.encode('other bytes under a trusted name'))

    const members = await readOfferedPool('example.com', meaning, { io: world.io, maxMemberBytes: 100 })

    expect(members.map(member => member.sig)).toEqual([good])
    expect(members.some(member => member.sig === large)).toBe(false)
  })

  it('ignores a list of the wrong meaning, a forged list and a key that names none', async () => {
    const world = readWorld()
    world.keys.set('wrong.example', [keyOf('1')])
    await world.offer('wrong.example', keyOf('1'), ['one'], 'mail:template')
    expect(await readOfferedPool('wrong.example', meaning, { io: world.io })).toEqual([])

    world.keys.set('forged.example', [keyOf('2')])
    await world.offer('forged.example', keyOf('2'), ['one'])
    const listSig = world.roots.get(`forged.example|${keyOf('2')}`)![offeredRootKey(meaning)]!
    world.atoms.set(`forged.example|${listSig}`, offeredListBytes(meaning, [keyOf('f')]))
    expect(await readOfferedPool('forged.example', meaning, { io: world.io })).toEqual([])

    world.keys.set('silent.example', [keyOf('3')])
    expect(await readOfferedPool('silent.example', meaning, { io: world.io })).toEqual([])
  })

  it('reads the primary key first, at most thirty-two keys, and a member once', async () => {
    expect(OFFERED_KEYS_MAX).toBe(32)
    const world = readWorld()
    const keys = Array.from({ length: OFFERED_KEYS_MAX + 1 }, (_, at) => (at + 1).toString(16).padStart(64, 'a'))
    world.keys.set('example.com', keys)
    const [shared] = await world.offer('example.com', keys[0]!, ['shared'])
    await world.offer('example.com', keys[1]!, ['shared', 'second'])
    await world.offer('example.com', keys[OFFERED_KEYS_MAX - 1]!, ['last read'])
    await world.offer('example.com', keys[OFFERED_KEYS_MAX]!, ['one too many'])

    const members = await readOfferedPool('example.com', meaning, { io: world.io })

    expect(members.map(member => new TextDecoder().decode(member.bytes))).toEqual(['shared', 'second', 'last read'])
    expect(members.find(member => member.sig === shared)!.pubkey).toBe(keys[0])
  })

  it('gives every key its own budget, and the host one total', async () => {
    const world = readWorld()
    // As many full one-page lists as fill the host, and one key more.
    const fill = Math.ceil(OFFERED_HOST_MAX_MEMBERS / OFFERED_MAX_MEMBERS)
    const keys = Array.from({ length: fill + 1 }, (_, at) => (at + 1).toString(16).padStart(64, 'c'))
    world.keys.set('example.com', keys)
    for (const [at, pubkey] of keys.entries()) {
      await world.offer('example.com', pubkey, Array.from({ length: OFFERED_MAX_MEMBERS }, (_, n) => `key ${at} member ${n}`))
    }

    const members = await readOfferedPool('example.com', meaning, { io: world.io })

    // The full lists fill the host; the last key is not crowded in by the first one.
    expect(members).toHaveLength(OFFERED_HOST_MAX_MEMBERS)
    expect(new Set(members.map(member => member.pubkey)).size).toBe(fill)
    expect(members.some(member => member.pubkey === keys[fill])).toBe(false)
    // Past the total, with nothing found that a key after it holds, the last key's list is never asked for.
    const lastList = world.roots.get(`example.com|${keys[fill]}`)![offeredRootKey(meaning)]!
    expect(world.asked).not.toContain(`example.com ${lastList}`)
  }, 20_000)

  it('reads a list past one page: the page the key names, then each page before it', async () => {
    const world = readWorld()
    world.keys.set('example.com', [keyOf('1')])
    const { sigs } = await world.offerPages('example.com', keyOf('1'), Array.from({ length: 2 * OFFERED_MAX_MEMBERS + 7 }, (_, at) => `row ${at}`))

    const members = await readOfferedPool('example.com', meaning, { io: world.io })

    expect(members).toHaveLength(sigs.length)
    expect(new Set(members.map(member => member.sig))).toEqual(new Set(sigs))
    expect(members.every(member => member.pubkey === keyOf('1'))).toBe(true)
    // The newest first.
    expect(members.slice(0, OFFERED_MAX_MEMBERS).map(member => member.sig)).toEqual(sigs.slice(-OFFERED_MAX_MEMBERS))
  }, 20_000)

  it('reads every key\'s newest page before any key\'s older one, within the host\'s total', async () => {
    const world = readWorld()
    world.keys.set('example.com', [keyOf('1'), keyOf('2')])
    const long = await world.offerPages('example.com', keyOf('1'), Array.from({ length: OFFERED_KEY_MAX_MEMBERS }, (_, at) => `long ${at}`))
    const short = await world.offerPages('example.com', keyOf('2'), ['short 0', 'short 1', 'short 2'])

    const members = await readOfferedPool('example.com', meaning, { io: world.io })

    expect(members).toHaveLength(Math.min(OFFERED_HOST_MAX_MEMBERS, long.sigs.length + short.sigs.length))
    // The long list does not crowd the short one out: its newest page, then the short list, then its older pages.
    expect(members.slice(0, OFFERED_MAX_MEMBERS).map(member => member.sig)).toEqual(long.sigs.slice(-OFFERED_MAX_MEMBERS))
    expect(members.slice(OFFERED_MAX_MEMBERS, OFFERED_MAX_MEMBERS + short.sigs.length).map(member => [member.sig, member.pubkey]))
      .toEqual(short.sigs.map(sig => [sig, keyOf('2')]))
  }, 20_000)

  it('reads at most the pages one key\'s list runs to', async () => {
    const world = readWorld()
    world.keys.set('example.com', [keyOf('1')])
    // A list one page longer than any publish leaves, one member a page.
    const rows = await Promise.all(Array.from({ length: OFFERED_PAGES_MAX + 1 }, (_, at) => atomOf(`page ${at}`)))
    let older: string | null = null
    for (const row of rows) {
      world.atoms.set(`example.com|${row.sig}`, row.bytes)
      const page = offeredPageBytes(meaning, [row.sig], older)
      older = await sign(page)
      world.atoms.set(`example.com|${older}`, page)
    }
    world.roots.set(`example.com|${keyOf('1')}`, { [offeredRootKey(meaning)]: older! })

    const members = await readOfferedPool('example.com', meaning, { io: world.io })

    expect(members.map(member => member.sig)).toEqual(rows.slice(1).reverse().map(row => row.sig))
  })

  it('ends a key\'s list at a page that cannot be read, a forged page or one of another meaning, and keeps what was read', async () => {
    const world = readWorld()
    world.keys.set('missing.example', [keyOf('1')])
    const missing = await world.offerPages('missing.example', keyOf('1'), Array.from({ length: 2 * OFFERED_MAX_MEMBERS + 3 }, (_, at) => `row ${at}`))
    world.atoms.delete(`missing.example|${missing.pages[1]}`)
    expect((await readOfferedPool('missing.example', meaning, { io: world.io })).map(member => member.sig))
      .toEqual(missing.sigs.slice(-OFFERED_MAX_MEMBERS))

    world.keys.set('forged.example', [keyOf('2')])
    const forged = await world.offerPages('forged.example', keyOf('2'), Array.from({ length: OFFERED_MAX_MEMBERS + 1 }, (_, at) => `row ${at}`))
    world.atoms.set(`forged.example|${forged.pages[0]}`, offeredPageBytes(meaning, [forged.sigs.at(-1)!]))
    expect(await readOfferedPool('forged.example', meaning, { io: world.io })).toHaveLength(OFFERED_MAX_MEMBERS)

    // A page of another meaning, though its bytes are its name, is not this list's.
    world.keys.set('other.example', [keyOf('3')])
    const stray = await atomOf('a member of another pool')
    world.atoms.set(`other.example|${stray.sig}`, stray.bytes)
    const other = offeredPageBytes('mail:template', [stray.sig])
    const otherSig = await sign(other)
    world.atoms.set(`other.example|${otherSig}`, other)
    const [mine] = await world.offer('other.example', keyOf('3'), ['mine'])
    const head = offeredPageBytes(meaning, [mine!], otherSig)
    const headSig = await sign(head)
    world.atoms.set(`other.example|${headSig}`, head)
    world.roots.set(`other.example|${keyOf('3')}`, { [offeredRootKey(meaning)]: headSig })
    expect((await readOfferedPool('other.example', meaning, { io: world.io })).map(member => member.sig)).toEqual([mine])
  })

  it('reads the own key on the own host even when the ledger has not listed it', async () => {
    const world = readWorld()
    const [mine] = await world.offer('mine.example', keyOf('9'), ['mine'])
    world.io.own = async () => ({ host: 'content.mine.example', pubkey: keyOf('9') })

    expect((await readOfferedPool('mine.example', meaning, { io: world.io })).map(member => member.sig)).toEqual([mine])
    // The own key is asked only on the own host.
    await world.offer('other.example', keyOf('9'), ['mine'])
    expect(await readOfferedPool('other.example', meaning, { io: world.io })).toEqual([])
  })

  it('reads a guest the host lists as offering the pool, though no ledger binds them', async () => {
    const world = readWorld()
    world.keys.set('host.example', [keyOf('1')])
    world.offerers.set('host.example', [keyOf('2'), keyOf('1')])
    const [primary] = await world.offer('host.example', keyOf('1'), ['primary'])
    const [guest] = await world.offer('host.example', keyOf('2'), ['guest'])

    const members = await readOfferedPool('host.example', meaning, { io: world.io })

    // The ledger's key first, the guest after it, each key once; only the guest is marked one.
    expect(members.map(member => [member.sig, member.pubkey, member.guest ?? false])).toEqual([[primary, keyOf('1'), false], [guest, keyOf('2'), true]])
    // The reader's own key on their own host is never a guest, though the listing names it.
    world.offerers.set('host.example', [keyOf('2')])
    world.io.own = async () => ({ host: 'host.example', pubkey: keyOf('2') })
    expect((await readOfferedPool('host.example', meaning, { io: world.io })).map(member => member.guest ?? false)).toEqual([false, false])
    world.io.own = async () => null
    // A listing that cannot be read leaves the ledger standing.
    world.io.offerersOf = async () => { throw new Error('unreachable') }
    expect((await readOfferedPool('host.example', meaning, { io: world.io })).map(member => member.sig)).toEqual([primary])
  })

  it('credits a member to the ledger key that offers it on an older page, never to a guest whose newest page was read first', async () => {
    const world = readWorld()
    world.keys.set('host.example', [keyOf('1')])
    world.offerers.set('host.example', [keyOf('2')])
    const ledger = await world.offerPages('host.example', keyOf('1'), Array.from({ length: OFFERED_MAX_MEMBERS + 5 }, (_, at) => `ledger row ${at}`))
    expect(ledger.pages).toHaveLength(2)
    // The guest's one page names the ledger key's oldest member beside a row of its own.
    const [, own] = await world.offer('host.example', keyOf('2'), ['ledger row 0', 'guest row'])
    const oldest = ledger.sigs[0]!

    const members = await readOfferedPool('host.example', meaning, { io: world.io })

    expect(members).toHaveLength(ledger.sigs.length + 1)
    const credited = members.find(member => member.sig === oldest)!
    expect([credited.pubkey, credited.guest ?? false]).toEqual([keyOf('1'), false])
    expect(members.filter(member => member.sig !== own).every(member => member.pubkey === keyOf('1') && !member.guest)).toBe(true)
    expect(members.find(member => member.sig === own)).toMatchObject({ pubkey: keyOf('2'), guest: true })
    // Its bytes were fetched once, when the guest's page named it, and kept.
    expect(world.asked.filter(line => line === `host.example ${oldest}`)).toHaveLength(1)
    expect(dec.decode(credited.bytes)).toBe('ledger row 0')
  })

  it('past the host\'s total, reads a ledger key\'s older page only to credit what a guest already brought, and fetches no member more', async () => {
    const world = readWorld()
    world.keys.set('host.example', [keyOf('1')])
    world.offerers.set('host.example', [keyOf('2')])
    const ledger = await world.offerPages('host.example', keyOf('1'), Array.from({ length: OFFERED_KEY_MAX_MEMBERS }, (_, at) => `ledger row ${at}`))
    // As many guest rows as fill the host before the ledger key's first page is read, the ledger key's oldest
    // member among them on the guest's newest page.
    const guestRows = Math.max(1, OFFERED_HOST_MAX_MEMBERS - (OFFERED_KEY_MAX_MEMBERS - OFFERED_MAX_MEMBERS))
    await world.offerPages('host.example', keyOf('2'), [...Array.from({ length: guestRows - 1 }, (_, at) => `guest row ${at}`), 'ledger row 0'])
    const firstPage = ledger.sigs.slice(0, OFFERED_MAX_MEMBERS)
    const oldest = firstPage[0]!

    const members = await readOfferedPool('host.example', meaning, { io: world.io })

    expect(members).toHaveLength(OFFERED_HOST_MAX_MEMBERS)
    const credited = members.find(member => member.sig === oldest)!
    expect([credited.pubkey, credited.guest ?? false]).toEqual([keyOf('1'), false])
    // The ledger key's first page was read for the credit; the host was full, so none of its other members was fetched.
    expect(world.asked).toContain(`host.example ${ledger.pages[0]}`)
    expect(firstPage.slice(1).filter(sig => world.asked.includes(`host.example ${sig}`))).toEqual([])
  }, 20_000)

  it('answers an unreachable host, a thrown read and a bare-word meaning with nothing', async () => {
    const world = readWorld()
    world.keys.set('example.com', [keyOf('1')])
    await world.offer('example.com', keyOf('1'), ['one'])
    expect(await readOfferedPool('example.com', 'recipes', { io: world.io })).toEqual([])
    expect(await readOfferedPool('', meaning, { io: world.io })).toEqual([])
    world.io.keysOf = async () => { throw new Error('unreachable') }
    expect(await readOfferedPool('example.com', meaning, { io: world.io })).toEqual([])
    world.io.keysOf = async () => [keyOf('1')]
    world.io.indexOf = async () => { throw new Error('unreachable') }
    expect(await readOfferedPool('example.com', meaning, { io: world.io })).toEqual([])
  })
})

describe('readOfferedPool, with nothing injected', () => {
  it('reads the ledger, the signed index, the list and the member from the host itself', async () => {
    const secret = new Uint8Array(32).fill(11)
    const pubkey = getPublicKey(secret)
    const member = await atomOf('a member the host serves')
    const list = offeredListBytes(meaning, [member.sig])
    const listSig = await sign(list)
    const index = finalizeEvent({
      kind: 30564, created_at: 1_700_000_000, tags: [],
      content: JSON.stringify({ v: 1, roots: { [offeredRootKey(meaning)]: listSig } }),
    }, secret)
    const origin = 'https://live.example'
    const served = new Map<string, () => Response>([
      [`${origin}/${await registerPoolMeaning('host:publications')}?held`, () => Response.json({ sites: [{ host: 'live.example', publishers: [{ pubkey, primary: true }] }] })],
      [`${origin}/${await registerPoolMeaning('hive:indexes')}/${pubkey}?held`, () => Response.json(index)],
      // The list only at the legacy spelling, the member at the root.
      [`${origin}/content/${listSig}`, () => new Response(list.slice().buffer as ArrayBuffer)],
      [`${origin}/${member.sig}`, () => new Response(member.bytes.slice().buffer as ArrayBuffer)],
    ])
    const asked: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      asked.push(url)
      return served.get(url)?.() ?? new Response('', { status: 404 })
    }))

    const members = await readOfferedPool('live.example', meaning)

    expect(members.map(one => [one.host, one.pubkey, one.sig])).toEqual([['live.example', pubkey, member.sig]])
    expect(new TextDecoder().decode(members[0]!.bytes)).toBe('a member the host serves')
    expect(asked).toContain(`${origin}/${listSig}`)
  })

  it('reads a guest from the host listing at sign(pool:<meaning>) when the ledger names nobody', async () => {
    const secret = new Uint8Array(32).fill(12)
    const pubkey = getPublicKey(secret)
    const member = await atomOf('a member of a guest')
    const list = offeredListBytes(meaning, [member.sig])
    const listSig = await sign(list)
    const index = finalizeEvent({
      kind: 30564, created_at: 1_700_000_000, tags: [],
      content: JSON.stringify({ v: 1, roots: { [offeredRootKey(meaning)]: listSig } }),
    }, secret)
    const origin = 'https://guests.example'
    const offered = await sign(new TextEncoder().encode(offeredRootKey(meaning)))
    const served = new Map<string, () => Response>([
      [`${origin}/${await registerPoolMeaning('host:publications')}?held`, () => new Response(null, { status: 204 })],
      [`${origin}/${offered}/?held`, () => new Response(`${pubkey}\nnot-a-key\n`, { headers: { 'content-type': 'text/plain; charset=utf-8' } })],
      [`${origin}/${await registerPoolMeaning('hive:indexes')}/${pubkey}?held`, () => Response.json(index)],
      [`${origin}/${listSig}`, () => new Response(list.slice().buffer as ArrayBuffer)],
      [`${origin}/${member.sig}`, () => new Response(member.bytes.slice().buffer as ArrayBuffer)],
    ])
    vi.stubGlobal('fetch', vi.fn(async (url: string) => served.get(url)?.() ?? new Response('', { status: 404 })))

    const members = await readOfferedPool('guests.example', meaning, { io: { own: async () => null } })

    expect(members.map(one => [one.host, one.pubkey, one.sig])).toEqual([['guests.example', pubkey, member.sig]])
  })

  /** A body of `pieces` KB that states no length, counting what a reader takes from it. */
  const endless = (pieces: number) => {
    const seen = { pulled: 0, cancelled: false }
    const respond = (): Response => new Response(new ReadableStream<Uint8Array>({
      pull(controller) {
        if (seen.pulled >= pieces) { controller.close(); return }
        seen.pulled++
        controller.enqueue(new Uint8Array(1024).fill(0x20))
      },
      cancel() { seen.cancelled = true },
    }, { highWaterMark: 0 }))
    return { seen, respond }
  }

  it('lets go of a ledger that runs past its size, instead of holding it whole', async () => {
    const ledger = endless(4000)
    const url = `https://big.example/${await registerPoolMeaning('host:publications')}?held`
    vi.stubGlobal('fetch', vi.fn(async (asked: string) => asked === url ? ledger.respond() : new Response('', { status: 404 })))

    expect(await readOfferedPool('big.example', meaning, { io: { own: async () => null } })).toEqual([])

    // A ledger is at most 1 MB: the read stops there, far short of the 4 MB on offer.
    expect(ledger.seen.pulled).toBeLessThanOrEqual(1000)
    expect(ledger.seen.cancelled).toBe(true)
  })

  it('lets go of a list or a member that runs past its size, instead of holding it whole', async () => {
    const pubkey = keyOf('1')
    const big = endless(4000)
    const member = await atomOf('a member the host serves')
    const list = offeredListBytes(meaning, [member.sig])
    const listSig = await sign(list)
    const io: OfferedReadIo = { keysOf: async () => [pubkey], offerersOf: async () => [], indexOf: async () => ({ [offeredRootKey(meaning)]: listSig }), own: async () => null }

    // The list itself never ends: 64 KB is all that is taken of it, at either spelling.
    vi.stubGlobal('fetch', vi.fn(async () => big.respond()))
    expect(await readOfferedPool('big.example', meaning, { io })).toEqual([])
    expect(big.seen.pulled).toBeLessThanOrEqual(2 * 66)
    expect(big.seen.cancelled).toBe(true)

    // A list that reads, and a member that never ends: 256 KB is all that is taken of it, at either spelling.
    big.seen.pulled = 0
    vi.stubGlobal('fetch', vi.fn(async (asked: string) =>
      asked === `https://big.example/${listSig}` ? new Response(list.slice().buffer as ArrayBuffer) : big.respond()))
    expect(await readOfferedPool('big.example', meaning, { io })).toEqual([])
    expect(big.seen.pulled).toBeLessThanOrEqual(2 * 258)
  })
})

describe('readOfferedPools', () => {
  it('is the union across hosts: one row per signature, the first host kept, every host named', async () => {
    const world = readWorld()
    world.keys.set('a.example', [keyOf('1')])
    world.keys.set('b.example', [keyOf('2')])
    const [shared, onlyA] = await world.offer('a.example', keyOf('1'), ['shared', 'only a'])
    const [, onlyB] = await world.offer('b.example', keyOf('2'), ['shared', 'only b'])

    const union = await readOfferedPools(['a.example', 'content.b.example', 'a.example', 'silent.example'], meaning, { io: world.io })

    expect(union.map(member => [member.sig, member.host, member.hosts])).toEqual([
      [shared, 'a.example', ['a.example', 'b.example']],
      [onlyA, 'a.example', ['a.example']],
      [onlyB, 'b.example', ['b.example']],
    ])
    expect(union[0]!.pubkey).toBe(keyOf('1'))
    expect(union[0]!.offers).toEqual([{ host: 'a.example', pubkey: keyOf('1') }, { host: 'b.example', pubkey: keyOf('2') }])
  })

  it('names a guest as the one who offered a member on their host', async () => {
    const world = readWorld()
    world.keys.set('a.example', [keyOf('1')])
    world.offerers.set('b.example', [keyOf('2')])
    const [shared] = await world.offer('a.example', keyOf('1'), ['shared'])
    await world.offer('b.example', keyOf('2'), ['shared'])

    const [member] = await readOfferedPools(['a.example', 'b.example'], meaning, { io: world.io })

    expect(member!.sig).toBe(shared)
    expect(member!.offers).toEqual([{ host: 'a.example', pubkey: keyOf('1') }, { host: 'b.example', pubkey: keyOf('2'), guest: true }])
  })

  it('asks at most sixteen hosts', async () => {
    const world = readWorld()
    const asked: string[] = []
    world.io.keysOf = async host => { asked.push(host); return [] }
    await readOfferedPools(Array.from({ length: 20 }, (_, at) => `h${at}.example`), meaning, { io: world.io })
    expect(asked).toHaveLength(16)
  })
})
