// revolucionstyle.com/journal/follow/journal-interest-read.spec.ts
//
// What a reader finds on the hosts they read: interests gathered from the
// offered pool and verified one by one, kept only when the one who signed
// them offered them (their own key, or the anchor that key publishes for),
// whichever key the host's order names first; the hosts switched off left
// unasked; the carriers the lens names; and the host a writer is read from,
// which following never adds by itself. No network: the hosts are stand-ins
// handed in as the offered read's own io, the key lists and the lens's own
// deps.

import { describe, it, expect } from 'vitest'
import { EffectBus, SignatureService } from '@hypercomb/core'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { PHEROMONE_DEPOSIT_KIND, depositPreimage } from '../../../pheromones/pheromone-deposits.js'
import { offeredListBytes, offeredRootKey, readOfferedPools, type OfferedReadIo } from '../../../pools/offered-pool.js'
import type { LensDeps } from '../../../sharing/community-lens.js'
import { JOURNAL_ENTRY_MEANING } from '../entry/journal-row.js'
import { JOURNAL_INTEREST_POOL_MEANING, interestKind, interestSaid, readInterestRecord, type SaidInterest } from './journal-interest.js'
import {
  readHost, readInterestCarriers, readInterestView, readJournalInterests, readsHost, writerZone, writersToFollow,
} from './journal-interest-read.js'

const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
const sigOf = (text: string): Promise<string> => sha(new TextEncoder().encode(text))

type Person = { secret: Uint8Array; key: string }
const person = (): Person => { const secret = generateSecretKey(); return { secret, key: getPublicKey(secret) } }

const deposit = (who: Person, target: string, kind: string, at: number, change: (event: Record<string, unknown>) => void = () => undefined): Uint8Array => {
  const event = JSON.parse(JSON.stringify(finalizeEvent({
    kind: PHEROMONE_DEPOSIT_KIND,
    created_at: at,
    tags: [['d', target], ['k', kind]],
    content: depositPreimage(target, kind, who.key, at),
  }, who.secret))) as Record<string, unknown>
  change(event)
  return new TextEncoder().encode(JSON.stringify(event))
}

/** Hosts as a reader sees them: per host its ledger keys, per key its signed roots, the atoms it serves. */
const hosts = () => {
  const keys = new Map<string, string[]>()
  const roots = new Map<string, Record<string, string>>()
  const atoms = new Map<string, Uint8Array>()
  const io: OfferedReadIo = {
    keysOf: async host => keys.get(host) ?? [],
    offerersOf: async () => [],
    indexOf: async (host, pubkey) => roots.get(`${host}|${pubkey}`) ?? null,
    atom: async (host, sig) => atoms.get(`${host}|${sig}`) ?? null,
    own: async () => null,
  }
  const serve = async (host: string, bytes: Uint8Array): Promise<string> => {
    const sig = await sha(bytes)
    atoms.set(`${host}|${sig}`, bytes)
    return sig
  }
  /** A key's offer of the deposits pool on a host: the records, their list, and the key's root naming the list. */
  const offer = async (host: string, pubkey: string, records: readonly Uint8Array[]): Promise<string[]> => {
    const members: string[] = []
    for (const bytes of records) members.push(await serve(host, bytes))
    keys.set(host, [...new Set([...(keys.get(host) ?? []), pubkey])])
    const list = offeredListBytes(JOURNAL_INTEREST_POOL_MEANING, members)
    roots.set(`${host}|${pubkey}`, { [offeredRootKey(JOURNAL_INTEREST_POOL_MEANING)]: await serve(host, list) })
    return members
  }
  /** A host's key list for an anchor: the keys that may publish for it there. */
  const lists = new Map<string, Set<string>>()
  const list = (host: string, anchor: string, named: readonly string[]): void => { lists.set(`${host}|${anchor}`, new Set(named)) }
  const listed = async (host: string, anchor: string): Promise<ReadonlySet<string> | null> => lists.get(`${host}|${anchor}`) ?? null
  return { io, offer, roots, list, listed }
}

const own = (key: string, said: readonly SaidInterest[] = [], read = true, publisher = key) => async () => ({ own: key, publisher, said, read })
const record = async (bytes: Uint8Array): Promise<SaidInterest> => {
  const read = await readInterestRecord(bytes)
  if (!read) throw new Error('the spec could not sign a record')
  return read
}

