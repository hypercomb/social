// revolucionstyle.com/journal/follow/journal-follow.drone.spec.ts
//
// THE WHOLE LOOP, through the one bee: a surface says an interest by the
// seam; the real deposit module signs and keeps it; Publish asks the
// contribution the bee handed in and leaves the records in the offered pool
// on the participant's own host; another reader gathers them from that host
// and verifies them. Then the taking back, which withdraws. The same loop for
// a device that publishes for an anchor, and the hosts read by the hive's own
// defaults, the ones switched off on the shelf left unasked.
//
// The store is the recursive in-memory tree the deposit module's own spec
// uses; the host is a map of what was sent to it. No network.

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { EffectBus, SignatureService } from '@hypercomb/core'
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure'

const registered = vi.hoisted(() => {
  const registered = new Map<string, unknown>()
  const g = globalThis as Record<string, unknown>
  g['get'] = (key: string) => (window as any).__ioc?.[key]
  g['register'] = () => { /* noop */ }
  ;(window as unknown as { ioc: unknown }).ioc = {
    register: (key: string, value: unknown) => { registered.set(key, value) },
    get: (key: string) => (window as any).__ioc?.[key],
    whenReady: () => { /* noop */ },
    onRegister: () => () => { /* noop */ },
  }
  // jsdom's Blob has neither `text()` nor `arrayBuffer()`; every real browser has both.
  const read = (blob: Blob, how: 'readAsText' | 'readAsArrayBuffer'): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = () => reject(reader.error)
      reader[how](blob)
    })
  const proto = Blob.prototype as unknown as { text?: () => Promise<string>; arrayBuffer?: () => Promise<ArrayBuffer> }
  if (typeof proto.text !== 'function') proto.text = function (this: Blob) { return read(this, 'readAsText').then(text => String(text ?? '')) }
  if (typeof proto.arrayBuffer !== 'function') proto.arrayBuffer = function (this: Blob) { return read(this, 'readAsArrayBuffer') as Promise<ArrayBuffer> }
  return registered
})

type FakeFile = {
  kind: 'file'
  getFile(): Promise<{ text(): Promise<string> }>
  createWritable(): Promise<{ write(d: unknown): Promise<void>; close(): Promise<void> }>
}
type FakeDir = {
  kind: 'directory'
  files: Map<string, string>
  dirs: Map<string, FakeDir>
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<FakeFile>
  getDirectoryHandle(name: string, opts?: { create?: boolean }): Promise<FakeDir>
  entries(): AsyncGenerator<[string, { kind: 'file' | 'directory' }]>
}

const notFound = (name: string): Error =>
  typeof DOMException !== 'undefined'
    ? new DOMException(`${name} not found`, 'NotFoundError')
    : Object.assign(new Error(`${name} not found`), { name: 'NotFoundError' })

const makeDir = (): FakeDir => {
  const files = new Map<string, string>()
  const dirs = new Map<string, FakeDir>()
  const fileOf = (name: string): FakeFile => ({
    kind: 'file' as const,
    getFile: async () => ({ text: async () => files.get(name) ?? '' }),
    createWritable: async () => ({
      write: async (d: unknown) => { files.set(name, String(d)) },
      close: async () => { /* committed on write */ },
    }),
  })
  const handle: FakeDir = {
    kind: 'directory',
    files,
    dirs,
    getFileHandle: async (name, opts) => {
      if (!files.has(name) && !opts?.create) throw notFound(name)
      if (!files.has(name)) files.set(name, '')
      return fileOf(name)
    },
    getDirectoryHandle: async (name, opts) => {
      let held = dirs.get(name)
      if (!held) {
        if (!opts?.create) throw notFound(name)
        held = makeDir()
        dirs.set(name, held)
      }
      return held
    },
    async *entries() {
      for (const [name, sub] of dirs) yield [name, sub] as [string, FakeDir]
      for (const name of files.keys()) yield [name, fileOf(name)] as [string, FakeFile]
    },
  }
  return handle
}

