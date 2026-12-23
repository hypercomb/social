// revolucionstyle.com/journal/follow/journal-interest.spec.ts
//
// The vocabulary, the strict reading of one signed record, what stands of
// everything said, and the reader's view: who is named, who is a whisper.
// Records are signed here with real keys, in the shape the deposit module
// signs (its own preimage and event kind); that the two agree on real
// `mintDeposit` output is proven in journal-interest-keep.spec.ts.

import { describe, it, expect } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { PHEROMONE_DEPOSIT_KIND, depositPreimage } from '../../../pheromones/pheromone-deposits.js'
import {
  JOURNAL_INTERESTS,
  JOURNAL_INTEREST_LIMITS,
  JOURNAL_INTEREST_NAMESPACE,
  JOURNAL_INTEREST_WORDS,
  byInterest,
  interestKind,
  interestOfKind,
  interestPerson,
  interestRank,
  interestSaid,
  interestView,
  openInterestRecord,
  readInterestRecord,
  standingInterests,
  type SaidInterest,
} from './journal-interest.js'

const sigOf = async (text: string): Promise<string> =>
  SignatureService.sign(new TextEncoder().encode(text).buffer as ArrayBuffer)

type Person = { secret: Uint8Array; key: string }
const person = (): Person => { const secret = generateSecretKey(); return { secret, key: getPublicKey(secret) } }

/** A deposit as the deposit module signs one, and the bytes it is kept as. */
const deposit = (who: Person, target: string, kind: string, at: number, change: (event: Record<string, unknown>) => void = () => undefined): Uint8Array => {
  const event = finalizeEvent({
    kind: PHEROMONE_DEPOSIT_KIND,
    created_at: at,
    tags: [['d', target], ['k', kind]],
    content: depositPreimage(target, kind, who.key, at),
  }, who.secret) as unknown as Record<string, unknown>
  const round = JSON.parse(JSON.stringify(event)) as Record<string, unknown>
  change(round)
  return new TextEncoder().encode(JSON.stringify(round))
}

const said = async (who: Person, word: 'recommend' | 'follow', target: string, at: number, on = true, seq?: number): Promise<SaidInterest> => {
  const record = await readInterestRecord(deposit(who, target, interestKind(word, on), at))
  if (!record) throw new Error('the spec could not sign a record')
  return seq === undefined ? record : { ...record, seq }
}

describe('the journal interest vocabulary', () => {
  it('says each word in the journal namespace, with a kind that takes it back', () => {
    expect(JOURNAL_INTEREST_WORDS).toEqual(['recommend', 'follow'])
    for (const word of JOURNAL_INTEREST_WORDS) {
      expect(JOURNAL_INTERESTS[word].kind.startsWith(`${JOURNAL_INTEREST_NAMESPACE}:`)).toBe(true)
      expect(interestKind(word)).toBe(JOURNAL_INTERESTS[word].kind)
      expect(interestKind(word, false)).toBe(JOURNAL_INTERESTS[word].off)
      expect(interestOfKind(interestKind(word))).toEqual({ word, off: false })
      expect(interestOfKind(interestKind(word, false))).toEqual({ word, off: true })
    }
    expect(JOURNAL_INTERESTS.recommend.on).toBe('entry')
    expect(JOURNAL_INTERESTS.follow.on).toBe('writer')
    expect(interestOfKind('revolucionstyle.com:medium')).toBeNull()
    expect(interestOfKind(undefined)).toBeNull()
  })
})

