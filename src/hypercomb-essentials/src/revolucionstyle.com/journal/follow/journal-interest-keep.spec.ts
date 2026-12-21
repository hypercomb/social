// revolucionstyle.com/journal/follow/journal-interest-keep.spec.ts
//
// Saying an interest and reading back what this device said, against the REAL
// deposit module and a real signer: the records read here are the ones
// `mintDeposit` wrote, so this is also the proof that the journal's reader
// (journal-interest.ts) and the deposit module agree on what a deposit is.
//
// The store is the recursive in-memory directory tree the deposit module's
// own spec uses (pheromones/pheromone-deposits.spec.ts): the layout under
// test is nested buckets, which a flat fake cannot hold.

import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { EffectBus, SignatureService } from '@hypercomb/core'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'

vi.hoisted(() => {
  const g = globalThis as Record<string, unknown>
  g['get'] = (key: string) => (window as any).__ioc?.[key]
  g['register'] = () => { /* noop */ }
  ;(window as unknown as { ioc: unknown }).ioc = {
    register: () => { /* noop */ },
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

const sign = async (text: string): Promise<string> =>
  await SignatureService.sign(new TextEncoder().encode(text).buffer as ArrayBuffer)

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

const { NostrSigner } = await import('../../../sharing/nostr-signer.js')
const { resetReaderPubkey, readerPubkey } = await import('../../../sharing/head-claim-signer.js')
const { mintDeposit, depositKindsOf } = await import('../../../pheromones/pheromone-deposits.js')
const { JOURNAL_INTEREST_POOL_MEANING, interestKind, standingInterests } = await import('./journal-interest.js')
const {
  JOURNAL_INTEREST_CHANGED, followWriter, forgetOwnInterests, readOwnInterests, recommendEntry, sayInterest,
  standingOwnInterests, standingOwnMembers, takeBackRecommendation, unfollowWriter,
} = await import('./journal-interest-keep.js')

const setIoc = (withSigner: boolean): void => {
  ;(window as any).__ioc = {
    '@hypercomb.social/Store': store,
    ...(withSigner ? { '@diamondcoreprocessor.com/NostrSigner': new NostrSigner() } : {}),
  }
}

let counter = 0
const fresh = async (): Promise<string> => await sign(`thing-${++counter}`)

/** The markers in this device's own bucket under a target, in order. */
const markersOf = async (target: string): Promise<string[]> => {
  const own = await readerPubkey()
  const pool = store.pools.get(JOURNAL_INTEREST_POOL_MEANING)
  const bucket = pool?.dirs.get(target)?.dirs.get(String(own))
  return bucket ? [...bucket.files.keys()].sort() : []
}

beforeEach(() => {
  delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
  localStorage.clear()
  resetReaderPubkey()
  forgetOwnInterests()
  store = makeStore()
  setIoc(true)
})

describe('saying an interest', () => {
  it('recommends an entry as one signed deposit, read back as the deposit module wrote it', async () => {
    const entry = await fresh()
    const done = await recommendEntry(entry)
    expect(done).toEqual({ ok: true, word: 'recommend', target: entry, on: true, changed: true })

    const own = await readOwnInterests()
    const me = await readerPubkey()
    expect(own.read).toBe(true)
    expect(own.own).toBe(me)
    expect(own.said).toHaveLength(1)
    const record = own.said[0]!
    expect(record).toMatchObject({ word: 'recommend', off: false, target: entry, depositor: me, seq: 0 })
    // The record's name is the resource the deposit module kept, byte for byte.
    expect(store.resources.has(record.sig)).toBe(true)
    expect(await standingOwnMembers()).toEqual([record.sig])
    // And it is an ordinary deposit to everything else that reads deposits.
    expect(await depositKindsOf(entry)).toEqual([interestKind('recommend')])
  })

  it('is said once: saying what already stands makes no second deposit', async () => {
    const entry = await fresh()
    expect((await recommendEntry(entry)).ok).toBe(true)
    expect(await recommendEntry(entry)).toEqual({ ok: true, word: 'recommend', target: entry, on: true, changed: false })
    expect(await markersOf(entry)).toEqual(['00000000'])
  })

  it('takes a recommendation back with a later deposit, and never rewrites the first', async () => {
    const entry = await fresh()
    await recommendEntry(entry)
    expect(await takeBackRecommendation(entry)).toEqual({ ok: true, word: 'recommend', target: entry, on: false, changed: true })
    expect(await markersOf(entry)).toEqual(['00000000', '00000001'])
    const own = await readOwnInterests()
    expect(own.said.map(r => r.off)).toEqual([false, true])
    expect(standingInterests(own.said)).toEqual([])
    expect(await standingOwnMembers()).toEqual([])
    // Taking back again changes nothing.
    expect((await takeBackRecommendation(entry))).toMatchObject({ ok: true, changed: false })
    expect(await markersOf(entry)).toEqual(['00000000', '00000001'])
    // Said again, it stands again.
    expect((await recommendEntry(entry))).toMatchObject({ ok: true, on: true, changed: true })
    expect((await standingOwnInterests()).map(r => [r.word, r.target])).toEqual([['recommend', entry]])
  })

  it('taking back what was never said deposits nothing', async () => {
    const entry = await fresh()
    expect(await takeBackRecommendation(entry)).toEqual({ ok: true, word: 'recommend', target: entry, on: false, changed: false })
    expect(store.pools.size).toBe(0)
    // Nor with a key already held.
    await recommendEntry(await fresh())
    expect((await takeBackRecommendation(entry))).toMatchObject({ ok: true, changed: false })
    expect(await markersOf(entry)).toEqual([])
  })

  it('follows a writer by their key, and stops', async () => {
    const writer = await fresh()
    expect(await followWriter(writer)).toEqual({ ok: true, word: 'follow', target: writer, on: true, changed: true })
    const entry = await fresh()
    await recommendEntry(entry)
    expect((await standingOwnInterests()).map(r => r.word).sort()).toEqual(['follow', 'recommend'])
    expect(await unfollowWriter(writer)).toEqual({ ok: true, word: 'follow', target: writer, on: false, changed: true })
    expect((await standingOwnInterests()).map(r => [r.word, r.target])).toEqual([['recommend', entry]])
  })

  it('keeps the two words apart on one target', async () => {
    const both = await fresh()
    await sayInterest('recommend', both, true)
    await sayInterest('follow', both, true)
    await sayInterest('recommend', both, false)
    expect((await standingOwnInterests()).map(r => r.word)).toEqual(['follow'])
  })

  it('tells the hive when what was said changes, and only then', async () => {
    const heard: unknown[] = []
    const off = EffectBus.on(JOURNAL_INTEREST_CHANGED, payload => heard.push(payload))
    heard.length = 0
    const entry = await fresh()
    await recommendEntry(entry)
    await recommendEntry(entry)
    await takeBackRecommendation(entry)
    off()
    expect(heard).toHaveLength(2)
    expect(heard[0]).toMatchObject({ word: 'recommend', target: entry, on: true })
    expect(heard[1]).toMatchObject({ word: 'recommend', target: entry, on: false })
  })
})

describe('what is refused', () => {
  it('refuses the participant\'s own key and their own entry, and deposits nothing', async () => {
    await recommendEntry(await fresh())
    const me = String(await readerPubkey())
    expect(await followWriter(me)).toEqual({ ok: false, word: 'follow', refusal: 'own' })
    const mine = await fresh()
    expect(await recommendEntry(mine, me)).toEqual({ ok: false, word: 'recommend', refusal: 'own' })
    expect(await markersOf(me)).toEqual([])
    expect(await markersOf(mine)).toEqual([])
    // Somebody else's entry is not refused.
    expect((await recommendEntry(mine, await fresh())).ok).toBe(true)
  })

  it('refuses a target that is no signature', async () => {
    expect(await sayInterest('recommend', 'not-a-signature', true)).toEqual({ ok: false, word: 'recommend', refusal: 'target' })
    expect(store.pools.size).toBe(0)
  })

  it('refuses on a visitor hive, which only reads', async () => {
    const entry = await fresh()
    ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    expect(await recommendEntry(entry)).toEqual({ ok: false, word: 'recommend', refusal: 'visitor' })
    delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
    expect(await followWriter(entry, { visitor: () => true })).toEqual({ ok: false, word: 'follow', refusal: 'visitor' })
    expect(store.pools.size).toBe(0)
  })

  it('refuses in words when nothing can sign, and when it could not be kept', async () => {
    setIoc(false)
    const entry = await fresh()
    expect(await recommendEntry(entry)).toEqual({ ok: false, word: 'recommend', refusal: 'signer' })
    setIoc(true)
    expect(await recommendEntry(entry, undefined, { mint: async () => ({ ok: false, reason: 'no store' }) }))
      .toEqual({ ok: false, word: 'recommend', refusal: 'store' })
    expect(await recommendEntry(entry, undefined, { mint: async () => ({ ok: false, reason: 'signing refused' }) }))
      .toEqual({ ok: false, word: 'recommend', refusal: 'signer' })
    expect(await recommendEntry(entry, undefined, { mint: async () => { throw new Error('torn') } }))
      .toEqual({ ok: false, word: 'recommend', refusal: 'store' })
  })
})

describe('a device that publishes for an anchor', () => {
  /** Bind this device to an anchor, as `keys accept` leaves it (sharing/anchor-binding.ts). */
  const bind = (anchor: string): void => {
    ;(window as any).__ioc['@hypercomb.social/AnchorBinding'] = { anchor: () => anchor, sources: () => [], ready: async () => undefined }
  }

  it('reads what it said as the anchor\'s, signed by its own key', async () => {
    const anchor = getPublicKey(generateSecretKey())
    const entry = await fresh()
    expect((await recommendEntry(entry, await fresh())).ok).toBe(true)
    const me = String(await readerPubkey())
    // Not bound: the device is its own publisher, and a record names nobody else.
    expect(await readOwnInterests()).toMatchObject({ own: me, publisher: me, read: true })
    expect((await readOwnInterests()).said.map(r => r.person)).toEqual([undefined])

    bind(anchor)
    const own = await readOwnInterests()
    expect(own).toMatchObject({ own: me, publisher: anchor, read: true })
    expect(own.said.map(r => [r.target, r.depositor, r.person, r.seq])).toEqual([[entry, me, anchor, 0]])
    // What Publish names is unchanged: the records this device signed.
    expect(await standingOwnMembers()).toEqual([own.said[0]!.sig])
    expect((await standingOwnInterests()).map(r => r.person)).toEqual([anchor])
  })

  it('refuses the participant\'s own under either key: the device\'s, and the anchor\'s the wall names', async () => {
    const anchor = getPublicKey(generateSecretKey())
    await recommendEntry(await fresh())
    const me = String(await readerPubkey())
    bind(anchor)
    const mine = await fresh()
    // The wall names an offered row's writer by the key whose index offered it: the anchor.
    expect(await recommendEntry(mine, anchor)).toEqual({ ok: false, word: 'recommend', refusal: 'own' })
    expect(await followWriter(anchor)).toEqual({ ok: false, word: 'follow', refusal: 'own' })
    expect(await recommendEntry(mine, me)).toEqual({ ok: false, word: 'recommend', refusal: 'own' })
    expect(await followWriter(me)).toEqual({ ok: false, word: 'follow', refusal: 'own' })
    expect(await markersOf(mine)).toEqual([])
    expect(await markersOf(anchor)).toEqual([])
    // Somebody else's is not refused, and stopping is never refused.
    expect((await recommendEntry(mine, await fresh())).ok).toBe(true)
    expect((await unfollowWriter(anchor))).toMatchObject({ ok: true, changed: false })
  })

  it('takes a spec\'s own key as its own publisher, and a publisher handed in as given', async () => {
    const key = await fresh()
    const anchor = await fresh()
    expect(await readOwnInterests({ store, ownKey: async () => key })).toMatchObject({ own: key, publisher: key })
    expect(await readOwnInterests({ store, ownKey: async () => key, publisherKey: async () => anchor })).toMatchObject({ own: key, publisher: anchor })
    // A publisher that cannot be read leaves the device as its own.
    expect(await readOwnInterests({ store, ownKey: async () => key, publisherKey: async () => { throw new Error('torn') } })).toMatchObject({ publisher: key })
  })
})

describe('a signer extension that keeps the key to itself', () => {
  /** A NIP-07 extension: it tells its key only when asked, and signs. */
  const extension = () => {
    const secret = generateSecretKey()
    const key = getPublicKey(secret)
    const state = { asked: 0, answers: true }
    ;(window as any).nostr = {
      getPublicKey: async () => { state.asked++; if (!state.answers) throw new Error('refused'); return key },
      signEvent: async (event: Parameters<typeof finalizeEvent>[0]) => finalizeEvent(event, secret),
    }
    return { key, state }
  }
  /** A reload: the page forgets the key, the extension keeps it, the store is as it was. */
  const reload = (): void => { resetReaderPubkey(); forgetOwnInterests(); setIoc(true) }
  /** The markers in one key's bucket under a target. */
  const bucketOf = (target: string, key: string): string[] =>
    [...(store.pools.get(JOURNAL_INTEREST_POOL_MEANING)?.dirs.get(target)?.dirs.get(key)?.files.keys() ?? [])].sort()

  afterEach(() => { delete (window as any).nostr })

  it('does not take a key that was not asked for yet as no key', async () => {
    const ext = extension()
    const entry = await fresh()
    expect((await recommendEntry(entry)).ok).toBe(true)
    expect(await standingOwnMembers()).toHaveLength(1)

    reload()
    const asked = ext.state.asked
    // What this device said is not known, and nothing is offered or withdrawn on the word of it.
    expect(await readOwnInterests()).toEqual({ own: '', publisher: '', said: [], read: false })
    await expect(standingOwnMembers()).rejects.toThrow()
    await expect(standingOwnInterests()).rejects.toThrow()
    // Reading never asks the extension, and makes no key of its own.
    expect(ext.state.asked).toBe(asked)
    expect(localStorage.length).toBe(0)

    // Once anything has asked it this session, the read answers.
    await readerPubkey()
    const own = await readOwnInterests()
    expect(own).toMatchObject({ own: ext.key, publisher: ext.key, read: true })
    expect(own.said.map(r => r.target)).toEqual([entry])
  })

  it('still knows that a device keeping no journal interest has said none', async () => {
    const ext = extension()
    expect(await readOwnInterests()).toEqual({ own: '', publisher: '', said: [], read: true })
    expect(store.pools.size).toBe(0)
    // A deposit of another kind is kept here: still nothing of the journal's, under any key.
    await mintDeposit(await fresh(), 'cigars')
    reload()
    const asked = ext.state.asked
    expect(await readOwnInterests()).toEqual({ own: '', publisher: '', said: [], read: true })
    expect(await standingOwnMembers()).toEqual([])
    expect(ext.state.asked).toBe(asked)
  })

  it('a taking back asks for the key, reads the bucket, and only then answers', async () => {
    const ext = extension()
    const entry = await fresh()
    await recommendEntry(entry)

    reload()
    expect(await takeBackRecommendation(entry)).toEqual({ ok: true, word: 'recommend', target: entry, on: false, changed: true })
    expect(bucketOf(entry, ext.key)).toEqual(['00000000', '00000001'])
    expect(await standingOwnMembers()).toEqual([])

    // What was never said is still not taken back, now that the bucket can be read.
    reload()
    const never = await fresh()
    expect(await takeBackRecommendation(never)).toEqual({ ok: true, word: 'recommend', target: never, on: false, changed: false })
    expect(bucketOf(never, ext.key)).toEqual([])

    // And saying is said once across a reload.
    await recommendEntry(entry)
    reload()
    expect(await recommendEntry(entry)).toMatchObject({ ok: true, on: true, changed: false })
    expect(bucketOf(entry, ext.key)).toEqual(['00000000', '00000001', '00000002'])
  })

  it('claims nothing when the extension gives no key', async () => {
    const ext = extension()
    const entry = await fresh()
    await recommendEntry(entry)
    reload()
    ext.state.answers = false
    expect(await takeBackRecommendation(entry)).toEqual({ ok: false, word: 'recommend', refusal: 'signer' })
    expect(await recommendEntry(await fresh())).toEqual({ ok: false, word: 'recommend', refusal: 'signer' })
    expect(bucketOf(entry, ext.key)).toEqual(['00000000'])
    // No key was made in its place.
    expect(localStorage.length).toBe(0)
  })

  it('tells the two cases apart by what is handed in, too', async () => {
    const key = await fresh()
    const entry = await fresh()
    const minted: string[] = []
    const deps = {
      store,
      ownKey: async () => null,
      askable: () => true,
      askKey: async () => key,
      mint: async (target: string, kind: string) => { minted.push(`${target} ${kind}`); return { ok: true } },
    }
    // Nothing of the journal's is kept: a taking back asks for the key, finds nothing standing, and deposits nothing.
    expect(await sayInterest('recommend', entry, false, { deps })).toEqual({ ok: true, word: 'recommend', target: entry, on: false, changed: false })
    expect(minted).toEqual([])
    // The participant's own key, learned by asking, is still refused.
    expect(await sayInterest('follow', key, true, { deps })).toEqual({ ok: false, word: 'follow', refusal: 'own' })
    // With no signer to ask, no key is no key: today's answer stands.
    expect(await sayInterest('recommend', entry, false, { deps: { ...deps, askable: () => false } }))
      .toEqual({ ok: true, word: 'recommend', target: entry, on: false, changed: false })
    expect(await readOwnInterests({ ...deps, askable: () => false })).toEqual({ own: '', publisher: '', said: [], read: true })
  })
})

describe('reading what this device said', () => {
  it('makes no key and no pool by being asked', async () => {
    const own = await readOwnInterests()
    expect(own).toEqual({ own: '', publisher: '', said: [], read: true })
    expect(store.pools.size).toBe(0)
    expect(localStorage.length).toBe(0)
    expect(await standingOwnMembers()).toEqual([])
    expect(store.pools.size).toBe(0)
    expect(localStorage.length).toBe(0)
  })

  it('skips a deposit of another kind in the same bucket', async () => {
    const entry = await fresh()
    await mintDeposit(entry, 'cigars')
    await recommendEntry(entry)
    const own = await readOwnInterests()
    expect(own.read).toBe(true)
    expect(own.said.map(r => [r.word, r.seq])).toEqual([['recommend', 1]])
  })

  it('hears a deposit minted by anything else on this device', async () => {
    const entry = await fresh()
    await recommendEntry(await fresh())
    expect((await readOwnInterests()).said).toHaveLength(1)
    // The `/deposit` word, or any other caller of the deposit module.
    await mintDeposit(entry, interestKind('recommend'))
    expect((await readOwnInterests()).said).toHaveLength(2)
    expect((await recommendEntry(entry))).toMatchObject({ ok: true, changed: false })
  })

  it('reads only this device\'s own buckets', async () => {
    const entry = await fresh()
    await recommendEntry(entry)
    const first = String(await readerPubkey())
    // Another participant's device: a new key, the same store.
    localStorage.clear()
    resetReaderPubkey()
    forgetOwnInterests()
    setIoc(true)
    await followWriter(first)
    const second = String(await readerPubkey())
    expect(second).not.toBe(first)
    const own = await readOwnInterests()
    expect(own.own).toBe(second)
    expect(own.said.map(r => [r.word, r.target, r.depositor])).toEqual([['follow', first, second]])
  })

  it('says a bucket could not be read, and offers nothing on the word of it', async () => {
    const entry = await fresh()
    const kept = await fresh()
    await recommendEntry(entry)
    await recommendEntry(kept)
    const own = await readOwnInterests()
    const lost = own.said.find(r => r.target === entry)!
    // The marker stays; the bytes it names are not here.
    store.resources.delete(lost.sig)
    forgetOwnInterests()
    const again = await readOwnInterests()
    expect(again.read).toBe(false)
    expect(again.said.map(r => r.target)).toEqual([kept])
    await expect(standingOwnMembers()).rejects.toThrow()
    await expect(standingOwnInterests()).rejects.toThrow()
    // And a failed read is asked again, never remembered as the answer.
    store.resources.set(lost.sig, 'not the record')
    expect((await readOwnInterests()).read).toBe(false)
  })

  it('says so when there is no store, and when a record under a journal kind does not verify', async () => {
    ;(window as any).__ioc = { '@diamondcoreprocessor.com/NostrSigner': new NostrSigner() }
    await new NostrSigner().getPublicKeyHex()
    resetReaderPubkey()
    expect((await readOwnInterests()).read).toBe(false)

    setIoc(true)
    forgetOwnInterests()
    const entry = await fresh()
    await recommendEntry(entry)
    const record = (await readOwnInterests()).said[0]!
    // The same event with its time moved: a journal kind, and no longer what was signed.
    const forged = JSON.parse(store.resources.get(record.sig)!) as Record<string, unknown>
    forged['created_at'] = Number(forged['created_at']) + 1
    const forgedSig = await store.putResource(new Blob([JSON.stringify(forged)]))
    const me = String(await readerPubkey())
    store.pools.get(JOURNAL_INTEREST_POOL_MEANING)!.dirs.get(entry)!.dirs.get(me)!.files.set('00000001', forgedSig)
    forgetOwnInterests()
    const own = await readOwnInterests()
    expect(own.read).toBe(false)
    expect(own.said.map(r => r.sig)).toEqual([record.sig])
  })
})