const encoder = new TextEncoder()
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
const sign = (text: string): Promise<string> => sha(encoder.encode(text))

const makeStore = () => {
  const resources = new Map<string, string>()
  const pools = new Map<string, FakeDir>()
  return {
    resources,
    pools,
    putResource: async (blob: Blob) => {
      const text = await blob.text()
      const s = await sign(text)
      resources.set(s, text)
      return s
    },
    getResource: async (s: string) => (resources.has(s) ? new Blob([resources.get(s)!]) : null),
    getPool: async (meaning: string): Promise<FakeDir> => {
      let held = pools.get(meaning)
      if (!held) { held = makeDir(); pools.set(meaning, held) }
      return held
    },
    openPool: async (meaning: string): Promise<FakeDir | null> => pools.get(meaning) ?? null,
  }
}

let store: ReturnType<typeof makeStore>
let home = ''

const { NostrSigner } = await import('../../../sharing/nostr-signer.js')
const { resetReaderPubkey, readerPubkey } = await import('../../../sharing/head-claim-signer.js')
const { offeredRootKey, publishOfferedPool } = await import('../../../pools/offered-pool.js')
const { litPoolPreview, poolContributions, publishLitPools } = await import('../../../pools/pool-contributions.js')
const { JOURNAL_INTEREST_POOL_MEANING, interestSaid, interestView } = await import('./journal-interest.js')
const { forgetOwnInterests } = await import('./journal-interest-keep.js')
const { readInterestView, readJournalInterests, readsHost } = await import('./journal-interest-read.js')
const { publisherKeyHex } = await import('../../../sharing/key-list.client.js')
const {
  JOURNAL_INTEREST_HOST, JOURNAL_INTEREST_HOST_READ, JOURNAL_INTEREST_SAID, JOURNAL_INTEREST_SAY, JournalFollowDrone,
} = await import('./journal-follow.drone.js')
type InterestAnswered = import('./journal-follow.drone.js').InterestAnswered
type OfferedPublishDeps = import('../../../pools/offered-pool.js').OfferedPublishDeps
type OfferedReadIo = import('../../../pools/offered-pool.js').OfferedReadIo

const setIoc = (): void => {
  ;(window as any).__ioc = {
    '@hypercomb.social/Store': store,
    '@diamondcoreprocessor.com/NostrSigner': new NostrSigner(),
    '@diamondcoreprocessor.com/HostSyncService': { publicHostDomain: () => home, ownHostDomain: () => home },
  }
}

let counter = 0
const fresh = async (): Promise<string> => await sign(`thing-${++counter}`)
let moment = 1_000

/** Say by the seam, as a surface does, and wait for the one answer. */
const ask = (asked: Record<string, unknown>): Promise<InterestAnswered> => {
  const at = ++moment
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { off(); reject(new Error('the bee did not answer')) }, 4_000)
    const off = EffectBus.on<InterestAnswered>(JOURNAL_INTEREST_SAID, answer => {
      if (answer?.at !== at) return
      clearTimeout(timer)
      off()
      resolve(answer)
    })
    EffectBus.emitTransient(JOURNAL_INTEREST_SAY, { at, on: true, ...asked })
  })
}

/** A host as what was sent to it: atoms by signature, and each key's signed roots. */
const host = () => {
  const atoms = new Map<string, Uint8Array>()
  const roots = new Map<string, Record<string, string>>()
  const cleared: string[] = []
  const publishDeps = (pubkey: string): OfferedPublishDeps => ({
    put: async bytes => store.putResource(new Blob([bytes.slice().buffer])),
    bytesOf: async sig => { const text = store.resources.get(sig); return text === undefined ? null : encoder.encode(text) },
    publish: async (_host, sigs, bytesOf) => {
      for (const sig of sigs) {
        const bytes = await bytesOf(sig)
        if (!bytes) return { ok: false as const, error: `no bytes for ${sig}` }
        atoms.set(sig, bytes)
      }
      return { ok: true as const }
    },
    stamp: async (_host, key, sig) => { roots.set(pubkey, { ...(roots.get(pubkey) ?? {}), [key]: sig }); return { ok: true } },
    clear: async (_host, key) => { cleared.push(key); const next = { ...(roots.get(pubkey) ?? {}) }; delete next[key]; roots.set(pubkey, next); return { ok: true } },
  })
  const readIo: OfferedReadIo = {
    keysOf: async () => [...roots.keys()],
    offerersOf: async () => [],
    indexOf: async (_host, pubkey) => roots.get(pubkey) ?? null,
    atom: async (_host, sig) => atoms.get(sig) ?? null,
    own: async () => null,
  }
  return { atoms, roots, cleared, publishDeps, readIo }
}