describe('reading one signed interest', () => {
  it('reads a record its depositor signed, named by its own bytes', async () => {
    const ana = person()
    const entry = await sigOf('an entry')
    const bytes = deposit(ana, entry, interestKind('recommend'), 1_800_000_000)
    const sig = await SignatureService.sign(bytes.buffer as ArrayBuffer)
    const opened = await openInterestRecord(bytes, sig)
    expect(opened).toEqual({ state: 'read', record: { sig, word: 'recommend', off: false, target: entry, depositor: ana.key, at: 1_800_000_000 } })
    expect((await readInterestRecord(deposit(ana, entry, interestKind('follow', false), 5)))?.off).toBe(true)
  })

  it('says "other" for a deposit of somebody else\'s kind, and for what is no deposit', async () => {
    const ana = person()
    const entry = await sigOf('an entry')
    expect((await openInterestRecord(deposit(ana, entry, 'somewhere.com:noteworthy', 10))).state).toBe('other')
    expect((await openInterestRecord(new TextEncoder().encode(JSON.stringify({ kind: 1, tags: [], content: 'hello' })))).state).toBe('other')
  })

  it('refuses a journal record that fails any check', async () => {
    const ana = person()
    const ben = person()
    const entry = await sigOf('an entry')
    const other = await sigOf('another entry')
    const kind = interestKind('recommend')
    const good = deposit(ana, entry, kind, 100)

    // Asked by a name its bytes do not hash to.
    expect((await openInterestRecord(good, other)).state).toBe('refused')
    // Pointed at another entry after signing: the preimage no longer says what the tags say.
    expect((await openInterestRecord(deposit(ana, entry, kind, 100, e => { e['tags'] = [['d', other], ['k', kind]] }))).state).toBe('refused')
    // The same, with the preimage rewritten to match: the signature no longer covers it.
    expect((await openInterestRecord(deposit(ana, entry, kind, 100, e => {
      e['tags'] = [['d', other], ['k', kind]]
      e['content'] = depositPreimage(other, kind, ana.key, 100)
    }))).state).toBe('refused')
    // Somebody else's key claimed over it.
    expect((await openInterestRecord(deposit(ana, entry, kind, 100, e => {
      e['pubkey'] = ben.key
      e['content'] = depositPreimage(entry, kind, ben.key, 100)
    }))).state).toBe('refused')
    // A taking back turned into a saying.
    expect((await openInterestRecord(deposit(ana, entry, interestKind('recommend', false), 100, e => { e['tags'] = [['d', entry], ['k', kind]] }))).state).toBe('refused')
    // A target that is no signature.
    expect((await openInterestRecord(deposit(ana, 'not-a-signature', kind, 100))).state).toBe('refused')
    // Not JSON, empty, and too large to be one.
    expect((await openInterestRecord(new TextEncoder().encode('{'))).state).toBe('refused')
    expect((await openInterestRecord(new Uint8Array())).state).toBe('refused')
    expect((await openInterestRecord(new Uint8Array(JOURNAL_INTEREST_LIMITS.recordBytes + 1).fill(32))).state).toBe('refused')
    expect(await readInterestRecord(good, other)).toBeNull()
  })
})

describe('what stands', () => {
  it('keeps the newest of a saying and its taking back, per key, word and target', async () => {
    const ana = person()
    const ben = person()
    const entry = await sigOf('an entry')
    const records = [
      await said(ana, 'recommend', entry, 100),
      await said(ana, 'recommend', entry, 200, false),
      await said(ben, 'recommend', entry, 150),
      await said(ana, 'follow', ben.key, 120),
    ]
    const standing = standingInterests(records)
    expect(standing.map(r => [r.depositor, r.word])).toEqual([[ben.key, 'recommend'], [ana.key, 'follow']])
    // Said again after being taken back: it stands again.
    expect(standingInterests([...records, await said(ana, 'recommend', entry, 300)]).map(r => r.at)).toEqual([300, 150, 120])
  })

  it('settles two said in one second by their place in the bucket, and says no without one', async () => {
    const ana = person()
    const entry = await sigOf('an entry')
    const on = await said(ana, 'recommend', entry, 100, true)
    const off = await said(ana, 'recommend', entry, 100, false)
    expect(standingInterests([{ ...on, seq: 0 }, { ...off, seq: 1 }])).toEqual([])
    expect(standingInterests([{ ...off, seq: 0 }, { ...on, seq: 1 }]).map(r => r.sig)).toEqual([on.sig])
    expect(standingInterests([on, off])).toEqual([])
    expect(standingInterests([off, on])).toEqual([])
  })

  it('counts one record heard twice once, and keeps the copy that knows its place', async () => {
    const ana = person()
    const entry = await sigOf('an entry')
    const on = await said(ana, 'recommend', entry, 100, true)
    const off = await said(ana, 'recommend', entry, 100, false)
    // The host's copy of the saying (no place) and this device's own (place 1, after the taking back at 0).
    expect(standingInterests([on, { ...off, seq: 0 }, { ...on, seq: 1 }]).map(r => r.sig)).toEqual([on.sig])
  })
})

describe('whose an interest is', () => {
  it('is the signer\'s own unless it was said for an anchor', async () => {
    const device = person()
    const anchor = person()
    const entry = await sigOf('an entry')
    const own = await said(device, 'recommend', entry, 100)
    expect(own.person).toBeUndefined()
    expect(interestPerson(own)).toBe(device.key)
    expect(interestPerson({ ...own, person: anchor.key })).toBe(anchor.key)
    // Never read from the bytes: a record cannot say whose it is.
    const claimed = deposit(device, entry, interestKind('recommend'), 100, event => { event['person'] = anchor.key })
    expect((await readInterestRecord(claimed))?.person).toBeUndefined()
  })

  it('makes two devices of one anchor one person: the newest of what they said stands, and is the anchor\'s', async () => {
    const anchor = person()
    const desk = person()
    const phone = person()
    const stranger = person()
    const entry = await sigOf('an entry')
    const first = { ...(await said(desk, 'recommend', entry, 100)), person: anchor.key }
    const back = { ...(await said(phone, 'recommend', entry, 200, false)), person: anchor.key }
    const again = { ...(await said(phone, 'recommend', entry, 300)), person: anchor.key }
    const theirs = await said(stranger, 'recommend', entry, 150)

    expect(standingInterests([first, back, theirs]).map(r => r.depositor)).toEqual([stranger.key])
    const standing = standingInterests([first, back, again, theirs])
    expect(standing.map(r => [r.depositor, r.person])).toEqual([[phone.key, anchor.key], [stranger.key, undefined]])
    // The same device unbound is its own person, apart from the anchor.
    expect(standingInterests([first, { ...back, person: phone.key }]).map(r => interestPerson(r))).toEqual([anchor.key])

    // A reader who follows the anchor is told by the anchor's key, the one a wall card names; never by a device's.
    const reader = person()
    const view = interestView(reader.key, [first, again, theirs, await said(reader, 'follow', anchor.key, 50)])
    expect(interestSaid(view, 'recommend', entry)).toEqual({ you: false, by: [anchor.key], whisper: true })
    // And the anchored participant is themselves under the anchor's key, whichever device signed.
    const mine = interestView(anchor.key, [first, again, { ...(await said(phone, 'follow', stranger.key, 60)), person: anchor.key }])
    expect(interestSaid(mine, 'recommend', entry)).toEqual({ you: true, by: [], whisper: false })
    expect([...mine.following]).toEqual([stranger.key])
  })
})