describe('gathering interests from the hosts a reader reads', () => {
  it('reads what each key offers of its own, verified', async () => {
    const world = hosts()
    const ana = person()
    const ben = person()
    const entry = await sigOf('an entry')
    const [first] = await world.offer('a.example', ana.key, [deposit(ana, entry, interestKind('recommend'), 100)])
    await world.offer('b.example', ben.key, [deposit(ben, ana.key, interestKind('follow'), 110)])

    const said = await readJournalInterests(['a.example', 'b.example'], { offered: world.io })
    expect(said.map(r => [r.word, r.depositor, r.target]).sort()).toEqual([
      ['follow', ben.key, ana.key],
      ['recommend', ana.key, entry],
    ].sort())
    expect(said.find(r => r.word === 'recommend')?.sig).toBe(first)
  })

  it('drops a record offered under a key that did not sign it', async () => {
    const world = hosts()
    const ana = person()
    const relay = person()
    const entry = await sigOf('an entry')
    // Ana's real, valid recommendation, passed along in somebody else's index.
    await world.offer('a.example', relay.key, [deposit(ana, entry, interestKind('recommend'), 100)])
    expect(await readJournalInterests(['a.example'], { offered: world.io })).toEqual([])
  })

  it('counts what a device signed and its anchor offered, as the anchor\'s', async () => {
    const world = hosts()
    const anchor = person()
    const device = person()
    const me = person()
    const entry = await sigOf('an entry')
    // The device signs with its own key; Publish stamps the anchor's index.
    await world.offer('a.example', anchor.key, [deposit(device, entry, interestKind('recommend'), 100)])
    world.list('a.example', anchor.key, [anchor.key, device.key])

    const said = await readJournalInterests(['a.example'], { offered: world.io, listed: world.listed })
    expect(said.map(r => [r.depositor, r.person, r.target])).toEqual([[device.key, anchor.key, entry]])

    // The wall names the writer by the anchor's key, so that is the key a reader follows, and it meets the record.
    const mine = [await record(deposit(me, anchor.key, interestKind('follow'), 50))]
    const reading = await readInterestView({ zones: ['a.example'] }, { offered: world.io, listed: world.listed, own: own(me.key, mine) })
    expect(interestSaid(reading.view, 'recommend', entry)).toEqual({ you: false, by: [anchor.key], whisper: false })
    // Following the device's own key, which no surface shows, names nobody.
    const other = [await record(deposit(me, device.key, interestKind('follow'), 50))]
    const blind = await readInterestView({ zones: ['a.example'] }, { offered: world.io, listed: world.listed, own: own(me.key, other) })
    expect(interestSaid(blind.view, 'recommend', entry)).toEqual({ you: false, by: [], whisper: true })
  })

  it('drops it when the anchor\'s list does not name the signer, or the host holds no list', async () => {
    const world = hosts()
    const anchor = person()
    const device = person()
    const entry = await sigOf('an entry')
    await world.offer('a.example', anchor.key, [deposit(device, entry, interestKind('recommend'), 100)])
    expect(await readJournalInterests(['a.example'], { offered: world.io, listed: world.listed })).toEqual([])
    world.list('a.example', anchor.key, [anchor.key, person().key])
    expect(await readJournalInterests(['a.example'], { offered: world.io, listed: world.listed })).toEqual([])
    // A list on another host says nothing about this one.
    world.list('b.example', anchor.key, [anchor.key, device.key])
    expect(await readJournalInterests(['a.example'], { offered: world.io, listed: world.listed })).toEqual([])
    // And a key list that cannot be asked names nobody: the read still answers.
    expect(await readJournalInterests(['a.example'], { offered: world.io, listed: async () => { throw new Error('down') } })).toEqual([])
  })

  it('keeps a record its signer offers, though a key the host names first lists it too', async () => {
    const world = hosts()
    const first = person()
    const ana = person()
    const entry = await sigOf('an entry')
    const hers = deposit(ana, entry, interestKind('recommend'), 100)
    // An earlier key on the host puts Ana's record in its own list; Ana offers it herself.
    await world.offer('a.example', first.key, [hers])
    const [sig] = await world.offer('a.example', ana.key, [hers])

    // The offered read names one key for a member on a host, the first in key order: not Ana.
    const members = await readOfferedPools(['a.example'], JOURNAL_INTEREST_POOL_MEANING, { io: world.io })
    expect(members.map(m => m.offers)).toEqual([[{ host: 'a.example', pubkey: first.key }]])

    const said = await readJournalInterests(['a.example'], { offered: world.io })
    expect(said.map(r => [r.sig, r.depositor, r.person])).toEqual([[sig, ana.key, undefined]])
    // With Ana no longer offering it, the earlier key's listing alone is still nobody's interest.
    world.roots.delete(`a.example|${ana.key}`)
    expect(await readJournalInterests(['a.example'], { offered: world.io })).toEqual([])
  })

  it('keeps it hers though the key named first also writes her key into its own key list', async () => {
    const world = hosts()
    const first = person()
    const ana = person()
    const entry = await sigOf('an entry')
    const hers = deposit(ana, entry, interestKind('recommend'), 100)
    await world.offer('a.example', first.key, [hers])
    await world.offer('a.example', ana.key, [hers])
    // A key list is its anchor's word alone: it can name any key. Ana's own offer is asked for first.
    world.list('a.example', first.key, [first.key, ana.key])
    const said = await readJournalInterests(['a.example'], { offered: world.io, listed: world.listed })
    expect(said.map(r => [r.depositor, r.person])).toEqual([[ana.key, undefined]])
    // Her own offer on another host settles it too, whatever this host's order says.
    world.roots.delete(`a.example|${ana.key}`)
    await world.offer('b.example', first.key, [hers])
    await world.offer('b.example', ana.key, [hers])
    const both = await readJournalInterests(['a.example', 'b.example'], { offered: world.io, listed: world.listed })
    expect(both.map(r => [r.depositor, r.person])).toEqual([[ana.key, undefined]])
  })

  it('keeps a device\'s record its anchor offers, though a key the host names first lists it too', async () => {
    const world = hosts()
    const first = person()
    const anchor = person()
    const device = person()
    const entry = await sigOf('an entry')
    const theirs = deposit(device, entry, interestKind('recommend'), 100)
    await world.offer('a.example', first.key, [theirs])
    await world.offer('a.example', anchor.key, [theirs])
    world.list('a.example', anchor.key, [anchor.key, device.key])

    const said = await readJournalInterests(['a.example'], { offered: world.io, listed: world.listed })
    expect(said.map(r => [r.depositor, r.person])).toEqual([[device.key, anchor.key]])
    // An anchor that names the device and does not offer the record vouches for nothing.
    const elsewhere = person()
    world.list('a.example', elsewhere.key, [elsewhere.key, device.key])
    await world.offer('a.example', elsewhere.key, [])
    world.roots.delete(`a.example|${anchor.key}`)
    expect(await readJournalInterests(['a.example'], { offered: world.io, listed: world.listed })).toEqual([])
  })

  it('drops what does not verify, and skips deposits that are not the journal\'s', async () => {
    const world = hosts()
    const ana = person()
    const entry = await sigOf('an entry')
    const other = await sigOf('another entry')
    const kind = interestKind('recommend')
    await world.offer('a.example', ana.key, [
      deposit(ana, entry, kind, 100, e => { e['tags'] = [['d', other], ['k', kind]]; e['content'] = depositPreimage(other, kind, ana.key, 100) }),
      deposit(ana, entry, 'somewhere.com:noteworthy', 101),
      new TextEncoder().encode('not a record at all'),
      deposit(ana, other, kind, 102),
    ])
    const said = await readJournalInterests(['a.example'], { offered: world.io })
    expect(said.map(r => r.target)).toEqual([other])
  })

  it('asks no host when there is none to ask, and never throws for one that fails', async () => {
    expect(await readJournalInterests([], { offered: { keysOf: async () => { throw new Error('asked') } } })).toEqual([])
    const broken: OfferedReadIo = {
      keysOf: async () => { throw new Error('down') },
      offerersOf: async () => { throw new Error('down') },
      indexOf: async () => { throw new Error('down') },
      atom: async () => { throw new Error('down') },
      own: async () => null,
    }
    expect(await readJournalInterests(['a.example'], { offered: broken })).toEqual([])
  })
})