/** Publish, as the bar does: every contribution handed in, the real offered-pool publish, this stand-in host.
 *  The index stamped is the one of the key this device publishes under, as the live publish stamps it. */
const publish = async (to: ReturnType<typeof host>) => {
  const pubkey = await publisherKeyHex({ known: true }) || String(await readerPubkey())
  return publishLitPools({
    host: () => home,
    lit: async () => [],
    publish: (zone, meaning, members, options) => publishOfferedPool(zone, meaning, members, { ...options, deps: to.publishDeps(pubkey) }),
    now: () => 1,
  })
}

beforeEach(() => {
  delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
  localStorage.clear()
  resetReaderPubkey()
  forgetOwnInterests()
  store = makeStore()
  home = 'me.example.com'
  setIoc()
})

describe('the follow bee', () => {
  it('registers once, hands in the one contribution, and does nothing when pulsed', async () => {
    const bee = registered.get('@revolucionstyle.com/JournalFollowDrone')
    expect(bee).toBeInstanceOf(JournalFollowDrone)
    // The one key this directory registers (the others are the shell services this spec's own imports bring).
    expect([...registered.keys()].filter(key => key.startsWith('@revolucionstyle.com/'))).toEqual(['@revolucionstyle.com/JournalFollowDrone'])
    expect(poolContributions().map(c => c.meaning)).toEqual([JOURNAL_INTEREST_POOL_MEANING])
    expect(poolContributions()[0]!.label).toMatchObject({
      key: 'journal.follow.count',
      one: '{count} recommendation or follow',
      other: '{count} recommendations and follows',
    })
    await (bee as InstanceType<typeof JournalFollowDrone>).pulse('journal')
    expect(store.pools.size).toBe(0)
  })
})

