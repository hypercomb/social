// revolucionstyle.com/journal/follow/journal-interest-keep.ts
//
// SAYING AN INTEREST, AND WHAT THIS DEVICE HAS SAID (W3-09).
//
// Saying one is a pheromone deposit and nothing else: `mintDeposit`
// (pheromones/pheromone-deposits.ts) signs it with the participant's own key,
// keeps the signed record as a resource and appends its marker to the
// participant's own bucket under the target in `pheromones:deposits`. This
// file writes nothing itself: it decides WHICH deposit to make, and reads the
// participant's own buckets back.
//
//   recommend an entry      a deposit of the recommend kind on the entry document
//   take it back            a deposit of the recommend-off kind on the same
//   follow a writer         a deposit of the follow kind on the writer's key
//   stop following          a deposit of the follow-off kind on the same
//
// SAID ONCE. Saying what already stands makes no second deposit: the bucket
// is read first, so pressing twice leaves one record, and taking back what was
// never said leaves none.
//
// TAKEN BACK FOR THE PERSON, NOT THE DEVICE. A device bound to an anchor is
// read as the anchor (WHOSE THEY ARE, below), so what another device of the
// same person said, carried by a host, is theirs here too, and a surface
// offers to take it back. This device's bucket does not hold that record, so
// an empty bucket is no proof that nothing stands: the taking back is made
// unless this device's own newest word on the target already takes it back,
// or the caller, reading the person's view (journal-interest.ts
// `interestSaid`), says nothing stands. The newer record of the pair is what
// stands for the person (`standingInterests`), so the other device's word no
// longer stands in this device's view.
//
// NOT YOUR OWN. A recommendation is for someone else's entry and a follow is
// for someone else: either said about the participant's own key is refused in
// words, and no key is made in order to find that out. A participant is known
// by TWO keys when their device publishes for an anchor
// (sharing/key-list.client.ts): the device's own, which signs, and the
// anchor's, which is the one a wall card names as the writer. Their own is
// refused under either.
//
// WHOSE THEY ARE. What this device said is read back with the PERSON it is
// said for (journal-interest.ts `interestPerson`): the anchor it publishes
// for, when there is one. That is the key its records are offered under, so
// this device's copy and the copy a host carries are one person's.
//
// WHAT STAYS HERE AND WHAT LEAVES. A deposit is kept on this device at once.
// It leaves only when the participant publishes: journal-interest-offer.ts
// hands Publish the records that stand, and a record taken back is simply no
// longer named, which is how every offered pool withdraws (H4, M3).
//
// READING NEVER MAKES A KEY OR A POOL. The participant's own bucket is found
// by the key this device already holds (`knownReaderPubkey`), and the pool is
// opened without being created. A hive that never said an interest grows
// nothing by being asked.
//
// NO KEY KNOWN IS NOT ALWAYS NO KEY. A signer extension keeps the key to
// itself, and until something has asked it in this session the page does not
// know which bucket is this device's (sharing/nostr-signer.ts
// `knownPublicKeyHex`). Reading never asks it. So with an extension present
// and no key known, what this device said is NOT KNOWN (`read: false`) unless
// the device keeps no journal interest under any key at all, which needs no
// key to see. Only with no extension and no stored key is the answer "this
// device holds no key, and has said nothing". Saying and taking back are the
// participant's own writes, so they may ask the extension for the key, and
// then read the bucket before they answer; with no answer, nothing is said
// and the refusal says why.
//
// A BUCKET THAT COULD NOT BE READ IS NOT AN EMPTY BUCKET. When a marker of the
// participant's own names bytes that are not here, or that claim to be the
// journal's and do not verify, the read says so (`read: false`): what stands
// cannot be known, and nothing is offered or withdrawn on the word of it.
//
// It registers nothing: journal-follow.drone.ts is the bee.

import { EffectBus, MARKER_NAME, SIGNATURE_NAME, get } from '@hypercomb/core'
import { mintDeposit } from '../../../pheromones/pheromone-deposits.js'
import { isPublishedVisitorShell } from '../../../sharing/behavior-enablement.js'
import { knownReaderPubkey, readerPubkey } from '../../../sharing/head-claim-signer.js'
import { publisherKeyHex } from '../../../sharing/key-list.client.js'
import {
  JOURNAL_INTEREST_LIMITS,
  JOURNAL_INTEREST_POOL_MEANING,
  interestKind,
  openInterestRecord,
  standingInterests,
  type JournalInterestRecord,
  type JournalInterestWord,
  type SaidInterest,
} from './journal-interest.js'