describe('the reader\'s view over this device and the hosts', () => {
  it('names the followed, whispers the stranger, and knows the reader\'s own', async () => {
    const world = hosts()
    const me = person()
    const ana = person()
    const stranger = person()
    const entry = await sigOf('an entry')
    await world.offer('a.example', ana.key, [deposit(ana, entry, interestKind('recommend'), 100)])
    await world.offer('a.example', stranger.key, [deposit(stranger, entry, interestKind('recommend'), 101)])
    const mine = [await record(deposit(me, ana.key, interestKind('follow'), 50))]

    const reading = await readInterestView({ zones: ['a.example'] }, { offered: world.io, own: own(me.key, mine) })
    expect(reading.ownRead).toBe(true)
    expect([...reading.view.following]).toEqual([ana.key])
    expect(interestSaid(reading.view, 'recommend', entry)).toEqual({ you: false, by: [ana.key], whisper: true })
    expect(interestSaid(reading.view, 'follow', ana.key)).toEqual({ you: true, by: [], whisper: false })
  })

  it('takes the hosts the participant reads when none are given', async () => {
    const world = hosts()
    const ana = person()
    const entry = await sigOf('an entry')
    await world.offer('home.example', ana.key, [deposit(ana, entry, interestKind('recommend'), 100)])
    const reading = await readInterestView({}, { offered: world.io, own: own(''), followed: async () => ['home.example'], off: async () => [] })
    expect(interestSaid(reading.view, 'recommend', entry).whisper).toBe(true)
  })

  it('does not ask a host the participant switched off, and still counts it as followed', async () => {
    const world = hosts()
    const ana = person()
    const ben = person()
    const shown = await sigOf('an entry on a host that is on')
    const hidden = await sigOf('an entry on a host that is off')
    await world.offer('on.example', ana.key, [deposit(ana, shown, interestKind('recommend'), 100)])
    await world.offer('off.example', ben.key, [deposit(ben, hidden, interestKind('recommend'), 101)])
    const asked: string[] = []
    const offered: OfferedReadIo = { ...world.io, keysOf: async host => { asked.push(host); return world.io.keysOf!(host) } }
    const io = { offered, own: own(''), followed: async () => ['on.example', 'off.example'], off: async () => ['off.example'] }

    const reading = await readInterestView({}, io)
    expect(asked).toEqual(['on.example'])
    expect(interestSaid(reading.view, 'recommend', shown).whisper).toBe(true)
    expect(interestSaid(reading.view, 'recommend', hidden)).toEqual({ you: false, by: [], whisper: false })
    // Switched off is still followed: it is theirs to switch back on, never one to add again.
    expect(await readsHost('off.example', io)).toBe(true)
    // A list of what is off that cannot be read switches nothing off.
    asked.length = 0
    await readInterestView({}, { ...io, off: async () => { throw new Error('torn') } })
    expect(asked.sort()).toEqual(['off.example', 'on.example'])
  })

  it('reads the participant as the key they publish under, so their other device is them', async () => {
    const world = hosts()
    const anchor = person()
    const here = person()
    const there = person()
    const ana = person()
    const entry = await sigOf('an entry')
    // Another device of theirs followed Ana and recommended an entry; both left under the anchor's index.
    await world.offer('home.example', anchor.key, [
      deposit(there, ana.key, interestKind('follow'), 90),
      deposit(there, entry, interestKind('recommend'), 95),
    ])
    world.list('home.example', anchor.key, [anchor.key, here.key, there.key])
    await world.offer('a.example', ana.key, [deposit(ana, await sigOf('another entry'), interestKind('recommend'), 100)])

    const reading = await readInterestView({ zones: ['home.example', 'a.example'] }, {
      offered: world.io, listed: world.listed, own: own(here.key, [], true, anchor.key),
    })
    expect(reading.view.own).toBe(anchor.key)
    expect([...reading.view.following]).toEqual([ana.key])
    expect(interestSaid(reading.view, 'recommend', entry)).toEqual({ you: true, by: [], whisper: false })
    expect(interestSaid(reading.view, 'recommend', await sigOf('another entry'))).toEqual({ you: false, by: [ana.key], whisper: false })
  })

  it('a recommendation taken back on this device no longer stands, though a host still carries it', async () => {
    const world = hosts()
    const me = person()
    const entry = await sigOf('an entry')
    const on = deposit(me, entry, interestKind('recommend'), 100)
    await world.offer('home.example', me.key, [on])
    const mine: SaidInterest[] = [
      { ...(await record(on)), seq: 0 },
      { ...(await record(deposit(me, entry, interestKind('recommend', false), 100))), seq: 1 },
    ]
    const reading = await readInterestView({ zones: ['home.example'] }, { offered: world.io, own: own(me.key, mine) })
    expect(interestSaid(reading.view, 'recommend', entry).you).toBe(false)
  })

  it('says when this device\'s own could not be read, and still shows what the hosts offer', async () => {
    const world = hosts()
    const ana = person()
    const entry = await sigOf('an entry')
    await world.offer('a.example', ana.key, [deposit(ana, entry, interestKind('recommend'), 100)])
    const unread = await readInterestView({ zones: ['a.example'] }, { offered: world.io, own: own('', [], false) })
    expect(unread.ownRead).toBe(false)
    expect(interestSaid(unread.view, 'recommend', entry).whisper).toBe(true)
    const thrown = await readInterestView({ zones: ['a.example'] }, { offered: world.io, own: async () => { throw new Error('torn') } })
    expect(thrown.ownRead).toBe(false)
  })
})

