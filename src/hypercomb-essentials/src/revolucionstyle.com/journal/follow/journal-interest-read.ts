// revolucionstyle.com/journal/follow/journal-interest-read.ts
//
// WHAT OTHERS RECOMMEND AND WHO THEY FOLLOW, AS A READER FINDS IT (W3-09).
//
// Three reads, each by a convention that already exists, and no request of
// this file's own:
//
//   THE INTERESTS   the offered pool `pheromones:deposits` on the hosts the
//                   participant reads, gathered by `readOfferedPools`
//                   (pools/offered-pool.ts): the same read the wall makes for
//                   `journal:entry`. Every member's bytes already hash to its
//                   name; each is then opened and verified as an interest
//                   (journal-interest.ts), and kept only when the one who
//                   SIGNED it is the one who OFFERED it (below). A record
//                   passed along under somebody else's index is nobody's
//                   interest here.
//
//   THE CARRIERS    the community lens (sharing/community-lens.ts) over two
//                   words: who offers entries, and who offers interests, on
//                   those hosts. A key under both is a writer whose taste is
//                   also on show: the lens's triangulation, used as it is. A
//                   listing is the HOST'S word and proves nothing; it is a
//                   hint for whom to look at, never a count and never a rank.
//
//   THE HOST        a writer is read from a host. Following the writer never
//                   adds a host: that is the participant's own, separate
//                   gesture, and when they make it, it is the follow queen's
//                   own effect (sharing/follow.queen.ts: `hosts:add`), so the
//                   hosts window, the community pool and every reader of
//                   either see one thing happen.
//
// WHICH HOSTS. The hosts the participant follows, their own first, LESS the
// sources they switched off on the shelf (pools/pool-sources.ts), exactly as
// the wall and the shared catalog take them: a domain switched off is not
// asked, and nothing it offers orders or annotates a card. Whether a host is
// one the participant already FOLLOWS is another question (`readsHost`):
// switched off is still followed, and is never offered to be added again.
//
// SIGNED BY THE ONE WHO OFFERED IT. A record counts on a host when:
//
//   · the key that signed it offers it there, in its own index; or
//   · it is offered there in the index of an ANCHOR whose key list on that
//     host names the signer (sharing/key-list.client.ts `listedKeys`): a
//     device that publishes for an anchor signs with its own key and stamps
//     the anchor's index. The record is then the anchor's (`person`), which
//     is the key a wall card names as the writer, so a follow of that key
//     meets it.
//
// The offered read names ONE key for a member on a host: the first, in the
// host's key order, whose list names it. Any key ranked earlier can name
// another's record in its own list and so take that place, and a key list is
// its anchor's word alone (an anchor can write any key into its own). So the
// key the read named is never the last word, and the signer's own offer is
// always asked for first:
//
//   1. the signer is the key the read named: theirs;
//   2. else the signer's own list on a host that carries it (the offered read
//      itself, asked of that one key) names it: theirs, whoever was named;
//   3. else the key the read named is an anchor whose key list names the
//      signer: the anchor's;
//   4. else another key known on that host is such an anchor, and its own
//      list names the record: that anchor's.
//
// Only a record nobody entitled offers is left out.
//
// WHOSE WORD COUNTS is not decided here: this file hands back everything it
// could verify, and the view (journal-interest.ts `interestView`) names and
// counts only the people the reader follows.
//
// It registers nothing.

import { EffectBus, SignatureService } from '@hypercomb/core'
import {
  OFFERED_KEYS_MAX, offeredRootKey, readOfferedPool, readOfferedPools, type OfferedReadIo,
} from '../../../pools/offered-pool.js'
import { followedZones, readSourcesOff, sourcesState } from '../../../pools/pool-sources.js'
import { HOST_CONCURRENCY, mapBounded } from '../../../sharing/bounded-fetch.js'
import { hostZone } from '../../../sharing/community-hosts.js'
import { liveLensDeps, readLens, type LensDeps } from '../../../sharing/community-lens.js'
import { listedKeys } from '../../../sharing/key-list.client.js'
import { JOURNAL_ENTRY_MEANING } from '../entry/journal-row.js'
import {
  JOURNAL_INTEREST_LIMITS,
  JOURNAL_INTEREST_POOL_MEANING,
  interestView,
  openInterestRecord,
  type InterestView,
  type JournalInterestRecord,
  type SaidInterest,
} from './journal-interest.js'
import { readOwnInterests, type OwnInterests } from './journal-interest-keep.js'

