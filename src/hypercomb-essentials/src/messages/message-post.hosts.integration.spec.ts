// @vitest-environment node
//
// messages/message-post.hosts.integration.spec.ts : PRIVATE MESSAGES BETWEEN
// TWO REAL HOSTS. The hive's own client over real HTTP, against the machine
// host (hypercomb-relay/relay.js, a child process) and the Cloudflare host's
// own code (blossom-worker/worker.js over in-memory storage), on ports the
// system hands out (scripts/journal-fixtures). Neither host is told anything
// about messages: they serve atoms and signed indexes, as they do today.
//
//   ana   has her own host, the relay
//   ben   has his own, the worker; cleo is a guest on it
//
// What is injected: the hive's signer and store, one person at a time as one
// tab has, and which hosts each of them follows. How people are found is the
// hosts' own ledger and listing.

import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { finalizeEvent } from 'nostr-tools/pure'
import * as nip44 from 'nostr-tools/nip44'

// The fixtures are read by URL, so the package's build never takes them in.
interface Signer { readonly secret: string; readonly pubkey: string }
interface FixtureKey extends Signer { readonly name: string }
interface FixtureHosts { stop(): Promise<void> }
interface SpecScratch { readonly dir: string; done(): void }
interface FixtureLib {
  hosts: { freePort(): Promise<number>; startFixtureHosts(options: { relayPort: number; workerPort: number; keys: readonly FixtureKey[]; dir: string }): Promise<FixtureHosts> }
  keys: { fixtureKeys(): { keys: FixtureKey[] }; keyNamed(keys: readonly FixtureKey[], name: string): FixtureKey }
  scratch: { specScratch(name: string): SpecScratch }
}
const fixture = <T>(file: string): Promise<T> => import(/* @vite-ignore */ new URL(`../../../scripts/journal-fixtures/lib/${file}`, import.meta.url).href) as Promise<T>

;(globalThis as { window?: unknown }).window ??= globalThis

const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const raw = (hex: string): Uint8Array => new Uint8Array(Buffer.from(hex, 'hex'))

interface Device extends Signer { readonly name: string; host: string; readonly heap: Map<string, Uint8Array>; readonly pools: Map<string, ArrayBuffer> }
const deviceOf = (name: string, key: Signer): Device => ({ name, secret: key.secret, pubkey: key.pubkey, host: '', heap: new Map(), pools: new Map() })

let current: Device | null = null
let realSync: { publishAtoms: unknown } | null = null
const signer = (who: Device) => ({
  getPublicKeyHex: async () => who.pubkey,
  knownPublicKeyHex: async () => who.pubkey,
  signEvent: async (evt: { kind: number; created_at: number; tags: string[][]; content: string }) => finalizeEvent(evt, raw(who.secret)) as unknown as Record<string, unknown>,
  nip44Decrypt: async (peer: string, payload: string) => { try { return nip44.decrypt(payload, nip44.getConversationKey(raw(who.secret), peer)) } catch { return null } },
})
const store = (who: Device) => {
  const blobOf = async (sig: string): Promise<Blob | null> => who.heap.has(sig) ? new Blob([who.heap.get(sig)!.slice()]) : null
  return {
    initialize: async () => undefined,
    putResource: async (blob: Blob) => { const bytes = new Uint8Array(await blob.arrayBuffer()), sig = sha(bytes); who.heap.set(sig, bytes); return sig },
    getResourceLocal: blobOf, getResource: blobOf,
    getPool: async (meaning: string) => ({ name: meaning }),
    openPool: async (meaning: string) => who.pools.has(meaning) ? { name: meaning } : null,
    getPoolDoc: async (pool: { name: string }) => who.pools.get(pool.name) ?? null,
    putPoolDoc: async (pool: { name: string }, bytes: ArrayBuffer) => { who.pools.set(pool.name, bytes); return 'kept' },
  }
}
;(globalThis as { ioc?: unknown }).ioc = {
  register: () => undefined, whenReady: () => undefined,
  get: (key: string): unknown => {
    if (!current) return undefined
    if (key === '@diamondcoreprocessor.com/NostrSigner') return signer(current)
    if (key === '@hypercomb.social/Store') return store(current)
    if (key === '@diamondcoreprocessor.com/HostSyncService') {
      const host = current.host
      return realSync && { publishAtoms: (realSync.publishAtoms as (...args: unknown[]) => unknown).bind(realSync), publicHostDomain: () => host, ownHostDomain: () => host }
    }
    return undefined
  },
}