describe('the reader\'s view', () => {
  it('names only the keys the reader follows, and whispers the rest', async () => {
    const me = person()
    const ana = person()
    const ben = person()
    const stranger = person()
    const entry = await sigOf('an entry')
    const quiet = await sigOf('a quiet entry')
    const view = interestView(me.key, [
      await said(me, 'follow', ana.key, 10),
      await said(me, 'follow', ben.key, 11),
      await said(ana, 'recommend', entry, 20),
      await said(ben, 'recommend', entry, 21),
      await said(stranger, 'recommend', entry, 22),
      await said(stranger, 'recommend', quiet, 23),
      await said(stranger, 'follow', ana.key, 24),
      await said(me, 'recommend', quiet, 25),
    ])
    expect([...view.following].sort()).toEqual([ana.key, ben.key].sort())
    expect(interestSaid(view, 'recommend', entry)).toEqual({ you: false, by: [ana.key, ben.key].sort(), whisper: true })
    expect(interestSaid(view, 'recommend', quiet)).toEqual({ you: true, by: [], whisper: true })
    expect(interestSaid(view, 'follow', ana.key)).toEqual({ you: true, by: [], whisper: true })
    expect(interestSaid(view, 'follow', stranger.key)).toEqual({ you: false, by: [], whisper: false })
  })

  it('a thousand strangers are one whisper, never a count', async () => {
    const me = person()
    const entry = await sigOf('an entry')
    const crowd = await Promise.all(Array.from({ length: 12 }, () => said(person(), 'recommend', entry, 50)))
    const told = interestSaid(interestView(me.key, crowd), 'recommend', entry)
    expect(told).toEqual({ you: false, by: [], whisper: true })
  })

  it('a taking back that was heard cancels the record it answers, wherever that came from', async () => {
    const me = person()
    const entry = await sigOf('an entry')
    const on = await said(me, 'recommend', entry, 100)
    const off = await said(me, 'recommend', entry, 160, false, 1)
    // The host still carries the saying; this device holds both.
    const view = interestView(me.key, [{ ...on, seq: 0 }, off, on])
    expect(interestSaid(view, 'recommend', entry).you).toBe(false)
  })

  it('reads with no key as nobody: nothing is the reader\'s, and nobody is followed', async () => {
    const ana = person()
    const entry = await sigOf('an entry')
    const view = interestView('', [await said(ana, 'recommend', entry, 1), await said(ana, 'follow', person().key, 2)])
    expect(view.own).toBe('')
    expect(view.following.size).toBe(0)
    expect(interestSaid(view, 'recommend', entry)).toEqual({ you: false, by: [], whisper: true })
  })

  it('orders entries by what the reader\'s interests say, keeping the order they came in', async () => {
    const me = person()
    const ana = person()
    const ben = person()
    const stranger = person()
    const praised = await sigOf('praised')
    const view = interestView(me.key, [
      await said(me, 'follow', ana.key, 1),
      await said(ana, 'recommend', praised, 2),
      await said(stranger, 'recommend', await sigOf('loud'), 3),
    ])
    const entries = [
      { journal: await sigOf('loud'), writer: { key: stranger.key }, name: 'loud' },
      { journal: await sigOf('first by ana'), writer: { key: ana.key }, name: 'ana one' },
      { journal: praised, writer: { key: ben.key }, name: 'praised' },
      { journal: await sigOf('second by ana'), writer: { key: ana.key }, name: 'ana two' },
      { journal: await sigOf('plain'), writer: { key: ben.key }, name: 'plain' },
    ]
    expect(entries.map(entry => interestRank(view, entry))).toEqual([0, 1, 2, 1, 0])
    expect(byInterest(view, entries).map(entry => entry.name)).toEqual(['praised', 'ana one', 'ana two', 'loud', 'plain'])
  })
})