/** What a read does its work with. Every part optional: the hive's own stands in for any left out. */
export interface InterestReadIo {
  /** The offered-pool read's own io (pools/offered-pool.ts). */
  readonly offered?: OfferedReadIo
  /** Every host the participant follows, their own first, switched off or not (pools/pool-sources.ts `followedZones`). */
  readonly followed?: () => Promise<readonly string[]>
  /** The hosts the participant switched off on the shelf (pools/pool-sources.ts `readSourcesOff`). */
  readonly off?: () => Promise<readonly string[]>
  /** What this device said (journal-interest-keep.ts `readOwnInterests`). */
  readonly own?: () => Promise<OwnInterests>
  /** The lens's own deps (sharing/community-lens.ts). */
  readonly lens?: LensDeps
  /**
   * The keys a host's key list for an anchor names, or null for no list
   * (sharing/key-list.client.ts `listedKeys`). Left out beside a stand-in
   * `offered`, no list is asked of any host and every anchor has none.
   */
  readonly listed?: (host: string, anchor: string) => Promise<ReadonlySet<string> | null>
}

const HEX64 = /^[0-9a-f]{64}$/

const keysIn = (keys: readonly unknown[] | null | undefined): string[] =>
  [...new Set((keys ?? []).map(key => String(key ?? '').trim().toLowerCase()).filter(key => HEX64.test(key)))]

/** Every host the participant follows, their own first: switched off or not. */
const followedOf = async (io: InterestReadIo): Promise<string[]> => {
  try { return [...await (io.followed ?? followedZones)()] } catch { return [] }
}

/** The hosts read: the ones given, else the hosts followed less the sources switched off, as the wall takes them. */
const zonesOf = async (zones: readonly string[] | undefined, io: InterestReadIo): Promise<string[]> => {
  if (zones) return [...zones]
  const [all, off] = await Promise.all([
    followedOf(io),
    (async () => (io.off ?? readSourcesOff)())().catch((): readonly string[] => []),
  ])
  return [...sourcesState(all, off, '').zones]
}

// ── who vouches for a record on a host ──────────────────────────────────────

type Listed = (host: string, anchor: string) => Promise<ReadonlySet<string> | null>

/** The key lists asked in one read, each host and anchor once. A list that cannot be asked names nobody. */
const listedOnce = (io: InterestReadIo): Listed => {
  const ask: Listed = io.listed ?? (io.offered ? async () => null : (host, anchor) => listedKeys(host, anchor))
  const asked = new Map<string, Promise<ReadonlySet<string> | null>>()
  return (host, anchor) => {
    const id = `${host}|${anchor}`
    let held = asked.get(id)
    if (!held) { held = (async () => ask(host, anchor))().catch(() => null); asked.set(id, held) }
    return held
  }
}

/** Whose a record is: the anchor it is said for, when that is not the key that signed it. */
const saidFor = (record: JournalInterestRecord, person: string): SaidInterest =>
  person === record.depositor ? record : { ...record, person }

/** As many signers as are asked for their own list on one host in one read. Past it, a record is still asked of its anchors. */
const SIGNERS_ASKED_MAX = 64

/** A record the offered read named another key for, and that key, on one host. */
type Named = { readonly record: JournalInterestRecord; readonly key: string }

/**
 * The members ONE key's own list names of the deposits pool on one host: the
 * offered read itself (index, pages, every atom hashed to its name), asked of
 * that key alone, so no other key can stand in front of it.
 */
const listOf = async (host: string, key: string, io: InterestReadIo): Promise<ReadonlySet<string>> => {
  try {
    const members = await readOfferedPool(host, JOURNAL_INTEREST_POOL_MEANING, {
      io: { ...(io.offered ?? {}), keysOf: async () => [key], offerersOf: async () => [], own: async () => null },
      maxMemberBytes: JOURNAL_INTEREST_LIMITS.recordBytes,
    })
    return new Set(members.filter(member => member.pubkey === key).map(member => member.sig))
  } catch { return new Set() }
}

/**
 * The keys a host is known to carry the deposits pool for, beside the ones
 * the offered read named: its ledger's and its listing of who offers the
 * pool. A hint for whom to ask, nothing more: every answer is verified by
 * the read that follows. Beside a stand-in `offered` no live host is asked.
 */
const offerersOn = async (host: string, io: InterestReadIo): Promise<string[]> => {
  try {
    const [ledger, offerers] = await Promise.all([
      (async () => io.offered?.keysOf?.(host) ?? [])().catch((): readonly string[] => []),
      (async () => io.offered?.offerersOf?.(host, JOURNAL_INTEREST_POOL_MEANING) ?? [])().catch((): readonly string[] => []),
    ])
    const listed = keysIn([...ledger, ...offerers])
    if (io.offered && !io.lens) return listed
    const lens = await readLens({
      hosts: [host],
      words: [offeredRootKey(JOURNAL_INTEREST_POOL_MEANING)],
      deps: io.lens ?? { list: liveLensDeps.list, address: offerersAddress },
    })
    return keysIn([...listed, ...lens.points.map(point => point.sig)])
  } catch { return [] }
}