const STORE_KEY = '@hypercomb.social/Store'

/** Said whenever what this device has said changes: `{ word, target, on, at }`. A state, so a late listener hears the last. */
export const JOURNAL_INTEREST_CHANGED = 'journal:interest-changed'

const HEX64 = /^[0-9a-f]{64}$/

// ── the store, as far as this file reads it ─────────────────────────────────

type FileLike = { kind?: string; getFile(): Promise<{ text(): Promise<string> }> }
type DirLike = {
  kind?: string
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirLike>
  entries?(): AsyncIterable<[string, { kind?: string }]>
}

/** The store as far as an interest is read back. */
export interface InterestStore {
  /** The read-only open: never creates the pool. */
  openPool?(meaning: string): Promise<DirLike | null>
  getPool(meaning: string): Promise<DirLike | null>
  getResource(sig: string): Promise<Blob | null>
}

/** What keeping does its work with. Every part optional: the hive's own stands in for any left out. */
export interface InterestKeepDeps {
  readonly store?: InterestStore
  /** The deposit itself (pheromones/pheromone-deposits.ts `mintDeposit`). */
  readonly mint?: (target: string, kind: string) => Promise<{ ok: boolean; reason?: string }>
  /** The key this device already holds, never made by asking. */
  readonly ownKey?: () => Promise<string | null>
  /** Is a signer present that keeps the key to itself (an extension)? Then "no key known" means "not asked yet". */
  readonly askable?: () => boolean
  /** The key, asked of the signer: only ever on a gesture that writes. */
  readonly askKey?: () => Promise<string | null>
  /** The key the participant publishes under: the anchor this device is bound to, else its own (`publisherKeyHex`). */
  readonly publisherKey?: () => Promise<string | null>
  /** Is this a visitor hive, which only reads? */
  readonly visitor?: () => boolean
}

const liveStore = (): InterestStore | undefined => {
  try { return get<InterestStore>(STORE_KEY) } catch { return undefined }
}