let own: SpecScratch
let hosts: FixtureHosts
let RELAY = '', WORKER = ''
let ana: Device, ben: Device, cleo: Device
let m: { post: typeof import('./message-post.js'); live: typeof import('./message-live.js'); pointer: typeof import('../sharing/hive-pointer.js') }

/** One person at their own tab: their signer, their store, the hosts they follow. */
const tab = (who: Device, follows: () => readonly string[]) => {
  const post = new m.post.MessagePost({ ...m.live.livePostIo(), zones: async () => follows() })
  return async <T>(act: (post: InstanceType<typeof m.post.MessagePost>) => T | Promise<T>): Promise<T> => {
    current = who
    try { return await act(post) } finally { current = null }
  }
}
type Tab = ReturnType<typeof tab>
const wordsIn = (at: Tab, id: string) => at(post => post.thread(id)?.lines.map(line => `${line.mine ? 'me' : 'them'}: ${line.words}`))
const refresh = (at: Tab) => at(post => { m.pointer.forgetIndexMisses(); return post.gather() })

beforeAll(async () => {
  const lib: FixtureLib = { hosts: await fixture('hosts.ts'), keys: await fixture('keys.ts'), scratch: await fixture('spec-scratch.ts') }
  const { freePort, startFixtureHosts } = lib.hosts, { fixtureKeys, keyNamed } = lib.keys
  own = lib.scratch.specScratch('messages')
  const { keys } = fixtureKeys()
  const [relayPort, workerPort] = [await freePort(), await freePort()]
  hosts = await startFixtureHosts({ relayPort, workerPort, keys, dir: join(own.dir, 'run') })
  RELAY = `127.0.0.1:${relayPort}`; WORKER = `localhost:${workerPort}`
  ana = deviceOf('ana', keyNamed(keys, 'ana')); ana.host = RELAY
  ben = deviceOf('ben', keyNamed(keys, 'ben')); ben.host = WORKER
  cleo = deviceOf('cleo', keyNamed(keys, 'cleo')); cleo.host = WORKER
  realSync = (await import('../sharing/host-sync.service.js')).hostSyncService as never
  m = { post: await import('./message-post.js'), live: await import('./message-live.js'), pointer: await import('../sharing/hive-pointer.js') }
}, 90_000)
afterAll(async () => { await hosts?.stop().catch(() => undefined); own?.done() }, 60_000)