/**
 * Whose the records are that the offered read named another key for, asked of
 * those entitled to offer them, the signer always first (steps 2 to 4 of the
 * header): on every host that carries one, its signer's own list; then the
 * key the read named, when its key list names the signer; then each other
 * key known on that host whose key list names the signer and whose own list
 * names the record. A record kept through an anchor is that anchor's; one
 * nobody entitled offers is left out.
 */
async function settleNamed(
  named: ReadonlyMap<string, readonly Named[]>,
  seen: ReadonlyMap<string, ReadonlySet<string>>,
  listed: Listed,
  io: InterestReadIo,
): Promise<SaidInterest[]> {
  const kept = new Map<string, SaidInterest>()
  const lists = new Map<string, Promise<ReadonlySet<string>>>()
  const list = (host: string, key: string): Promise<ReadonlySet<string>> => {
    const id = `${host}|${key}`
    let held = lists.get(id)
    if (!held) { held = listOf(host, key, io); lists.set(id, held) }
    return held
  }
  const open = (host: string): Named[] => (named.get(host) ?? []).filter(one => !kept.has(one.record.sig))

  // The signer's own offer, on any host, before anybody else's word about them.
  for (const host of named.keys()) {
    const signers = [...new Set(open(host).map(one => one.record.depositor))].slice(0, SIGNERS_ASKED_MAX)
    const own = await mapBounded(signers, HOST_CONCURRENCY, signer => list(host, signer))
    signers.forEach((signer, place) => {
      for (const { record } of open(host)) if (record.depositor === signer && own[place]?.has(record.sig)) kept.set(record.sig, record)
    })
  }
  // The key the read named, when it is an anchor the signer publishes for: its list names the record already.
  for (const host of named.keys()) {
    for (const { record, key } of open(host)) {
      if ((await listed(host, key))?.has(record.depositor)) kept.set(record.sig, saidFor(record, key))
    }
  }
  // Another key known on that host that is such an anchor, and that offers the record itself.
  for (const host of named.keys()) {
    if (!open(host).length) continue
    const anchors = keysIn([...(seen.get(host) ?? []), ...await offerersOn(host, io)]).slice(0, OFFERED_KEYS_MAX)
    for (const anchor of anchors) {
      const waiting = open(host)
      if (!waiting.length) break
      const keys = await listed(host, anchor)
      const theirs = waiting.filter(one => one.key !== anchor && one.record.depositor !== anchor && keys?.has(one.record.depositor))
      if (!theirs.length) continue
      const offered = await list(host, anchor)
      for (const { record } of theirs) if (offered.has(record.sig)) kept.set(record.sig, saidFor(record, anchor))
    }
  }
  return [...kept.values()]
}

/**
 * Every journal interest the given hosts offer, verified, each kept only when
 * the one who signed it offered it (its own key, or the anchor that key
 * publishes for), and each naming whose it is. Standing and taken back are
 * not told apart here: a host is only ever sent what stands. Never throws; a
 * host that does not answer simply offers nothing.
 */
export async function readJournalInterests(zones: readonly string[], io: InterestReadIo = {}): Promise<SaidInterest[]> {
  if (!zones.length) return []
  let members: Awaited<ReturnType<typeof readOfferedPools>>
  try {
    members = await readOfferedPools(zones, JOURNAL_INTEREST_POOL_MEANING, {
      ...(io.offered ? { io: io.offered } : {}),
      maxMemberBytes: JOURNAL_INTEREST_LIMITS.recordBytes,
    })
  } catch { return [] }
  // Every key the read named on each host, whatever it offered there: who may be asked again below.
  const seen = new Map<string, Set<string>>()
  for (const member of members) {
    for (const offer of member.offers) seen.set(offer.host, (seen.get(offer.host) ?? new Set<string>()).add(String(offer.pubkey ?? '').toLowerCase()))
  }
  const said: SaidInterest[] = []
  const named = new Map<string, Named[]>()
  for (const member of members) {
    const opened = await openInterestRecord(member.bytes, member.sig)
    if (opened.state !== 'read') continue
    const record = opened.record
    const offers = member.offers.map(offer => ({ host: offer.host, key: String(offer.pubkey ?? '').toLowerCase() })).filter(offer => HEX64.test(offer.key))
    // The read named the signer itself somewhere: theirs, with nobody else to ask.
    if (offers.some(offer => offer.key === record.depositor)) { said.push(record); continue }
    for (const offer of offers) named.set(offer.host, [...(named.get(offer.host) ?? []), { record, key: offer.key }])
  }
  if (named.size) {
    try { said.push(...await settleNamed(named, seen, listedOnce(io), io)) } catch { /* nobody entitled could be asked: they stay out */ }
  }
  return said
}