describe('recommend, publish, read, take back', () => {
  it('carries a recommendation from a gesture to another reader, and withdraws it', async () => {
    const entry = await fresh()
    const writer = await fresh()
    const said = await ask({ word: 'recommend', target: entry, writer })
    expect(said).toMatchObject({ ok: true, word: 'recommend', target: entry, on: true, changed: true })
    expect(said.line).toBe('Recommended. Others can see it the next time you publish, and you can take it back.')
    expect(said.host).toBeUndefined()
    const me = String(await readerPubkey())

    // Nothing has left: the preview only counts.
    const there = host()
    expect((await litPoolPreview({ lit: async () => [] })).pools).toEqual([
      expect.objectContaining({ meaning: JOURNAL_INTEREST_POOL_MEANING, count: 1 }),
    ])
    expect(there.atoms.size).toBe(0)

    // Publish leaves the record, its list, and one key in the participant's own index.
    const done = await publish(there)
    expect(done).toMatchObject({ ok: true, host: 'me.example.com', pools: [{ meaning: JOURNAL_INTEREST_POOL_MEANING, count: 1 }] })
    expect(Object.keys(there.roots.get(me) ?? {})).toEqual([offeredRootKey(JOURNAL_INTEREST_POOL_MEANING)])

    // Another reader, who follows this participant, gathers and verifies it.
    const gathered = await readJournalInterests(['me.example.com'], { offered: there.readIo })
    expect(gathered.map(r => [r.word, r.target, r.depositor])).toEqual([['recommend', entry, me]])
    const reader = await fresh()
    const follows = { ...gathered[0]!, sig: await fresh(), word: 'follow' as const, target: me, depositor: reader }
    const view = interestView(reader, [...gathered, follows])
    expect(interestSaid(view, 'recommend', entry)).toEqual({ you: false, by: [me], whisper: false })
    // To a reader who does not follow them, it is a whisper.
    expect(interestSaid(interestView(await fresh(), gathered), 'recommend', entry)).toEqual({ you: false, by: [], whisper: true })

    // Taken back: kept here as a later deposit, and the next Publish withdraws the pool.
    const back = await ask({ word: 'recommend', target: entry, on: false })
    expect(back).toMatchObject({ ok: true, on: false, changed: true, line: 'Taken back. It leaves your host the next time you publish.' })
    expect((await publish(there)).ok).toBe(true)
    expect(there.cleared).toEqual([offeredRootKey(JOURNAL_INTEREST_POOL_MEANING)])
    expect(await readJournalInterests(['me.example.com'], { offered: there.readIo })).toEqual([])
  })

  it('never sends the record that takes a word back, and keeps what still stands', async () => {
    const one = await fresh()
    const two = await fresh()
    await ask({ word: 'recommend', target: one })
    await ask({ word: 'follow', target: two, who: 'Ana' })
    await ask({ word: 'recommend', target: one, on: false })
    const there = host()
    expect((await publish(there)).pools).toEqual([{ meaning: JOURNAL_INTEREST_POOL_MEANING, count: 1 }])
    const gathered = await readJournalInterests(['me.example.com'], { offered: there.readIo })
    expect(gathered.map(r => [r.word, r.target, r.off])).toEqual([['follow', two, false]])
    // The host was sent the one record and its list: nothing that takes anything back.
    expect(there.atoms.size).toBe(2)
  })

  it('leaves the pool as the host holds it when this device\'s own could not be read', async () => {
    const entry = await fresh()
    await ask({ word: 'recommend', target: entry })
    const there = host()
    await publish(there)
    const before = new Map(there.roots)
    // The record's bytes are gone from this device; its marker is not.
    for (const sig of [...store.resources.keys()]) if (store.resources.get(sig)!.includes('"kind":30218')) store.resources.delete(sig)
    forgetOwnInterests()
    const done = await publish(there)
    expect(done.ok).toBe(false)
    expect(there.cleared).toEqual([])
    expect(there.roots).toEqual(before)
  })
})