/** A hive that only reads: the read-only flag every publish path keeps (pools/offered-pool.ts), or the published visitor shell. */
const liveVisitor = (): boolean =>
  (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true || isPublishedVisitorShell()

/** A NIP-07 extension is present: the key is its to tell, and it is told only when asked (sharing/nostr-signer.ts). */
const liveAskable = (): boolean => !!(globalThis as { nostr?: unknown }).nostr

const storeOf = (deps: InterestKeepDeps): InterestStore | undefined => deps.store ?? liveStore()
const keyOf = async (ask: () => Promise<string | null>): Promise<string> => {
  try {
    const key = String(await ask() ?? '').toLowerCase()
    return HEX64.test(key) ? key : ''
  } catch { return '' }
}
/** The key this device is known to hold, '' when none is known without asking. */
const ownKeyOf = (deps: InterestKeepDeps): Promise<string> => keyOf(deps.ownKey ?? knownReaderPubkey)
/** With no key known: could one be had by asking? */
const askableOf = (deps: InterestKeepDeps): boolean => {
  try { return (deps.askable ?? liveAskable)() === true } catch { return false }
}
/** The key, asked of the signer. Called only where an extension is present, which is never given a made-up key. */
const askedKeyOf = (deps: InterestKeepDeps): Promise<string> => keyOf(deps.askKey ?? readerPubkey)
/**
 * The key the participant publishes under, for a device whose own key is
 * known: the anchor it is bound to, else `own`. A spec that hands in its own
 * key and no publisher is its own publisher: the hive's signer is not asked.
 */
const publisherOf = async (deps: InterestKeepDeps, own: string): Promise<string> => {
  if (!own) return ''
  const ask = deps.publisherKey ?? (deps.ownKey ? undefined : () => publisherKeyHex({ known: true }))
  return (ask && await keyOf(ask)) || own
}

const isAbsent = (err: unknown): boolean =>
  !!err && typeof err === 'object' && (err as { name?: unknown }).name === 'NotFoundError'

/** The deposits pool, opened without being made where the store can. Null for no pool; throws when there is no store. */
const depositsPool = async (deps: InterestKeepDeps): Promise<DirLike | null> => {
  const store = storeOf(deps)
  if (!store) throw new Error('no store')
  return await (store.openPool ? store.openPool(JOURNAL_INTEREST_POOL_MEANING) : store.getPool(JOURNAL_INTEREST_POOL_MEANING))
}

// ── reading the participant's own buckets ───────────────────────────────────

/** What this device has said, and whether all of it could be read. */
export interface OwnInterests {
  /** This device's key, which signs and names its buckets. '' when none is known. */
  readonly own: string
  /** The key the participant is read as: the anchor this device publishes for, else `own`. '' when `own` is. */
  readonly publisher: string
  /** Every journal interest in the participant's own buckets, each with its place in its bucket and whose it is. */
  readonly said: readonly SaidInterest[]
  /**
   * False when what stands is not known: a bucket or a record of the
   * participant's own could not be read, or the key is an extension's and was
   * not asked yet while this device keeps journal interests under some key.
   */
  readonly read: boolean
}

const unread = (own = '', publisher = ''): OwnInterests => ({ own, publisher, said: [], read: false })
const nothingSaid = (own = '', publisher = ''): OwnInterests => ({ own, publisher, said: [], read: true })

/** One bucket's journal interests, oldest first. `read` false when a marker's record could not be read. */
async function readBucket(deps: InterestKeepDeps, bucket: DirLike, target: string, own: string): Promise<{ said: SaidInterest[]; read: boolean }> {
  const store = storeOf(deps)
  const said: SaidInterest[] = []
  if (!store || !bucket.entries) return { said, read: !!store }
  let read = true
  const markers: { seq: number; file: FileLike }[] = []
  for await (const [name, handle] of bucket.entries()) {
    if (handle?.kind && handle.kind !== 'file') continue
    if (!MARKER_NAME.test(name)) continue
    markers.push({ seq: Number(name), file: handle as unknown as FileLike })
  }
  markers.sort((a, b) => a.seq - b.seq)
  for (const { seq, file } of markers) {
    try {
      const pointer = (await (await file.getFile()).text()).trim().toLowerCase()
      // A marker that names nothing is not the journal's to judge: the deposit module skips it too.
      if (!HEX64.test(pointer)) continue
      const blob = await store.getResource(pointer)
      if (!blob) { read = false; continue }
      // Too large to be a deposit of the journal's: something else kept in the bucket.
      if (blob.size > JOURNAL_INTEREST_LIMITS.recordBytes) continue
      const opened = await openInterestRecord(new Uint8Array(await blob.arrayBuffer()), pointer)
      if (opened.state === 'other') continue
      // It claims a journal kind and does not verify, or it is filed under another target or key: not known.
      if (opened.state === 'refused' || opened.record.target !== target || opened.record.depositor !== own) { read = false; continue }
      said.push({ ...opened.record, seq })
    } catch { read = false }
  }
  return { said, read }
}

/** The participant's own bucket under one target, or null when there is none. Throws when it could not be opened. */
const ownBucket = async (pool: DirLike, target: string, own: string): Promise<DirLike | null> => {
  let under: DirLike
  try { under = await pool.getDirectoryHandle(target, { create: false }) }
  catch (err) { if (isAbsent(err)) return null; throw err }
  try { return await under.getDirectoryHandle(own, { create: false }) }
  catch (err) { if (isAbsent(err)) return null; throw err }
}

let remembered: { readonly own: string; readonly publisher: string; readonly read: Promise<OwnInterests> } | null = null
let listening = false

/** Forget what was read: the next ask walks the pool again. Called whenever any deposit is minted. */
export function forgetOwnInterests(): void { remembered = null }

/** Hear every deposit minted on this device, by this file or by any other caller of `mintDeposit` (the `/deposit` word). */
const listen = (): void => {
  if (listening) return
  listening = true
  EffectBus.on('pheromones:deposit-minted', () => forgetOwnInterests())
}

async function walkOwn(deps: InterestKeepDeps, own: string, publisher: string): Promise<OwnInterests> {
  try {
    const pool = await depositsPool(deps)
    // No pool: nobody's deposit was ever kept here.
    if (!pool) return nothingSaid(own, publisher)
    if (!pool.entries) return unread(own, publisher)
    // Said for the anchor this device publishes for, when it is not its own.
    const whose = (record: SaidInterest): SaidInterest => publisher && publisher !== own ? { ...record, person: publisher } : record
    const said: SaidInterest[] = []
    let read = true
    for await (const [target, handle] of pool.entries()) {
      if (handle?.kind && handle.kind !== 'directory') continue
      if (!SIGNATURE_NAME.test(target)) continue
      try {
        const bucket = await ownBucket(pool, target.toLowerCase(), own)
        if (!bucket) continue
        const one = await readBucket(deps, bucket, target.toLowerCase(), own)
        said.push(...one.said.map(whose))
        if (!one.read) read = false
      } catch { read = false }
    }
    return { own, publisher, said, read }
  } catch { return unread(own, publisher) }
}

/**
 * Does this device keep no journal interest at all, under any key? Asked only
 * when its own key is not known: with nothing of the journal's in any bucket,
 * nothing is this device's either, and that much needs no key to see. False
 * when one is kept, and when any bucket could not be read.
 */
async function keepsNoInterest(deps: InterestKeepDeps): Promise<boolean> {
  try {
    const pool = await depositsPool(deps)
    if (!pool) return true
    if (!pool.entries) return false
    for await (const [target, handle] of pool.entries()) {
      if (handle?.kind && handle.kind !== 'directory') continue
      if (!SIGNATURE_NAME.test(target)) continue
      const under = await pool.getDirectoryHandle(target, { create: false })
      if (!under.entries) return false
      for await (const [depositor, held] of under.entries()) {
        if (held?.kind && held.kind !== 'directory') continue
        if (!SIGNATURE_NAME.test(depositor)) continue
        const bucket = await under.getDirectoryHandle(depositor, { create: false })
        const one = await readBucket(deps, bucket, target.toLowerCase(), depositor.toLowerCase())
        if (one.said.length || !one.read) return false
      }
    }
    return true
  } catch { return false }
}

/**
 * Every journal interest this device's own key has said, read from the
 * participant's own buckets in `pheromones:deposits`. Makes no key, asks no
 * signer for one, and makes no pool. Remembered until a deposit is minted.
 * Never throws.
 */
export async function readOwnInterests(deps: InterestKeepDeps = {}): Promise<OwnInterests> {
  const own = await ownKeyOf(deps)
  if (!own) {
    // No key, and no signer that keeps one to itself: this device has said nothing, and is given no key to find that out.
    if (!askableOf(deps)) return nothingSaid()
    // An extension holds the key and was not asked yet: which bucket is this device's is not known. Unread, never none.
    return (await keepsNoInterest(deps)) ? nothingSaid() : unread()
  }
  const publisher = await publisherOf(deps, own)
  // A spec's own store is never remembered as the hive's.
  if (deps.store) return walkOwn(deps, own, publisher)
  listen()
  if (remembered?.own !== own || remembered.publisher !== publisher) remembered = { own, publisher, read: walkOwn(deps, own, publisher) }
  const held = remembered
  const answer = await held.read
  // A read that failed is not an answer to keep.
  if (!answer.read && remembered === held) remembered = null
  return answer
}

/**
 * The records the participant's interests stand on, newest first: what
 * Publish names in the offered pool. Throws when the participant's own
 * buckets could not be read, so a pool is never published shorter, or
 * withdrawn, on the word of a failed read.
 */
export async function standingOwnMembers(deps: InterestKeepDeps = {}): Promise<string[]> {
  const own = await readOwnInterests(deps)
  if (!own.read) throw new Error('the interests this device said could not be read')
  return standingInterests(own.said).map(record => record.sig)
}

// ── saying ──────────────────────────────────────────────────────────────────

/** Why nothing was said: one code, never prose. Its sentence is the journal's (journal-follow-words.ts). */
export type InterestRefusal = 'target' | 'visitor' | 'own' | 'signer' | 'store'

export type InterestSayResult =
  | {
    readonly ok: true
    readonly word: JournalInterestWord
    readonly target: string
    /** How the word now stands. */
    readonly on: boolean
    /** False when it already stood that way: no deposit was made. */
    readonly changed: boolean
  }
  | { readonly ok: false; readonly word: JournalInterestWord; readonly refusal: InterestRefusal }

/**
 * How a word of the participant's own stands on one target, read from this
 * device's one bucket. `off` true when the bucket's newest record of the word
 * takes it back. `known` false when it could not be read.
 */
async function ownStanding(deps: InterestKeepDeps, word: JournalInterestWord, target: string, own: string): Promise<{ on: boolean; off: boolean; known: boolean }> {
  try {
    const pool = await depositsPool(deps)
    if (!pool) return { on: false, off: false, known: true }
    const bucket = await ownBucket(pool, target, own)
    if (!bucket) return { on: false, off: false, known: true }
    const { said, read } = await readBucket(deps, bucket, target, own)
    // One bucket is one depositor and one target, so the word is one group: said and not standing is taken back.
    const stands = standingInterests(said).some(record => record.word === word)
    const off = !stands && said.some(record => record.word === word)
    return { on: stands, off, known: read }
  } catch { return { on: false, off: false, known: false } }
}

const REFUSAL_OF: Readonly<Record<string, InterestRefusal>> = Object.freeze({
  'bad target': 'target',
  'no store': 'store',
})

/**
 * Say an interest, or take it back.
 *
 *   word    `recommend` or `follow`
 *   target  the entry document's signature, or the writer's key
 *   on      true to say it, false to take it back
 *   about   for a recommendation, the key that wrote the entry, when known:
 *           the participant's own entry is refused
 *   stands  for a taking back, whether the word stands for the person in the
 *           caller's view (`interestSaid(view, word, target).you`), when
 *           read: what another device of theirs said is not in this
 *           device's bucket
 *
 * Kept on this device at once; it leaves only with the participant's next
 * Publish. A gesture that writes: where the key is a signer extension's and
 * was not asked yet, it is asked here. Never throws.
 */
export async function sayInterest(
  word: JournalInterestWord,
  target: string,
  on: boolean,
  options: { readonly about?: string; readonly stands?: boolean; readonly deps?: InterestKeepDeps } = {},
): Promise<InterestSayResult> {
  const deps = options.deps ?? {}
  const refuse = (refusal: InterestRefusal): InterestSayResult => ({ ok: false, word, refusal })
  try {
    const at = String(target ?? '').toLowerCase()
    if (!HEX64.test(at)) return refuse('target')
    if ((deps.visitor ?? liveVisitor)()) return refuse('visitor')

    // The key this device already holds, if any: enough to refuse the participant's own, and to read their bucket.
    let own = await ownKeyOf(deps)
    if (!own && askableOf(deps)) {
      // A signer extension keeps the key and was not asked yet. This is the participant's own write, so it may
      // ask; with no answer nothing can be signed, and what stands cannot be known, so nothing is claimed.
      own = await askedKeyOf(deps)
      if (!own) return refuse('signer')
    }
    // Their own is refused under either key they are known by: the device's, and the anchor it publishes for.
    const publisher = own ? await publisherOf(deps, own) : ''
    const mine = own ? [own, publisher] : []
    const writer = String(options.about ?? '').toLowerCase()
    const unchanged: InterestSayResult = { ok: true, word, target: at, on, changed: false }
    if (on && (mine.includes(at) || mine.includes(writer))) return refuse('own')
    // Saying it of their own key was always refused, so there is nothing of it to take back.
    if (!on && mine.includes(at)) return unchanged

    if (own) {
      const standing = await ownStanding(deps, word, at, own)
      if (standing.known) {
        if (on && standing.on) return unchanged
        if (!on && publisher === own && !standing.on) return unchanged
        // Read as an anchor: another device of the person's may have said it, so this bucket alone does not settle it.
        if (!on && publisher !== own && !standing.on) {
          if (options.stands === false) return unchanged
          if (options.stands !== true && standing.off) return unchanged
        }
      }
    } else if (!on) {
      // No key and no signer that keeps one: nothing was ever said from here, so there is nothing to take back.
      return { ok: true, word, target: at, on: false, changed: false }
    }

    const minted = await (deps.mint ?? mintDeposit)(at, interestKind(word, on))
    if (!minted.ok) return refuse(REFUSAL_OF[String(minted.reason)] ?? 'signer')

    forgetOwnInterests()
    EffectBus.emit(JOURNAL_INTEREST_CHANGED, { word, target: at, on, at: Date.now() })
    return { ok: true, word, target: at, on, changed: true }
  } catch { return refuse('store') }
}

/** Recommend an entry, by its document's signature. `writer` is the key that wrote it, when known. */
export const recommendEntry = (journal: string, writer?: string, deps?: InterestKeepDeps): Promise<InterestSayResult> =>
  sayInterest('recommend', journal, true, { ...(writer ? { about: writer } : {}), ...(deps ? { deps } : {}) })

/** Take a recommendation back. */
export const takeBackRecommendation = (journal: string, deps?: InterestKeepDeps): Promise<InterestSayResult> =>
  sayInterest('recommend', journal, false, deps ? { deps } : {})

/** Follow a writer, by their key. */
export const followWriter = (key: string, deps?: InterestKeepDeps): Promise<InterestSayResult> =>
  sayInterest('follow', key, true, deps ? { deps } : {})

/** Stop following a writer. */
export const unfollowWriter = (key: string, deps?: InterestKeepDeps): Promise<InterestSayResult> =>
  sayInterest('follow', key, false, deps ? { deps } : {})

/** What stands of what this device said, for a caller that wants the records and not the view. Throws as `standingOwnMembers` does. */
export async function standingOwnInterests(deps: InterestKeepDeps = {}): Promise<JournalInterestRecord[]> {
  const own = await readOwnInterests(deps)
  if (!own.read) throw new Error('the interests this device said could not be read')
  return standingInterests(own.said)
}