describe('the carriers, through the community lens', () => {
  const utf8 = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer

  it('asks each host for the two pools\' own listings, and marks a key under both', async () => {
    const writer = person().key
    const taster = person().key
    const both = person().key
    const writes = await SignatureService.sign(utf8(offeredRootKey(JOURNAL_ENTRY_MEANING)))
    const signals = await SignatureService.sign(utf8(offeredRootKey(JOURNAL_INTEREST_POOL_MEANING)))
    const asked: string[] = []
    const listings: Record<string, string[]> = {
      [`https://a.example/${writes}/`]: [writer, both],
      [`https://a.example/${signals}/`]: [both],
      [`https://b.example/${signals}/`]: [taster, both],
    }
    const lens: LensDeps = {
      address: word => SignatureService.sign(utf8(word)),
      list: async url => { asked.push(url); return listings[url]?.join('\n') ?? null },
    }
    const carriers = await readInterestCarriers(['a.example', 'b.example'], { lens })
    expect(asked.sort()).toEqual([
      `https://a.example/${signals}/`, `https://a.example/${writes}/`,
      `https://b.example/${signals}/`, `https://b.example/${writes}/`,
    ].sort())
    expect(carriers[0]).toEqual({ key: both, writes: true, signals: true, hosts: ['a.example', 'b.example'] })
    expect(carriers.find(c => c.key === writer)).toEqual({ key: writer, writes: true, signals: false, hosts: ['a.example'] })
    expect(carriers.find(c => c.key === taster)).toEqual({ key: taster, writes: false, signals: true, hosts: ['b.example'] })
  })

  it('offers as writers to follow only those not followed and not the reader', async () => {
    const me = person()
    const followed = person().key
    const fresh = person().key
    const tasterOnly = person().key
    const carriers = [
      { key: me.key, writes: true, signals: true, hosts: ['a.example'] },
      { key: followed, writes: true, signals: false, hosts: ['a.example'] },
      { key: fresh, writes: true, signals: false, hosts: ['a.example'] },
      { key: tasterOnly, writes: false, signals: true, hosts: ['a.example'] },
    ]
    const reading = await readInterestView({ zones: [] }, { own: own(me.key, [await record(deposit(me, followed, interestKind('follow'), 1))]) })
    expect(writersToFollow(carriers, reading.view).map(c => c.key)).toEqual([fresh])
  })

  it('is empty with no host, and when the lens cannot be asked', async () => {
    expect(await readInterestCarriers([], {})).toEqual([])
    const lens: LensDeps = { address: async () => { throw new Error('no address') }, list: async () => null }
    expect(await readInterestCarriers(['a.example'], { lens })).toEqual([])
  })
})

describe('the host a writer is read from', () => {
  it('knows whether the participant reads it already', async () => {
    const io = { followed: async () => ['home.example', 'lounge.example'], off: async () => [] }
    expect(await readsHost('lounge.example', io)).toBe(true)
    expect(await readsHost('https://lounge.example/some/page', io)).toBe(true)
    expect(await readsHost('elsewhere.example', io)).toBe(false)
    expect(await readsHost('not a host', io)).toBe(false)
    expect(writerZone('HTTPS://Lounge.Example/')).toBe('lounge.example')
    expect(writerZone('')).toBe('')
  })

  it('begins reading one only when asked, by the follow queen\'s own effect', async () => {
    const heard: unknown[] = []
    const off = EffectBus.on('hosts:add', payload => heard.push(payload))
    heard.length = 0
    expect(readHost('not a host')).toBe('')
    expect(heard).toEqual([])
    expect(readHost('https://lounge.example/')).toBe('lounge.example')
    off()
    expect(heard).toEqual([{ zone: 'lounge.example' }])
  })
})