describe('a device that publishes for an anchor', () => {
  it('says with its own key, publishes under the anchor, and is counted by a reader who follows the anchor', async () => {
    const anchor = getPublicKey(generateSecretKey())
    ;(window as any).__ioc['@hypercomb.social/AnchorBinding'] = { anchor: () => anchor, sources: () => [], ready: async () => undefined }

    const entry = await fresh()
    const said = await ask({ word: 'recommend', target: entry, writer: await fresh() })
    expect(said).toMatchObject({ ok: true, on: true, changed: true })
    const device = String(await readerPubkey())
    expect(device).not.toBe(anchor)

    // Publish stamps the ANCHOR's index; the record in it is signed by the device.
    const there = host()
    expect(await publish(there)).toMatchObject({ ok: true, pools: [{ meaning: JOURNAL_INTEREST_POOL_MEANING, count: 1 }] })
    expect([...there.roots.keys()]).toEqual([anchor])

    // Another reader: the host's key list for the anchor names the device, so the record is the anchor's.
    const listed = async (_host: string, key: string): Promise<ReadonlySet<string> | null> => key === anchor ? new Set([anchor, device]) : null
    const gathered = await readJournalInterests(['me.example.com'], { offered: there.readIo, listed })
    expect(gathered.map(r => [r.word, r.target, r.depositor, r.person])).toEqual([['recommend', entry, device, anchor]])
    // They follow the key the wall names for that writer, the anchor's, and are told by name.
    const reader = await fresh()
    const follows = { sig: await fresh(), word: 'follow' as const, off: false, target: anchor, depositor: reader, at: 1 }
    expect(interestSaid(interestView(reader, [...gathered, follows]), 'recommend', entry)).toEqual({ you: false, by: [anchor], whisper: false })
    // On a host whose key list does not name the device, the same record is nobody's.
    expect(await readJournalInterests(['me.example.com'], { offered: there.readIo, listed: async () => null })).toEqual([])

    // This device reads itself back as the anchor: its own copy and the host's are one mark.
    const mine = await readInterestView({ zones: ['me.example.com'] }, { offered: there.readIo, listed })
    expect(mine.view.own).toBe(anchor)
    expect(interestSaid(mine.view, 'recommend', entry)).toEqual({ you: true, by: [], whisper: false })

    // Their own entry, which the wall names by the anchor's key, and they themselves, are refused.
    const own = await ask({ word: 'recommend', target: await fresh(), writer: anchor })
    expect(own).toMatchObject({ ok: false, refusal: 'own', line: 'This entry is your own. A recommendation is for someone else\'s.' })
    const self = await ask({ word: 'follow', target: anchor })
    expect(self).toMatchObject({ ok: false, refusal: 'own', line: 'This is you. Following is for someone else.' })
  })

  it('takes back, from their other device, what one device of theirs said, and withdraws it with that device\'s Publish', async () => {
    const anchor = getPublicKey(generateSecretKey())
    const bind = (): void => { (window as any).__ioc['@hypercomb.social/AnchorBinding'] = { anchor: () => anchor, sources: () => [], ready: async () => undefined } }
    bind()

    // Device A recommends an entry and publishes under the anchor.
    const entry = await fresh()
    expect(await ask({ word: 'recommend', target: entry, writer: await fresh() })).toMatchObject({ ok: true, on: true, changed: true })
    const deviceA = String(await readerPubkey())
    const there = host()
    expect(await publish(there)).toMatchObject({ ok: true, pools: [{ meaning: JOURNAL_INTEREST_POOL_MEANING, count: 1 }] })
    const carried = there.roots.get(anchor)?.[offeredRootKey(JOURNAL_INTEREST_POOL_MEANING)]
    expect(carried).toBeTruthy()

    // Device B: its own key and its own store, bound to the same anchor. It has said nothing itself.
    localStorage.clear()
    resetReaderPubkey()
    forgetOwnInterests()
    store = makeStore()
    setIoc()
    bind()
    const deviceB = String(await readerPubkey())
    expect(deviceB).not.toBe(deviceA)
    const listed = async (_host: string, key: string): Promise<ReadonlySet<string> | null> => key === anchor ? new Set([anchor, deviceA, deviceB]) : null

    // B reads the host and finds the recommendation is theirs: the surface offers to take it back.
    const before = await readInterestView({ zones: ['me.example.com'] }, { offered: there.readIo, listed })
    expect(before.view.own).toBe(anchor)
    expect(interestSaid(before.view, 'recommend', entry).you).toBe(true)

    // B takes it back. Its own bucket was empty, yet the taking back is made: a deposit of the -off kind, signed by B.
    const back = await ask({ word: 'recommend', target: entry, on: false })
    expect(back).toMatchObject({ ok: true, on: false, changed: true, line: 'Taken back. It leaves your host the next time you publish.' })
    const mine = await readInterestView({ zones: ['me.example.com'] }, { offered: there.readIo, listed })
    expect(interestSaid(mine.view, 'recommend', entry).you).toBe(false)
    const said = await (await import('./journal-interest-keep.js')).readOwnInterests()
    expect(said.said.map(r => [r.word, r.off, r.target, r.depositor, r.person])).toEqual([['recommend', true, entry, deviceB, anchor]])

    // Pressed again, nothing more is made.
    expect(await ask({ word: 'recommend', target: entry, on: false })).toMatchObject({ ok: true, on: false, changed: false })
    expect((await (await import('./journal-interest-keep.js')).readOwnInterests()).said).toHaveLength(1)

    // And it is true that it leaves with B's Publish: the anchor's pool on the host is withdrawn.
    expect(await publish(there)).toMatchObject({ ok: true })
    expect(there.roots.get(anchor)?.[offeredRootKey(JOURNAL_INTEREST_POOL_MEANING)]).toBeUndefined()
    expect(await readJournalInterests(['me.example.com'], { offered: there.readIo, listed })).toEqual([])
  })

  it('takes the surface\'s view as the word on whether a taking back has anything to take', async () => {
    const anchor = getPublicKey(generateSecretKey())
    ;(window as any).__ioc['@hypercomb.social/AnchorBinding'] = { anchor: () => anchor, sources: () => [], ready: async () => undefined }
    // A device bound to an anchor holds a key of its own.
    expect(String(await readerPubkey())).not.toBe(anchor)
    const entry = await fresh()
    // The view says nothing stands for the person: nothing is made.
    expect(await ask({ word: 'recommend', target: entry, on: false, stands: false })).toMatchObject({ ok: true, on: false, changed: false })
    expect((await (await import('./journal-interest-keep.js')).readOwnInterests()).said).toEqual([])
    // The view says it stands: it is taken back, though this device's own newest word already takes it back.
    expect(await ask({ word: 'recommend', target: entry, on: false })).toMatchObject({ ok: true, changed: true })
    expect(await ask({ word: 'recommend', target: entry, on: false, stands: true })).toMatchObject({ ok: true, changed: true })
    expect((await (await import('./journal-interest-keep.js')).readOwnInterests()).said.map(r => r.off)).toEqual([true, true])
  })
})