describe('private messages between two real hosts', () => {
  let anaAt: Tab, benAt: Tab, cleoAt: Tab
  const both = () => [RELAY, WORKER]

  it('nobody can be written to until they say they take messages; then followers find them by name', async () => {
    anaAt = tab(ana, both); benAt = tab(ben, both); cleoAt = tab(cleo, both)
    await refresh(anaAt)
    expect(await anaAt(post => [post.lacks, post.contacts])).toEqual(['card', []])
    expect(await anaAt(post => post.send({ people: [ben.pubkey] }, 'hello'))).toMatchObject({ ok: false, why: 'nobody' })

    for (const [at, name] of [[anaAt, 'Ana'], [benAt, 'Ben'], [cleoAt, 'Cleo']] as const) expect(await at(post => post.take(name)), name).toEqual({ ok: true, thread: '' })
    await refresh(anaAt); await refresh(benAt)
    // A host's ledger names whoever published a place on it. Ben runs this one and has published none, so it does not say he does.
    expect(await anaAt(post => post.contacts.map(one => [one.name, one.key, one.host, one.named]))).toEqual([
      ['Ben', ben.pubkey, WORKER, false], ['Cleo', cleo.pubkey, WORKER, false],
    ])
    expect(await benAt(post => post.contacts.map(one => one.name))).toEqual(['Ana', 'Cleo'])
    expect(await anaAt(post => post.lacks)).toBe('')
  }, 60_000)

  it('ana writes from her host, ben reads it there and answers from his', async () => {
    const sent = await anaAt(post => post.send({ people: [ben.pubkey] }, 'Dinner at eight?'))
    expect(sent).toEqual({ ok: true, thread: `to:${ben.pubkey}` })
    await refresh(benAt)
    const [thread] = await benAt(post => post.threads())
    expect(thread).toMatchObject({ id: `to:${ana.pubkey}`, unread: 1, people: [{ name: 'Ana', followed: true }] })
    expect(await benAt(post => post.send({ thread: thread!.id }, 'Eight is perfect'))).toMatchObject({ ok: true })
    await refresh(anaAt)
    expect(await wordsIn(anaAt, `to:${ben.pubkey}`)).toEqual(['me: Dinner at eight?', 'them: Eight is perfect'])
    // One thread for the two of them, and only what the other said is new.
    expect(await anaAt(post => post.threads().map(one => one.unread))).toEqual([1])
    await anaAt(post => post.seen(`to:${ben.pubkey}`))
    expect(await anaAt(post => post.threads().map(one => one.unread))).toEqual([0])
  }, 60_000)

  it('neither the hosts nor somebody else on them can read a word, or learn who writes to whom', async () => {
    await refresh(cleoAt)
    expect(await cleoAt(post => post.threads())).toEqual([])
    const index = await (await fetch(await m.pointer.hiveIndexUrl(RELAY, ana.pubkey))).text()
    const seen: string[] = [index]
    const queue = [...index.matchAll(/[0-9a-f]{64}/g)].map(one => one[0]), asked = new Set<string>()
    while (queue.length) {
      const sig = queue.shift()!
      if (asked.has(sig)) continue
      asked.add(sig)
      const answer = await fetch(`http://${RELAY}/${sig}`)
      if (!answer.ok) continue
      const text = await answer.text()
      seen.push(text)
      queue.push(...[...text.matchAll(/[0-9a-f]{64}/g)].map(one => one[0]))
    }
    const all = seen.join('\n')
    expect(all).toContain('message:sealed')
    expect(all).not.toMatch(/Dinner|eight/)
    expect(all).not.toContain(ben.pubkey)
    expect(all).not.toContain(WORKER)
  }, 60_000)

  it('what a device keeps on its disk is sealed too', async () => {
    const disk = [...ana.heap.values()].map(bytes => new TextDecoder().decode(bytes)).join('\n') + new TextDecoder().decode(ana.pools.get('message:kept')!)
    expect(disk).toContain('message:sealed')
    expect(disk).not.toMatch(/Dinner|perfect/)
    expect(disk).not.toMatch(/"message:conversation"/)
  })

  it('a group of three is one conversation, and somebody not followed is named and never asked', async () => {
    const begun = await benAt(post => post.send({ people: [ana.pubkey, cleo.pubkey], title: 'Sunday' }, 'Who brings the lamp?'))
    expect(begun.ok).toBe(true)
    await refresh(cleoAt)
    const group = await cleoAt(post => post.threads()[0]!)
    expect(group).toMatchObject({ title: 'Sunday', unread: 1 })
    await cleoAt(post => post.send({ thread: group.id }, 'I do'))
    await refresh(anaAt)
    expect(await wordsIn(anaAt, group.id)).toEqual(['them: Who brings the lamp?', 'them: I do'])

    // Who is in it is the thread: begun again by somebody else, under another name, it is still that one.
    const again = await anaAt(post => post.send({ people: [cleo.pubkey, ben.pubkey], title: 'Monday' }, 'Bring two'))
    expect(again).toEqual({ ok: true, thread: group.id })
    await refresh(benAt)
    expect(await benAt(post => post.threads().filter(one => one.people.length > 1).map(one => [one.id, one.title]))).toEqual([[group.id, 'Sunday']])
    expect(await wordsIn(benAt, group.id)).toEqual(['me: Who brings the lamp?', 'them: I do', 'them: Bring two'])
    // Fewer of them are another thread.
    expect(await benAt(post => post.threadWith(ana.pubkey))).not.toBe(group.id)

    // Cleo follows only the worker: ana is in the group, and her host is not asked.
    const asked: string[] = []
    const alone = new m.post.MessagePost({ ...m.live.livePostIo(), zones: async () => [WORKER], index: async (host, key, fresh) => { asked.push(host); return m.live.livePostIo().index(host, key, fresh) } })
    current = cleo
    await alone.gather()
    expect(alone.thread(group.id)?.people.find(one => one.key === ana.pubkey)).toMatchObject({ name: '', host: RELAY, followed: false })
    expect(new Set(asked)).toEqual(new Set([WORKER]))
    current = null
  }, 60_000)

  it('is still there with every host away, from what this device kept', async () => {
    const away = new m.post.MessagePost({ ...m.live.livePostIo(), zones: async () => both(), index: async () => ({ state: 'unread' }), atom: async () => null, offers: { keysOf: async () => [], offerersOf: async () => [], indexOf: async () => null, atom: async () => null, own: async () => null } })
    current = ana
    await away.gather()
    expect(away.thread(`to:${ben.pubkey}`)?.lines.map(line => line.words)).toEqual(['Dinner at eight?', 'Eight is perfect'])
    expect(await away.send({ thread: `to:${ben.pubkey}` }, 'Lost?')).toMatchObject({ ok: false, why: 'unread' })
    current = null
  }, 60_000)

  it('somebody else cannot put words in ana\'s mouth, though they hold the conversation\'s secret', async () => {
    const { listLocator, openInvite, sealMessage, listBytes, boxBytes, listOf, boxOf } = await import('./message-document.js')
    // Ben forges: a message that says it is by ana, on his own list.
    current = ben
    const io = m.live.livePostIo()
    const roots = await io.index(WORKER, ben.pubkey, true)
    const head = roots.state === 'held' ? roots.roots['message:box']! : ''
    const box = boxOf((await io.atom(WORKER, head))!)!
    const invite = (await Promise.all(listOf((await io.held(box.invites!))!)!.members.map(async sig => openInvite((await io.held(sig))!, io.open)))).find(one => one?.conversation.title === 'Sunday')!
    const { conversation } = invite
    const forged = await io.keep(await sealMessage(conversation, { by: ana.pubkey, at: Date.now(), words: 'I said this' }))
    const locator = await listLocator(conversation, ben.pubkey)
    const list = await io.keep(listBytes({ members: [...listOf((await io.held(box.lists[locator]!))!)!.members, forged], before: null }))
    const next = boxBytes({ ...box, lists: { ...box.lists, [locator]: list } })
    const sig = await io.keep(next)
    expect((await io.publish(WORKER, [forged, list, sig])).ok).toBe(true)
    expect((await io.change(WORKER, { set: { 'message:box': sig } })).ok).toBe(true)
    current = null
    await refresh(cleoAt)
    expect(await wordsIn(cleoAt, `with:${[ana.pubkey, ben.pubkey, cleo.pubkey].sort().join(',')}`)).toEqual(['them: Who brings the lamp?', 'me: I do', 'them: Bring two'])
  }, 60_000)

  it('two of one person\'s tabs writing at once lose nothing', async () => {
    const other = tab(ana, both)
    await refresh(anaAt); await refresh(other)
    current = ana
    const wrote = await Promise.all([anaAt, other].map((_, at) => (at ? other : anaAt)(post => { current = ana; return post.send({ thread: `to:${ben.pubkey}` }, `from tab ${at}`) }).finally(() => { current = ana })))
    current = null
    // Both went, or one said it did not: never a word that was called sent and is gone.
    await refresh(benAt)
    const read = (await wordsIn(benAt, `to:${ana.pubkey}`))!
    wrote.forEach((one, at) => { if (one.ok) expect(read).toContain(`them: from tab ${at}`) })
    expect(wrote.some(one => one.ok)).toBe(true)
  }, 60_000)

  it('a list that runs past its end goes on in another; the last two are read, and the rest when asked for', async () => {
    const id = `to:${ben.pubkey}`
    for (let at = 0; at < 130; at++) expect((await benAt(post => post.send({ people: [cleo.pubkey] }, `line ${at}`))).ok).toBe(true)
    await refresh(cleoAt)
    const first = await cleoAt(post => post.thread(id)!)
    expect(first.lines.length).toBeGreaterThan(64)
    expect(first.lines.length).toBeLessThan(130)
    expect([first.earlier, first.lines.at(-1)?.words]).toEqual([true, 'line 129'])
    await cleoAt(post => post.seen(id))
    await cleoAt(post => post.earlier(id))
    const all = await cleoAt(post => post.thread(id)!)
    expect([all.earlier, all.lines.length, all.lines[0]?.words]).toEqual([false, 130, 'line 0'])
    // Read back, not newly said.
    expect(all.unread).toBe(0)
  }, 120_000)

  it('taking no more messages takes the card down, and leaves what was said', async () => {
    expect(await cleoAt(post => post.stop())).toMatchObject({ ok: true })
    await refresh(benAt)
    expect(await benAt(post => post.contacts.map(one => one.name))).toEqual(['Ana'])
    expect(await benAt(post => post.thread(`to:${cleo.pubkey}`)?.lines.length)).toBe(130)
  }, 60_000)
})