/** The reader's view, and whether what this device said could all be read. */
export interface InterestReading {
  readonly view: InterestView
  /** False when what this device said is not known: the participant's own marks may be missing from the view. */
  readonly ownRead: boolean
}

/**
 * The reader's view over everything heard: what this device said, and what
 * the hosts it reads offer. `zones` left out is the hosts the participant
 * reads (their own named host first, the ones switched off left out). The
 * reader is the key they publish under, so what another device of theirs left
 * under the same anchor is theirs here too. Never throws.
 */
export async function readInterestView(options: { readonly zones?: readonly string[] } = {}, io: InterestReadIo = {}): Promise<InterestReading> {
  const [own, gathered] = await Promise.all([
    (io.own ?? readOwnInterests)().catch((): OwnInterests => ({ own: '', publisher: '', said: [], read: false })),
    zonesOf(options.zones, io).then(zones => readJournalInterests(zones, io)),
  ])
  return { view: interestView(own.publisher || own.own, [...own.said, ...gathered]), ownRead: own.read }
}

// ── the carriers, through the lens ──────────────────────────────────────────

/** A key some host lists as offering the journal's pools. A hint: the host's word, never proof. */
export interface InterestCarrier {
  readonly key: string
  /** A host lists it as offering entries. */
  readonly writes: boolean
  /** A host lists it as offering interests. */
  readonly signals: boolean
  /** The hosts that listed it. */
  readonly hosts: readonly string[]
}

const utf8 = (text: string): ArrayBuffer => {
  const bytes = new TextEncoder().encode(text)
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

/** The address a host lists a pool's offerers at: the signature of its root key (pools/offered-pool.ts). */
const offerersAddress = (word: string): Promise<string> => SignatureService.sign(utf8(word))

/**
 * Who offers entries, and who offers interests, on the given hosts: the lens
 * asked for the two pools' own root keys. The lens's order is kept: a key
 * under both words first, then the more widely listed. Never throws.
 */
export async function readInterestCarriers(zones: readonly string[] | undefined = undefined, io: InterestReadIo = {}): Promise<InterestCarrier[]> {
  const hosts = await zonesOf(zones, io)
  if (!hosts.length) return []
  const writes = offeredRootKey(JOURNAL_ENTRY_MEANING)
  const signals = offeredRootKey(JOURNAL_INTEREST_POOL_MEANING)
  try {
    const lens = await readLens({
      hosts,
      words: [writes, signals],
      deps: io.lens ?? { list: liveLensDeps.list, address: offerersAddress },
    })
    return lens.points
      .filter(point => HEX64.test(point.sig))
      .map(point => Object.freeze({
        key: point.sig,
        writes: point.words.includes(writes),
        signals: point.words.includes(signals),
        hosts: Object.freeze([...point.origins]),
      }))
  } catch { return [] }
}

/**
 * Writers the reader might follow: the keys a host lists as offering entries
 * that the reader does not follow yet and is not. In the lens's order; a
 * hint, never a recommendation and never a count.
 */
export function writersToFollow(carriers: readonly InterestCarrier[], view: InterestView): InterestCarrier[] {
  return carriers.filter(carrier => carrier.writes && carrier.key !== view.own && !view.following.has(carrier.key))
}

// ── the host a writer is read from ──────────────────────────────────────────

/** A host as the zone it is, '' when the text names none. */
export const writerZone = (host: unknown): string => {
  try { return hostZone(host) } catch { return '' }
}

/**
 * Is the host a writer's entries come from one the participant already
 * follows? A host they switched off on the shelf is still followed: it is
 * theirs to switch back on, never one to be added again.
 */
export async function readsHost(host: unknown, io: InterestReadIo = {}): Promise<boolean> {
  const zone = writerZone(host)
  if (!zone) return false
  return (await followedOf(io)).map(writerZone).includes(zone)
}

/**
 * Begin reading a host: the follow queen's own effect, so the one path that
 * adds a host adds this one. Only ever on the participant's own gesture.
 * Answers the zone it asked for, '' when the text names no host.
 */
export function readHost(host: unknown): string {
  const zone = writerZone(host)
  if (zone) EffectBus.emit('hosts:add', { zone })
  return zone
}