describe('the hosts read by the hive\'s own defaults', () => {
  it('asks the participant\'s host, and not once it is switched off on the shelf', async () => {
    const entry = await fresh()
    await ask({ word: 'recommend', target: entry })
    const there = host()
    await publish(there)
    const asked: string[] = []
    const offered: OfferedReadIo = { ...there.readIo, keysOf: async zone => { asked.push(zone); return there.readIo.keysOf!(zone) } }

    const on = await readInterestView({}, { offered })
    expect(asked).toEqual(['me.example.com'])
    expect(interestSaid(on.view, 'recommend', entry).you).toBe(true)

    // The shelf's own record of what is switched off (pools/pool-sources.ts), read by its own reader.
    const sources = makeDir()
    store.pools.set('pools:sources', sources)
    ;(store as unknown as { getPoolDoc: (pool: unknown) => Promise<ArrayBuffer | null> }).getPoolDoc =
      async pool => pool === sources ? encoder.encode(JSON.stringify({ off: ['me.example.com'] })).buffer as ArrayBuffer : null
    asked.length = 0
    const off = await readInterestView({}, { offered })
    expect(asked).toEqual([])
    // What this device said is still its own to see.
    expect(interestSaid(off.view, 'recommend', entry).you).toBe(true)
    // Switched off is still followed: a writer there is never offered as a host to add.
    expect(await readsHost('me.example.com')).toBe(true)
    const there2 = await ask({ word: 'follow', target: await fresh(), who: 'Ben', host: 'me.example.com' })
    expect(there2.ok).toBe(true)
    expect(there2.host).toBeUndefined()
  })
})

describe('the seam', () => {
  it('answers a refusal in words, and changes nothing', async () => {
    await ask({ word: 'recommend', target: await fresh() })
    const me = String(await readerPubkey())
    const own = await ask({ word: 'follow', target: me })
    expect(own).toMatchObject({ ok: false, refusal: 'own', on: false, changed: false, line: 'This is you. Following is for someone else.' })
    const mine = await ask({ word: 'recommend', target: await fresh(), writer: me })
    expect(mine).toMatchObject({ ok: false, refusal: 'own', line: 'This entry is your own. A recommendation is for someone else\'s.' })
    const nothing = await ask({ word: 'recommend', target: 'nothing' })
    expect(nothing).toMatchObject({ ok: false, refusal: 'target', line: 'There is nothing here to mark yet.' })
    ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    const visitor = await ask({ word: 'follow', target: await fresh() })
    expect(visitor).toMatchObject({ ok: false, refusal: 'visitor', line: 'This visitor hive only reads, so nothing was kept.' })
  })

  it('says a follow with the writer\'s name, and says once what is asked twice', async () => {
    const writer = await fresh()
    const first = await ask({ word: 'follow', target: writer, who: 'Ana' })
    expect(first).toMatchObject({ ok: true, on: true, changed: true })
    expect(first.line).toMatch(/^You follow Ana\./)
    const again = await ask({ word: 'follow', target: writer, who: 'Ana' })
    expect(again).toMatchObject({ ok: true, on: true, changed: false })

    // One gesture heard twice (the same `at`) is answered once.
    const answers: InterestAnswered[] = []
    const off = EffectBus.on<InterestAnswered>(JOURNAL_INTEREST_SAID, answer => { if (answer?.at === 77) answers.push(answer) })
    const other = await fresh()
    EffectBus.emitTransient(JOURNAL_INTEREST_SAY, { at: 77, word: 'follow', target: other, on: true })
    EffectBus.emitTransient(JOURNAL_INTEREST_SAY, { at: 77, word: 'follow', target: other, on: true })
    await vi.waitFor(() => expect(answers.length).toBeGreaterThan(0))
    await new Promise(resolve => setTimeout(resolve, 50))
    off()
    expect(answers).toHaveLength(1)
  })

  it('does not answer for a word that is not the journal\'s', async () => {
    const answers: unknown[] = []
    const off = EffectBus.on(JOURNAL_INTEREST_SAID, answer => answers.push(answer))
    answers.length = 0
    EffectBus.emitTransient(JOURNAL_INTEREST_SAY, { at: 9_001, word: 'cigars', target: await fresh(), on: true })
    await new Promise(resolve => setTimeout(resolve, 80))
    off()
    expect(answers).toEqual([])
    expect(store.pools.size).toBe(0)
  })
})

describe('the host a followed writer is read from', () => {
  it('is named when the participant does not read it, and never added by the follow', async () => {
    const added: unknown[] = []
    const offAdd = EffectBus.on('hosts:add', payload => added.push(payload))
    added.length = 0

    const elsewhere = await ask({ word: 'follow', target: await fresh(), who: 'Ana', host: 'https://lounge.example/' })
    expect(elsewhere.ok).toBe(true)
    expect(elsewhere.host).toEqual({
      zone: 'lounge.example',
      ask: 'This writer\'s entries come from lounge.example, which you do not read yet.',
      act: 'Read lounge.example',
    })
    // A writer on a host the participant already reads: nothing to ask.
    const atHome = await ask({ word: 'follow', target: await fresh(), who: 'Ben', host: 'me.example.com' })
    expect(atHome.ok).toBe(true)
    expect(atHome.host).toBeUndefined()
    // Stopping asks nothing about a host.
    const stopped = await ask({ word: 'follow', target: elsewhere.target, on: false, host: 'lounge.example' })
    expect(stopped).toMatchObject({ ok: true, on: false })
    expect(stopped.host).toBeUndefined()
    expect(added).toEqual([])

    // The participant's own second gesture is what adds it, by the follow queen's effect.
    const read = new Promise<{ at: number; zone: string; line: string }>(resolve => {
      const off = EffectBus.on<{ at: number; zone: string; line: string }>(JOURNAL_INTEREST_HOST_READ, answer => { if (answer?.at === 501) { off(); resolve(answer) } })
    })
    EffectBus.emitTransient(JOURNAL_INTEREST_HOST, { at: 501, zone: 'lounge.example' })
    expect(await read).toMatchObject({ zone: 'lounge.example' })
    expect((await read).line).toMatch(/^You now read lounge\.example\./)
    offAdd()
    expect(added).toEqual([{ zone: 'lounge.example' }])
  })
})
